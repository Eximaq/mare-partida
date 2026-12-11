'use strict';
// Pure progression rules shared by the authoritative command and the HUD.
// No imports from Akuma/combat modules: those consumers use these multipliers.
((root)=>{
 const data=root.MareAwakeningCatalog||(typeof module!=='undefined'?require('./awakening-catalog.js'):null);
 const freeze=value=>{if(value&&typeof value==='object'&&!Object.isFrozen(value)){Object.values(value).forEach(freeze);Object.freeze(value);}return value;};
 const catalog=freeze(data?.catalog||[]),byId=new Map(catalog.map(f=>[f.id,f]));
 const essenceDrops=freeze(data?.essenceDrops||[]),dropChance=data?.dropChance??0;
 const prices=freeze({E:[10000,20000,40000,80000],D:[25000,50000,100000,200000],C:[50000,100000,200000,400000],B:[100000,200000,400000,800000]});
 const essenceId='awakening-essence',maximumTier=5;
 const supported=id=>Object.hasOwn(prices,byId.get(typeof id==='string'?id:id?.id)?.rank);
 const validTier=value=>Number.isInteger(value)&&value>=1&&value<=maximumTier?value:1;
 const progress=source=>source?.fruitAwakening??source?.fruits?.awakening??source?.awakening??source;
 function normalize(source){
  const raw=progress(source),tiers={};
  if(raw?.version===1&&raw.tiers&&typeof raw.tiers==='object')for(const [id,value] of Object.entries(raw.tiers))if(supported(id)&&Number.isInteger(value)&&value>=2&&value<=5)tiers[id]=value;
  return {version:1,tiers,...(typeof raw?.available==='boolean'?{available:raw.available}:{})};
 }
 function tier(source,id){return supported(id)?validTier(normalize(source).tiers[id]??1):1;}
 function multiplier(value,id,step){return supported(id)?1+(validTier(typeof value==='number'?value:tier(value,id))-1)*step:1;}
 const damageMultiplier=(value,id)=>multiplier(value,id,.1),utilityMultiplier=(value,id)=>multiplier(value,id,.05);
 function cost(id,targetTier){
  const rank=byId.get(typeof id==='string'?id:id?.id)?.rank;
  if(!Object.hasOwn(prices,rank)||!Number.isInteger(targetTier)||targetTier<2||targetTier>5)return null;
  return {copies:targetTier,berry:prices[rank][targetTier-2],essence:targetTier-1};
 }
 function money(value){
  if(typeof value==='bigint')return value>=0n?value:null;
  if(typeof value==='number')return Number.isSafeInteger(value)&&value>=0?BigInt(value):null;
  if(typeof value==='string'&&/^(0|[1-9]\d{0,18})$/.test(value))return BigInt(value);
  return null;
 }
 const unavailable=(item,reserved)=>!!(item?.locked||item?.reserved||item?.listed||item?.marketListingId||item?.auctionId||item?.tradeReserved||reserved.has(item?.id));
 function fruitId(item,defs){
  const def=defs?.[item?.def];
  if(def?.type!=='akuma_no_mi'||!byId.has(def.fruitId)||item?.fruitId&&item.fruitId!==def.fruitId)return null;
  if(item?.qty!==undefined||item?.quantity!==undefined)return null;
  return def.fruitId;
 }
 function materials(game,id,defs,options={}){
  const inventory=Array.isArray(game?.inventory)?game.inventory:[],equipment=Object.values(game?.equipment||{}).filter(Boolean),warehouse=Array.isArray(game?.warehouse)?game.warehouse:[];
  const reservedIds=options.reservedIds??game?.reservedItemIds;
  const reserved=reservedIds instanceof Set?reservedIds:new Set(reservedIds||[]);
  const equippedIds=new Set(equipment.map(i=>i.id)),seen=new Set();let valid=Array.isArray(game?.inventory)&&(game?.warehouse===undefined||Array.isArray(game.warehouse));
  for(const item of [...inventory,...equipment,...warehouse]){if(!item||typeof item.id!=='string'||!item.id||seen.has(item.id))valid=false;else seen.add(item.id);}
  const unbound=item=>item.binding===undefined&&item.boundToCharacter===undefined;
  const owned=item=>!!item&&(unbound(item)||item.binding==='character'&&typeof game?.characterId==='string'&&game.characterId.length>0&&item.boundToCharacter===game.characterId);
  const matching=inventory.filter(i=>owned(i)&&fruitId(i,defs)===id),equipped=equipment.find(i=>owned(i)&&fruitId(i,defs)===id);
  // A protected owned copy may be the preserved base. It is never consumed.
  const base=equipped||matching.find(i=>unavailable(i,reserved))||matching[0]||null;
  const copies=matching.filter(i=>i.id!==base?.id&&!equippedIds.has(i.id)&&!unavailable(i,reserved));
  const essences=inventory.filter(i=>owned(i)&&unbound(i)&&defs?.[i?.def]?.id===essenceId&&defs[i.def].kind===essenceId&&
   !unavailable(i,reserved)&&!equippedIds.has(i.id)&&Number.isSafeInteger(i.qty)&&i.qty>0&&i.qty<=9999&&i.quantity===undefined);
  return {valid,base,copies,essences};
 }
 function requirements(game,id,defs,options={}){
  const fruit=byId.get(id),current=tier(game,id),eligible=!!fruit&&supported(id),nextTier=current<5&&eligible?current+1:null;
  const required=nextTier?cost(id,nextTier):null,m=materials(game,id,defs,options),gold=money(game?.fruitAwakeningBerry??game?.gold??game?.wallet?.berry??0);
  const available={copies:m.copies.length,berry:(gold??0n).toString(),essence:m.essences.reduce((n,i)=>n+i.qty,0)};
  const missing=required?{copies:Math.max(0,required.copies-available.copies),berry:gold===null?required.berry:Number(BigInt(required.berry)>(gold??0n)?BigInt(required.berry)-(gold??0n):0n),essence:Math.max(0,required.essence-available.essence)}:{copies:0,berry:0,essence:0};
  const owned=!!m.base,onlineAvailable=progress(game)?.available!==false;
  const reason=!fruit?'fruit_unknown':!eligible?'fruit_awakening_pending':current>=5?'fruit_awakening_maximum':!owned?'fruit_required':!onlineAvailable?'fruit_awakening_unavailable':!m.valid||gold===null?'original_inventory_unavailable':Object.values(missing).some(n=>n>0)?'fruit_awakening_requirements':null;
  return {fruitId:id,rank:fruit?.rank??null,owned,eligible,tier:current,nextTier,cost:required,available,missing,ready:reason===null,reason};
 }
 function plan(game,id,defs,options={}){
  const q=requirements(game,id,defs,options);
  if(options.expectedTier!==undefined&&options.expectedTier!==q.tier)return {ok:false,error:'fruit_awakening_changed',...q};
  if(!q.ready)return {ok:false,error:q.reason,...q};
  const m=materials(game,id,defs,options),consume=new Map();
  for(const item of m.copies.slice(0,q.cost.copies))consume.set(item.id,1);
  let remaining=q.cost.essence;
  for(const item of m.essences){const amount=Math.min(item.qty,remaining);if(amount)consume.set(item.id,amount);remaining-=amount;if(!remaining)break;}
  if(remaining)return {ok:false,error:'fruit_awakening_requirements',...q};
  const inventory=[];
  for(const item of game.inventory){
   const amount=consume.get(item.id)||0;
   if(!amount){inventory.push(item);continue;}
   if(defs[item.def]?.id===essenceId&&item.qty>amount)inventory.push({...item,qty:item.qty-amount});
  }
  const awakening=normalize(game);awakening.tiers[id]=q.nextTier;
  return {ok:true,fromTier:q.tier,toTier:q.nextTier,cost:q.cost,missing:q.missing,baseId:m.base.id,consumedIds:[...consume.keys()],consumed:[...consume].map(([itemId,quantity])=>({itemId,quantity})),inventory,awakening,goldAfter:(money(game.fruitAwakeningBerry??game.gold??game.wallet?.berry??0)-BigInt(q.cost.berry)).toString()};
 }
 function comparison(id,fromTier,toTier){
  const f=byId.get(id);if(!f||!supported(id))return [];
  const value=(row,t)=>row.base*(row.scale==='damage'?damageMultiplier(t,id):row.scale==='utility'?utilityMultiplier(t,id):1);
  return f.rows.map(row=>({...row,from:value(row,fromTier),to:value(row,toTier)}));
 }
 const api={catalog,prices,essenceId,essenceDrops,dropChance,maximumTier,supported,normalize,tier,cost,damageMultiplier,utilityMultiplier,requirements,plan,comparison};
 root.MareAwakening=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
