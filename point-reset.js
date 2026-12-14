'use strict';
((root)=>{
  const T=root.MareTalents||(typeof require==='function'?require('./talent-system.js'):null);
  const C=root.MareCharacters||(typeof require==='function'?require('./character-system.js'):null);
  const B=root.MareInventoryBatch||(typeof require==='function'?require('./inventory-batch.js'):null);
  const costs=root.MareBerryCosts||(typeof require==='function'?require('./berry-costs.js'):null);
  const kinds=new Set(['reset-talents','reset-attributes']);
  const isReset=definition=>kinds.has(definition?.kind);
  function inspect(state,itemId,defs,{inPort=false}={}){
    const item=state?.inventory?.find(entry=>entry.id===itemId),definition=item&&defs[item.def];
    if(!isReset(definition))return {ok:false,message:'Item de redistribuição não encontrado.',fingerprint:'missing:'+itemId};
    const talents=definition.kind==='reset-talents',build=talents?T.buildFor(state):state.attributes;
    const refund=talents?T.spent(build):C.spent(build),quantity=B.quantity(item);
    const available=talents?T.available(state):Number(state.attributePoints)||0;
    const goldCost=costs.reset(talents?'talents':'attributes',refund);
    let message='';
    if(!inPort)message='Use este item no Lobby, fora de combate.';
    else if(item.locked)message='Desbloqueie o item para usá-lo.';
    else if(item.reserved)message='Este item está reservado.';
    else if(item.boundToCharacter&&item.boundToCharacter!==state.characterId)message='Este item pertence a outro personagem.';
    else if(!Number.isSafeInteger(quantity)||quantity<1)message='Quantidade de itens inválida.';
    else if(refund<=0)message=talents?'Não há pontos investidos nesta árvore.':'Não há pontos de atributos investidos.';
    else if(!Number.isSafeInteger(state.gold)||state.gold<goldCost)message='Berry insuficientes para pagar a taxa de redistribuição.';
    const fingerprint=JSON.stringify([state.characterId,state.classId,state.level,state.talentSeq,item,build,
      available,state.attributeBuild,inPort,message,state.gold,goldCost]);
    return {ok:!message,message,kind:definition.kind,talents,refund,available,total:available+refund,quantity,goldCost,
      action:talents?'talents.reset':'attributes.reset',item,definition,fingerprint};
  }
  function consume(state,itemId,defs,{inPort=false,fingerprint,persist}={}){
    const plan=inspect(state,itemId,defs,{inPort});
    if(!plan.ok)return {ok:false,message:plan.message};
    if(fingerprint!==undefined&&fingerprint!==plan.fingerprint)return {ok:false,message:'Os pontos ou o item mudaram. Confira novamente antes de usar.'};
    let next;
    if(plan.talents)next=T.reset(state);
    else{
      next=structuredClone(state);
      next.attributes=C.empty();next.attributeVersion=2;next.attributePoints=plan.total;
      if(next.attributeBuild)next.attributeBuild={...next.attributeBuild,automatic:false,credits:C.empty()};
    }
    next.inventory=B.consume(next.inventory,itemId);
    if(!next.inventory)return {ok:false,message:'O item não está mais disponível.'};
    next.gold-=plan.goldCost;
    try{
      if(typeof persist!=='function'||persist(next)!==true)return {ok:false,message:'Não foi possível salvar. O item e os pontos foram preservados.'};
    }catch{return {ok:false,message:'Não foi possível salvar. O item e os pontos foram preservados.'};}
    return {ok:true,state:next,refunded:plan.refund};
  }
  const api={isReset,inspect,consume};
  root.MarePointReset=api;
  if(typeof module!=='undefined')module.exports=api;
})(globalThis);
