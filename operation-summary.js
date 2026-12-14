'use strict';
/* Read-only summaries. Prices, plans and validation come from the existing systems. */
((root)=>{
 const clone=x=>JSON.parse(JSON.stringify(x)),F=()=>root.MareForge;
 const moneyIcon='assets/ui/inventory-final/berry.png';
 const find=(s,id)=>[...Object.values(s.equipment||{}).filter(Boolean),...(s.inventory||[])].find(i=>i.id===id);
 function item(i,defs){const d=defs[i?.def]||{},p=F().pearlOf(i,defs);return {id:i?.id,name:p?.name||(i&&F().isGear(i,defs)?F().gearName(i,defs):d.name)||'Item indisponível',icon:root.MareItemArt?.path(i?.def,d)||d.icon_path,detail:p?'':(i?'Refinamento +'+(i.plus||0)+' · '+(F().rarity[i.rarity]?.name||'')+(i.boundToCharacter?' · Vinculado':''):''),quantity:1};}
 function finish(m,evidence){m.fingerprint=JSON.stringify(evidence);return m;}
 function forge(s,c,defs){
  const api=F(),i=find(s,c.itemId),m={title:'Confirmar operação',costs:[],changes:[],result:'',error:'',acceptLabel:'CONFIRMAR'},cost=price=>{if(price.gold>0)m.costs.push({name:'Berry',icon:moneyIcon,needed:price.gold,available:s.gold,remaining:s.gold-price.gold});if(price.materials>0)m.costs.push({name:api.itemFragment.name,icon:root.MareItemArt?.path('virtual-item-fragment')||api.itemFragment.iconPath,needed:price.materials,available:s.materials,remaining:s.materials-price.materials});},target=()=>{if(!api.isGear(i,defs)||i.locked)m.error='Selecione um equipamento existente e desbloqueado.';else m.subject=item(i,defs);};
  if(c.type==='transfer'){
   const plan=api.transferPlan(s,c.itemId,c.targetItemId,defs,c.medalItemId);
   m.title='Transferir fortalecimento';m.acceptLabel='TRANSFERIR';
   if(plan.source)m.subject=item(plan.source,defs);
   if(plan.error)m.error=plan.error;
   cost(plan.cost);
   const medal=plan.medal,available=medal?api.boosterQuantity(medal):0;
   m.costs.push({name:api.transferMedal.name,icon:root.MareItemArt?.path({id:261})||api.transferMedal.iconPath,needed:1,available,remaining:Math.max(0,available-1)});
   if(plan.source&&plan.target){
    m.changes=[{name:'Origem: '+api.gearName(plan.source,defs),before:'+'+plan.sourcePlus,after:'+0'},
      {name:'Destino: '+api.gearName(plan.target,defs),before:'+'+plan.targetPlus,after:'+'+plan.sourcePlus}];
    m.result='Fortalecimento +'+plan.sourcePlus+' no equipamento de destino.';
    m.success='A origem volta a +0. O fortalecimento anterior do destino é substituído. As duas peças permanecem com suas pérolas, potencial e atributos extras.';
   }
   m.notice='A taxa considera o nível do equipamento e o fortalecimento transferido. Falhas e tentativas repetidas não entram no custo.';
   if(plan.source?.boundToCharacter||medal?.boundToCharacter)m.notice+=' O destino ficará vinculado a este personagem.';
   if(c.expectedSeq!==s.forgeSeq)m.error='A Forja mudou. Reabra a operação para conferir a seleção.';
   else if(s.gold<plan.cost.gold)m.error='Berry insuficientes para esta transferência.';
   const terms=gear=>gear?[gear.id,gear.def,gear.level,gear.plus,gear.binding,gear.boundToCharacter]:null;
   m.termsFingerprint=JSON.stringify([terms(plan.source),terms(plan.target),terms(medal),plan.cost]);
   return finish(m,{command:c,seq:s.forgeSeq,source:plan.source,target:plan.target,medal,gold:s.gold,cost:plan.cost,error:m.error});
  }
  if(c.type==='repair'||c.type==='repairAll'){
   const plan=api.repairPlan(s,c.type,c.itemId,defs);
   const format=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3});
   const all=c.type==='repairAll';
   m.title=all?'Reparar tudo':'Reparar equipamento';
   m.acceptLabel=all?'REPARAR TUDO':'REPARAR';
   m.subject=all?{name:plan.items.length+' equipamento(s) em uso'}:item(i,defs);
   cost({gold:plan.total});
   m.changes=plan.items.map(({item:gear,cost:fee})=>({name:api.gearName(gear,defs)+' · '+format.format(fee)+' Berry',before:format.format(api.durabilityOf(gear)/api.hitsPerPercent)+'%',after:'100%'}));
   m.result='Durabilidade restaurada a 100%.';
   if(!plan.items.length)m.error='Nenhum equipamento precisa de reparo.';
   else if(s.gold<plan.total)m.error='Berry insuficientes. Você pode reparar uma peça por vez.';
   else if(c.expectedSeq!==s.forgeSeq)m.error='A Forja mudou. Reabra a operação.';
   return finish(m,{seq:s.forgeSeq,gold:s.gold,items:plan.items.map(({item,cost})=>[item.id,api.durabilityOf(item),cost]),error:m.error});
  }
  if(c.type==='dismantle'){
   m.title='Desmontar equipamentos';m.acceptLabel='DESMONTAR';
   const plan=api.dismantlePlan(s,c.itemIds,defs);
   if(plan.error)m.error=plan.error;
   else{
    m.costs=plan.items.map(({item:gear,fragments})=>({...item(gear,defs),needed:1,available:1,remaining:0,
     detail:api.rarity[gear.rarity].name+' · Nv. '+gear.level+' · +'+gear.plus+' · rende '+fragments+' fragmento(s)'}));
    m.result='Você recebe '+plan.total+' × '+api.itemFragment.name+'. Os equipamentos serão destruídos.';
   }
  }else if(api.weaponRecipe(c.type)){
    const recipe=api.weaponRecipe(c.type),d=recipe.material,available=api.weaponFragmentCount(s,recipe),pool=api.weaponPool(defs,recipe),icon=root.MareItemArt?.path({id:d.id==='legendary_weapon_fragment'?229:185})||d.icon_path;
    m.title='Formar arma '+recipe.label;m.acceptLabel=m.title.toLocaleUpperCase('pt-BR');m.subject={name:d.name,icon};
    m.costs=[{name:d.name,icon,needed:recipe.quantity,available,remaining:available-recipe.quantity}];
    m.result='Uma arma '+recipe.label+' nativa aleatória · LV. '+Math.min(100,Math.max(1,s.level||1));m.success='Negociável, de qualquer classe. A arma recebida vai para a mochila.';
    let left=recipe.quantity,removed=0;for(const x of api.weaponFragments(s,recipe)){const n=Math.min(left,x.quantity);left-=n;if(n===x.quantity)removed++;if(!left)break;}
    if(!pool.length)m.error='Nenhuma arma elegível disponível.';else if(available<recipe.quantity)m.error='Fragmentos desbloqueados insuficientes.';else if(s.inventory.length-removed+1>api.CAPACITY)m.error='Libere espaço na mochila.';
  }else if(c.type==='fuseEquipment'){
   m.title='Fusão de equipamentos';m.acceptLabel='CONFIRMAR FUSÃO';const p=api.equipmentFusion(s,c.itemIds,c.slot,defs);if(p.error)m.error=p.error;else{m.subject={name:'Cinco equipamentos selecionados'};m.costs=p.items.map((x,n)=>({...item(x,defs),needed:1,available:1,remaining:0,detail:'Material '+(n+1)+' · '+item(x,defs).detail+(x.extras?.length?' · '+x.extras.map(e=>api.names[e.stat]+' '+(e.stat==='crit'?Number((e.value*100).toFixed(2))+'%':e.value)).join(', '):'')}));cost(p.cost);m.chance=1;m.result=api.gearName({def:p.def,level:p.level},defs)+' · '+api.rarity[p.target].name+' · Básico';m.success='Os cinco materiais deixam a mochila permanentemente. Seus refinamentos e atributos extras não são transferidos. Os extras do resultado são sorteados.';}
  }else if(c.type==='fuse'){
   m.title='Fusão de pérolas';m.acceptLabel='CONFIRMAR FUSÃO';const p=api.pearlFusion(s,c.itemIds,defs);if(p.error)m.error=p.error;else{m.subject={name:'Cinco pérolas selecionadas'};m.costs=p.items.map((x,n)=>({...item(x,defs),needed:1,available:1,remaining:0,detail:'Unidade '+(n+1)+(x.boundToCharacter?' · Vinculada':'')}));cost({gold:p.gold});m.chance=p.chance;m.result=p.next.name;m.success='Uma pérola do próximo nível será recebida.';m.failure='As cinco pérolas e os Berry são consumidos também em caso de falha.';}
  }else{
   target();if(!m.error){
    if(c.type==='upgrade'){
     m.title='Aprimorar equipamento';m.acceptLabel='APRIMORAR';cost(api.upgradeCost(i));
     const boosters=api.boosterPlan(s,i,c,defs);
     if(boosters.error)m.error=boosters.error;
     m.chance=boosters.chance??api.upgradeChance(i);m.result='Refinamento +'+i.plus+' → +'+(i.plus+1);m.success='A peça recebe um nível de refinamento.';
     for(const booster of boosters.consumed||[]){const available=api.boosterQuantity(booster);m.costs.push({...item(booster,defs),detail:booster.boundToCharacter?'Vinculado ao personagem':'Consumível da forja',needed:1,available,remaining:available-1});}
     if(m.chance<1){const failurePlus=boosters.failurePlus??api.failedRefinement(i);m.failure='Os custos são consumidos. A peça '+(failurePlus===i.plus?'permanece em':'volta para')+' +'+failurePlus+(boosters.protection?' com a proteção da Âncora de Kairoseki':'')+'.';}
     if(boosters.successItem)m.notice=boosters.protectionItem?'Sucesso garantido pela Estrela. A Âncora é preservada.':'Sucesso garantido pela Estrela de Laugh Tale.';
     else if(boosters.protectionItem&&!boosters.protection)m.notice='A Âncora é preservada: este nível já não regride em caso de falha.';
     if(i.plus>=api.refinement.max)m.error='Este equipamento já atingiu o limite de refinamento.';
    }
    else if(c.type==='imbue'){
     m.title='Instalar pérola';m.acceptLabel='INSTALAR PÉROLA';const pi=s.inventory.find(x=>x.id===c.pearlItemId),p=api.pearlOf(pi,defs);if(!p||pi.locked||pi.boundToCharacter&&pi.boundToCharacter!==s.characterId||!Number.isInteger(c.socket)||c.socket<0||c.socket>=api.rarity[i.rarity].sockets||i.sockets[c.socket])m.error='Selecione uma pérola desbloqueada deste personagem e um encaixe vazio válido.';else{m.transfer=true;m.costs=[{...item(pi,defs),needed:1,available:1,remaining:0}];m.result='Encaixe '+(c.socket+1)+' · +'+Number((p.percent*100).toFixed(2))+'% '+api.names[p.attribute];m.success='A pérola é transferida da mochila para o equipamento. Não é destruída.';m.notice='Instalação gratuita. A remoção posterior custa Berry.'+(pi.boundToCharacter?' O equipamento não pode ser negociado enquanto esta pérola estiver instalada.':'');}
    }else if(c.type==='remove'){
     m.title='Remover pérola';m.acceptLabel='REMOVER PÉROLA';const p=api.pearlById[i.sockets?.[c.socket]];if(!p)m.error='A pérola não está mais neste encaixe.';else{cost({gold:api.removalCost(i,p)});m.result=p.name+' → mochila';m.success='O encaixe '+(c.socket+1)+' fica vazio. A pérola é devolvida, sem destruição.';if(s.inventory.length>=api.CAPACITY)m.error='Mochila cheia. Libere um espaço para receber a pérola.';}
    }else if(['reforge','reforgeLine'].includes(c.type)){
     const single=c.type==='reforgeLine',extras=single?[i.extras?.[c.line]]:i.extras;
     m.title=single?'Reforjar atributo':'Reforjar todos os extras';
     m.acceptLabel='REFORJAR';
     cost(api.reforgeCost(i,single));
     if(!extras?.length||extras.some(x=>!x))m.error='O atributo selecionado não existe mais.';
     else m.changes=extras.map(x=>({
       name:api.names[x.stat],
       before:['crit','attackSpeedPercent','critDamage'].includes(x.stat)?Number((x.value*100).toFixed(2))+'%':x.value,
       after:'Sorteado'
     }));
     m.notice='O resultado pode ser inferior. O custo base da próxima tentativa sobe 30%.';
    }else m.error='Operação indisponível.';
   }
  }
  if(c.expectedSeq!==s.forgeSeq)m.error='A Forja mudou. Reabra a operação para conferir a seleção.';
  if(m.costs.some(x=>x.available<x.needed))m.error='Recursos insuficientes para esta operação.';
  if(!Number.isFinite(s.gold)||!Number.isFinite(s.materials))m.error='Saldo inválido. Nenhum recurso será consumido.';
  return finish(m,{command:c,seq:s.forgeSeq,classId:s.classId,target:i,materials:(c.itemIds||[]).map(id=>find(s,id)),pearl:find(s,c.pearlItemId),successItem:find(s,c.successItemId),protectionItem:find(s,c.protectionItemId),gold:s.gold,fragmentBalance:s.materials,capacity:s.inventory.length,fragments:api.weaponRecipe(c.type)?api.weaponFragments(s,api.weaponRecipe(c.type)):undefined,error:m.error});
 }
 function formation(s,seq,defs,catalog){
  const api=root.MareBossDungeons,r=api.recipes.E,stacks=s.inventory.filter(i=>i.materialId==='akuma_fragment_e'&&i.boundToCharacter===s.characterId&&!i.locked),available=api.count(s,r.rank),def=defs.find(d=>d.materialId==='akuma_fragment_e'),icon=root.MareItemArt?.path({id:103})||def?.icon_path;
  let remaining=r.quantity,removed=0;const used=stacks.filter(i=>{if(!remaining)return false;const n=Math.min(remaining,api.quantity(i));remaining-=n;if(n===api.quantity(i))removed++;return true;});
  const m={title:'Formar Akuma · Rank '+r.rank,acceptLabel:'FORMAR AKUMA',subject:{name:'Fragmentos de Akuma no Mi · Rank '+r.rank,icon},costs:[{name:def?.name||'Fragmentos Rank E',icon,needed:r.quantity,available,remaining:available-r.quantity,detail:'Somente materiais desbloqueados deste personagem.'}],result:'Uma Akuma no Mi aleatória Rank '+r.resultRank,success:'Os fragmentos são consumidos permanentemente. A fruta formada permanece vinculada a este personagem.',notice:'Confira a fruta na revelação após a formação.',error:''};
  if(seq!==s.bossDungeons.seq)m.error='A seleção mudou. Reabra a formação.';else if(s.bossDungeons.reveal)m.error='Confira primeiro a fruta já formada.';else if(available<r.quantity)m.error='Fragmentos desbloqueados insuficientes.';else if(!catalog.some(f=>f.rank===r.resultRank&&f.available!==false&&defs.some(d=>d.fruitId===f.id)))m.error='Nenhuma fruta elegível está disponível.';else if(s.inventory.length-removed+1>api.CAPACITY)m.error='Libere espaço para a fruta antes de formar.';
  return finish(m,{seq:s.bossDungeons.seq,owner:s.characterId,used,available,bag:s.inventory.length,reveal:s.bossDungeons.reveal,error:m.error});
 }
 function talents(s,c){
  const a=root.MareTalents,old=a.buildFor(s),tree=a.getTree(c.classId),nodes=[...a.nodes(c.classId),...tree.keystones,...tree.ultimates],changes=nodes.map(n=>({name:n.name||n.title||n.id,before:old.nodes[n.id]||Number(old.keystone===n.id||old.ultimate===n.id),after:c.build.nodes[n.id]||Number(c.build.keystone===n.id||c.build.ultimate===n.id)})).filter(x=>x.before!==x.after),needed=a.spent(c.build)-a.spent(old),available=a.available(s),valid=a.commit(s,c);
  const goldCost=a.berryCost(c.classId,c.build,old),gold=Number(s.gold)||0;
  return finish({title:'Aplicar talentos',acceptLabel:'APLICAR TALENTOS',subject:{name:tree.name},costs:[{name:'Pontos de Talento',needed,available,remaining:available-needed},{name:'Berry',icon:moneyIcon,needed:goldCost,available:gold,remaining:gold-goldCost}],changes,result:'Graduações e bônus da árvore atualizados',success:'Somente os talentos desta classe serão aplicados.',error:valid.ok?'':valid.message},{command:c,seq:s.talentSeq,current:old,available,classId:s.classId,gold,goldCost});
 }
 function consumable(s,id,defs,kind){
  const i=s.inventory.find(x=>x.id===id),d=defs[i?.def],m={title:kind==='haki-book'?'Despertar o Haki':'Abrir caixa de pérolas',acceptLabel:kind==='haki-book'?'DESPERTAR':'ABRIR CAIXA',subject:item(i,defs),costs:i?[{...item(i,defs),needed:1,available:1,remaining:0}]:[],result:'',error:''};
  if(!i||d?.kind!==kind)m.error='O item não está mais na mochila.';else if(i.locked)m.error='Desbloqueie o item antes de continuar.';
  if(kind==='haki-book'){const r=root.MareHaki.unlock(s,id,defs);if(!r.ok)m.error=r.message;m.result='Acesso às árvores de Haki';m.success='O livro é consumido. As habilidades ativas exigem concluir seus respectivos ramos.';}
  else{const options=defs.filter(x=>x.kind==='pearl'&&Number(x.pearlId?.split('_').at(-1))===d?.boxLevel);if(options.length!==5)m.error='Catálogo de pérolas incompleto.';if(s.inventory.length>root.MareForge.CAPACITY)m.error='Inventário inválido.';m.result='Uma pérola aleatória Nv.'+(d?.boxLevel||'—');m.success='A caixa será substituída pela pérola na mochila. Os cinco atributos têm chances iguais.';}
  return finish(m,{item:i,level:s.level,unlocked:s.has_haki_unlocked,bag:s.inventory.length,error:m.error});
 }
 function haki(s,id,seq,defs){
  const a=root.MareHakiProgression,n=a.byId[id];if(!n)return {title:'Graduação de Haki',error:'Nó inválido.',fingerprint:'invalid'};
  const available=a.quantity(s,n.branch,defs),needed=a.cost(s,n),f=a.fragments.find(x=>x.branch===n.branch),rank=a.rank(s,id),goldCost=a.goldCost(s,n),gold=Number(s.gold)||0;
  return finish({title:'Graduação de Haki',acceptLabel:'INVESTIR',subject:{name:n.name,icon:'assets/haki/mastery/'+n.icon+'.png'},costs:[{name:f.name,icon:root.MareItemArt?.pathForLegacy(f.icon_path)||f.icon_path,needed,available,remaining:available-needed},{name:'Berry',icon:moneyIcon,needed:goldCost,available:gold,remaining:gold-goldCost}],changes:[{name:n.name,before:rank+'/'+n.max,after:(rank+1)+'/'+n.max}],result:'Graduação de '+a.names[n.branch]+' atualizada',success:'Os Berry e fragmentos indicados são consumidos permanentemente.',error:seq!==s.haki.mastery.seq?'O progresso mudou. Reabra a graduação.':a.error(s,id,defs)||''},{seq:s.haki.mastery.seq,id,rank,needed,available,gold,goldCost,error:a.error(s,id,defs)});
 }
 function talentReset(s,c){const a=root.MareTalents,old=a.buildFor(s,c.classId),tree=a.getTree(c.classId),changes=[...a.nodes(c.classId),...tree.keystones,...tree.ultimates].map(n=>({name:n.name||n.id,before:old.nodes[n.id]||Number(old.keystone===n.id||old.ultimate===n.id),after:0})).filter(x=>x.before>0);return finish({title:'Redefinir talentos',acceptLabel:'REDEFINIR',subject:{name:tree.name},changes,result:a.spent(old)+' PT voltam a ficar disponíveis nesta classe',success:'Equipamentos, atributos e talentos das outras classes são preservados.',error:c.classId!==s.classId||c.expectedSeq!==s.talentSeq?'A árvore mudou. Reabra a redefinição.':''},{classId:s.classId,seq:s.talentSeq,old});}
 root.MareOperationSummary={forge,formation,talents,talentReset,consumable,haki,item};if(typeof module!=='undefined')module.exports=root.MareOperationSummary;
})(globalThis);
