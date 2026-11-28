((root)=>{
 'use strict';
 const S=root.MareSwordCompendium;
 const percentage=new Intl.NumberFormat('pt-BR',{style:'percent',maximumFractionDigits:2});
 const bonus=units=>percentage.format(units/100000);
 const rankColors={E:'#bdc7d4',D:'#a6d194',C:'#77c6f4',B:'#d3a3f2',A:'#f4c376',S:'#fa9693'};

 function card(sword,record,ready,complete,online){
  const unlocked=record?.active===true;
  const count=record?.fragments??0;
  const enough=complete||(online&&count>=sword.required);
  const state=unlocked?'active':enough?'ready':count?'progress':'empty';
  const progress=unlocked?'<span class="sword-card-state"><span aria-hidden="true">✓</span> Ativada</span>':
   complete?'<span class="sword-card-source">Espada completa disponível</span>':
   `<div class="sword-card-progress"><div><span>Fragmentos</span><strong>${count} / ${sword.required}</strong></div>
     <progress max="${sword.required}" value="${Math.min(count,sword.required)}" aria-label="Fragmentos de ${sword.name}"></progress></div>`;
  const canActivate=enough&&ready;
  return `<article class="sword-card" data-state="${state}">
   <div class="sword-card-art">
    <span class="sword-card-rank" aria-hidden="true">${sword.rank}</span>
    <img loading="lazy" decoding="async" src="${sword.image}" alt="">
   </div>
   <div class="sword-card-body">
    <h3>${sword.name}</h3>
    <p class="sword-card-bonus"><strong>+${bonus(sword.bonus)}</strong> em cada atributo</p>
    ${progress}
    ${unlocked?'':`<button type="button" data-sword-activate="${sword.id}"${canActivate?'':' disabled'}>
     <img src="assets/ui/inventory-final/icons/${canActivate?'unlock':'lock'}.png" alt="" width="18" height="18">
     <span>Ativar espada</span>
    </button>`}
   </div>
  </article>`;
 }

 function render(collection,rank,{online=false,ready=false,complete=new Set()}={}){
  const selectedRank=Object.hasOwn(S.ranks,rank)?rank:'E';
  const collected=swords=>swords.filter(sword=>collection[sword.id]?.active===true).length;
  const active=collected(S.catalog),swords=S.byRank[selectedRank];
  const ranks=Object.keys(S.ranks).map(r=>`<button type="button" data-sword-rank="${r}" aria-pressed="${r===selectedRank}" style="--sword-rank:${rankColors[r]}">
    <span class="sword-rank-letter" aria-hidden="true">${r}</span><span>Rank ${r}</span>
    <small>${collected(S.byRank[r])} / ${S.byRank[r].length}</small>
  </button>`).join('');
  return `<section class="sword-compendium" aria-label="Compêndio de Espadas">
   <div class="sword-overview">
    <div class="sword-overview-stat"><strong>${active} <small>/ ${S.catalog.length}</small></strong><span>Espadas ativadas</span></div>
    <div class="sword-overview-stat"><strong>+${bonus(S.bonusUnits(collection))}</strong><span>Bônus em cada atributo</span></div>
    <div class="sword-overview-progress">
     <span>${online?'Ative com fragmentos ou com uma espada completa.':'Ative espadas completas obtidas em masmorras.'}</span>
     <progress value="${active}" max="${S.catalog.length}" aria-label="Progresso da coleção"></progress>
    </div>
   </div>
   <div class="sword-workspace">
    <nav class="sword-ranks" aria-label="Filtrar por rank"><h3>Ranks</h3><div class="sword-rank-list">${ranks}</div></nav>
    <section class="sword-gallery" aria-labelledby="swordGalleryTitle" style="--sword-rank:${rankColors[selectedRank]}">
     <header class="sword-gallery-header"><h3 id="swordGalleryTitle">Espadas · Rank ${selectedRank}</h3><span>${collected(swords)} / ${swords.length} ativadas</span></header>
     <div class="sword-grid" tabindex="0" role="region" aria-label="Espadas do Rank ${selectedRank}">
      ${swords.map(sword=>card(sword,collection[sword.id],ready,complete.has(sword.id),online)).join('')}
     </div>
    </section>
   </div>
  </section>`;
 }
 root.MareSwordCompendiumUI={render};
})(globalThis);
