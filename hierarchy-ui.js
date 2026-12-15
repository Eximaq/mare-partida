'use strict';
/* Read-only faction consultation is separate from the character's persisted faction. */
const MareHierarchyUI=(()=>{
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const factions={pirate:{name:'Pirata',plural:'Piratas',color:'#af2635',description:'Liberdade acima de tudo. Piratas desafiam o mundo e buscam seus próprios sonhos nos mares intermináveis.'},marine:{name:'Marinha',plural:'Marinha',color:'#326da8',description:'Disciplina e justiça nos mares. A Marinha protege suas rotas e avança pelas patentes da força naval.'},revolutionary:{name:'Exército Revolucionário',plural:'Exército Revolucionário',color:'#368151',description:'Uma causa além das fronteiras. Revolucionários unem forças e desafiam os poderes que governam o mundo.'},government:{name:'Governo Mundial',plural:'Governo Mundial',color:'#e9e1cb',description:'Influência e autoridade nos oceanos. Os agentes do Governo Mundial ascendem em sua própria hierarquia.'}};
 const classNames=globalThis.MareCharacterCatalog?.classNames||(typeof module!=='undefined'?require('./character-catalog.js').classNames:{});
 const emblem=f=>`<img src="assets/ui/faction-emblems/${f}.png" alt="" class="hierarchy-official" width="32" height="32" loading="lazy">`;
 function insignia(f,t,extra=''){const a=MareHierarchy.art(f,t);return `<span class="rank-insignia ${extra}" data-rank-art="${f}:${t}" style="--rank-sheet:url('${a.sheet}');--rank-x:${a.x}%;--rank-y:${a.y}%" aria-hidden="true"></span>`;}
 function plate(f,t){const a=MareHierarchy.art(f,t);return `<div class="hierarchy-title-plate" data-faction="${f}" style="--rank-plaque:url('${a.plaque}')">${insignia(f,t)}<strong>${esc(MareHierarchy.title(f,t))}</strong></div>`;}
 function portrait(p){const player={...p,id:p.id||p.player_id},menu=globalThis.MareSocialUI?.playerMenuAttributes?.(player)||'';if(player.id&&p.appearance96)return globalThis.MareSocialUI?.portrait(player,'hierarchy')||'';const v=String(p.portrait||'');return /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(v)&&v.length<=50000?`<img src="${esc(v)}" alt="Retrato de ${esc(p.name)}" loading="lazy"${menu}>`:`<span class="hierarchy-portrait-empty"${menu} title="Retrato ainda não sincronizado">${emblem(Object.hasOwn(factions,p.faction)?p.faction:'pirate')}</span>`;}
 function row(player,index,self){
  const {name,crew,faction,tier,class_id,level,power}=player;
  const identity=globalThis.MareCrewUI?.identity(crew,name)??esc(name);
  const factionName=factions[faction]?.name;
  return `<li class="hierarchy-rank-row rank-${index+1} ${player.player_id===self?'is-self':''}">
   <span class="hierarchy-place ${index<3?'is-medal':''}" style="--medal-x:${index*50}%">${index+1}</span>
   <div class="hierarchy-portrait">${portrait(player)}</div>
   <div class="hierarchy-row-copy">
    <div class="hierarchy-row-heading">
     <strong class="hierarchy-row-name"${globalThis.MareSocialUI?.playerMenuAttributes?.(player)||''}>${identity}</strong>
     <b class="hierarchy-row-title">${esc(MareHierarchy.title(faction,tier))}</b>
    </div>
    <div class="hierarchy-row-details">
     ${factionName?`<strong class="faction-label" data-faction="${esc(faction)}">${esc(factionName)}</strong>`:''}
     <span class="hierarchy-row-class">${esc(classNames[class_id]||'Aventureiro')}</span>
     <b class="hierarchy-row-level">Nv.&nbsp;${Number(level)||1}</b>
    </div>
   </div>
   <strong class="hierarchy-row-power"><span class="hierarchy-power-label">Poder</span><span>${Math.round(Number(power)||0).toLocaleString('pt-BR')}</span></strong>
  </li>`;
 }
 function playerSummary(game){
  const {factionId,hierarchyTier,displayTitles}=game;
  const title=MareHierarchy.title(factionId,hierarchyTier);
  const displayed=displayTitles?.options?.find(option=>option.id===displayTitles.selected)?.label??title;
  const factionLabel=globalThis.MareUI?.factionLabel(factionId)||esc(factions[factionId].name);
  return `<section class="hierarchy-summary" aria-label="Resumo do personagem">
   ${emblem(factionId)}
   <div class="hierarchy-summary-main"><small>${esc(game.name)} · Nv.&nbsp;${Number(game.level)||1}</small>
    <h2>${esc(title)}</h2><p>${factionLabel} <span aria-hidden="true">·</span> Patente atual ${hierarchyTier}/8</p></div>
   <div class="hierarchy-summary-bonus"><small>Bônus permanente</small><strong>+${MareHierarchy.bonus(hierarchyTier)}%</strong><span>nos atributos</span></div>
   <div class="hierarchy-displayed-title"><span>Título exibido <b>${esc(displayed)}</b></span>
    ${displayTitles?.options?.length>1?'<button type="button" data-profile-title>Trocar título</button>':''}</div>
  </section>`;
 }
 function tierNavigator(faction,tier,game){
  const own=faction===game.factionId,current=game.hierarchyTier;
  const labels={current:'Atual',unlocked:'Desbloqueado',next:'Próximo',locked:'Bloqueado',browse:'Consulta'};
  function rankState(entry){
   if(!own)return 'browse';
   if(entry===current)return 'current';
   if(entry<current)return 'unlocked';
   return entry===current+1&&entry!==8?'next':'locked';
  }
  return `<section class="hierarchy-track" aria-label="Progressão das patentes de ${esc(factions[faction].name)}">
   <div class="hierarchy-track-heading"><strong>Patentes</strong><span>Selecione uma insígnia para consultar</span></div>
   <ol>${MareHierarchy.titles[faction].map((name,i)=>{
    const target=i+1,state=rankState(target),marker=labels[state];
    return `<li><button type="button" data-hierarchy-tier="${target}" data-rank-state="${state}" title="${esc(name)} — ${marker}" aria-label="Patamar ${target}: ${esc(name)} (${marker})" aria-pressed="${target===tier}" ${own&&target===current?'aria-current="step"':''}>
     ${insignia(faction,target)}${state==='current'?'<span class="hierarchy-current-mark" aria-hidden="true">✓</span>':''}
    </button></li>`;
   }).join('')}</ol>
  </section>`;
 }
 function requirements(game,tier,actual,up){
  const base=MareHierarchy.levels[tier-1];
  if(!actual){
   const cost=MareHierarchy.costs[tier];
   return `<section class="hierarchy-requirements"><h3>Requisitos da patente consultada</h3><p>Nível mínimo <strong>${base}</strong></p>
      ${cost?`<p class="hierarchy-coin"><img src="${globalThis.MareItemArt?.path({id:252})||MareHierarchy.coin.icon_path}" alt="" width="32" height="32"> ${cost} Moedas do Comandante</p>`:''}
    ${tier===8?`<p class="hierarchy-locked">${MareHierarchy.lockedMessage}</p>`:''}</section>`;
  }
  if(up.state==='max')return '';
  const level=up.required,hasLevel=game.level>=level;
  const available=Math.max(0,Number(up.owned)||0),total=Math.max(available,Number(up.total)||0);
  const unavailable=total-available,missing=Math.max(0,up.cost-available);
  return `<section class="hierarchy-requirements" aria-label="Requisitos para promoção">
   <div class="hierarchy-requirement-line"><strong>Nível ${level}</strong><span class="hierarchy-condition" data-met="${hasLevel}">${hasLevel?'✓ Cumprido':'Pendente'}</span></div>
   ${hasLevel&&up.cost?'':`<div class="hierarchy-progress" role="progressbar" aria-label="Progresso de nível para promoção" aria-valuemin="${base}" aria-valuemax="${level}" aria-valuenow="${Math.max(base,Math.min(level,game.level))}"><i style="width:${Math.round(MareHierarchy.progress(tier,game.level)*100)}%"></i></div>`}
   ${up.cost?`<div class="hierarchy-requirement-line hierarchy-coin">
       <img src="${globalThis.MareItemArt?.path({id:252})||MareHierarchy.coin.icon_path}" alt="" width="32" height="32">
    <div class="hierarchy-coin-copy"><strong>Moedas do Comandante</strong></div>
    <b class="hierarchy-wallet-progress">${available} / ${up.cost}</b>
   </div>
   ${hasLevel?`<div class="hierarchy-progress hierarchy-coin-progress" role="progressbar" aria-label="Moedas disponíveis para a promoção" aria-valuemin="0" aria-valuemax="${up.cost}" aria-valuenow="${Math.min(available,up.cost)}"><i style="width:${100*Math.min(available/up.cost,1)}%"></i></div>` : ''}
   <p class="hierarchy-coin-status" id="hierarchy-coins"><span class="hierarchy-condition" data-met="${!missing}">${missing?`${missing===1?'Falta 1 moeda':`Faltam ${missing} moedas`}`:'✓ Cumprido'}</span>
    ${unavailable?`<small>${unavailable} ${unavailable===1?'indisponível (bloqueada ou reservada)':'indisponíveis (bloqueadas ou reservadas)'}</small>`:''}</p>`:''}
   ${up.state==='locked'?`<p class="hierarchy-locked">${MareHierarchy.lockedMessage}</p>`:''}
  </section>`;
 }
 function promotionReason(actual,up,view){
  if(!actual)return 'Retorne à sua patente para promover.';
  if(view.syncing)return 'Aguarde a validação do seu cargo.';
  if(view.busy)return 'Aguarde a sincronização do personagem.';
  switch(up.state){
   case 'level':return `Alcance o nível ${up.required} para avançar.`;
   case 'items':return '';
   case 'locked':return '';
   case 'max':return 'Você alcançou a patente máxima.';
   default:return '';
  }
 }
 function factionNavigator(faction){
  const labels={pirate:'Piratas',marine:'Marinha',revolutionary:'Revolucionários',government:'Governo Mundial'};
  return `<nav class="hierarchy-factions" aria-label="Consultar facção">${Object.entries(factions).map(([id,f])=>`<button type="button" data-hierarchy-faction="${id}" aria-label="Consultar ${esc(f.name)}" aria-pressed="${id===faction}">${emblem(id)}<span class="faction-label" data-faction="${id}">${labels[id]}</span></button>`).join('')}</nav>`;
 }
 function render({game,view={},message=''}){
  const faction=Object.hasOwn(factions,view.faction)?view.faction:game.factionId;
  const theme=factions[faction],tier=Math.max(1,Math.min(8,view.tier||game.hierarchyTier));
  const actual=faction===game.factionId&&tier===game.hierarchyTier;
  const up=actual&&view.promotion?view.promotion:MareHierarchy.next(tier,game.level);
  const state=view.status||'idle',board=view.board||[];
  const boardTitle=view.scope==='all'?'Todos os Mares':theme.plural;
  const enabled=actual&&up.state==='ready'&&!view.busy&&!view.syncing;
  const reason=promotionReason(actual,up,view);
  const actionLabel=view.syncing?'Validando patente…':view.busy?'Aguarde…':'Avançar de patente';
  const shownTier=actual?up.target:tier;
  return `<section class="hierarchy-panel" data-ranking="${!!view.showBoard}" style="--hierarchy-accent:${theme.color}">
   <nav class="hierarchy-pages" aria-label="Visualização">
    <button type="button" data-hierarchy-page="patente" aria-pressed="${!view.showBoard}">Patente</button>
    <button type="button" data-hierarchy-page="ranking" aria-pressed="${!!view.showBoard}">Top 10</button>
   </nav>
   ${factionNavigator(faction)}
   <div class="hierarchy-main">${playerSummary(game)}
    ${tierNavigator(faction,tier,game)}
    <section class="hierarchy-promotion honors-frame" data-consultation="${!actual}">
     <div class="hierarchy-title-pair"><section>${shownTier<=8?`<h3>${actual?'Próxima patente':'Patente consultada'}</h3>${plate(faction,shownTier)}`:'<p class="hierarchy-maximum" role="status">Patente máxima alcançada</p>'}
      ${shownTier<=8?`<p>Patamar ${shownTier}/8 <span aria-hidden="true">·</span> ${actual?`Atributos &nbsp;+${MareHierarchy.bonus(tier)}% <b>→ &nbsp;+${MareHierarchy.bonus(shownTier)}%</b>`:`+${MareHierarchy.bonus(shownTier)}% nos atributos`}</p>`:''}
      ${!actual&&up.target<=8?`<p class="hierarchy-consulted-next">Próxima: <strong>${esc(MareHierarchy.title(faction,up.target))}</strong></p>`:''}</section></div>
     ${requirements(game,tier,actual,up)}
     ${!actual?'<button type="button" class="honors-action" data-hierarchy-current>Voltar à minha patente</button>':up.state!=='max'?`<button type="button" class="honors-action promote" data-hierarchy-promote ${enabled?'':'disabled'} ${reason?'aria-describedby="hierarchy-promotion-reason"':up.state==='items'?'aria-describedby="hierarchy-coins"':''}>${actionLabel}</button>`:''}
     ${actual&&reason&&up.state!=='max'?`<p id="hierarchy-promotion-reason" class="hierarchy-promotion-reason">${esc(reason)}</p>`:''}
     <p class="honors-message" role="status">${esc(message)}</p>
    </section>
   </div>
 <aside class="hierarchy-board honors-frame"><header><h2>Top 10 <span>${esc(boardTitle)}</span></h2><button type="button" ${state==='local'?'hidden':''} data-hierarchy-scope="${view.scope==='all'?'faction':'all'}">${view.scope==='all'?'Só esta facção':'Todos os mares'}</button></header><div class="hierarchy-board-caption"><span>Ordem: patente, poder e nível</span><b>Poder</b></div>
 <ol class="hierarchy-ranking" aria-label="Ranking: ${esc(boardTitle)}">${state==='ready'?board.slice(0,10).map((p,i)=>row(p,i,game.hierarchyPlayerId)).join(''):''}</ol>
 ${state==='local'?'<p class="hierarchy-board-status" role="status">O ranking global está disponível no modo online.</p>':state==='loading'?'<p class="hierarchy-board-status" role="status">Consultando o ranking…</p>':state==='error'?'<div class="hierarchy-board-status" role="status"><strong>Ranking indisponível</strong><p>Não foi possível carregar os jogadores.</p><button type="button" data-hierarchy-retry>Tentar novamente</button></div>':state==='ready'&&!board.length?'<p class="hierarchy-board-status">Nenhum jogador registrado nesta facção.</p>':''}
 </aside></section>`;
 }
 function transition(faction,oldTier,newTier){return `<div class="hierarchy-transition"><figure>${plate(faction,oldTier)}<figcaption>Patamar ${oldTier}</figcaption></figure><span aria-hidden="true">»</span><figure>${plate(faction,newTier)}<figcaption>Patamar ${newTier}</figcaption></figure></div>`;}
 return {render,transition,insignia,plate,factions};
})();
if(typeof module!=='undefined')module.exports=MareHierarchyUI;
