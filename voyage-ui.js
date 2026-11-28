
'use strict';
/* Presentation only: destinations/progression are supplied by their canonical systems. */
((root)=>{
 const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const art=id=>'assets/ui/voyage-hd/'+id+'.png';
 const regionalIllustrations=new Set(['enies-lobby','thriller-bark','sabaody','marineford']);
 const regionalArt=id=>regionalIllustrations.has(id)?'assets/ui/voyage-hd/'+id+'-hd.webp':null;
 const locationArt=i=>regionalArt(i.region)||i.thumbnail||art(i.id);
 const archipelago=root.MareArchipelago||(typeof module!=='undefined'?require('./archipelago.js'):null);
 const behavior=root.MareMonsterBehavior||(typeof module!=='undefined'?require('./monster-behavior.js'):null);
 const monsters=root.MareMonsterCatalog||(typeof module!=='undefined'?require('./monster-catalog.js'):null);
 const hunts=root.MareHunt||(typeof module!=='undefined'?require('./hunt-system.js'):null);
 const fragmentRules=(root.MareForge||(typeof module!=='undefined'?require('./forge-system.js'):null))?.mapFragmentRules;
 const icon=(id,cls='')=>`<img class="expedition-icon ${cls}" src="assets/ui/inventory-final/icons/${id}.png" alt="">`;
 const range=r=>r[0]===r[1]?String(r[0]):r.join('–');
 const coords={
  'east-blue':[[24,27],[70,27],[29,47],[74,47],[24,67],[69,67],[31,87],[75,87]],
  skypiea:[[25,35],[75,35],[25,68],[75,68]],
  'enies-lobby':[[25,28],[75,28],[25,55],[75,55],[50,80]],
  'thriller-bark':[[25,35],[75,35],[25,70],[75,70]],
  sabaody:[[25,35],[75,35],[25,70],[75,70]],
  marineford:[[25,28],[75,28],[25,55],[75,55],[25,82],[75,82]],
  alabasta:[[25,28],[69,28],[33,54],[75,54],[27,80],[69,80]]
 };
 const names={'east-blue':'Mares infinitos, grandes aventuras.',alabasta:'Areias, intrigas e um reino em crise.',skypiea:'Além das nuvens, novos horizontes.','enies-lobby':'Atravesse os portões da ilha judiciária.','thriller-bark':'Explore os jardins, as ruínas e as sombras.',sabaody:'Novas caçadas entre mangues e bolhas.',marineford:'Enfrente os combatentes da grande batalha.'};
 function monster(type,label,cls=''){
  return `<div class="expedition-monster ${cls}" data-state="loading"><canvas width="480" height="320" data-expedition-monster="${E(type)}" role="img" aria-label="${E(label)}"></canvas><span class="expedition-art-status" role="status">Carregando adversário…</span></div>`;
 }
 function location(i,cls=''){
  return `<img class="voyage-location ${cls}" src="${E(locationArt(i))}" alt="Paisagem de ${E(i.name)}" data-location-art>`;
 }
 const backToIslands='<button type="button" class="dungeon-back" data-voyage-back>← Voltar às ilhas</button>';
 function adversaries(area){
  const route=hunts.get(area),roster=new Map();
  for(const {type} of behavior.slots(area)){
   const enemy=type==='boss'?Object.values(monsters).find(entry=>entry.area===area&&entry.name===route?.boss):monsters[type];
   if(!enemy)continue;
   const level=type==='boss'?route.bossLevel:enemy.level;
   roster.set(enemy.id+':'+level,{id:enemy.id,name:enemy.name,level});
  }
  return [...roster.values()];
 }
 function enemyBanner(enemy){
  const file=enemy.id==='helmeppo'?'helmeppo-faixa.webp':'banners/'+enemy.id+'.webp';
  return `<li class="voyage-adversary voyage-enemy-banner" data-monster-id="${E(enemy.id)}">
   <img src="assets/ui/voyage-hd/${E(file)}" alt="" width="720" height="144" data-voyage-portrait>
   <div class="voyage-enemy-caption"><strong>${E(enemy.name)}</strong><span class="voyage-enemy-level">Nv. ${enemy.level}</span></div>
   <span class="voyage-portrait-error" hidden>Retrato indisponível</span>
  </li>`;
 }
 function destinationDetails(island,region,canTravel,xp){
  const enemies=adversaries(island.area);
  const help=xp<1
   ?'Seu nível já liberou uma caçada mais avançada. Nesta ilha anterior, você recebe metade da experiência base dos abates.'
   :'Esta ilha rende a experiência base completa. Quando seu nível liberar uma caçada mais avançada, os mapas anteriores passam a render metade.';
  const items=entries=>entries.map(([src,label,meta])=>`<li><img src="assets/${src}" width="24" height="24" alt=""><span>${label}${meta?'<small>'+meta+'</small>':''}</span></li>`).join('');
  const rewards=items([['ui/boss-dungeons/berry-reward.png','Berry'],['ui/contracts-hd/xp.png','Experiência']]);
  const drops=[['ui/inventory-final/icons/equipment.png','Equipamentos da classe'],['ui/items-hd/potion.png','Poções']];
  if(fragmentRules&&enemies.some(e=>e.level>=fragmentRules.dMinLevel)){
   const ranks=enemies.some(e=>e.level>=fragmentRules.cMinLevel)?'Ranks D e C':'Rank D';
   drops.push(['quest-dungeons/akuma-fragment.png','Fragmentos de Akuma',ranks]);
  }
  return `<header class="voyage-destination-header">
   <div><span class="voyage-destination-region">${E(region.name)}</span>${backToIslands}</div>
   <div><h3 id="dungeonName" tabindex="-1">${E(island.name)}</h3><span class="voyage-destination-access" data-available="${!!canTravel}">${canTravel?'Disponível':island.area?'Bloqueado':'Em breve'}</span></div></header>
   ${location(island,'voyage-detail-location')}
   <dl class="voyage-destination-levels"><div><dt>Nível recomendado</dt><dd>${range(island.recommended)}</dd></div><div><dt>Entrada</dt><dd>${island.area?'Nv. '+island.minLevel+'+':'Em breve'}</dd></div></dl>
   <ul class="voyage-enemy-roster" aria-label="Monstros do mapa">${enemies.length?enemies.map(enemyBanner).join(''):'<li>Adversário indisponível</li>'}</ul>
   ${canTravel&&xp!==null?`<div class="voyage-destination-xp" data-reduced="${xp<1}"><span>XP da caçada</span><button type="button" class="voyage-xp-help" data-voyage-xp-help data-help-text="${E(help)}" aria-label="Entenda a XP da caçada"><span aria-hidden="true">i</span></button><strong>${Math.round(xp*100)}%</strong></div>`:''}
   ${island.area?`<div class="voyage-destination-loot"><section aria-label="Recompensas"><h4>Recompensas</h4><ul>${rewards}</ul></section><section aria-label="Drops possíveis"><h4>Drops possíveis</h4><ul>${items(drops)}</ul></section></div>`:''}
   <details class="voyage-destination-about"><summary>Sobre esta ilha</summary><p>${E(island.description)}</p></details>`;
 }
 function voyage({region,regions,islands,selected,game,canTravel,scene,travelReady=true,huntXpMultiplier=null}){
  const backdrop=regionalArt(region.id);
  const points=coords[region.id]||[];
  const tabs=`<nav id="voyageRegionTabs" class="voyage-region-tabs" role="tablist" aria-label="Regiões do arquipélago">${regions.map(r=>{
   const destinations=archipelago.list(r.id).filter(i=>i.area);
   const available=destinations.some(i=>archipelago.canTravel(i.id,game.level));
   const description=available?'Viagem disponível':r.locked?'Região bloqueada':destinations.length?'Viagem a partir do nível '+Math.min(...destinations.map(i=>i.minLevel)):'Ainda sem destinos';
   return `<button type="button" role="tab" id="voyage-tab-${r.id}" data-voyage-region="${r.id}" data-available="${available}" aria-selected="${r.id===region.id}" aria-controls="voyageRegionContent" aria-description="${E(description)}" title="${E(description)}" ${r.locked?'disabled':''}><img class="voyage-region-emblem" src="assets/ui/voyage-hd/${r.id}-botao.webp" alt="" width="32" height="32"><span>${E(r.name)}</span><i aria-hidden="true"></i></button>`;
  }).join('')}</nav>`;
  const routes=points.length?`<svg class="voyage-routes" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${points.map(p=>p.join(',')).join(' ')}" class="route-shadow"/><polyline points="${points.map(p=>p.join(',')).join(' ')}"/>${points.map(([x,y])=>`<circle cx="${x}" cy="${y}" r=".8"/>`).join('')}</svg>`:'';
  const cards=islands.map((i,n)=>{
   const [x,y]=points[n]||[50,50];
   return `<button type="button" class="archipelago-island" style="--map-x:${x}%;--map-y:${y}%" data-island="${E(i.id)}" data-current="${scene==='hunt'&&game.area===i.area}" aria-pressed="${i.id===selected?.id}"><b class="voyage-order" aria-hidden="true">${n+1}</b>${location(i)}<span class="archipelago-island-copy"><strong>${E(i.name)}</strong><span class="voyage-level">Nv. ${range(i.recommended)}</span></span>${!i.area?'<small class="voyage-card-state">Em desenvolvimento</small>':scene==='hunt'&&game.area===i.area?'<small class="voyage-card-state">Você está aqui</small>':''}</button>`;
  }).join('');
  const details=selected?`<section class="dungeon-details expedition-panel voyage-destination-panel" aria-labelledby="dungeonName"><div class="voyage-detail-scroll">${destinationDetails(selected,region,canTravel,huntXpMultiplier)}</div><button type="button" class="dungeon-travel expedition-primary" data-travel-island="${selected.id}" ${selected.area?`data-travel-area="${selected.area}" data-area="${selected.area}"`:''} ${canTravel&&travelReady?'':'disabled'}>${icon('anchor')}${!selected.area?'Área em desenvolvimento':!canTravel?'Requer personagem Nv. '+selected.minLevel:!travelReady?'Aguardando conexão para viajar':'Viajar para '+E(selected.name)}</button></section>`:`<aside class="dungeon-placeholder expedition-panel"><img src="assets/ui/contracts-hd/monthly.png" alt=""><h3>${islands.length?'Escolha sua próxima ilha':E(region.name)}</h3><p>${islands.length?'Selecione um destino no mapa para conhecer o local, seus adversários e os preparativos da viagem.':'Novas ilhas em breve. Esta região ainda não possui destinos disponíveis.'}</p><small>${islands.length?islands.length+' destinos · '+E(region.name):'Nenhum destino cadastrado'}</small></aside>`;
  return {tabs,body:`<section id="voyageRegionContent" role="tabpanel" aria-labelledby="voyage-tab-${region.id}" class="voyage-window archipelago-window ${selected?'has-selection':''}" data-region="${region.id}"><div class="voyage-overview voyage-map"${backdrop?` style="--voyage-regional-art:url('${backdrop}')"` :''}><header class="voyage-region-plaque"><small>Mapa do Arquipélago</small><h3>${E(region.name)}</h3><p>${names[region.id]||''}</p></header>${routes}<div class="archipelago-islands">${cards||'<div class="voyage-empty"><span aria-hidden="true">✦</span><h3>Além das nuvens</h3><p>Novas rotas em breve.</p></div>'}</div><small class="voyage-map-legend">${islands.length?'Selecione uma ilha · Confirme a viagem nos detalhes':'Região futura · Sem viagens disponíveis'}</small></div>${details}</section>`};
 }
 function prison({system:P,game,floor,enemy,activeFloor=null,pending=false,preparationFailed=false,active=false}){
  const p=game.impelDown,max=P.unlockedThrough(game),boss=P.isBossFloor(floor),reward=P.rewardFor(floor),completed=p.cleared>=floor;
  const known=enemy?.floor===floor,unlocked=P.canInspect(game,floor),enter=P.canEnter(game,floor)&&!active&&!preparationFailed&&known;
  const status=!unlocked?'Bloqueado':completed?'Concluído · somente inspeção':activeFloor===floor?'Tentativa em andamento':'Próximo andar liberado';
  const portrait=known?monster(enemy.type,enemy.name,'prison-hero-monster'):'<div class="prison-unknown"><strong>?</strong><p>'+(!unlocked?'Conclua os andares anteriores.':'Adversário não registrado para este andar.')+'</p></div>';
  const action=pending?'<button type="button" class="expedition-primary" data-prison-retry>Salvar conclusão</button>':preparationFailed?'<button type="button" class="expedition-primary" data-prison-prepare>Tentar salvar encontro</button>':active&&activeFloor===floor&&!completed?`<button type="button" class="expedition-primary" data-prison-continue>Continuar no andar ${floor}</button>`:`<button type="button" class="expedition-primary prison-enter" data-prison-enter ${enter?'':'disabled'}>${icon('anchor')}${completed?'Andar concluído':active?'Expedição em andamento':!unlocked?'Andar bloqueado':'Entrar no andar '+floor}</button>`;
  return `<section class="prison-window">
   <nav class="prison-floor-list expedition-panel" aria-label="Andares de Impel Down"><h3>Andares</h3><small>Concluídos: ${p.cleared} / ${P.FLOOR_COUNT}</small><div class="prison-floor-scroll">${Array.from({length:P.FLOOR_COUNT},(_,n)=>{const f=n+1,done=f<=p.cleared,locked=!P.canInspect(game,f);return `<button type="button" data-prison-floor="${f}" data-status="${done?'completed':locked?'locked':'available'}" data-boss="${P.isBossFloor(f)}" aria-pressed="${f===floor}" ${locked?'disabled':''}><span>Andar ${f}</span><span aria-hidden="true">${done?'✓':locked?icon('lock'):P.isBossFloor(f)?'♛':'➜'}</span><small>${P.isBossFloor(f)?'Chefe':done?'Concluído':locked?'Bloqueado':'Disponível'}</small></button>`;}).join('')}</div></nav>
   <section class="prison-stage-panel"><header class="prison-floor-selector"><button type="button" data-prison-step="-1" aria-label="Andar anterior" ${floor<=1?'disabled':''}>◀</button><div aria-live="polite"><h3 id="prisonFloorTitle">Andar ${floor}</h3><small>${boss?'Andar de chefe':'Andar normal'}</small></div><button type="button" data-prison-step="1" aria-label="Próximo andar" ${floor>=max?'disabled':''}>▶</button></header><div class="prison-cell">${portrait}<div class="prison-enemy-caption"><strong>${known?E(enemy.name):'Adversário desconhecido'}</strong><small>${known?'Nv. '+floor+(enemy.placeholder?' · Guardião provisório':''):'Encontro ainda não definido'}</small></div></div></section>
   <aside class="prison-information expedition-panel"><div class="prison-info-scroll"><h3>Informações do andar</h3><dl><div><dt>Andar selecionado</dt><dd>${floor}</dd></div><div><dt>Tipo</dt><dd>${boss?'Chefe':'Normal'}</dd></div><div><dt>Condição de vitória</dt><dd>Derrote o inimigo</dd></div><div><dt>Estado</dt><dd>${status}</dd></div>${activeFloor?`<div><dt>Tentativa atual</dt><dd>Andar ${activeFloor}</dd></div>`:''}</dl><p>${known?enemy.placeholder?'Guardião provisório. Os chefes específicos serão definidos futuramente.':'Adversário preparado. A entrada preserva este mesmo encontro.':completed?'A conclusão foi preservada. Este encontro antigo não possui registro de adversário.':'O encontro será apresentado quando este andar estiver liberado.'}</p></div><div class="prison-entry">${action}<small>${preparationFailed?'Não foi possível salvar. Nenhuma batalha foi iniciada.':completed?'Apenas inspeção.':status}</small></div>${active?'<button type="button" class="dungeon-back" data-prison-exit>Voltar ao porto</button>':''}</aside>
   <div class="prison-bottom-panels">
    <section class="expedition-panel prison-enemy-summary"><h3>Inimigo do andar</h3>${known?monster(enemy.type,enemy.name,'prison-small-monster'):'<span class="prison-question">?</span>'}<strong>${known?E(enemy.name):'Não registrado'}</strong><p>${known?'Um adversário · Nv. '+floor:completed?'Inspeção de andar concluído.':'Avance para descobrir o adversário.'}</p></section>
    <section class="expedition-panel prison-first-clear"><h3>Primeira conquista</h3>${reward?`<img src="assets/ui/items-hd/pearl-box-${reward.level}.png" alt="Caixa de Pérolas Nível ${reward.level}"><strong>1× Caixa de Pérolas Nível ${reward.level}</strong><p>${p.claimed.includes(floor)?'Recebida':completed?'Pendente · Libere espaço e resgate nos marcos.':'Uma única vez na primeira conclusão deste andar.'}</p>`:`<img src="assets/ui/inventory-final/icons/unlock.png" alt=""><strong>${floor<P.FLOOR_COUNT?'Abre o próximo portão':'Último andar'}</strong><p>${floor>50?'Recompensas acima do andar 50 ainda serão definidas.':'Este andar não concede caixa de marco.'}</p>`}</section>
    <section class="expedition-panel prison-rules"><h3>Regras da prisão</h3><ul><li>Um adversário por andar. Subida automática após a vitória.</li><li>Vida restaurada ao iniciar. Energia e recargas são mantidas.</li><li>Derrota: nova tentativa no mesmo andar, contra o mesmo inimigo.</li></ul><details><summary>Recompensas e progressão</summary><p>Cada primeira vitória concede uma caixa. Mochila cheia mantém o prêmio pendente. Andares 1–14 concedem nível 1, 15–29 concedem nível 2 e a partir do 30 a caixa é nível 3.</p></details></section>
    <section class="expedition-panel prison-milestones"><h3>Marcos de progressão</h3><div>${P.milestones.map(f=>{const reward=P.rewardFor(f);return `<article data-prison-milestone="${f}" data-status="${p.claimed.includes(f)?'claimed':p.cleared>=f?'pending':'future'}"><b>Andar ${f}</b><img src="assets/ui/items-hd/pearl-box-${reward.level}.png" alt=""><span>1× Caixa de Pérolas Nível ${reward.level}<small>${p.claimed.includes(f)?'Recebido':p.cleared>=f?'Pendente':'A conquistar'}</small></span>${p.cleared>=f&&!p.claimed.includes(f)?`<button type="button" data-prison-claim="${f}">Resgatar</button>`:''}</article>`;}).join('')}</div></section>
   </div></section>`;
 }
 let revision=0,timer=null;
 function unmount(){revision++;clearTimeout(timer);timer=null;}
 function hydrate(container,draw){
  unmount();const own=revision,started=Date.now();
  for(const img of container.querySelectorAll('[data-location-art]'))img.addEventListener('error',()=>{img.hidden=true;img.parentElement.dataset.artError='true';img.insertAdjacentHTML('afterend','<span class="voyage-image-error">Ilustração indisponível</span>');},{once:true});
  for(const img of container.querySelectorAll('[data-voyage-portrait]')){
   const unavailable=()=>{img.hidden=true;img.parentElement.querySelector('.voyage-portrait-error').hidden=false;};
   if(img.complete&&!img.naturalWidth)unavailable();
   else img.addEventListener('error',unavailable,{once:true});
  }
  const canvases=[...container.querySelectorAll('[data-expedition-monster]')];
  function paint(){
   if(own!==revision||!container.isConnected)return;
   let waiting=false;
   for(const c of canvases){
    if(!c.isConnected||c.dataset.ready)continue;
    const state=draw(c.getContext('2d'),c.dataset.expeditionMonster,c.width,c.height),frame=c.parentElement;
    if(state==='ready'){c.dataset.ready='true';frame.dataset.state='available';frame.querySelector('.expedition-art-status').textContent='';}
    else if(state==='unavailable'||Date.now()-started>8000){frame.dataset.state='unavailable';frame.querySelector('.expedition-art-status').textContent='Arte do adversário indisponível';}
    else waiting=true;
   }
   if(waiting)timer=setTimeout(paint,80);
  }paint();
 }
 root.MareVoyageUI={voyage,prison,hydrate,unmount,range,coords};
 if(typeof module!=='undefined')module.exports=root.MareVoyageUI;
})(globalThis);
