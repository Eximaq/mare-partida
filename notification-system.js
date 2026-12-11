'use strict';
/* Derived HUD state only: never stored and never consumes points or rewards. */
((root)=>{
 const count=n=>Number.isFinite(n)?Math.min(Number.MAX_SAFE_INTEGER,Math.max(0,Math.floor(n))):0;
 const label=n=>count(n)>99?'99+':count(n)>0?String(count(n)):'';
 const order=['status','talents','hierarchy','achievements','akuma','haki','swords','profession'];
 function derive(input={}){
  const sections={status:count(input.attributes),talents:count(input.talents),hierarchy:input.canBePromoted===true?1:0,achievements:Array.isArray(input.unclaimedAchievements)?new Set(input.unclaimedAchievements).size:0,akuma:count(input.akuma),haki:count(input.haki),swords:count(input.swords),profession:input.professionDaily?.available===true&&input.professionDaily.completed===false?1:0};
  const {forge=0,contracts=0,prison=0,dungeons=0,hunt=0}=input;
  const events=Object.fromEntries(['weeklyBoss','swordEvent','godValley','kingdomWar'].map(key=>[key,count(input[key])]));
  const modes=Math.min(Number.MAX_SAFE_INTEGER,count(prison)+count(dungeons)+Object.values(events).reduce((a,b)=>a+b,0));
  return Object.freeze({...sections,character:Math.min(Number.MAX_SAFE_INTEGER,Object.values(sections).reduce((a,b)=>a+b,0)),inventory:count(input.inventory),forge:count(forge),contracts:count(contracts),prison:count(prison),dungeons:count(dungeons),hunt:count(hunt),...events,modes});
 }
 // One notice per available action/recipe, never per fragment or duplicate copy.
 // These predicates mirror the existing transitions without writing a save or reward.
 function progression(game,defs,access={}){
  const ready={akuma:0,haki:0,swords:0,inventory:0};
  if(!game||access.writable===false)return Object.freeze(ready);
  const inventory=game.inventory||[],F=root.MareForge,A=root.MareAkuma,D=root.MareBossDungeons,H=root.MareHaki,P=root.MareHakiProgression,S=root.MareSwordCompendium;
  if(access.fruits!==false&&A&&root.MareCompendium){
   const owned=new Set([...inventory,game.equipment?.akuma_no_mi].map(item=>A.itemData(item,defs)?.id).filter(Boolean));
   ready.akuma=[...owned].filter(id=>{const state=root.MareCompendium.registration(game,A.byId(id));return state.possessed&&state.eligible;}).length;
   if(root.MareAwakening)ready.akuma+=[...owned].filter(id=>root.MareAwakening.requirements(game,id,defs).ready).length;
  }
  if(access.haki!==false&&H&&P){
   if(game.has_haki_unlocked)ready.haki=P.nodes.filter(node=>!P.error(game,node.id,defs)).length;
   else if(game.level>=H.rules.level&&inventory.some(item=>defs[item.def]?.kind==='haki-book'&&H.unlock(game,item.id,defs).ok))ready.inventory++;
  }
  if(access.dungeons!==false&&D&&A&&game.characterId&&!game.bossDungeons?.reveal){
   for(const rank of Object.keys(D.recipes)){
    const plan=D.formationPlan(game,rank);
    if(!plan||plan.remaining||!A.catalog.some(fruit=>fruit.rank===rank&&fruit.available!==false&&defs.some(def=>def.fruitId===fruit.id&&!def.unavailable)))continue;
    const removed=plan.consumed.filter(row=>row.used===D.quantity(row.item)).length;
    if(inventory.length-removed+1<=D.CAPACITY)ready.inventory++;
   }
  }
  if(F)for(const type of ['formEpicWeapon','formLegendaryWeapon']){
   const recipe=F.weaponRecipe(type);
   if(F.weaponFragmentCount(game,recipe)<recipe.quantity||!F.weaponPool(defs,recipe).length)continue;
   let remaining=recipe.quantity,removed=0;
   for(const item of F.weaponFragments(game,recipe)){
    const quantity=Number.isSafeInteger(item.quantity)&&item.quantity>=0?item.quantity:0,used=Math.min(quantity,remaining);
    if(used===quantity)removed++;remaining-=used;if(!remaining)break;
   }
   if(inventory.length-removed+1<=F.CAPACITY)ready.inventory++;
  }
  if(access.swords!==false&&S)for(const sword of S.catalog){
   const complete=inventory.find(item=>!item.locked&&defs[item.def]?.kind==='sword-collection'&&defs[item.def]?.swordId===sword.id);
   const plan=complete?S.activateComplete(game.swords||{},sword.id):access.online?S.activate(game.swords||{},sword.id):null;
   if(!plan)continue;
   // The server mails any excess. The offline complete-sword action needs bag space.
   const excess=plan.excess[sword.id]||0;
   if(access.online||(!excess||defs.some(def=>def.kind==='sword-fragment'&&def.swordId===sword.id))&&inventory.length-1+Math.ceil(excess/99999)<=250)ready.swords++;
  }
  return Object.freeze(ready);
 }
 function createProgression(){
  let previousKey,previousDefs,result;
  const itemKey=item=>item&&[item.id,item.def,item.fruitId,item.materialId,item.quantity,item.qty,item.locked,item.binding,item.boundToCharacter,item.reserved,item.listed,item.marketListingId,item.auctionId,item.tradeReserved];
  return {update(game,defs,access={}){
   const key=JSON.stringify([access,game.characterId,game.level,game.onlineFruits,game.akumaCompendium,game.akumaCompendiumTiers,game.akumaCompendiumTiersAvailable,String(game.fruitAwakeningBerry??game.gold??0),game.fruitAwakening,game.reservedItemIds,game.has_haki_unlocked,game.haki?.mastery,game.swords,!!game.bossDungeons?.reveal,(game.inventory||[]).map(itemKey),itemKey(game.equipment?.akuma_no_mi)]);
   if(key!==previousKey||defs!==previousDefs){previousKey=key;previousDefs=defs;result=progression(game,defs,access);}
   return result;
  }};
 }
 function create(){
  let state=derive();const observers=new Set();
  return {get state(){return state;},focus(){return order.find(key=>state[key]>0)||null;},
   update(input){const next=derive(input);if(Object.keys(next).some(key=>next[key]!==state[key])){state=next;for(const listener of observers)listener(state);}return state;},
   subscribe(listener){observers.add(listener);listener(state);return ()=>observers.delete(listener);}
  };
 }
 const api={create,derive,label,progression,createProgression};root.MareNotifications=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
