'use strict';
((root)=>{
 const protectedKinds=new Set(['visual-completo','pearl-box','epic-equipment-box','haki-fragment','akuma-fragment','weapon-fragment','sword-collection','xp-boost','drop-boost','change-class','change-faction','commander-coin','reset-talents','reset-attributes','forge-booster','forge-transfer','berry-box','equipment-box','poneglyph','guardian-material','pet-fragment']);
 const quantity=item=>item?.quantity??item?.qty??1;
 const consumableKinds=new Set(['pearl-box','xp-boost','drop-boost','change-class','change-faction','haki-book','commander-coin','reset-talents','reset-attributes','forge-booster','forge-transfer','berry-box','equipment-box','poneglyph','guardian-material','pet-fragment']);
 const stackLimit=99999;
 const maxSaleItems=50;
 const stackLimitFor=def=>Number.isSafeInteger(def?.stackLimit)&&def.stackLimit>0?Math.min(def.stackLimit,stackLimit):stackLimit;
 const isStackable=def=>consumableKinds.has(def?.kind);
 function stackKey(item,defs){
  const def=defs[item.def];
  if(!isStackable(def))return null;
  const {id,origin,obtainedAt,qty,quantity,rarity,...traits}=item;
  return JSON.stringify({...Object.fromEntries(Object.entries(traits).sort(([a],[b])=>a.localeCompare(b))),rarity:rarity??def.rarity});
 }
 function canArrange(item,defs,reserved=new Set()){
  return !!item&&isStackable(defs[item.def])&&!item.locked&&!item.reserved&&!reserved.has(item.id)&&
   !item.binding&&!item.boundToCharacter&&!item.receiptId&&!item.boundToAccount&&item.origin!=='Pacote de Apoiador'&&
   item.quantity===undefined&&Number.isSafeInteger(quantity(item))&&quantity(item)>0&&quantity(item)<=stackLimitFor(defs[item.def]);
 }
 function restack(inventory,defs,id,count,newId,reserved,capacity,targetId){
  const source=inventory.find(i=>i.id===id);
  if(!canArrange(source,defs,reserved)||!Number.isSafeInteger(count)||count<0||count>=quantity(source))return null;
  if(count){
   if(!Number.isSafeInteger(capacity)||inventory.length>=capacity||!newId?.startsWith('split:')||inventory.some(i=>i.id===newId))return null;
   const next=inventory.slice(),pos=next.indexOf(source);
   next.splice(pos,1,{...source,qty:quantity(source)-count},{...source,id:newId,qty:count});
   return next;
  }
  const key=stackKey(source,defs);
  const target=inventory.find(i=>i.id!==id&&(!targetId||i.id===targetId)&&canArrange(i,defs,reserved)&&
   i.origin===source.origin&&stackKey(i,defs)===key&&quantity(i)+quantity(source)<=stackLimitFor(defs[source.def]));
  if(!target)return null;
  const keep=target.id.startsWith('split:')?source:target;
  return inventory.filter(i=>i!==source&&i!==target||i===keep).map(i=>i===keep?{...keep,qty:quantity(source)+quantity(target)}:i);
 }
 function compact(inventory,defs,reserved=new Set()){
  const indices=new Map(),result=[];
  for(const item of inventory){
   const key=reserved.has(item.id)||item.id?.startsWith('split:')?null:stackKey(item,defs);
   const index=key===null?undefined:indices.get(key);
   const previous=index===undefined?null:result[index];
   if(previous&&quantity(previous)+quantity(item)<=stackLimitFor(defs[item.def])){
    const origin=previous.origin===item.origin?previous.origin:defs[item.def].kind==='pearl-box'?'Impel Down':'Origens variadas';
    const {quantity:legacyQuantity,...canonical}=previous;
    result[index]={...canonical,qty:quantity(previous)+quantity(item),...(origin?{origin}:{})};
   }else{
    if(key!==null)indices.set(key,result.length);
    result.push(item);
   }
  }
  return result;
 }
 function consume(inventory,id,count=1){
  const index=inventory.findIndex(item=>item.id===id);
  const item=inventory[index],available=quantity(item);
  if(!item||!Number.isSafeInteger(count)||count<1||count>available)return null;
  const result=inventory.slice(),left=available-count;
  if(left){const {quantity:legacyQuantity,...canonical}=item;result[index]={...canonical,qty:left};}
  else result.splice(index,1);
  return result;
 }
 const price=item=>Math.round(14+item.level*7+item.plus*18);
 function reason(item,defs,equipment={}){if(!item)return 'Item não encontrado';if(Object.values(equipment).some(i=>i?.id===item.id))return 'Item equipado';if(item.locked)return 'Item bloqueado';if(item.reserved)return 'Item reservado';const def=defs[item.def];if(!def||def.id==='kairoseki-xp-boost'||protectedKinds.has(def.kind))return 'Este item não pode ser vendido ao NPC';return '';}
 function preview(state,ids,defs){
  if(ids.length>maxSaleItems){const error='Selecione no máximo '+maxSaleItems+' itens por venda.';return {rows:[],items:[],total:0,error,fingerprint:JSON.stringify([[],error])};}
  const rows=[],seen=new Set();let error='';for(const id of ids){if(seen.has(id)){error='Seleção repetida';break;}seen.add(id);const item=state.inventory.find(i=>i.id===id);const problem=reason(item,defs,state.equipment);if(problem){error=problem;break;}const count=quantity(item),unitPrice=price(item);if(!Number.isSafeInteger(count)||count<1||!Number.isSafeInteger(unitPrice)||unitPrice<0){error='Quantidade ou preço inválido';break;}rows.push({itemId:id,quantity:count,unitPrice,name:defs[item.def].name,total:count*unitPrice});}if(!ids.length)error='Selecione ao menos um item';const total=rows.reduce((n,r)=>n+r.total,0),items=rows.map(({itemId,quantity,unitPrice})=>({itemId,quantity,unitPrice}));return {rows,items,total,error,fingerprint:JSON.stringify([items,error])};
 }
 const api={canArrange,restack,price,quantity,reason,preview,isStackable,compact,consume,stackLimit,stackLimitFor,maxSaleItems};root.MareInventoryBatch=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
