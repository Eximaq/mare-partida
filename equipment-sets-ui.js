'use strict';
/* Equipment-set presentation; membership and active effects belong to the shared rules. */
((root)=>{
  const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const rules=()=>root.MareEquipmentSets||(typeof require==='function'?require('./equipment-sets.js'):null);
  function itemModel(item,equipment,defs){
    const sets=rules(),definition=sets?.forItem(item,defs);
    if(!definition)return null;
    const progress=sets.progress(equipment||{},defs).find(row=>row.id===definition.id);
    return {...progress,known:equipment!=null,catalogId:typeof item==='number'?item:item.def??item.catalogId};
  }
  function render(model,{compact=false,pieces=true}={}){
    if(!model)return '';
    const known=model.known!==false;
    const count=known?model.count+'/'+model.total:model.total+' peças';
    const bonuses=model.bonuses.map(bonus=>{
      const active=known&&bonus.active;
      return '<li class="equipment-set-bonus" data-active="'+active+'"><span class="equipment-set-threshold">'+bonus.required+'/'+model.total+'</span><span class="equipment-set-effect">'+escape(bonus.label)+'</span><span class="equipment-set-status">'+(active?'Ativo':'Requer '+bonus.required+' peças')+'</span></li>';
    }).join('');
    const list=!compact&&pieces?'<details class="equipment-set-pieces"><summary>Peças do conjunto</summary><ul>'+model.pieces.map(piece=>
      '<li data-set-piece="'+piece.catalogId+'" data-equipped="'+(known&&piece.equipped)+'"><span>'+escape(piece.name||'Peça do conjunto')+'</span><small>'+(known?(piece.equipped?'Equipado':'Não equipado'):'Peça do conjunto')+'</small></li>').join('')+'</ul></details>':'';
    const vocation=model.preferredClassName?'<p class="equipment-set-vocation">Favorece: '+escape(model.preferredClassName)+'</p>':'';
    return '<section class="equipment-set'+(compact?' equipment-set-compact':'')+'" data-equipment-set="'+escape(model.id)+'" data-set-count="'+(known?model.count:'')+'" aria-label="'+escape('Conjunto '+model.name)+'">'+
      '<div class="equipment-set-heading"><strong>'+escape(model.name)+'</strong><span class="equipment-set-count"'+(known?' aria-label="'+model.count+' de '+model.total+' peças equipadas"':'')+'>'+count+'</span></div>'+
      vocation+'<ul class="equipment-set-bonuses" aria-label="Bônus cumulativos do conjunto">'+bonuses+'</ul>'+list+'</section>';
  }
  const itemHTML=(item,equipment,defs,options)=>render(itemModel(item,equipment,defs),options);
  function summary(equipment,defs){
    const active=(rules()?.progress(equipment,defs)||[]).filter(row=>row.bonuses.some(bonus=>bonus.active));
    if(!active.length)return '';
    return '<details class="equipment-sets-summary"><summary>Conjuntos ativos <span>'+active.length+'</span></summary><ul>'+active.map(row=>
      '<li><div><strong>'+escape(row.name)+'</strong><span>'+row.count+'/'+row.total+'</span></div><p>'+row.bonuses.filter(bonus=>bonus.active).map(bonus=>escape(bonus.label)).join('; ')+'</p></li>').join('')+'</ul></details>';
  }
  const api={itemModel,render,itemHTML,summary};
  root.MareEquipmentSetsUI=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
