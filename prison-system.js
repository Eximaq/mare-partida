'use strict';
/* Impel Down progression and transactions shared by the live controller and UI. */
((root)=>{
  const FLOOR_COUNT=100,VERSION=1,CAPACITY=250;
  const clone=value=>JSON.parse(JSON.stringify(value));
  const validFloor=floor=>Number.isInteger(floor)&&floor>=1&&floor<=FLOOR_COUNT;
  const milestones=Object.freeze(Array.from({length:FLOOR_COUNT},(_,i)=>i+1));
  const boxes=Object.freeze([1,2,3].map(level=>Object.freeze({
    name:`Caixa de Pérolas Nível ${level}`,kind:'pearl-box',boxLevel:level,
    slot:'consumable',stackLimit:99999,rarity:['common','uncommon','rare'][level-1],
    attack:0,defense:0,hp:0,symbol:'▣',icon_path:`assets/ui/items-hd/impel-pearl-box-${level}.webp`
  })));
  const CURVE_REVISION=5;
  const characters=root.MareCharacters||(typeof module!=='undefined'?require('./character-system.js'):null);
  // Geometric growth between checkpoints. The floor controls strength;
  // a different enemy or the fifth-floor guardian never resets the curve.
  // Approximate player-strength references, not level requirements. Gear and
  // builds can overcome them; only sequential clears govern entry.
  const hpCurve=[[1,389],[10,16000],[30,55000],[50,180000],[60,240000],[75,371167],[100,3013782]];
  const attackCurve=[[1,26],[10,950],[30,2860],[40,15000],[50,80000],[60,400000],[70,1450000],[80,3000000],[100,6500000]];
  function interpolate(points,floor){
    const i=points.findIndex(([level],index)=>index>0&&level>=floor);
    const [from,a]=points[i-1],[to,b]=points[i];
    return Math.round(geometric(a,b,(floor-from)/(to-from)));
  }
  const defenseCheckpoints=[
    {floor:1,def:13,magicDefense:10},
    {floor:25,def:165,magicDefense:85},
    {floor:50,def:880,magicDefense:620},
    {floor:75,def:3950,magicDefense:2850},
    {floor:100,def:26670,magicDefense:20310},
  ];
  const geometric=(start,end,progress)=>start*(end/start)**progress;
  function floorStats(floor){
    if(!validFloor(floor))throw Error('Andar inválido');
    const index=defenseCheckpoints.findIndex((point,i)=>i>0&&floor<=point.floor);
    const start=defenseCheckpoints[index-1],end=defenseCheckpoints[index],progress=(floor-start.floor)/(end.floor-start.floor);
    const lifeScale=(floor-1)/(FLOOR_COUNT-1);
    return {
      hp:interpolate(hpCurve,floor),
      atk:interpolate(attackCurve,floor),
      def:Math.round(geometric(start.def,end.def,progress)),
      magicDefense:Math.round(geometric(start.magicDefense,end.magicDefense,progress)),
      speed:geometric(112,176,lifeScale),
      accuracy:geometric(.94,1.06,lifeScale),
      attackSec:characters.monsterAttackInterval*.9**lifeScale,
      attributePoints:characters.earned(floor)*characters.monsterBalance.attributeBudget
    };
  }
  const multiplier=floor=>floorStats(floor).hp/floorStats(1).hp;
  function scaleMonster(base,floor){
    if(![base.hp,base.atk,base.def].every(value=>Number.isFinite(value)&&value>=0))throw Error('Atributo inválido');
    return {...base,...floorStats(floor),impelCurveRevision:CURVE_REVISION};
  }
  const rewardFor=floor=>validFloor(floor)?{kind:'pearl-box',level:floor<15?1:floor<30?2:3,quantity:1}:null;
  const isBossFloor=floor=>validFloor(floor)&&floor%5===0;
  const unlockedThrough=save=>Math.min(FLOOR_COUNT,migrate(save).impelDown.cleared+1);
  const canInspect=(save,floor)=>validFloor(floor)&&floor<=unlockedThrough(save);
  // Keep the original catalog type for persisted tokens and combat compatibility.
  const names={"1": "Saqueador do Cais", "2": "Vigia do Contrabando", "3": "Caçador de Dunas", "4": "Batedor Celeste", "5": "Agente da Ponte", "6": "Marujo Remendado", "7": "Caçadora de Bolhas", "8": "Sentinela de Marineford", "9": "Veterano da Armada", "9B": "Batedora da Armada", "10": "Rato das Grades", "20": "Rasga-Espinhos", "30": "Domador Acorrentado", "40": "Faminto do Deserto", "50": "Brasa da Fundição", "60": "Ferro em Brasa", "70": "Andarilho da Geada", "80": "Carrasco da Nevasca", "90": "Corsário Esquecido", "100": "Colosso do Abismo"};
  function rosterKey(floor){
    if(!validFloor(floor))throw Error('Andar inválido');
    return floor%20===19?'9B':String(floor%10||floor);
  }
  const enemyName=floor=>names[rosterKey(floor)];
  const bossDash=Object.freeze({cooldown:18,stun:.75}),heavyDash=Object.freeze({cooldown:14,stun:.45}),quickDash=Object.freeze({cooldown:10,stun:0});
  const advanceProfile=floor=>isBossFloor(floor)?bossDash:[3,8].includes(floor%10)?heavyDash:quickDash;
  // Local and authoritative movement both use navigation, in seconds. No bonus hit.
  function advance(m,distance,now,allowed){
    if(!allowed){m.rushUntil=0;return false;}
    if(distance<=m.reach+8)return false;
    if(m.rushUntil>now)return true;
    if(distance<Math.max(110,m.reach+35)||distance>460||now<(m.rushReady??0))return false;
    if(m.rushReady==null){m.rushReady=now+.65;return false;}
    m.rushUntil=now+.65;
    m.rushReady=now+advanceProfile(m.floor).cooldown;
    return true;
  }
  function impact(m,distance,now,clear){
    if(!(m.rushUntil>now)||distance>m.reach+8)return 0;
    m.rushUntil=0;
    return clear?advanceProfile(m.floor).stun:0;
  }
  function floorDetails(floor,catalog,identity=null){
    if(!validFloor(floor))throw Error('Andar inválido');
    const enemy=resolveEncounter(identity,catalog)||(!identity&&commonPool(catalog).length?rollEncounter(floor,catalog):null),monsters=enemy&&enemy.floor===floor?[{id:enemy.type,name:enemy.name,level:floor,quantity:1,hp:enemy.hp,attack:enemy.atk}]:[];
    return {floor,waves:1,monsters,total:monsters.length,boss:isBossFloor(floor)};
  }
  function resolveEncounter(identity,catalog){
    if(!identity||!validFloor(identity.floor)||typeof identity.token!=='string'||!/^impel-[a-z0-9-]{1,100}$/.test(identity.token))return null;
    const {floor,type,token}=identity;
    const pool=commonPool(catalog);
    const base=isBossFloor(floor)?spawnImpelDownBoss(floor,catalog):pool.find(m=>m.type===type)||(['crab','bandit','spirit'].includes(type)?pool.find(m=>m.type==='cesar'):null);
    if(isBossFloor(floor)&&type!=='boss'&&type!==base?.type)return null;
    return base?{...scaleMonster(base,floor),name:enemyName(floor),floor,token}:null;
  }
  function rollEncounter(floor,catalog,random=Math.random,spawnBoss=f=>spawnImpelDownBoss(f,catalog),serial=1){
    const base=isBossFloor(floor)?spawnBoss(floor):nearestBase(floor,catalog);
    if(!base)throw Error('Encontro não configurado');
    return {...scaleMonster(base,floor),name:enemyName(floor),floor,token:'impel-'+floor+'-'+base.type+'-'+serial};
  }
  // A single next-floor identity is persisted. No stats, rewards or battle state are granted.
  function prepareEncounter(original,floor,catalog,random=Math.random){
    const save=migrate(original);
    if(!validFloor(floor)||floor!==progress(save.impelDown)+1)return {ok:false,message:'Somente o próximo andar pode ser preparado.'};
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
    const base=nearestBase(floor,catalog);
    return base?{...base,boss:true,prisonElite:true}:null;
  }
  function nearestBase(floor,catalog){
    return commonPool(catalog).sort((a,b)=>Math.abs((a.level??1)-floor)-Math.abs((b.level??1)-floor)||a.type.localeCompare(b.type))[0];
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
  const pearlRules=()=>root.MareForge||(typeof require==='function'?require('./forge-system.js'):null);
  // Low-level Impel supply keeps its owner; level 4+ pearls are negotiable.
  function isPrisonReward(item,defs=[]){
    const def=defs[item?.def],box=def?.kind==='pearl-box'||[58,59,60].includes(item?.def);
    return !!item&&(box||((item.pearlId||def?.kind==='pearl')&&!pearlRules()?.isTradablePearl(def?.pearlId)&&(/impel\s*down/i.test(item.origin||'')||/^pearl-from-impel-/.test(item.id||''))));
  }
  function bindPrisonItems(items,characterId,defs=[]){
    if(!characterId||!Array.isArray(items))return items;
    return items.map(item=>{
      let next=pearlRules()?.releasePearlBindings(item,defs)||item;
      if(isPrisonReward(next,defs)&&!next.boundToCharacter)next={...next,binding:'character',boundToCharacter:characterId};
      // Old sockets stored only a pearl ID. Current pearl supply comes from
      // Impel; add provenance once, without binding the equipment itself.
      if(item.sockets?.some(Boolean)&&!Array.isArray(item.socketBindings))next={...next,socketBindings:item.sockets.map(pearl=>pearl&&!pearlRules()?.isTradablePearl(pearl)?characterId:null)};
      return next;
    });
  }
  function migrate(original,defs=[]){
    const save=clone(original),old=save.impelDown||{};
    const cleared=Number.isInteger(old.cleared)?Math.min(100,Math.max(0,old.cleared)):0;
    save.impelDown={...old,version:VERSION,cleared,claimed:[...new Set((Array.isArray(old.claimed)?old.claimed:[]).filter(f=>validFloor(f)&&f<=cleared))],options:{autoAdvance:old.options?.autoAdvance===true,pauseBeforeBoss:old.options?.pauseBeforeBoss!==false}};
    if(Number.isInteger(old.dailyCleared))save.impelDown.dailyCleared=Math.max(0,Math.min(cleared,old.dailyCleared));
    if(save.characterId){
      if(save.inventory)save.inventory=bindPrisonItems(save.inventory,save.characterId,defs);
      if(save.warehouse)save.warehouse=bindPrisonItems(save.warehouse,save.characterId,defs);
      if(save.equipment)save.equipment=Object.fromEntries(Object.entries(save.equipment).map(([slot,item])=>[slot,item?bindPrisonItems([item],save.characterId,defs)[0]:null]));
    }
    return save;
  }
  const progress=p=>Number.isInteger(p?.dailyCleared)?p.dailyCleared:(p?.cleared||0);
  const dailyFloor=p=>Math.max(1,(p?.cleared||0)-10);
  const dayAt=now=>new Date(Number(now)-3*60*60*1000).toISOString().slice(0,10);
  function pendingRewards(original){
    const p=migrate(original).impelDown,start=p.dailyStart||1,counts=new Map(),days=new Set();
    const add=(floor,quantity)=>counts.set(floor,(counts.get(floor)||0)+quantity);
    for(const entry of p.pendingClaims||[]){
      const key=entry.floor+':'+entry.day;if(days.has(key))continue;days.add(key);
      add(entry.floor,entry.quantity||1);
    }
    // Online receipts are authoritative. Legacy progress may describe floors
    // cleared before today's cycle, so it must not invent an extra daily box.
    if(!p.pendingClaimsAuthoritative)for(const floor of milestones)if(floor>=start&&floor<=progress(p)&&!p.claimed.includes(floor)&&!days.has(floor+':'+p.day))add(floor,1);
    return [...counts].sort(([a],[b])=>a-b).map(([floor,quantity])=>({floor,quantity}));
  }
  const pendingFloors=original=>pendingRewards(original).map(entry=>entry.floor);
  function refreshDaily(original,now=Date.now(),{active=false}={}){
    const save=migrate(original),p=save.impelDown,day=dayAt(now);
    if(!p.day){p.day=day;p.dailyCleared=p.cleared;p.dailyStart=1;return save;}
    if(day<=p.day||active)return save;
    const pending=[...(p.pendingClaims||[])];
    for(const floor of milestones)if(floor>=(p.dailyStart||1)&&floor<=progress(p)&&!p.claimed.includes(floor)&&!pending.some(entry=>entry.floor===floor&&entry.day===p.day))pending.push({floor,day:p.day});
    p.pendingClaims=pending;p.day=day;p.dailyStart=dailyFloor(p);p.dailyCleared=p.dailyStart-1;p.claimed=[];
    delete p.encounter;delete p.lastEncounter;
    return save;
  }
  // Existing pearls and fusion remain usable; only prison rewards create new supply.
  const canDrop=(kind,source)=>!['pearl','gem','pearl-box'].includes(kind)||source==='impel-down';
  const allItems=save=>[...(save.inventory||[]),...Object.values(save.equipment||{}).filter(Boolean)];
  const unique=save=>new Set(allItems(save).map(i=>i.id)).size===allItems(save).length;
  const batch=()=>root.MareInventoryBatch||(typeof require==='function'?require('./inventory-batch.js'):null);
  function openBox(original,id,defs,random=Math.random,now=Date.now(),quantity=1){
    const fail=message=>({ok:false,message});
    if(!original||!Array.isArray(original.inventory)||original.inventory.length>CAPACITY||!unique(original))return fail('Inventário inválido.');
    const item=original.inventory.find(i=>i.id===id),box=defs[item?.def];
    if(!item||box?.kind!=='pearl-box'||!boxes.some(b=>b.boxLevel===box.boxLevel))return fail('Caixa não encontrada.');
    if(item.locked)return fail('Desbloqueie a caixa antes de abrir.');
    if(item.boundToCharacter&&item.boundToCharacter!==original.characterId||item.binding==='character'&&!item.boundToCharacter)return fail('Esta caixa pertence a outro personagem.');
    const total=batch().quantity(item);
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
        const owner=item.boundToCharacter||original.characterId;
        opened.push({id:newId,def:chosen.index,pearlId:chosen.pearlId,level:1,plus:0,locked:false,obtainedAt:now,origin:`${item.origin||'Impel Down'} · ${box.name}`,...(owner?{binding:'character',boundToCharacter:owner}:{})});
      }
      const save=migrate(original,defs),index=save.inventory.findIndex(i=>i.id===id);
      const remaining=total>quantity?[{...save.inventory[index],qty:total-quantity}]:[];
      save.inventory.splice(index,1,...remaining,...opened);
      return {ok:true,state:save,item:opened[0],items:opened,name:candidates.find(c=>c.index===opened[0].def).name};
    }catch{return fail('A caixa não foi aberta; nenhum item foi consumido.');}
  }
  function createSystem({available=false}={}){
    available=available===true;
    const canEnter=(save,floor)=>available&&validFloor(floor)&&floor===progress(migrate(save).impelDown)+1;
    function nextAction(save){
      const p=migrate(save).impelDown,floor=progress(p)+1;
      if(!canEnter(save,floor))return null;
      return {floor,autoEnter:p.options.autoAdvance&&!(p.options.pauseBeforeBoss&&isBossFloor(floor))};
    }
    function claimMilestone(original,floor,defs,reserved,requestedDay){
      if(!available)return {ok:false,message:'Impel Down está temporariamente indisponível.'};
      const save=migrate(original),p=save.impelDown,reward=rewardFor(floor);
      const pending=(p.pendingClaims||[]).find(entry=>entry.floor===floor&&(requestedDay===undefined||entry.day===requestedDay));
      // A worker victory explicitly supplies its cycle while creating the new
      // completion receipt; ordinary online claims require an existing receipt.
      const current=(!p.pendingClaimsAuthoritative||requestedDay!==undefined)&&floor>=(p.dailyStart||1)&&floor<=progress(p)&&!p.claimed.includes(floor)&&(requestedDay===undefined||requestedDay===(p.day??null));
      if(!reward||!pending&&!current)return {ok:false,message:'Marco indisponível ou já recebido.'};
      const claimDay=pending?.day??p.day??null;
      const def=defs.findIndex(d=>d.kind==='pearl-box'&&d.boxLevel===reward.level),id=`impel-milestone-${floor}${claimDay?'-'+claimDay:''}`;
      if(def<0||!Array.isArray(save.inventory)||!unique(save)||allItems(save).some(i=>i.id===id))return {ok:false,message:'Recompensa pendente. Confira o catálogo e o espaço na mochila.'};
      const item={id,def,level:1,plus:0,locked:false,rarity:defs[def].rarity,origin:`Impel Down · Andar ${floor}`,...(save.characterId?{binding:'character',boundToCharacter:save.characterId}:{})};
      const inventory=batch().compact([...save.inventory,item],defs,reserved);
      if(inventory.length>CAPACITY)return {ok:false,message:'Recompensa pendente. Confira o espaço na mochila.'};
      save.inventory=inventory;if(claimDay===(p.day??null)&&!p.claimed.includes(floor))p.claimed.push(floor);
      if(pending)p.pendingClaims=p.pendingClaims.filter(entry=>entry!==pending);
      return {ok:true,state:save,reward,item,claimDay};
    }
    function completeFloor(original,floor,victory,defs,reserved){
      if(!canEnter(original,floor)||victory!==true)return {ok:false,message:'Vitória sequencial necessária; sistema pode estar indisponível.'};
      const save=migrate(original);save.impelDown.cleared=Math.max(save.impelDown.cleared,floor);if(save.impelDown.day)save.impelDown.dailyCleared=floor;
      if(save.impelDown.encounter?.floor===floor){
        save.impelDown.lastEncounter={...save.impelDown.encounter};delete save.impelDown.encounter;
      }
      if(rewardFor(floor)){
        const grant=claimMilestone(save,floor,defs,reserved,save.impelDown.day??null);
        return grant.ok?{...grant,next:nextAction(grant.state)}:{ok:true,state:save,rewardPending:true,next:nextAction(save)};
      }
      return {ok:true,state:save,next:nextAction(save)};
    }
    return Object.freeze({available,canEnter,completeFloor,claimMilestone,nextAction});
  }
  const api={rosterKey,enemyName,advanceProfile,advance,impact,VERSION,FLOOR_COUNT,CURVE_REVISION,progress,dailyFloor,dayAt,refreshDaily,pendingRewards,pendingFloors,prepareEncounter,resolveEncounter,rollEncounter,commonPool,spawnImpelDownBoss,createRun,boxes,milestones,validFloor,multiplier,scaleMonster,rewardFor,isBossFloor,unlockedThrough,canInspect,floorDetails,isPrisonReward,bindPrisonItems,migrate,canDrop,openBox,createSystem,...createSystem({available:true})};
  root.MarePrison=Object.freeze(api);if(typeof module!=='undefined')module.exports=root.MarePrison;
})(globalThis);
