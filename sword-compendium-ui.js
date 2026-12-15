((root)=>{
 'use strict';
 const S=root.MareSwordCompendium;
 const percentage=new Intl.NumberFormat('pt-BR',{style:'percent',maximumFractionDigits:2});
 const bonus=units=>percentage.format(units/100000);
 const rankColors={E:'#bdc7d4',D:'#a6d194',C:'#77c6f4',B:'#d3a3f2',A:'#f4c376',S:'#fa9693'};

 const hasMaterials=(sword,record,online,complete)=>complete||(online&&(record?.fragments??0)>=sword.required);

 function card(sword,record,ready,complete,online){
  const unlocked=record?.active===true;
  const count=record?.fragments??0;
  const enough=hasMaterials(sword,record,online,complete);
  const state=unlocked?'active':enough?'ready':count?'progress':'empty';
  const progress=unlocked?'<span class="sword-card-state"><span aria-hidden="true">✓</span> Ativada</span>':
   complete?'<span class="sword-card-source">Espada completa disponível</span>':
   `<div class="sword-card-progress"><div><span>Fragmentos</span><strong>${count} / ${sword.required}</strong></div>
     <progress max="${sword.required}" value="${Math.min(count,sword.required)}" aria-label="Fragmentos de ${sword.name}"></progress></div>`;
  const canActivate=enough&&ready;
  const action=unlocked?'':enough?`<button type="button" data-sword-activate="${sword.id}" aria-label="Ativar ${sword.name}"${canActivate?'':' disabled'}>
    <span>${canActivate?'Ativar espada':'Aguarde…'}</span>
   </button>`:`<span class="sword-card-hint">${online?`${sword.required-count===1?'Falta 1 fragmento':`Faltam ${sword.required-count} fragmentos`}`:'Requer espada completa'}</span>`;
  return `<article class="sword-card" data-state="${state}">
   <div class="sword-card-art">
    <img loading="lazy" decoding="async" src="${root.MareItemArt?.path('compendium-'+sword.id)||sword.image}" alt="" width="128" height="128">
   </div>
   <div class="sword-card-body">
    <h3>${sword.name}</h3>
    <p class="sword-card-bonus"><strong>+${bonus(sword.bonus)}</strong> em cada atributo</p>
    ${progress}
    ${action}
   </div>
  </article>`;
 }

 function render(collection,rank,{online=false,ready=false,complete=new Set()}={}){
  const selectedRank=Object.hasOwn(S.ranks,rank)?rank:'E';
  const collected=swords=>swords.filter(sword=>collection[sword.id]?.active===true).length;
  const active=collected(S.catalog),swords=S.byRank[selectedRank];
  const availableByRank=Object.fromEntries(Object.entries(S.byRank).map(([r,list])=>[
   r,list.filter(s=>!collection[s.id]?.active&&hasMaterials(s,collection[s.id],online,complete.has(s.id))).length
  ]));
  const available=availableByRank[selectedRank];
  const ranks=Object.keys(S.ranks).map(r=>{
   const count=collected(S.byRank[r]),total=S.byRank[r].length,eligible=availableByRank[r];
   return `<button type="button" data-sword-rank="${r}" ${eligible?'data-available':''} aria-pressed="${r===selectedRank}" aria-label="Rank ${r}: ${count} de ${total} ativadas${eligible?', '+eligible+' para ativar':''}" style="--sword-rank:${rankColors[r]}">
    <span class="sword-rank-letter" aria-hidden="true">${r}</span>
    <small>${count} / ${total}</small>
   </button>`;
  }).join('');
  return `<section class="sword-compendium" aria-label="Compêndio de Espadas">
   <div class="sword-overview">
    <div class="sword-overview-stat"><strong>${active} <small>/ ${S.catalog.length}</small></strong><span>Espadas ativadas</span><progress value="${active}" max="${S.catalog.length}" aria-label="Progresso da coleção"></progress></div>
    <div class="sword-overview-stat"><strong>+${bonus(S.bonusUnits(collection))}</strong><span>Em cada atributo</span></div>
    <details class="sword-guide"><summary>Como funciona</summary><p>${online?'Junte os fragmentos exigidos ou obtenha a espada completa.':'Obtenha espadas completas nas masmorras.'} Ative a espada para somar o bônus à Força, Destreza, Vitalidade, Inteligência e Espírito. A ativação consome os fragmentos necessários ou a espada completa e mantém o bônus na coleção.</p></details>
   </div>
   <div class="sword-workspace">
    <nav class="sword-ranks" aria-label="Filtrar por rank"><div class="sword-rank-list">${ranks}</div></nav>
    <section class="sword-gallery" aria-labelledby="swordGalleryTitle" style="--sword-rank:${rankColors[selectedRank]}">
     <header class="sword-gallery-header"><h3 id="swordGalleryTitle">Rank ${selectedRank} <small>${swords.length} espadas</small></h3><span>${available?`${available} ${available===1?'pronta':'prontas'} para ativar`:`${collected(swords)} de ${swords.length} ativadas`}</span></header>
     <div class="sword-grid" tabindex="0" role="region" aria-label="Espadas do Rank ${selectedRank}">
      ${swords.map(sword=>card(sword,collection[sword.id],ready,complete.has(sword.id),online)).join('')}
     </div>
    </section>
   </div>
  </section>`;
 }
 root.MareSwordCompendiumUI={render};
})(globalThis);
