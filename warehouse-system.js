'use strict';
/* A personal warehouse moves complete item instances; it never grants or equips items. */
((root)=>{
  const capacity=300,inventoryCapacity=250;
  const messages={
    invalid_command:'Selecione os itens que deseja guardar ou retirar.',
    item_not_found:'Este item não está mais disponível neste espaço.',
    item_equipped:'Retire o equipamento antes de guardá-lo.',
    item_bound:'Este item pertence a outro personagem.',
    trade_item_reserved:'Conclua ou cancele a troca antes de mover este item.',
    warehouse_duplicate_item:'Não foi possível validar este item. Atualize o jogo e tente novamente.',
    warehouse_full:'O armazém está cheio. Retire um item para liberar espaço.',
    inventory_full:'O inventário está cheio. Guarde um item para liberar espaço.',
    warehouse_save_failed:'Não foi possível salvar. Os itens continuam no espaço de origem.',
  };
  const fail=error=>({ok:false,error,message:messages[error]});
  function migrate(state){
    return {...state,warehouse:Array.isArray(state?.warehouse)?state.warehouse:[]};
  }
  function transfer(state,direction,selection,{commit,defs}={}){
    const ids=Array.isArray(selection)?selection:[selection];
    if(!['deposit','withdraw'].includes(direction)||!ids.length||ids.length>(direction==='deposit'?inventoryCapacity:capacity)||ids.some(id=>typeof id!=='string'||!id)||!Array.isArray(state?.inventory))return fail('invalid_command');
    if(new Set(ids).size!==ids.length)return fail('warehouse_duplicate_item');
    const current=migrate(state),source=direction==='deposit'?'inventory':'warehouse',target=direction==='deposit'?'warehouse':'inventory';
    const reserved=new Set(Array.isArray(current.reservedItemIds)?current.reservedItemIds:[]);
    const equipped=Object.values(current.equipment||{}).filter(Boolean);
    const items=[];
    for(const itemId of ids){
      if(equipped.some(item=>item.id===itemId))return fail('item_equipped');
      const matches=current[source].filter(item=>item?.id===itemId);
      if(!matches.length)return fail('item_not_found');
      if(matches.length!==1||current[target].some(item=>item?.id===itemId))return fail('warehouse_duplicate_item');
      const item=matches[0];
      if(item.reserved||reserved.has(itemId))return fail('trade_item_reserved');
      if(item.boundToCharacter&&item.boundToCharacter!==current.characterId)return fail('item_bound');
      items.push(item);
    }
    const batch=root.MareInventoryBatch||(typeof require==='function'?require('./inventory-batch.js'):null);
    const incoming=[...items,...current[target]],packed=defs&&batch?batch.compact(incoming,defs,reserved):incoming;
    if(packed.length>(target==='warehouse'?capacity:inventoryCapacity))return fail(target==='warehouse'?'warehouse_full':'inventory_full');
    const selected=new Set(ids),next={...current,[source]:current[source].filter(entry=>!selected.has(entry.id)),[target]:packed};
    if(commit){try{if(commit(next)===false)return fail('warehouse_save_failed');}catch{return fail('warehouse_save_failed');}}
    return {ok:true,state:next,item:items[0],items};
  }
  const api={capacity,inventoryCapacity,migrate,transfer};
  root.MareWarehouse=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
