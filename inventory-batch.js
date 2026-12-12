'use strict';
((root)=>{
 const protectedKinds=new Set(['visual-completo','pearl-box','epic-equipment-box','haki-fragment','akuma-fragment','weapon-fragment','sword-collection','xp-boost','drop-boost','change-class','change-faction','commander-coin','reset-talents','reset-attributes','forge-booster','forge-transfer','berry-box','equipment-box','poneglyph','guardian-material','awakening-essence','pet-fragment']);
 const quantity=item=>item?.quantity??item?.qty??1;
 const consumableKinds=new Set(['pearl','pearl-box','xp-boost','drop-boost','change-class','change-faction','haki-book','haki-fragment','weapon-fragment','sword-fragment','commander-coin','reset-talents','reset-attributes','forge-booster','forge-transfer','berry-box','equipment-box','poneglyph','guardian-material','akuma-fragment','awakening-essence','pet-fragment']);
 const stackLimit=99999;
 const maxSaleItems=50;
 const isAkumaFragment=def=>def?.kind==='akuma-fragment';
 const quantityField=def=>isAkumaFragment(def)||def?.kind==='weapon-fragment';
 const stackLimitFor=def=>quantityField(def)?9999:Number.isSafeInteger(def?.stackLimit)&&def.stackLimit>0?Math.min(def.stackLimit,stackLimit):stackLimit;
 const isStackable=def=>consumableKinds.has(def?.kind);
 function withQuantity(item,count,fragment){
  const {quantity:legacyQuantity,qty:oldQuantity,...traits}=item;
  return {...traits,...(fragment?{quantity:count}:{qty:count})};
 }
 function mergeStack(keep,other,count,def){
  const origin=keep.origin===other.origin?keep.origin:'Origens variadas';
  const sources=[...new Set([...(Array.isArray(keep.sources)?keep.sources:[]),...(Array.isArray(other.sources)?other.sources:[])])].slice(-9);
  // Item metadata keeps a bounded source history; authoritative reward receipts remain in the ledger.
  return {...withQuantity(keep,count,quantityField(def)),...(origin?{origin}:{}),...(sources.length?{sources}:{})};
 }
 const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])])):value;
 function stackKey(item,defs){
  const def=defs[item?.def],count=quantity(item);
  if(!item||!isStackable(def)||!Number.isSafeInteger(count)||count<1||count>stackLimitFor(def))return null;
  if(quantityField(def)){
   if(item.qty!==undefined||!Number.isSafeInteger(item.quantity)||item.materialId!==def.materialId||isAkumaFragment(def)&&item.rank!==def.rank)return null;
  }else if(item.quantity!==undefined){
   // Reset tokens used quantity in older saves. Accept that representation only on its own.
   if(!['reset-talents','reset-attributes'].includes(def.kind)||item.qty!==undefined||!Number.isSafeInteger(item.quantity))return null;
  }else if(item.qty!==undefined&&!Number.isSafeInteger(item.qty))return null;
  if(def.kind==='pearl'&&item.pearlId!==undefined&&item.pearlId!==def.pearlId)return null;
  // Acquisition history and format versions do not change what a consumable does.
  // Unknown fields remain characteristics; only known provenance is excluded.
  const {id,origin,obtainedAt,qty,quantity:legacyQuantity,rarity,sources,receiptId,forgeVersion,...traits}=item;
  if(traits.generation&&typeof traits.generation==='object'){
   const {source,...generation}=traits.generation;traits.generation=generation;
  }
  return JSON.stringify(canonical({...traits,locked:item.locked??false,rarity:rarity??def.rarity,...(def.kind==='pearl'?{pearlId:item.pearlId??def.pearlId}:{})}));
 }
 function canArrange(item,defs,reserved=new Set()){
  if(item?.origin==='Pacote de Apoiador'&&!item.binding)return false;
  if(item?.boundToCharacter&&item.binding!=='character')return false;
  if(item?.binding==='account'&&!item.boundToAccount&&defs[item.def]?.id!=='kairoseki-drop-boost')return false;
  return !!item&&!item.locked&&!item.reserved&&!reserved.has(item.id)&&stackKey(item,defs)!==null;
 }
 function restack(inventory,defs,id,count,newId,reserved,capacity,targetId){
  const source=inventory.find(i=>i.id===id);
  if(!canArrange(source,defs,reserved)||!Number.isSafeInteger(count)||count<0||count>=quantity(source))return null;
  if(count){
   if(!Number.isSafeInteger(capacity)||inventory.length>=capacity||!newId?.startsWith('split:')||inventory.some(i=>i.id===newId))return null;
   const next=inventory.slice(),pos=next.indexOf(source);
   next.splice(pos,1,withQuantity(source,quantity(source)-count,quantityField(defs[source.def])),withQuantity({...source,id:newId},count,quantityField(defs[source.def])));
   return next;
  }
  const key=stackKey(source,defs);
  const target=inventory.find(i=>i.id!==id&&(!targetId||i.id===targetId)&&canArrange(i,defs,reserved)&&
   stackKey(i,defs)===key&&quantity(i)+quantity(source)<=stackLimitFor(defs[source.def]));
  if(!target)return null;
  const keep=target.id.startsWith('split:')?source:target;
  return inventory.filter(i=>i!==source&&i!==target||i===keep).map(i=>i===keep?mergeStack(keep,keep===source?target:source,quantity(source)+quantity(target),defs[source.def]):i);
 }
 function compact(inventory,defs,reserved=new Set()){
  const indices=new Map(),result=[];
  for(const item of inventory){
   const key=item.id?.startsWith('split:')||!canArrange(item,defs,reserved)?null:stackKey(item,defs);
   const index=key===null?undefined:indices.get(key);
   const previous=index===undefined?null:result[index];
   const def=defs[item.def],limit=stackLimitFor(def);
   if(previous&&(quantityField(def)||quantity(previous)+quantity(item)<=limit)){
    const moved=Math.min(quantity(item),limit-quantity(previous));
    if(moved>0){
     result[index]=mergeStack(previous,item,quantity(previous)+moved,def);
     const left=quantity(item)-moved;
     if(!left)continue;
     indices.set(key,result.length);result.push(withQuantity(item,left,quantityField(def)));continue;
    }
   }
   if(key!==null)indices.set(key,result.length);
   result.push(item);
  }
  return result;
 }
 function consume(inventory,id,count=1){
  const index=inventory.findIndex(item=>item.id===id);
  const item=inventory[index],available=quantity(item);
  if(!item||!Number.isSafeInteger(available)||available<1||item.qty!==undefined&&!Number.isSafeInteger(item.qty)||item.quantity!==undefined&&!Number.isSafeInteger(item.quantity)||item.qty!==undefined&&item.quantity!==undefined||!Number.isSafeInteger(count)||count<1||count>available)return null;
  const result=inventory.slice(),left=available-count;
  if(left)result[index]=withQuantity(item,left,item.quantity!==undefined);
  else result.splice(index,1);
  return result;
 }
 const price=item=>Math.round(14+item.level*7+item.plus*18);
 function reason(item,defs,equipment={}){if(!item)return 'Item não encontrado';if(Object.values(equipment).some(i=>i?.id===item.id))return 'Item equipado';if(item.locked)return 'Item bloqueado';if(item.reserved)return 'Item reservado';const def=defs[item.def];if(!def||def.id==='kairoseki-xp-boost'||protectedKinds.has(def.kind))return 'Este item não pode ser vendido ao NPC';return '';}
 function preview(state,ids,defs){
  if(ids.length>maxSaleItems){const error='Selecione no máximo '+maxSaleItems+' itens por venda.';return {rows:[],items:[],total:0,error,fingerprint:JSON.stringify([[],error])};}
  const rows=[],seen=new Set();let error='';for(const id of ids){if(seen.has(id)){error='Seleção repetida';break;}seen.add(id);const item=state.inventory.find(i=>i.id===id);const problem=reason(item,defs,state.equipment);if(problem){error=problem;break;}const count=quantity(item),unitPrice=price(item);if(!Number.isSafeInteger(count)||count<1||!Number.isSafeInteger(unitPrice)||unitPrice<0){error='Quantidade ou preço inválido';break;}rows.push({itemId:id,quantity:count,unitPrice,name:defs[item.def].name,total:count*unitPrice});}if(!ids.length)error='Selecione ao menos um item';const total=rows.reduce((n,r)=>n+r.total,0),items=rows.map(({itemId,quantity,unitPrice})=>({itemId,quantity,unitPrice}));return {rows,items,total,error,fingerprint:JSON.stringify([items,error])};
 }
 const api={stackKey,canArrange,restack,price,quantity,reason,preview,isStackable,compact,consume,stackLimit,stackLimitFor,maxSaleItems};root.MareInventoryBatch=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
