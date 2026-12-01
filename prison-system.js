'use strict';
/* Impel Down progression and transactions shared by the live controller and UI. */
((root)=>{
  const FLOOR_COUNT=100,VERSION=1,CAPACITY=120;
  const clone=value=>JSON.parse(JSON.stringify(value));
  const validFloor=floor=>Number.isInteger(floor)&&floor>=1&&floor<=FLOOR_COUNT;
  const FINAL_FLOOR_LEVEL=200;
  const minimumEntryLevel=floor=>floor===FLOOR_COUNT?FINAL_FLOOR_LEVEL:1;
  const canEnterAtLevel=(floor,level=1)=>validFloor(floor)&&level>=minimumEntryLevel(floor);
  const milestones=Object.freeze(Array.from({length:FLOOR_COUNT},(_,i)=>i+1));
  const boxes=Object.freeze([1,2,3].map(level=>Object.freeze({
    name:`Caixa de Pérolas Nível ${level}`,kind:'pearl-box',boxLevel:level,
    slot:'consumable',stackLimit:99999,rarity:['common','uncommon','rare'][level-1],
    attack:0,defense:0,hp:0,symbol:'▣',icon_path:`assets/ui/items-hd/impel-pearl-box-${level}.webp`
  })));
  function multiplier(floor){if(!validFloor(floor))throw Error('Andar inválido');return Math.pow(characters.monsterBalance.prisonFloorGrowth,Math.min(49,floor-1))*Math.pow(1.016,Math.max(0,Math.min(25,floor-50)))*Math.pow(1.075,Math.max(0,floor-75));}
  const characters=root.MareCharacters||(typeof module!=='undefined'?require('./character-system.js'):null);
  function scaleMonster(base,floor){
    const result={...base},factor=multiplier(floor)*Math.min(1,(floor+8)/(base.level||floor));
    for(const key of ['hp','atk','def']){
      if(!Number.isFinite(base[key])||base[key]<0)throw Error('Atributo inválido');
      result[key]=base[key]===0?0:Math.max(1,Math.round(base[key]*factor));
    }
    const lateAttack=Math.pow(1.06,Math.max(0,floor-75));
    const climb=(floor-1)/(FLOOR_COUNT-1);
    const p=characters.monsterProfile({level:floor,maxHP:result.hp,attack:Math.round(result.atk*lateAttack),defense:result.def,speed:base.speed,attackSec:base.attackSec??2.1},{bossStats:base.prisonElite?{hp:1.65,attack:1.35,defense:1.18}:undefined});
    return {...result,impelCurveRevision:1,hp:Math.round(p.maxHP*(1.05+.25*climb)),atk:Math.round(p.attack*(1.04+.16*climb)),
      def:Math.round(p.defense*(1.03+.12*climb)),magicDefense:Math.round(p.magicDefense*(1.03+.12*climb)),
      speed:p.speed,attackSec:p.attackSec,accuracy:p.accuracy,attributePoints:p.attributePoints};
  }
  const rewardFor=floor=>validFloor(floor)?{kind:'pearl-box',level:floor<15?1:floor<30?2:3,quantity:1}:null;
  const isBossFloor=floor=>validFloor(floor)&&floor%5===0;
  const unlockedThrough=save=>Math.min(FLOOR_COUNT,migrate(save).impelDown.cleared+1);
  const canInspect=(save,floor)=>validFloor(floor)&&floor<=unlockedThrough(save);
  // Presentation only describes a confirmed identity; it never rolls or guesses pool[0].
  function floorDetails(floor,catalog,identity=null){
    if(!validFloor(floor))throw Error('Andar inválido');
    const enemy=resolveEncounter(identity,catalog),monsters=enemy&&enemy.floor===floor?[{id:enemy.type,name:enemy.name,level:floor,quantity:1,hp:enemy.hp,attack:enemy.atk}]:[];
    return {floor,waves:1,monsters,total:monsters.length,boss:isBossFloor(floor)};
  }
  function resolveEncounter(identity,catalog){
    if(!identity||!validFloor(identity.floor)||typeof identity.token!=='string'||!/^impel-[a-z0-9-]{1,100}$/.test(identity.token))return null;
    const {floor,type,token}=identity;
    const pool=commonPool(catalog);
    const base=isBossFloor(floor)?spawnImpelDownBoss(floor,catalog):pool.find(m=>m.type===type)||(['crab','bandit','spirit'].includes(type)?pool.find(m=>m.type==='cesar'):null);
    if(isBossFloor(floor)&&type!=='boss'&&type!==base?.type)return null;
    return base?{...scaleMonster(base,floor),floor,token}:null;
  }
  function rollEncounter(floor,catalog,random=Math.random,spawnBoss=f=>spawnImpelDownBoss(f,catalog),serial=1){
    let base;
    if(isBossFloor(floor))base=spawnBoss(floor);else{
      const available=commonPool(catalog),distance=enemy=>Math.abs((enemy.level??1)-floor);
      const closest=Math.min(...available.map(distance));
      const pool=available.filter(enemy=>distance(enemy)<=closest+4),roll=random();
      if(!pool.length||!Number.isFinite(roll)||roll<0||roll>=1)throw Error('Pool ou sorteio inválido');
      base=pool[Math.floor(roll*pool.length)];
    }
    if(!base)throw Error('Encontro não configurado');
    return {...scaleMonster(base,floor),floor,token:'impel-'+floor+'-'+base.type+'-'+serial};
  }
  // A single next-floor identity is persisted. No stats, rewards or battle state are granted.
  function prepareEncounter(original,floor,catalog,random=Math.random){
    const save=migrate(original);
    if(!validFloor(floor)||floor!==save.impelDown.cleared+1)return {ok:false,message:'Somente o próximo andar pode ser preparado.'};
    const existing=resolveEncounter(save.impelDown.encounter,catalog);
    if(existing?.floor===floor)return {ok:true,state:save,enemy:existing,changed:false};
    try{
      const enemy=rollEncounter(floor,catalog,random);
      save.impelDown.encounter={floor,type:enemy.type,token:enemy.token};
      return {ok:true,state:save,enemy,changed:true};
    }catch{return {ok:false,message:'Encontro indisponível.'};}
  }
  function commonPool(catalog){return Object.entries(catalog).filter(([id,m])=>id!=='boss'&&!m.boss&&!m.worldOnly&&['hp','atk','def'].every(k=>Number.isFinite(m[k])&&m[k]>=0)&&m.hp>0).map(([type,m])=>({...m,type}));}
  function spawnImpelDownBoss(floor,catalog){
    if(!validFloor(floor))throw Error('Andar inválido');
    const base=commonPool(catalog).sort((a,b)=>Math.abs((a.level??1)-floor)-Math.abs((b.level??1)-floor)||a.type.localeCompare(b.type))[0];
    return base?{...base,boss:true,prisonElite:true}:null;
  }
  function createRun({floor=1,catalog,random=Math.random,spawnBoss=f=>spawnImpelDownBoss(f,catalog),prepared=null}={}){
    if(!validFloor(floor))throw Error('Andar inválido');
    let currentFloor=floor,phase='idle',enemy=null,serial=0;
    const accept=identity=>{
      if(phase!=='idle')return false;
      const resolved=resolveEncounter(identity,catalog);
      if(!resolved||resolved.floor!==currentFloor)return false;
      enemy=resolved;return true;
    };
    if(prepared&&!accept(prepared))throw Error('Encontro preparado inválido');
    return {get currentFloor(){return currentFloor;},get phase(){return phase;},get enemy(){return enemy;},
      prepareFloor:accept,
      startFloor(){
        if(phase==='active')return enemy;
        if(phase!=='idle')throw Error('Andar ainda não pode iniciar');
        enemy ||=rollEncounter(currentFloor,catalog,random,spawnBoss,++serial);
        phase='active';return enemy;
      },
      defeat(token){if(phase!=='active'||token!==enemy.token)return false;phase='cleared';return true;},
      advance(){if(phase!=='cleared')return false;currentFloor++;enemy=null;phase=validFloor(currentFloor)?'idle':'complete';return true;}
    };
  }
  function migrate(original){
    const save=clone(original),old=save.impelDown||{};
    const cleared=Number.isInteger(old.cleared)?Math.min(100,Math.max(0,old.cleared)):0;
    save.impelDown={...old,version:VERSION,cleared,claimed:[...new Set((Array.isArray(old.claimed)?old.claimed:[]).filter(f=>validFloor(f)&&f<=cleared))],options:{autoAdvance:old.options?.autoAdvance===true,pauseBeforeBoss:old.options?.pauseBeforeBoss!==false}};
    return save;
  }
  // Existing pearls and fusion remain usable; only prison rewards create new supply.
  const canDrop=(kind,source)=>!['pearl','gem','pearl-box'].includes(kind)||source==='impel-down';
  const allItems=save=>[...(save.inventory||[]),...Object.values(save.equipment||{}).filter(Boolean)];
  const unique=save=>new Set(allItems(save).map(i=>i.id)).size===allItems(save).length;
  const boxQuantity=item=>item?.qty??1;
  function boxKey(item,defs){
    if(defs[item.def]?.kind!=='pearl-box')return null;
    const {id,origin,obtainedAt,qty,rarity,...traits}=item;
    return JSON.stringify({...Object.fromEntries(Object.entries(traits).sort(([a],[b])=>a.localeCompare(b))),rarity:rarity??defs[item.def].rarity});
  }
  function stackBoxes(inventory,defs,reserved=new Set()){
    const result=[],stacks=new Map();
    for(const item of inventory){
      const key=reserved.has(item.id)?null:boxKey(item,defs),index=key!==null?stacks.get(key):undefined;
      const previous=index===undefined?undefined:result[index];
      if(previous&&boxQuantity(previous)+boxQuantity(item)<=defs[item.def].stackLimit){
        const origin=previous.origin===item.origin?previous.origin:'Impel Down';
        result[index]={...previous,qty:boxQuantity(previous)+boxQuantity(item),...(origin?{origin}:{})};
      }else{
        if(key!==null)stacks.set(key,result.length);
        result.push(item);
      }
    }
    return result;
  }
  function openBox(original,id,defs,random=Math.random,now=Date.now(),quantity=1){
    const fail=message=>({ok:false,message});
    if(!original||!Array.isArray(original.inventory)||original.inventory.length>CAPACITY||!unique(original))return fail('Inventário inválido.');
    const item=original.inventory.find(i=>i.id===id),box=defs[item?.def];
    if(!item||box?.kind!=='pearl-box'||!boxes.some(b=>b.boxLevel===box.boxLevel))return fail('Caixa não encontrada.');
    if(item.locked)return fail('Desbloqueie a caixa antes de abrir.');
    const total=boxQuantity(item);
    if(!Number.isSafeInteger(quantity)||quantity<1||quantity>total||quantity>CAPACITY)return fail('Quantidade inválida.');
    if(original.inventory.length+quantity-Number(total===quantity)>CAPACITY)return fail('Libere espaço na mochila para receber as pérolas.');
    const candidates=defs.map((d,index)=>({...d,index})).filter(d=>d.kind==='pearl'&&Number(d.pearlId?.split('_').at(-1))===box.boxLevel);
    if(candidates.length!==5)return fail('Catálogo de pérolas incompleto.');
    try{
      const existing=new Set(allItems(original).map(i=>i.id)),opened=[];
      for(let index=0;index<quantity;index++){
        const roll=random();if(!Number.isFinite(roll)||roll<0||roll>=1)throw Error('RNG inválido');
        const chosen=candidates[Math.floor(roll*candidates.length)],newId=item.qty===undefined?'pearl-from-'+id:'pearl-'+crypto.randomUUID();
        if(existing.has(newId))return fail('Identidade de recompensa duplicada.');
        existing.add(newId);
        opened.push({id:newId,def:chosen.index,pearlId:chosen.pearlId,level:1,plus:0,locked:false,obtainedAt:now,origin:`${item.origin||'Impel Down'} · ${box.name}`});
      }
      const save=migrate(original),index=save.inventory.findIndex(i=>i.id===id);
      const remaining=total>quantity?[{...item,qty:total-quantity}]:[];
      save.inventory.splice(index,1,...remaining,...opened);
      return {ok:true,state:save,item:opened[0],items:opened,name:candidates.find(c=>c.index===opened[0].def).name};
    }catch{return fail('A caixa não foi aberta; nenhum item foi consumido.');}
  }
  function createSystem({available=false}={}){
    available=available===true;
    const canEnter=(save,floor)=>available&&canEnterAtLevel(floor,save.level)&&floor===migrate(save).impelDown.cleared+1;
    function nextAction(save){
      const p=migrate(save).impelDown,floor=p.cleared+1;
      if(!canEnter(save,floor))return null;
      return {floor,autoEnter:p.options.autoAdvance&&!(p.options.pauseBeforeBoss&&isBossFloor(floor))};
    }
    function claimMilestone(original,floor,defs,reserved){
      if(!available)return {ok:false,message:'Impel Down está temporariamente indisponível.'};
      const save=migrate(original),p=save.impelDown,reward=rewardFor(floor);
      if(!reward||floor>p.cleared||p.claimed.includes(floor))return {ok:false,message:'Marco indisponível ou já recebido.'};
      const def=defs.findIndex(d=>d.kind==='pearl-box'&&d.boxLevel===reward.level),id=`impel-milestone-${floor}`;
      if(def<0||!Array.isArray(save.inventory)||!unique(save)||allItems(save).some(i=>i.id===id))return {ok:false,message:'Recompensa pendente. Confira o catálogo e o espaço na mochila.'};
      const item={id,def,level:1,plus:0,locked:false,rarity:defs[def].rarity,origin:`Impel Down · Andar ${floor}`};
      const inventory=stackBoxes([...save.inventory,item],defs,reserved);
      if(inventory.length>CAPACITY)return {ok:false,message:'Recompensa pendente. Confira o espaço na mochila.'};
      save.inventory=inventory;p.claimed.push(floor);
      return {ok:true,state:save,reward,item};
    }
    function completeFloor(original,floor,victory,defs,reserved){
      if(!canEnter(original,floor)||victory!==true)return {ok:false,message:'Vitória sequencial necessária; sistema pode estar indisponível.'};
      const save=migrate(original);save.impelDown.cleared=floor;
      if(save.impelDown.encounter?.floor===floor){
        save.impelDown.lastEncounter={...save.impelDown.encounter};delete save.impelDown.encounter;
      }
      if(rewardFor(floor)){
        const grant=claimMilestone(save,floor,defs,reserved);
        return grant.ok?{...grant,next:nextAction(grant.state)}:{ok:true,state:save,rewardPending:true,next:nextAction(save)};
      }
      return {ok:true,state:save,next:nextAction(save)};
    }
    return Object.freeze({available,canEnter,completeFloor,claimMilestone,nextAction});
  }
  const api={stackBoxes,boxQuantity,VERSION,FLOOR_COUNT,prepareEncounter,resolveEncounter,rollEncounter,commonPool,spawnImpelDownBoss,createRun,boxes,milestones,validFloor,minimumEntryLevel,canEnterAtLevel,multiplier,scaleMonster,rewardFor,isBossFloor,unlockedThrough,canInspect,floorDetails,migrate,canDrop,openBox,createSystem,...createSystem({available:true})};
  root.MarePrison=Object.freeze(api);if(typeof module!=='undefined')module.exports=root.MarePrison;
})(globalThis);
