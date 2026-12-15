'use strict';
/* Local pure transitions. Commit the entire resulting save once, before UI effects. */
((root)=>{
 const VERSION=3,CAPACITY=250,MAX_STACK=9999,clone=x=>JSON.parse(JSON.stringify(x));
 const ranks=['E','D','C','B','A','S'];
 const recipes=Object.freeze(Object.fromEntries(ranks.map(rank=>[rank,Object.freeze({rank,quantity:rank==='E'?10:20,resultRank:rank,random:true})])));
 const epicBoxPotential=70;
 const epicBox=Object.freeze({id:'epic-equipment-box',name:'Caixa de Equipamento Épico Aleatório',kind:'epic-equipment-box',slot:'consumable',rarity:'epic',attack:0,defense:0,hp:0,symbol:'▣',icon_path:'assets/ui/boss-dungeons/reward-chest.png'});
 const additionalRewards=Object.freeze({arlong:{itemId:epicBox.id,quantity:1},smoker:{itemId:epicBox.id,quantity:1}});
 const rankC={materialId:'akuma_fragment_c',quantity:10,bound:true};
 const rankB={materialId:'akuma_fragment_b',quantity:10,bound:true};
 const epicBoxTradeable={itemId:epicBox.id,quantity:1};
 const legendaryFragments={materialId:'legendary_weapon_fragment',quantity:5};
 const configuredRewards=Object.freeze({
  wapol:[rankC],crocodile:[rankC], 'rob-lucci':[epicBoxTradeable], 'gecko-moria':[epicBoxTradeable,rankB],
  kuma:[legendaryFragments],kizaru:[legendaryFragments,rankB],hancock:[legendaryFragments],magellan:[legendaryFragments],
  ace:[{swordRank:'B',quantity:1}],aokiji:[{swordRank:'B',quantity:1}],akainu:[{swordRank:'A',quantity:1}]
 });
 const rarities={E:'rare',D:'epic',C:'epic',B:'legendary',A:'legendary',S:'supreme'};
 const fragments=Object.freeze(ranks.map(rank=>Object.freeze({id:'akuma_fragment_'+rank.toLowerCase(),materialId:'akuma_fragment_'+rank.toLowerCase(),rank,name:'Fragmento de Akuma no Mi · Rank '+rank,kind:'akuma-fragment',slot:'material',rarity:rarities[rank],fixedRarity:true,attack:0,defense:0,hp:0,symbol:'?',icon_path:'assets/quest-dungeons/akuma-fragment.png',description:recipes[rank].quantity+' fragmentos deste rank formam uma Akuma no Mi aleatória Rank '+rank+'. A fruta herda o vínculo se algum fragmento consumido for vinculado.'})));
 const cp9=root.MareCp9Monsters||(typeof module!=='undefined'?require('./cp9-monsters.js'):null);
 const thriller=root.MareThrillerMonsters||(typeof module!=='undefined'?require('./thriller-monsters.js'):null);
 const sabaody=root.MareSabaodyMonsters||(typeof module!=='undefined'?require('./sabaody-monsters.js'):null);
 const prepared=root.MarePreparedDungeonBosses||(typeof module!=='undefined'?require('./prepared-dungeon-bosses.js'):null);
 const eniesDungeons=[['rob-lucci',cp9.catalog['rob-lucci'],'Agente da CP9'],['gecko-moria',thriller.catalog['gecko-moria'],'Capitão de Thriller Bark']].map(([id,entry,location])=>({
  id,name:entry.name,level:entry.level,location,monster:'dungeon-'+id,
  portrait:'assets/ui/boss-dungeons/portraits/'+id+'.png',worldOnly:true,rewardConfigured:false,normalCombat:entry.normalCombat
 }));
 const lateDungeons=[
  ['kuma',sabaody.catalog.kuma,'Tirano de Sabaody'],
  ['kizaru',sabaody.catalog.kizaru,'Almirante da Marinha'],
  ['hancock',prepared.catalog.hancock,'Imperatriz Pirata'],
  ['magellan',prepared.catalog.magellan,'Diretor de Impel Down'],
  ['ace',prepared.catalog.ace,'Comandante dos Piratas do Barba Branca'],
  ['aokiji',prepared.catalog.aokiji,'Almirante da Marinha'],
  ['akainu',prepared.catalog.akainu,'Almirante da Marinha']
 ].map(([id,entry,location])=>({
  id,name:entry.name,level:entry.level,location,monster:'dungeon-'+id,
  portrait:'assets/ui/boss-dungeons/portraits/'+id+'.png',worldOnly:true,rewardConfigured:false,normalCombat:entry.normalCombat
 }));
 // Berry is snapshotted from lifetime earned currency when an attempt starts.
 const catalog=Object.freeze([{"id":"alvida","name":"Alvida","level":10,"location":"Capitã Pirata","monster":"dungeon-alvida","portrait":"assets/ui/boss-dungeons/alvida-hd.png","rewardConfigured":true,"normalCombat":{"level":10,"maxHP":392,"attack":28,"defense":14,"speed":50,"reach":51,"attackSec":2.1,"aggro":300,"xp":74,"gold":[24,38]}},{"id":"morgan","name":"Morgan","level":20,"location":"Quartel da Marinha","monster":"dungeon-morgan","portrait":"assets/ui/boss-dungeons/morgan-hd.png","rewardConfigured":true,"normalCombat":{"level":20,"maxHP":867,"attack":50,"defense":25,"speed":50,"reach":51,"attackSec":2.1,"aggro":300,"xp":134,"gold":[44,68]}},{"id":"buggy","name":"Buggy","level":30,"location":"Capitão do Bando Buggy","monster":"dungeon-buggy","portrait":"assets/ui/boss-dungeons/portraits/buggy.jpg","rewardConfigured":false,"normalCombat":{"level":30,"maxHP":1496,"attack":72,"defense":37,"speed":50,"reach":51,"attackSec":2.1,"aggro":300,"xp":194,"gold":[64,98]}},{"id":"kuro","name":"Kuro","level":40,"location":"Capitão dos Gatos Negros","monster":"dungeon-kuro","portrait":"assets/ui/boss-dungeons/portraits/kuro.png","rewardConfigured":false,"normalCombat":{"level":40,"maxHP":2280,"attack":94,"defense":48,"speed":50,"reach":51,"attackSec":2.1,"aggro":300,"xp":254,"gold":[84,128]}},{"id":"krieg","name":"Don Krieg","level":50,"location":"Almirante da Frota Krieg","monster":"dungeon-krieg","portrait":"assets/ui/boss-dungeons/portraits/krieg.png","rewardConfigured":false,"normalCombat":{"level":50,"maxHP":3218,"attack":116,"defense":59,"speed":50,"reach":51,"attackSec":2.1,"aggro":300,"xp":314,"gold":[104,158]}},{"id":"arlong","name":"Arlong","level":60,"location":"Capitão dos Homens-Peixe","monster":"dungeon-arlong","portrait":"assets/ui/boss-dungeons/portraits/arlong.png","rewardConfigured":false,"normalCombat":{"level":60,"maxHP":4309,"attack":138,"defense":71,"speed":50,"reach":51,"attackSec":2.1,"aggro":300,"xp":374,"gold":[124,188]}},{"id":"smoker","name":"Smoker","level":70,"location":"Oficial da Marinha","monster":"dungeon-smoker","portrait":"assets/ui/boss-dungeons/portraits/smoker.png","rewardConfigured":false,"family":"logia","naturalProtection":null,"normalCombat":{"level":70,"maxHP":5555,"attack":160,"defense":83,"speed":50,"reach":51,"attackSec":2.1,"aggro":300,"xp":434,"gold":[144,218]}},{"id":"wapol","name":"Wapol","level":80,"location":"Rei de Drum","monster":"dungeon-wapol","portrait":"assets/ui/boss-dungeons/portraits/wapol.png","rewardConfigured":false,"normalCombat":{"level":80,"maxHP":6954,"attack":182,"defense":94,"speed":50,"reach":51,"attackSec":2.1,"aggro":300,"xp":494,"gold":[164,248]}},{"id":"crocodile","name":"Crocodile","level":90,"location":"Líder da Baroque Works","monster":"dungeon-crocodile","portrait":"assets/ui/boss-dungeons/portraits/crocodile.png","rewardConfigured":false,"family":"logia","naturalProtection":null,"normalCombat":{"level":90,"maxHP":8508,"attack":204,"defense":105,"speed":50,"reach":51,"attackSec":2.1,"aggro":300,"xp":554,"gold":[184,278]}},...eniesDungeons,...lateDungeons].map(d=>Object.freeze({...d,rewardConfigured:d.rewardConfigured||['buggy','kuro','krieg'].includes(d.id)||Object.hasOwn(additionalRewards,d.id)||Object.hasOwn(configuredRewards,d.id)})));
 const weaponChestRewards=Object.freeze({buggy:10,kuro:10});
 const byId=Object.fromEntries(catalog.map(d=>[d.id,d])),quantity=i=>Number.isSafeInteger(i?.quantity)&&i.quantity>0?i.quantity:1;
 const owner=(item,save)=>!item?.boundToCharacter||item.boundToCharacter===save.characterId;
 const bound=item=>typeof item?.boundToCharacter==='string'&&!!item.boundToCharacter;
 function migrate(original,newId){
  const s=clone(original);
  s.characterId ||=newId||root.crypto?.randomUUID?.();
  if(!s.characterId)throw Error('Identidade persistente necessária');
  const old=s.bossDungeons||{};
  s.bossDungeons={version:VERSION,seq:Number.isSafeInteger(old.seq)?old.seq:0,records:{...(old.records||{})},reveal:old.reveal||null};
  for(const id of Object.keys(weaponChestRewards).concat('krieg')){
   const r=s.bossDungeons.records[id];
   if(r?.phase==='pending'&&!r.reward)r.reward=reward(s,id);
  }
  for(const id of ['wapol','crocodile']){
   const r=s.bossDungeons.records[id];
   if(r?.phase==='pending'&&r.ownerId===s.characterId&&r.reward?.materialId==='akuma_fragment_b'&&r.reward.boundToCharacter===s.characterId){
    r.reward=reward(s,id);
   }
  }
  return s;
 }
 function status(save,id){const d=byId[id];if(!d)return 'unavailable';const r=save.bossDungeons?.records[id];if(r?.phase==='claimed')return 'claimed';if(r?.phase==='pending')return 'pending';if(save.level<d.level)return 'locked';return r?.phase==='running'?'running':'available';}
 const fail=message=>({ok:false,message});
 function begin(original,id,runId,now=Date.now()){
  const d=byId[id];if(!d||!original.characterId||!runId)return fail('Masmorra inválida.');const state=status(original,id);if(state==='locked'||state==='claimed')return fail(state==='locked'?'Requer nível '+d.level+'.':'Esta masmorra já foi concluída.');
  const s=migrate(original);if(state==='pending')return {ok:true,state:s,record:s.bossDungeons.records[id],resume:true};
  const record={phase:'running',runId,encounterId:runId+':enemy',ownerId:s.characterId,startedAt:now,berryReward:Math.floor(Math.max(0,Number(s.stats?.goldEarned)||0)/100)};s.bossDungeons.records[id]=record;s.bossDungeons.seq++;return {ok:true,state:s,record};
 }
 function reward(save,id,xpNeeded,random){
  if(Object.hasOwn(configuredRewards,id)){
   const items=configuredRewards[id].map(({bound:soulbound,swordRank,...entry})=>{
    if(swordRank){
     if(!random)return {...entry,swordRank};
     const swords=root.MareSwordCompendium||(typeof require==='function'?require('./sword-compendium.js'):null);
     const item=swords?.rollComplete(swordRank,random);
     if(!item)throw Error('Espada do Compêndio indisponível');
     return {...entry,itemId:item.id};
    }
    if(entry.itemId===epicBox.id)return {...entry,equipmentLevel:save.level};
    return soulbound?{...entry,boundToCharacter:save.characterId}:entry;
   });
   return {xp:0,berry:0,items};
  }
  const extra=additionalRewards[id];if(extra)return {xp:0,berry:0,...extra,boundToCharacter:save.characterId,...(extra.itemId?{equipmentLevel:save.level}:{})};if(id==='krieg')return {xp:0,berry:0,itemId:'will-book',quantity:1,boundToCharacter:save.characterId};if(weaponChestRewards[id])return {xp:0,berry:0,materialId:'epic_weapon_fragment',quantity:weaponChestRewards[id],boundToCharacter:save.characterId};const d=byId[id];return d?.rewardConfigured?{xp:Math.round(xpNeeded(d.level)*(save.level<=d.level?.2:.1)),berry:Number.isSafeInteger(save.bossDungeons?.records[id]?.berryReward)?save.bossDungeons.records[id].berryReward:Math.floor(Math.max(0,Number(save.stats?.goldEarned)||0)/100),materialId:fragments[0].materialId,quantity:5,boundToCharacter:save.characterId}:null;}
 function defeat(original,id,identity,xpNeeded,now=Date.now(),random=Math.random){
  const r=original.bossDungeons?.records[id];if(!r||r.phase!=='running'||r.ownerId!==original.characterId||r.runId!==identity?.runId||r.encounterId!==identity?.encounterId)return fail('O adversário não pertence a esta instância.');
  const s=migrate(original),next=s.bossDungeons.records[id];next.phase='pending';next.reward=reward(s,id,xpNeeded,random);next.defeatedAt=now;s.bossDungeons.seq++;return {ok:true,state:s,record:next};
 }
 const combatTuning=Object.freeze({
  alvida:{hp:.488,attack:.78,defense:.80,interval:1.12},
  morgan:{hp:.296,attack:.82,defense:.75,interval:1.10},
  buggy:{hp:.36,attack:.90,defense:.90,interval:1.05},
  kuro:{hp:.2983,attack:1,defense:.65,interval:1}
 });
 function combatProfile(id){
  const d=byId[id];if(!d)throw Error('Chefe desconhecido');
  const base=d.normalCombat;
  const characters=root.MareCharacters||(typeof module!=='undefined'?require('./character-system.js'):null);
  const profile=characters.monsterProfile(base,{bossMultiplier:characters.monsterBalance.dungeonAttributes});
  const tuning=combatTuning[id];
  if(tuning)Object.assign(profile,{maxHP:Math.ceil(profile.maxHP*tuning.hp),attack:Math.ceil(profile.attack*tuning.attack),
    defense:Math.ceil(profile.defense*tuning.defense),magicDefense:Math.ceil(profile.magicDefense*tuning.defense),
    attackSec:profile.attackSec});
  return {...profile,xp:0,gold:[0,0]};
 }
 function materialDef(defs,id){return defs.findIndex(d=>['akuma-fragment','weapon-fragment'].includes(d.kind)&&d.materialId===id);}
 function rewardDef(defs,reward){return reward.itemId?defs.findIndex(d=>d.id===reward.itemId):materialDef(defs,reward.materialId);}
 function pendingReward(save,id,random){
  return save.bossDungeons?.records[id]?.reward??
   (Object.hasOwn(configuredRewards,id)?reward(save,id,undefined,random):null);
 }
 function rewardEntries(reward){return reward?.items??(reward?[reward]:[]);}
 function rewardItems(defs,reward,dungeonId,receipt,now){
  const entries=rewardEntries(reward);
  return entries.map((entry,index)=>rewardItem(defs,entry,dungeonId,entries.length===1?receipt:receipt+':'+index,now));
 }
 function rewardItem(defs,reward,dungeonId,receipt,now){
  const def=rewardDef(defs,reward);if(def<0)return null;const model=defs[def];
  return {id:receipt,def,...(reward.materialId?{materialId:reward.materialId,quantity:reward.quantity}:{}),...(model.rank?{rank:model.rank}:{}),rarity:model.rarity,level:reward.equipmentLevel??1,plus:0,locked:false,...(bound(reward)?{binding:'character',boundToCharacter:reward.boundToCharacter}:{}),origin:'Masmorra de Chefes · '+byId[dungeonId].name,sources:[receipt],obtainedAt:now};
 }
 function openEpicBox(original,id,defs,random=Math.random,now=Date.now()){
  const box=original.inventory.find(i=>i.id===id);if(!box||box.locked||defs[box.def]?.id!==epicBox.id||!owner(box,original)||!Number.isInteger(box.level)||box.level<1)return fail('Caixa indisponível.');
  const forge=root.MareForge||(typeof require==='function'?require('./forge-system.js'):null);
  const pool=defs.map((d,i)=>({d,i})).filter(({d})=>d.rarity==='epic'&&d.slot&&!d.kind&&d.type!=='akuma_no_mi'&&!d.unavailable&&d.normalDrop!==false);
  const roll=random();if(!Number.isFinite(roll)||roll<0||roll>=1||!pool.length)return fail('Equipamento indisponível.');
  const item=forge.generateItem({...box,id:'epic-from:'+box.id,def:pool[Math.floor(roll*pool.length)].i,obtainedAt:now},defs,random,{potential:epicBoxPotential,source:'boss-dungeon-epic-box'});
  if(original.inventory.some(i=>i.id===item.id))return fail('Equipamento já recebido.');
  return {ok:true,item,state:{...original,inventory:original.inventory.map(i=>i.id===id?item:i)}};
 }
 function claim(original,id,{runId,position,chest,defs,applyXP,commit,now=Date.now(),random=Math.random}={}){
  original=migrate(original);const r=original.bossDungeons?.records[id];if(!r||r.phase!=='pending'||r.runId!==runId||r.ownerId!==original.characterId)return fail('Recompensa indisponível ou já recebida.');
  if(!position||!chest||Math.hypot(position.x-chest.x,position.y-chest.y)>chest.radius)return fail('Aproxime-se do baú no mapa.');
  const rewardData=pendingReward(original,id,random);
  if(!rewardData)return fail('Vitória preservada. As recompensas desta masmorra ainda estão em definição.');
  const s=migrate(original),receipt='dungeon:'+s.characterId+':'+id;
  const items=rewardItems(defs,rewardData,id,receipt,now);
  if(!items.length||items.some(i=>!i))return fail('Item indisponível no catálogo.');
  for(const item of items){
   const stack=item.materialId&&s.inventory.find(i=>i.materialId===item.materialId&&i.boundToCharacter===item.boundToCharacter&&!i.locked&&quantity(i)+quantity(item)<=MAX_STACK);
   if(stack){
    stack.quantity=quantity(stack)+quantity(item);stack.sources=[...new Set([...(stack.sources||[]),item.id])];
   }else{
    if(s.inventory.length>=CAPACITY)return fail('Recompensa pendente: libere espaço na mochila.');
    s.inventory.push(item);
   }
  }
  s.gold+=rewardData.berry;s.stats||={};s.stats.goldEarned=(s.stats.goldEarned||0)+rewardData.berry;applyXP(s,rewardData.xp);
  Object.assign(s.bossDungeons.records[id],{phase:'claimed',reward:rewardData,claimedAt:now,receipt});s.bossDungeons.seq++;
  try{if(commit(s)!==true)return fail('Não foi possível salvar. A recompensa continua pendente.');}catch{return fail('Não foi possível salvar. A recompensa continua pendente.');}
  return {ok:true,state:s,reward:rewardData,returnToPort:true};
 }
 function addTradeableFragment(inventory,defs,rank,origin,makeId,now=Date.now(),reserved=new Set()){
  const model=fragments.find(f=>f.rank===rank),def=model?defs.findIndex(d=>d.materialId===model.materialId):-1;
  if(def<0)throw Error('Fragmento ausente do catálogo');
  const stack=inventory.find(i=>i.def===def&&i.materialId===model.materialId&&i.rank===rank&&!i.binding&&!bound(i)&&!i.locked&&!i.reserved&&!reserved.has(i.id)&&!i.id?.startsWith('split:')&&quantity(i)<MAX_STACK);
  if(stack){stack.quantity=quantity(stack)+1;if(stack.origin!==origin)stack.origin='Origens variadas';return stack;}
  if(inventory.length>=CAPACITY)return null;
  const item={id:makeId(),def,materialId:model.materialId,rank:model.rank,rarity:model.rarity,quantity:1,level:1,plus:0,locked:false,origin,obtainedAt:now};
  inventory.unshift(item);return item;
 }
 function ownedFragments(save,rank='E'){return save.inventory.filter(i=>i.materialId==='akuma_fragment_'+rank.toLowerCase()&&owner(i,save)&&!i.locked);}
 const count=(s,rank='E')=>ownedFragments(s,rank).reduce((n,i)=>n+quantity(i),0);
 function formationPlan(save,rank='E',reserved=new Set()){
  if(!Object.hasOwn(recipes,rank))return null;
  const recipe=recipes[rank];
  let remaining=recipe.quantity;
  const consumed=[];
  for(const item of ownedFragments(save,rank).filter(item=>!item.reserved&&!reserved.has(item.id)).sort((a,b)=>Number(bound(a))-Number(bound(b)))){
   if(!remaining)break;
   const used=Math.min(remaining,quantity(item));consumed.push({item,used});remaining-=used;
  }
  return {recipe,consumed,remaining,bound:consumed.some(row=>bound(row.item))};
 }
 function craft(original,{expectedSeq,defs,catalog:fruits,rank='E',random=Math.random,commit,now=Date.now(),chosenId=null,reserved=new Set()}={}){
  reserved=new Set([...reserved,...(Array.isArray(original.reservedItemIds)?original.reservedItemIds:[])]);
  if(!original.characterId||expectedSeq!==original.bossDungeons?.seq)return fail('A seleção mudou. Atualize o inventário.');if(original.bossDungeons.reveal)return fail('Confira primeiro a fruta formada.');const plan=formationPlan(original,rank,reserved);if(!plan||plan.remaining)return fail('Fragmentos desbloqueados insuficientes.');
  const eligible=fruits.filter(f=>f.rank===rank&&f.available!==false&&defs.some(d=>d.fruitId===f.id&&!d.unavailable));if(!eligible.length)return {...fail('Não há Akuma no Mi elegível para o Rank '+rank+'.'),code:'dungeon_craft_rank_unavailable'};
  const s=migrate(original),uses=new Map(plan.consumed.map(row=>[row.item.id,row.used]));
  for(const i of s.inventory)if(uses.has(i.id))i.quantity=quantity(i)-uses.get(i.id);
  s.inventory=s.inventory.filter(i=>i.quantity!==0);const id='formed-akuma:'+s.characterId+':'+expectedSeq;
  const batch=root.MareInventoryBatch||(typeof require==='function'?require('./inventory-batch.js'):null);
  const formed=fruit=>({id,def:defs.findIndex(d=>d.fruitId===fruit.id&&!d.unavailable),type:'akuma_no_mi',fruitId:fruit.id,rank,rarity:rarities[rank],level:1,plus:0,locked:false,...(plan.bound?{binding:'character',boundToCharacter:s.characterId}:{}),origin:'Formação Rank '+rank,obtainedAt:now});
  const packed=fruit=>batch?batch.compact([...s.inventory,formed(fruit)],defs,reserved):[...s.inventory,formed(fruit)];
  // Check every possible result before drawing so a full bag cannot filter the random reward.
  if(eligible.some(fruit=>packed(fruit).length>CAPACITY))return fail('Libere espaço para a fruta antes de formar.');
  let chosen;try{if(chosenId)chosen=eligible.find(f=>f.id===chosenId);else{const roll=random();if(!Number.isFinite(roll)||roll<0||roll>=1)throw Error();chosen=eligible[Math.floor(roll*eligible.length)];}if(!chosen)return fail('Fruta elegível inválida.');}catch{return fail('Não foi possível sortear. Nada foi consumido.');}
  const item=formed(chosen);s.inventory=packed(chosen);s.bossDungeons.seq++;s.bossDungeons.reveal={itemId:id,fruitId:chosen.id,rank,...(plan.bound?{boundToCharacter:s.characterId}:{}),createdAt:now};
  try{if(commit(s)!==true)return {...fail('Não foi possível salvar. Nada foi consumido.'),chosenId:chosen.id};}catch{return {...fail('Não foi possível salvar. Nada foi consumido.'),chosenId:chosen.id};}
  const key=batch?.stackKey(item,defs),inventoryItemId=s.inventory.find(entry=>entry.id===id)?.id||s.inventory.findLast(entry=>!reserved.has(entry.id)&&!entry.id?.startsWith('split:')&&key!==null&&batch?.stackKey(entry,defs)===key)?.id||id;
  return {ok:true,state:s,item,inventoryItemId,fruit:chosen};
 }
 function acknowledge(original,itemId,commit){if(original.bossDungeons?.reveal?.itemId!==itemId)return fail('Revelação já encerrada.');const s=migrate(original);s.bossDungeons.reveal=null;try{if(commit(s)!==true)return fail('Não foi possível salvar.');}catch{return fail('Não foi possível salvar.');}return {ok:true,state:s};}
 root.MareBossDungeons={weaponChestRewards,epicBox,epicBoxPotential,pendingReward,rewardEntries,rewardItems,rewardItem,openEpicBox,addTradeableFragment,VERSION,CAPACITY,MAX_STACK,catalog,byId,fragments,recipes,rarities,quantity,bound,owner,migrate,status,begin,combatProfile,reward,defeat,claim,count,formationPlan,craft,acknowledge};if(typeof module!=='undefined')module.exports=root.MareBossDungeons;
})(globalThis);
