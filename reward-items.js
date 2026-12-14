'use strict';
/* Reward-box transactions shared by the offline game and authoritative inventory. */
((root)=>{
 const clone=value=>JSON.parse(JSON.stringify(value)),capacity=250;
 const batch=()=>root.MareInventoryBatch||(typeof require==='function'?require('./inventory-batch.js'):null);
 const forge=()=>root.MareForge||(typeof require==='function'?require('./forge-system.js'):null);
 const isBox=def=>['berry-box','equipment-box'].includes(def?.kind);
 function openBox(original,id,defs,random=Math.random,now=Date.now(),quantity=1){
  const fail=message=>({ok:false,message});
  if(!original||!Array.isArray(original.inventory)||original.inventory.length>capacity)return fail('Inventário inválido.');
  const all=[...original.inventory,...Object.values(original.equipment||{}).filter(Boolean)],ids=new Set(all.map(item=>item.id));
  if(ids.size!==all.length)return fail('Inventário inválido.');
  const box=original.inventory.find(item=>item.id===id),def=defs[box?.def];
  if(!box||!isBox(def))return fail('Caixa não encontrada.');
  if(box.locked||box.reserved||original.reservedItemIds?.includes(id))return fail('Desbloqueie a caixa antes de abrir.');
  if(box.boundToCharacter&&box.boundToCharacter!==original.characterId||box.binding==='character'&&!box.boundToCharacter)return fail('Esta caixa pertence a outro personagem.');
  const available=batch().quantity(box);
  if(!Number.isSafeInteger(available)||!Number.isSafeInteger(quantity)||quantity<1||quantity>available||quantity>capacity)return fail('Quantidade inválida.');
  const equipment=def.kind==='equipment-box';
  if(equipment&&(!Number.isInteger(original.level)||original.level<1||original.level>1000))return fail('Nível do personagem inválido.');
  if(equipment&&original.inventory.length+quantity-Number(available===quantity)>capacity)return fail('Libere espaço na mochila para receber os equipamentos.');
  const pool=equipment?defs.map((d,index)=>({d,index})).filter(({d})=>def.equipmentRarities.includes(d.rarity)&&!d.kind&&d.slot&&d.type!=='akuma_no_mi'&&!d.unavailable&&d.normalDrop!==false):[];
  if(equipment&&!pool.length)return fail('Equipamentos indisponíveis.');
  if(!equipment&&(!Number.isSafeInteger(def.berryMin)||!Number.isSafeInteger(def.berryMax)||def.berryMin<1||def.berryMax<def.berryMin))return fail('Caixa indisponível.');
  try{
   const roll=()=>{const value=random();if(!Number.isFinite(value)||value<0||value>=1)throw Error('Sorteio inválido');return value;};
   const items=[];let goldReward=0;
   for(let n=0;n<quantity;n++){
    if(equipment){
     const chosen=pool[Math.floor(roll()*pool.length)],itemId='reward-'+crypto.randomUUID();
     if(ids.has(itemId))return fail('Identidade de recompensa duplicada.');ids.add(itemId);
     const binding=box.boundToCharacter?{binding:'character',boundToCharacter:box.boundToCharacter}:{};
     items.push(forge().generateItem({id:itemId,def:chosen.index,rarity:chosen.d.rarity,level:original.level,plus:0,locked:false,obtainedAt:now,origin:'Login diário · '+def.name,...binding},defs,roll,{source:'daily-login-box'}));
    }else goldReward+=def.berryMin+Math.floor(roll()*(def.berryMax-def.berryMin+1));
   }
   const gold=original.gold??0;
   if(!Number.isSafeInteger(gold)||gold<0||!Number.isSafeInteger(gold+goldReward))return fail('Limite de Berry atingido.');
   const state=clone(original);state.inventory=batch().consume(state.inventory,id,quantity);
   if(!state.inventory)return fail('Quantidade indisponível.');
   state.inventory.push(...items);state.gold=gold+goldReward;
   if(state.stats&&goldReward)state.stats.goldEarned=(state.stats.goldEarned||0)+goldReward;
   return {ok:true,state,item:items[0],items,goldReward,quantity,name:def.name};
  }catch{return fail('Não foi possível abrir a caixa. Nenhum item foi consumido.');}
 }
 const api={isBox,openBox};root.MareRewardItems=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
