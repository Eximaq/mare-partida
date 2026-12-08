'use strict';
/* A personal warehouse moves complete item instances; it never grants or equips items. */
((root)=>{
  const capacity=300,inventoryCapacity=250;
  const messages={
    invalid_command:'Selecione um item para guardar ou retirar.',
    item_not_found:'Este item não está mais disponível neste espaço.',
    item_equipped:'Retire o equipamento antes de guardá-lo.',
    item_bound:'Este item pertence a outro personagem.',
    trade_item_reserved:'Conclua ou cancele a troca antes de mover este item.',
    warehouse_duplicate_item:'Não foi possível validar este item. Atualize o jogo e tente novamente.',
    warehouse_full:'O armazém está cheio. Retire um item para liberar espaço.',
    inventory_full:'O inventário está cheio. Guarde um item para liberar espaço.',
    warehouse_save_failed:'Não foi possível salvar. O item continua no espaço de origem.',
  };
  const fail=error=>({ok:false,error,message:messages[error]});
  function migrate(state){
    return {...state,warehouse:Array.isArray(state?.warehouse)?state.warehouse:[]};
  }
  function transfer(state,direction,itemId,{commit}={}){
    if(!['deposit','withdraw'].includes(direction)||typeof itemId!=='string'||!itemId||!Array.isArray(state?.inventory))return fail('invalid_command');
    const current=migrate(state),source=direction==='deposit'?'inventory':'warehouse',target=direction==='deposit'?'warehouse':'inventory';
    const equipped=Object.values(current.equipment||{}).filter(Boolean);
    if(equipped.some(item=>item.id===itemId))return fail('item_equipped');
    const matches=current[source].filter(item=>item?.id===itemId);
    if(!matches.length)return fail('item_not_found');
    if(matches.length!==1||current[target].some(item=>item?.id===itemId))return fail('warehouse_duplicate_item');
    const item=matches[0];
    if(item.reserved)return fail('trade_item_reserved');
    if(item.boundToCharacter&&item.boundToCharacter!==current.characterId)return fail('item_bound');
    if(current[target].length>=(target==='warehouse'?capacity:inventoryCapacity))return fail(target==='warehouse'?'warehouse_full':'inventory_full');
    const next={...current,[source]:current[source].filter(entry=>entry.id!==itemId),[target]:[item,...current[target]]};
    if(commit){try{if(commit(next)===false)return fail('warehouse_save_failed');}catch{return fail('warehouse_save_failed');}}
    return {ok:true,state:next,item};
  }
  const api={capacity,inventoryCapacity,migrate,transfer};
  root.MareWarehouse=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
