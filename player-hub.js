'use strict';
/* Central do Navegante: presentation only. Game rules, appearance and item data stay shared. */
((root)=>{
 const E=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const discordUrl='https://discord.gg/uRnP79cp7h';
 const KEY='mare-partida-player-ui-v1',defaults={quality:'high',density:'standard',motion:'normal',largerText:false,hudMinimized:false,chatExpanded:null,tutorialStatus:'',hudPositions:{}};
 const values={quality:['high','low'],density:['standard','compact'],motion:['normal','reduced'],tutorialStatus:['','complete','dismissed'],chatExpanded:[null,true,false]};
 let prefs={...defaults},journal=[],journalState='idle',ctx=null,redraw=()=>{},setReducedFX=()=>{},drawPortrait=()=>false;
 let journalOwner=null,serverJournal=[],journalRequest=null,journalCursor=null,journalRefreshAt=0,journalArchived=false;
 let journalPage=null,journalReader=null,profileRanking=null;
 let selectedJournal='all',settingsTab='geral',settingsExpanded='',profileTab='overview',portraitFrame=0;
 const profileBanners=[{id:'ocean',label:'Azul'},{id:'ember',label:'Vermelho'},{id:'forest',label:'Verde'}];
 const profileBanner=id=>profileBanners.some(banner=>banner.id===id)?id:'ocean';
 let setProfileBanner=async()=>false,bannerRequest=null,bannerOwner=null,bannerStatus='';
 function readPreferences(raw){
  prefs={...defaults};
  if(raw&&typeof raw==='object')for(const k of Object.keys(defaults))if(k==='hudPositions'?raw[k]&&typeof raw[k]==='object'&&!Array.isArray(raw[k]):typeof defaults[k]==='boolean'?typeof raw[k]==='boolean':values[k]?.includes(raw[k]))prefs[k]=raw[k];
 }
 try{readPreferences(JSON.parse(localStorage.getItem(KEY)||'null'));}catch(_){}
 const fmt=n=>n!==null&&n!==undefined&&Number.isFinite(Number(n))?Math.round(Number(n)).toLocaleString('pt-BR'):'Não registrado';
 const date=n=>Number(n)>0&&Number.isFinite(new Date(Number(n)).getTime())?new Date(Number(n)).toLocaleDateString('pt-BR'):'Não registrado';
 const clock=s=>s!==null&&s!==undefined&&Number.isFinite(Number(s))?Math.floor(Math.max(0,s)/3600)+' h '+Math.floor(Math.max(0,s)%3600/60)+' min':'Não registrado';
 const art={
  compass:'assets/ui/contracts-hd/monthly.png',calendar:'assets/ui/contracts-hd/weekly.png',
  gear:'assets/ui/inventory-final/icons/equipment.png',eye:'assets/ui/character-studio/controls/eyeStyle.png?v=alpha-native-v1',
  power:'assets/ui/inventory-final/icons/power.png',attack:'assets/ui/inventory-final/icons/attack.png',
  shirt:'assets/ui/inventory-final/icons/shirt.png',anchor:'assets/ui/inventory-final/icons/anchor.png',
  bag:'assets/ui/inventory-final/icons/bag.png',strength:'assets/ui/character-studio/attributes/strength.png'
 };
 const cell={flag:0,music:1,star:2,swords:3,news:4,hourglass:5,crown:6,bubble:7};
 function icon(name){return art[name]?'<img class="captain-icon" src="'+art[name]+'" alt="" draggable="false">':'<span class="captain-icon captain-gold-icon" style="--ci-x:'+((cell[name]||0)%4)+';--ci-y:'+Math.floor((cell[name]||0)/4)+'" aria-hidden="true"></span>';}
 const button=(name,key,active,ico)=>'<button type="button" data-captain-tab="'+key+'" aria-pressed="'+(active===key)+'">'+(ico?icon(ico):'')+'<span>'+E(name)+'</span></button>';
 function apply(){document.documentElement.dataset.mareDensity=prefs.density;document.documentElement.dataset.mareMotion=prefs.motion;document.documentElement.dataset.mareText=prefs.largerText?'large':'regular';setReducedFX(prefs.quality==='low');
 }
 function store(patch){
  Object.assign(prefs,patch);
  if(!root.MareAccountPreferences?.save(patch)){
   try{localStorage.setItem(KEY,JSON.stringify(prefs));}catch(_){}
  }
  apply();
 }
 function redrawJournal(){
  const news=document.querySelector('#dialogBody .captain-news');
  if(!news)return;
  const scroll=news.scrollTop,more=document.activeElement?.matches('[data-journal-more]');
  redraw();
  const refreshed=document.querySelector('#dialogBody .captain-news');
  if(refreshed)refreshed.scrollTop=scroll;
  if(more)refreshed?.querySelector('[data-journal-more]')?.focus({preventScroll:true});
 }
 function getServerJournal(before=null){
  const session=ctx.online&&root.MareGameSession,id=session?.data?.character?.id??null;
  if(journalOwner!==id){
   journalOwner=id;serverJournal=[];journalRequest=null;journalCursor=null;journalRefreshAt=0;journalArchived=false;
  }
  if(!id||journalRequest||(!before&&Date.now()<journalRefreshAt))return;
  const params=new URLSearchParams({view:'journal'});
  if(before)params.set('before',before);
  const request={};
  journalRequest=request;
  session.api('/v1/characters/'+encodeURIComponent(id)+'/social?'+params).then(data=>{
   if(journalRequest!==request||!Array.isArray(data?.updates))return;
   const updates=data.updates.filter(x=>x?.type==='update'&&typeof x.id==='string'&&typeof x.title==='string');
   if(before){
    const known=new Set(serverJournal.map(x=>x.id));
    serverJournal.push(...updates.filter(x=>!known.has(x.id)));
    journalArchived=true;
   }else{
    const current=new Set(updates.map(x=>x.id));
    serverJournal=journalArchived?[...updates,...serverJournal.filter(x=>!current.has(x.id))]:updates;
   }
   if(before||!journalArchived)journalCursor=typeof data.nextCursor==='string'?data.nextCursor:null;
  }).catch(()=>{}).finally(()=>{
   if(journalRequest!==request)return;
   journalRequest=null;journalRefreshAt=Date.now()+60_000;redrawJournal();
  });
 }
 function getJournal(){
  getServerJournal();
  if(journalState!=='idle')return;journalState='loading';
  fetch(new URL('journal-feed.json',document.baseURI).href,{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('journal-http');return r.json();}).then(data=>{
   journal=Array.isArray(data)?data.filter(x=>x&&typeof x.title==='string'&&['event','update','notice'].includes(x.type)).slice(0,60):[];journalState='ready';
  }).catch(()=>{journal=[];journalState='error';}).finally(redrawJournal);
 }
 function journalItem(x){
  const published=x.publishedAt&&Date.parse(x.publishedAt);
  const dateText=Number.isFinite(published)?new Date(published).toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'}):x.date||'';
  const status=x.readAt?'Lida':x.isNew?'Nova':'';
  return '<article class="captain-news-item" data-patch-id="'+E(x.id||'')+'"><div class="captain-news-meta"><span class="captain-tag">'+E(({event:'EVENTO',update:'ATUALIZAÇÃO',notice:'AVISO'})[x.type])+'</span>'+
   (x.version?'<span>Versão '+E(x.version)+'</span>':'')+(status?'<span>'+status+'</span>':'')+
   '<time'+(Number.isFinite(published)?' datetime="'+new Date(published).toISOString()+'"':'')+'>'+E(dateText)+'</time></div>'+
   '<h3>'+E(x.title)+'</h3><p>'+E(x.summary||'').replace(/\r?\n/g,'<br>')+'</p></article>';
 }
 const betaJournalPrice=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
 let betaQuote=null;
 function journalPrice(session,id){
  if(!betaQuote||betaQuote.id!==id||(!betaQuote.loading&&Date.now()-betaQuote.at>60_000)){
   const q=betaQuote={id,loading:true,value:null,at:Date.now()};
   if(typeof session?.api==='function')session.api('/v1/beta-supporter').then(offer=>{
    if(offer?.enabled&&Number.isSafeInteger(offer.amountCents)&&offer.amountCents>0)q.value=betaJournalPrice.format(offer.amountCents/100);
   }).catch(()=>{}).finally(()=>{
    q.loading=false;const field=document.querySelector?.('[data-journal-price]');
    if(betaQuote===q&&field)field.textContent=q.value||'Oferta indisponível';
   });
   else q.loading=false;
  }
  return betaQuote.value||(betaQuote.loading?'Consultando preço…':'Oferta indisponível');
 }
 const welcomeKey=id=>'kaizoku-jornal-entrada:'+id;
 function welcomeHidden(id){
  const preferences=root.MareAccountPreferences?.snapshot();
  if(preferences)return preferences.skipWelcome===true;
  try{return !!id&&localStorage.getItem(welcomeKey(id))==='1';}
  catch{return false;}
 }
 function invalidateJournal(){
  journalRequest=null;journalRefreshAt=0;
  if(ctx?.online&&journalPage==='news'&&document.querySelector('#dialogBody .captain-news'))getServerJournal();
 }
 let markingPatch=null;
 async function acknowledgePatch(){
  const top=serverJournal.find(x=>/^patch-[a-f0-9-]{36}$/.test(x.id)&&!x.readAt);
  const session=root.MareGameSession,id=session?.data?.character?.id;
  if(!top||journalOwner!==id||!id||markingPatch||document.hidden||journalPage!=='news'||!['all','update'].includes(selectedJournal))return;
  const node=document.querySelector('#dialogBody [data-patch-id="'+top.id+'"]');
  if(!node?.getClientRects().length)return;
  const request=top.id.slice(6);
  markingPatch=request;
  try{
   await session.api('/v1/characters/'+encodeURIComponent(id)+'/port-chat/read',{channel:'journal',messageId:request});
   if(id!==session.data?.character?.id)return;
   top.readAt=new Date().toISOString();top.isNew=false;
   root.dispatchEvent(new CustomEvent('mare-patch-read',{detail:request}));
   redrawJournal();
  }catch{/* A failed receipt stays unread until the next visit. */}
  finally{markingPatch=null;}
 }
 function selectJournalPage(page){if(page==='news'){selectedJournal='update';invalidateJournal();}journalPage=page==='welcome'?'welcome':'news';}
 function journalWindow(){
  const id=ctx.online&&root.MareGameSession?.data?.character?.id;
  if(!id)return journalHTML();
  const sections=[['welcome','Bem-vindo'],['news','Atualizações']];
  if(journalReader!==id){
   if(journalReader||!journalPage)journalPage=welcomeHidden(id)?'news':'welcome';
   journalReader=id;
  }
  const navigation=sections.map(([key,label])=>'<button type="button" data-journal-page="'+key+'" aria-pressed="'+(journalPage===key)+'">'+label+'</button>').join('');
  const welcome=journalPage!=='welcome'?'':'<article class="journal-welcome" aria-labelledby="journal-greeting">'+
   '<header class="journal-cover"><img src="assets/ui/journal-v4/morgan.webp" alt="" width="760" height="245" decoding="async"><div><h2 id="journal-greeting">Bem-vindo a bordo!</h2><p>Explore sete classes, descubra rotas de caça e encontre sua tripulação antes do lançamento.</p></div></header>'+
   '<div class="journal-offers"><section class="journal-offer"><div class="journal-offer-heading"><img src="assets/ui/journal-v4/luffy.webp" width="84" height="84" alt="Visual Completo do Luffy" decoding="async"><div><h3>Passe de Apoiador</h3><strong data-journal-price>'+E(journalPrice(root.MareGameSession,id))+'</strong></div></div>'+
   '<ul><li>Visual do Luffy e título Apoiador</li><li>30 dias de VIP</li><li>10 boosters de XP + 10 de drop</li></ul>'+
   '<details><summary>O que fica no lançamento?</summary><p>O título é permanente. Você conserva os boosters restantes e os dias de VIP disponíveis. Cada booster dura uma hora. O visual é negociável e fica com seu dono.</p></details></section>'+
   '<section class="journal-offer"><div class="journal-offer-heading"><img src="assets/ui/journal-v4/coroa.webp" width="84" height="84" alt="" decoding="async"><div><h3>VIP</h3><strong>+20% de XP</strong></div></div>'+
   '<ul><li>7 dias · 10 Kairoseki</li><li>30 dias · 20 Kairoseki</li></ul><details><summary>Vantagens no porto</summary><p>Enquanto o VIP estiver ativo, você pode mudar sua aparência e fundar uma tripulação pagando a taxa de fundação.</p></details></section></div>'+
   '<div class="journal-votes"><a href="https://topidle.com/jogo/kaizoku-idle-2d-18a28a?votar=1&amp;playerIdentifier='+encodeURIComponent(id)+'" target="_blank" rel="noopener noreferrer">Votar no TopIdle ↗</a><a href="https://idlescore.com/votar/kaizoku-idle-2d?player='+encodeURIComponent(id)+'" target="_blank" rel="noopener noreferrer">Votar no IdleScore ↗</a><p>Receba um booster de +50% de XP por 1 hora no Correio.</p></div></article>';

  return '<div class="journal-window"><nav class="journal-sections" aria-label="Seções do Jornal">'+navigation+'<a class="journal-discord" href="'+discordUrl+'" target="_blank" rel="noopener noreferrer">Discord ↗</a></nav>'+
   (journalPage==='welcome'?welcome:journalHTML())+
   '<label class="journal-optout"><input type="checkbox" data-journal-optout'+(welcomeHidden(id)?' checked':'')+'> Não mostrar novamente ao entrar</label></div>';
 }
 function journalHTML(){
  if(serverJournal.length&&typeof queueMicrotask==='function')queueMicrotask(acknowledgePatch);
  getJournal();const tabs=[['all','Tudo','news'],['event','Eventos','calendar'],['update','Atualizações','gear'],['notice','Avisos','flag']];
  const onlineIds=new Set(serverJournal.map(x=>x.id));
  const items=[...serverJournal,...journal.filter(x=>!onlineIds.has(x.id))].filter(x=>selectedJournal==='all'||x.type===selectedJournal);
  const more=journalCursor&&['all','update'].includes(selectedJournal)?'<button type="button" class="dialog-button" data-journal-more'+(journalRequest?' disabled':'')+'>Carregar mais atualizações</button>':'';
  return '<section class="captain-journal" data-captain-journal><header class="captain-editorial"><div class="captain-editorial-copy"><small>NOTÍCIAS OFICIAIS DO KAIZOKU IDLE</small><h2>Jornal do <b>Morgan</b></h2><p>Eventos · Atualizações · Avisos</p></div><img src="'+(ctx.online?'assets/ui/journal-v4/editorial.webp':'assets/ui/captain-hd/morgan-approved.png')+'" alt="Morgan trazendo o jornal a bordo de um navio" class="captain-morgan" draggable="false"></header>'+
   '<nav class="captain-tabs" aria-label="Categorias do jornal">'+tabs.map(([id,name,i])=>button(name,id,selectedJournal,i).replace('data-captain-tab','data-journal-tab')).join('')+'</nav>'+
   '<div class="captain-news">'+(items.length?items.map(journalItem).join(''):'<div class="captain-empty">'+icon('news')+'<h3>'+(journalState==='loading'||journalRequest?'Carregando o jornal…':journalState==='error'?'Jornal indisponível no momento':'Nenhuma publicação nesta categoria')+'</h3><p>'+(journalState==='error'?'Não foi possível consultar as publicações.':'Os avisos publicados aparecerão aqui.')+'</p></div>')+more+'</div></section>';
 }
 function field(label,value,i='',key=''){return '<div class="captain-fact">'+(i?icon(i):'')+'<div><small>'+E(label)+'</small><strong'+(key?' data-profile-value="'+key+'"':'')+'>'+E(value)+'</strong></div></div>';}
 const sectionHead=(title,note,i)=>'<header class="captain-section-head">'+icon(i)+'<h3>'+E(title)+'</h3>'+(note?'<p>'+E(note)+'</p>':'')+'</header>';
 function title(g){return ctx.title||root.MareHierarchy?.title?.(g.factionId,g.hierarchyTier)||'Aventureiro';}
 function metricValues(g,s){return {level:fmt(g.level),className:ctx.className||g.classId,power:fmt(s.power),play:ctx.online&&!g.onlineMetrics?'Não registrado':clock(g.totalPlay),created:date(g.created),title:title(g),bounty:ctx.bounty!=null?fmt(ctx.bounty)+' Berry':'—'};}
 function rankingLabel(){
  if(!ctx.online)return 'Só no online';
  return profileRanking&&profileRanking.id===ctx.game.characterId?profileRanking.text:'Consultando…';
 }
 async function loadProfileRanking(){
  const output=document.querySelector('[data-profile-ranking-value]');
  const id=ctx.game.characterId;
  if(!output||!ctx.online||!id||!root.MareGameSession?.api)return;
  if(profileRanking?.id===id&&Date.now()<profileRanking.until)return;
  const pending={id,text:'Consultando…',until:Infinity};
  profileRanking=pending;
  output.textContent=pending.text;
  try{
   const {position}=await root.MareGameSession.api('/v1/hierarchy/ranking?view=self');
   pending.text=position===null?'Sem classificação':Number.isSafeInteger(position)&&position>0?'#'+fmt(position)+' geral':'Indisponível';
  }catch{
   pending.text='Indisponível';
  }finally{
   pending.until=Date.now()+30000;
   if(profileRanking===pending&&ctx.game.characterId===id){
    const current=document.querySelector('[data-profile-ranking-value]');
    if(current)current.textContent=pending.text;
   }
  }
 }
 function profileHTML(){
  const g=ctx.game,s=ctx.stats||{},m=metricValues(g,s),hidden=!!g.preferences?.hideItems;
  const owner=g.characterId||g;
  if(bannerOwner!==owner){bannerOwner=owner;bannerStatus='';bannerRequest=null;}
  const banner=profileBanner(g.preferences?.profileBanner);
  const options=g.displayTitles?.options??[];
  const supporter=ctx.online&&options.some(option=>option.id==='beta-golden-age');
  const selectedTitle=g.displayTitle||options.find(option=>option.id===g.displayTitles.selected);
  const titleIcon=root.MareDisplayTitleUI?.icon(selectedTitle||(!options.length?{id:'hierarchy-'+g.hierarchyTier}:null),g.factionId)||'';
  const golden=!!selectedTitle?.gold;
  const identity=root.MareCrewUI?.identity(ctx.crewIdentity,g.name)??E(g.name);
  const faction=root.MareUI?.factionLabel(g.factionId)||E(ctx.factionName||'');
  let body=`<section class="captain-profile${['gear','custom'].includes(profileTab)?' captain-profile-gear':''}${profileTab==='custom'?' captain-profile-custom':''}">
   <header class="captain-profile-banner" data-profile-banner="${banner}">
    <div class="captain-profile-portrait">
     ${supporter?`<div class="captain-profile-supporter">${icon('crown')} Apoiador</div>`:''}
     <div class="captain-profile-avatar">
      <canvas id="captainProfilePortrait" width="256" height="256" aria-label="Aparência atual do personagem${hidden?', equipamentos ocultos':''}"></canvas>
      <small id="captainPortraitState" role="status">Carregando retrato…</small>
     </div>
    </div>
    <div class="captain-profile-name">
     <h2>${identity}</h2>
     <div class="captain-profile-faction">${faction}</div>
     <div class="captain-profile-badges">
      <span class="captain-profile-class">${ctx.classIcon?`<img src="${E(ctx.classIcon)}" alt="" class="captain-class-icon">`:''}${E(m.className)}</span>
      <span class="captain-profile-level">Nv. <b data-profile-value="level">${E(m.level)}</b></span>
     </div>
    </div>
    <div class="captain-profile-title">
     <small>Título em uso</small>
     <span class="profile-title-display">${titleIcon}<strong data-profile-value="title" class="${golden?'golden-display-title':''}">${E(m.title)}</strong></span>
     ${options.length?'<button type="button" class="dialog-button" data-profile-title>Trocar título</button>':''}
    </div>
    <div class="captain-profile-power">
     ${ctx.factionIcon?`<img class="captain-faction-seal" src="${E(ctx.factionIcon)}" alt="">`:''}
     <small>PODER</small><strong data-profile-value="power">${E(m.power)}</strong>
    </div>
   </header>
   <nav class="captain-tabs" aria-label="Seções do perfil">${[['overview','Visão geral','compass'],['gear','Equipamentos','gear'],['wall','Mural','bubble'],['custom','Personalizar','shirt']].map(([id,name,i])=>button(name,id,profileTab,i).replace('data-captain-tab','data-profile-tab')).join('')}</nav>`;
  if(profileTab==='overview')body+='<section class="captain-section captain-overview">'+sectionHead('Perfil do Aventureiro','','compass')+
   '<div class="captain-facts">'+field('Nível',m.level,'crown','level')+field('Classe',m.className,'swords','className')+
   field('Poder',m.power,'strength','power')+field('Tempo de jogo',m.play,'hourglass','play')+
   field('Aventureiro desde',m.created,'calendar','created')+field('Título',m.title,'star','title')+
   field('Bounty',m.bounty,'bag','bounty')+
   '<button type="button" class="captain-fact captain-ranking-link" data-character-section="hierarchy">'+icon('flag')+
   '<div><small>Ranking na Hierarquia</small><strong data-profile-ranking-value aria-live="polite">'+E(rankingLabel())+'</strong></div></button></div></section>';
  if(profileTab==='gear')body+='<section class="captain-section captain-equipment-section">'+sectionHead('Equipamentos atuais','','anchor')+(hidden?'<div class="captain-empty captain-private">'+icon('eye')+'<h3>Equipamentos ocultos</h3><p>A exibição está desativada nas preferências do inventário.</p></div>':'<div class="captain-equipment-grid">'+(ctx.equipment?.length?ctx.equipment.map(x=>'<'+(x.item?'button type="button"':'div')+' class="captain-equipment-card '+(x.item?'rarity-'+E(x.rarity):'is-empty')+'"'+(x.item?' data-profile-slot="'+E(x.key)+'" aria-label="'+E(x.slot+' · '+x.name+' · '+(x.rarityName||'')+(!x.gear&&Number.isFinite(x.plus)&&x.plus!==0?' · '+(x.plus>0?'+':'')+x.plus:''))+'"':'')+'><span class="captain-equipment-art">'+(x.icon?'<img src="'+E(x.icon)+'" alt="" width="40" height="40" loading="lazy" decoding="async" draggable="false">':icon('gear'))+'</span><span class="captain-equipment-copy"><span class="captain-equipment-meta"><small>'+E(x.slot)+'</small>'+(x.item?'<span class="captain-equipment-rarity">'+E(x.rarityName||'')+'</span>':'')+'</span><strong>'+E(x.name||'Vazio')+'</strong>'+((x.item&&!x.gear)?'<span class="captain-equipment-refine">Nv. '+fmt(x.level)+(Number.isFinite(x.plus)&&x.plus!==0?' · '+(x.plus>0?'+':'')+x.plus:'')+'</span>':'')+'</span></'+(x.item?'button':'div')+'>').join(''):'<p class="captain-muted">Nenhum equipamento selecionado.</p>')+'</div>')+'</section>';
  if(profileTab==='wall')body+='<div class="captain-empty" role="status">'+icon('bubble')+'<h3>Mural público</h3><p>Mural público em desenvolvimento.</p></div>';
  if(profileTab==='custom')body+='<section class="profile-banner-settings" aria-labelledby="profile-banner-heading"><header><div><h3 id="profile-banner-heading">Banner do perfil</h3><p>A cor aparece no seu perfil para todos os jogadores.</p></div></header><div class="profile-banner-choices" aria-label="Cor do banner">'+profileBanners.map(choice=>'<button type="button" class="profile-banner-choice" data-profile-banner-choice="'+choice.id+'" data-profile-banner="'+choice.id+'" aria-label="Usar banner '+choice.label.toLocaleLowerCase('pt-BR')+'" aria-pressed="'+(choice.id===banner)+'"'+(bannerRequest?' disabled':'')+'><span class="profile-banner-swatch" aria-hidden="true"></span><span><strong>'+choice.label+'</strong><small>'+(choice.id===banner?'Em uso':'Selecionar')+'</small></span>'+(choice.id===banner?'<span class="profile-banner-check" aria-hidden="true">✓</span>':'')+'</button>').join('')+'</div><p class="profile-banner-status" data-profile-banner-status role="status" aria-live="polite">'+E(bannerRequest?'Salvando banner…':bannerStatus)+'</p></section>';
  return body+'</section>';
 }
 // Original vector line icons, scoped to Settings; gameplay and item artwork stay unchanged.
 const settingPaths={
  general:'<circle cx="12" cy="12" r="9"/><path d="m16 8-2.5 5.5L8 16l2.5-5.5Z"/>',
  audio:'<path d="M4 9h4l4-4v14l-4-4H4Z"/><path d="M16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  graphics:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4m-6-8 4-4 3 3 3-4 2 3"/>',
  interface:'<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 12h.01M10 12h.01M14 12h.01M18 12h.01M7 15h10"/>',
  accessibility:'<circle cx="12" cy="4" r="2"/><path d="M4 8c5 2 11 2 16 0m-8 2v5m-4 6 4-6 4 6"/>',
  discord:'<path d="M20 15a3 3 0 0 1-3 3H9l-5 3V6a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3Z"/><path d="M8 8h8m-8 5h5"/>',
  language:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  connection:'<path d="M3 9a15 15 0 0 1 18 0M6 12a10 10 0 0 1 12 0m-9 3a5 5 0 0 1 6 0"/><circle cx="12" cy="19" r="1"/>',
  account:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>'
 };
 function settingIcon(id){return '<svg class="settings-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+(settingPaths[id]||settingPaths.general)+'</svg>';}
 function settingFact(label,value,id){return '<div class="captain-fact">'+settingIcon(id)+'<div><small>'+E(label)+'</small><strong>'+E(value)+'</strong></div></div>';}
 const settingCards=[['general','Geral','Idioma, conexão e conta.'],['audio','Áudio','Música e efeitos independentes.'],['graphics','Gráficos','Ajuste os efeitos visuais do jogo.'],['interface','Interface e controles','Tamanho da interface, densidade e atalhos.'],['accessibility','Acessibilidade','Legibilidade e movimento.']];
 const settingLabels={quality:'Efeitos visuais',density:'Densidade da HUD',motion:'Animações de interface'};
 const select=(id,options,current)=>'<select data-captain-setting="'+id+'" aria-label="'+E(settingLabels[id]||id)+'">'+options.map(([value,label])=>'<option value="'+value+'" '+(current===value?'selected':'')+'>'+E(label)+'</option>').join('')+'</select>';
 const audioState=()=>({muted:true,volume:0,effectsMuted:true,effectsVolume:0,...root.MareAudio?.getState?.()});
 const audioControls=[
  {label:'Música',summary:'Música',off:'desligada',toggle:'Ativar música',slider:'Volume da música',mute:'mute',range:'music-volume',output:'captainMusicValue',muted:'muted',volume:'volume',setMute:'setMuted',setVolume:'setVolume'},
  {label:'Efeitos do jogo',summary:'Efeitos',off:'desligados',toggle:'Ativar efeitos do jogo',slider:'Volume dos efeitos',mute:'effects-mute',range:'effects-volume',output:'captainEffectsValue',muted:'effectsMuted',volume:'effectsVolume',setMute:'setEffectsMuted',setVolume:'setEffectsVolume'}
 ];
 const audioPercent=(a,c)=>Math.round(a[c.volume]*100);
 const audioOn=(a,c)=>!a[c.muted]&&a[c.volume]>0;
 const audioSummary=a=>audioControls.map(c=>c.summary+': '+(audioOn(a,c)?audioPercent(a,c)+'%':c.off)).join(' · ');
 const audioMarkup=(a,c)=>'<label class="captain-setting-line"><span>'+c.label+'</span><input type="checkbox" data-captain-'+c.mute+' aria-label="'+c.toggle+'" '+(audioOn(a,c)?'checked':'')+'></label>'+
  '<label class="captain-setting-line"><span>'+c.slider+': <output id="'+c.output+'">'+audioPercent(a,c)+'%</output></span><input type="range" min="0" max="100" value="'+audioPercent(a,c)+'" data-captain-'+c.range+' aria-label="'+c.slider+'"></label>';
 function syncAudio(a){
  const summary=document.querySelector('[data-settings-card="audio"] em');
  if(summary)summary.textContent=audioSummary(a);
  for(const c of audioControls){
   const toggle=document.querySelector('[data-captain-'+c.mute+']'),slider=document.querySelector('[data-captain-'+c.range+']'),output=document.getElementById(c.output);
   if(toggle)toggle.checked=audioOn(a,c);
   if(slider&&slider.value!==String(audioPercent(a,c)))slider.value=audioPercent(a,c);
   if(output)output.textContent=audioPercent(a,c)+'%';
  }
 }
 function settingHelp(id,title){
  const scope=ctx.online?'Estas preferências acompanham sua conta.':'Estas preferências ficam salvas neste navegador.';
  const copy={
   general:ctx.online?'Seu personagem e suas preferências são salvos na sua conta.':'Seu save é local. Use Exportar save para guardar uma cópia e Importar save para restaurá-la.',
   audio:'Música e efeitos do jogo têm controles independentes. '+scope,
   graphics:'Reduzir efeitos simplifica a apresentação ambiental e preserva as regras do jogo.',
   interface:'Use I para inventário, F para utilidades, P para personagem, M para modos e C para contratos. Organizar HUD reposiciona os painéis. Restaurar posições volta ao padrão. '+scope,
   accessibility:'Animações reduzidas diminuem movimentos da interface. Textos maiores ampliam os painéis. '+scope,
   discord:'A comunidade do Kaizoku Idle reúne jogadores, avisos e novidades. O link abre em outra aba.'
  };
  return '<button type="button" class="hud-help-trigger" data-hud-help="settings-help-'+id+'" aria-label="Sobre '+E(title)+'" aria-haspopup="dialog" aria-controls="hudContextHelp" aria-expanded="false"><span aria-hidden="true">?</span></button><template id="settings-help-'+id+'" data-hud-help-title="'+E(title)+'"><p>'+E(copy[id]||'')+'</p></template>';
 }
 function settingDetail(id,a){
  if(id==='general')return '<div class="captain-settings-detail">'+settingFact('Idioma','Português (Brasil)','language')+settingFact('Sessão',ctx.online?'Online':'Neste navegador','connection')+(ctx.online?'<button type="button" data-online-action="logout">Sair da conta</button>':'<div class="captain-save-actions"><button type="button" data-export>Exportar save</button><button type="button" data-import>Importar save</button></div>')+'</div>';
  if(id==='audio')return '<div class="captain-settings-detail">'+audioControls.map(c=>'<section class="settings-audio-channel">'+audioMarkup(a,c)+'</section>').join('')+'</div>';
  if(id==='graphics')return '<div class="captain-settings-detail"><label class="captain-setting-line"><span>Efeitos visuais</span>'+select('quality',[['high','Alta qualidade'],['low','Reduzidos']],prefs.quality)+'</label></div>';
  if(id==='interface')return '<div class="captain-settings-detail"><label class="captain-setting-line"><span>Densidade da HUD</span>'+select('density',[['standard','Completa'],['compact','Compacta']],prefs.density)+'</label><label class="captain-setting-line"><span>Mostrar HUD</span><input type="checkbox" data-captain-hud-visible '+(prefs.hudMinimized?'':'checked')+'></label><div class="hud-interface-actions"><button type="button" data-hud-organize>Organizar HUD</button><button type="button" data-hud-reset>Restaurar posições</button></div></div>';
  if(id==='accessibility')return '<div class="captain-settings-detail"><label class="captain-setting-line"><span>Animações de interface</span>'+select('motion',[['normal','Normais'],['reduced','Reduzidas']],prefs.motion)+'</label><label class="captain-setting-line"><span>Textos maiores nos painéis</span><input type="checkbox" data-captain-larger '+(prefs.largerText?'checked':'')+'></label></div>';
  return '';
 }
 function selectInterfaceSettings(){settingsTab='geral';settingsExpanded='interface';}
 function settingsHTML(){
  const a=audioState(),active=settingsTab==='discord'?'discord':settingsExpanded||'general';
  const current=settingCards.find(([id])=>id===active)||['discord','Comunidade','Encontre outros capitães e acompanhe as novidades.'];
  const nav=settingCards.map(([id,title])=>'<button type="button" class="settings-category" data-settings-card="'+id+'"'+(id==='general'?' data-settings-tab="geral"':'')+' aria-pressed="'+(active===id)+'" aria-expanded="'+(active===id)+'" aria-controls="settings-content">'+settingIcon(id)+'<span><strong>'+title+'</strong></span></button>').join('')+
   '<button type="button" class="settings-category" data-settings-tab="discord" aria-pressed="'+(active==='discord')+'" aria-controls="settings-content">'+settingIcon('discord')+'<span><strong>Discord</strong><em>Comunidade do jogo</em></span></button>';
  return '<section class="captain-settings settings-glass"><nav class="settings-nav" aria-label="Categorias de configurações">'+nav+'</nav><section class="settings-content" id="settings-content" aria-labelledby="settings-category-title"><header class="settings-intro">'+settingIcon(active)+'<div><h3 id="settings-category-title">'+current[1]+'</h3></div>'+settingHelp(active,current[1])+'</header>'+
   (active==='discord'?'<div class="captain-discord">'+settingIcon('discord')+'<div><h3>Comunidade Discord</h3><p>Converse com outros jogadores e fique por dentro do Kaizoku Idle.</p><a href="'+discordUrl+'" target="_blank" rel="noopener noreferrer">Entrar no Discord<span aria-hidden="true"> ↗</span></a></div></div>':'<div id="captain-detail-'+active+'">'+settingDetail(active,a)+'</div>')+'<div class="hud-interface-actions"><button type="button" data-guide-replay>Rever tutorial</button><button type="button" data-guide-open>Ajuda por área</button></div></section></section>';
 }
 function unmount(){if(portraitFrame&&root.cancelAnimationFrame)root.cancelAnimationFrame(portraitFrame);portraitFrame=0;}
 const profileStamp=game=>JSON.stringify([game.equipment,game.preferences?.hideItems,game.preferences?.profileBanner,game.appearance96,game.paperDollLook,game.zoanTransformed,game.name,game.classId,game.factionId,game.hierarchyTier,game.displayTitle,game.displayTitles]);
 function render(panel,snapshot){unmount();ctx={...snapshot,stamp:profileStamp(snapshot.game)};if(panel==='journal')return journalWindow();if(panel==='myprofile')return profileHTML();if(panel==='settings')return settingsHTML();return '';}
 function hydrate(panel){
  root.MareHudHelp?.refresh(document.getElementById('dialogBody'));
  if(panel!=='myprofile')return;
  void loadProfileRanking();
  const target=document.getElementById('captainProfilePortrait');if(!target)return;
  const started=Date.now();function paint(){portraitFrame=0;if(!target.isConnected)return;const ok=drawPortrait(target,!!ctx.game.preferences?.hideItems),state=document.getElementById('captainPortraitState');if(state){state.textContent=ok?'':'Carregando retrato…';state.hidden=!!ok;}
   if(!ok&&Date.now()-started<15000&&root.requestAnimationFrame)portraitFrame=root.requestAnimationFrame(paint);else if(!ok&&state)state.textContent='Retrato temporariamente indisponível.';
  }paint();
 }
 function refresh(game,stats,bounty){
  if(!document.querySelector('#dialogBody .captain-profile'))return;
  ctx={...ctx,game,stats,bounty};
  // Equipment/privacy/cosmetic changes rebuild via the game's existing panel, never persist this display.
  const stamp=profileStamp(game);
  if(ctx.stamp!==undefined&&ctx.stamp!==stamp){redraw();return;}ctx.stamp=stamp;
  const m=metricValues(game,stats);for(const el of document.querySelectorAll('[data-profile-value]')){const v=m[el.dataset.profileValue];if(el.textContent!==v)el.textContent=v;}
 }
 function configure(options={}){redraw=options.redraw||redraw;setReducedFX=options.setReducedFX||setReducedFX;drawPortrait=options.drawPortrait||drawPortrait;setProfileBanner=options.setProfileBanner||setProfileBanner;apply();}
 function focusedRedraw(selector){const body=document.getElementById('dialogBody'),scroll=body?.scrollTop;redraw();if(body)body.scrollTop=scroll||0;document.querySelector(selector)?.focus({preventScroll:true});}
 async function chooseProfileBanner(id){
  if(!ctx?.game||bannerRequest||!profileBanners.some(banner=>banner.id===id)||profileBanner(ctx.game.preferences?.profileBanner)===id)return;
  const owner=ctx.game.characterId||ctx.game,request={owner};
  bannerRequest=request;bannerStatus='';
  const selector='[data-profile-banner-choice="'+id+'"]';
  focusedRedraw(selector);
  try{
   const saved=await setProfileBanner(id);
   if(bannerRequest===request&&bannerOwner===owner)bannerStatus=saved?'Banner salvo.':'Não foi possível salvar. Tente novamente.';
  }catch{
   if(bannerRequest===request&&bannerOwner===owner)bannerStatus='Não foi possível salvar. Tente novamente.';
  }finally{
   if(bannerRequest===request){
    bannerRequest=null;
    if(bannerOwner===owner&&document.querySelector('#dialogBody .captain-profile'))focusedRedraw(selector);
   }
  }
 }
 document.addEventListener('click',e=>{
  const banner=e.target.closest('[data-profile-banner-choice]');if(banner){if(!banner.disabled)void chooseProfileBanner(banner.dataset.profileBannerChoice);return;}
  const section=e.target.closest('[data-journal-page]');
  if(section){
   selectJournalPage(section.dataset.journalPage);
   if(journalPage==='news')selectedJournal='update';
   focusedRedraw('[data-journal-page="'+journalPage+'"]');return;
  }
  if(e.target.closest('[data-journal-more]')){if(journalCursor)getServerJournal(journalCursor);return;}
  const journalTab=e.target.closest('[data-journal-tab]');if(journalTab){selectedJournal=journalTab.dataset.journalTab;focusedRedraw('[data-journal-tab="'+selectedJournal+'"]');return;}
  const profile=e.target.closest('[data-profile-tab]');if(profile){profileTab=profile.dataset.profileTab;focusedRedraw('[data-profile-tab="'+profileTab+'"]');return;}
  const settings=e.target.closest('[data-settings-tab]');if(settings){settingsTab=settings.dataset.settingsTab;settingsExpanded='';focusedRedraw('[data-settings-tab="'+settingsTab+'"]');return;}
  const card=e.target.closest('[data-settings-card]');if(card){settingsTab='geral';settingsExpanded=card.dataset.settingsCard;focusedRedraw('[data-settings-card="'+card.dataset.settingsCard+'"]');}
 });
 document.addEventListener('change',e=>{
  if(e.target.matches('[data-journal-optout]')){
   if(root.MareAccountPreferences?.save({skipWelcome:e.target.checked}))return;
   const id=ctx?.online&&root.MareGameSession?.data?.character?.id;
   if(id)try{
    if(e.target.checked)localStorage.setItem(welcomeKey(id),'1');
    else localStorage.removeItem(welcomeKey(id));
   }catch{}
   return;
  }
  const setting=e.target.closest('[data-captain-setting]');if(setting){const id=setting.dataset.captainSetting;if(values[id]?.includes(setting.value)){store({[id]:setting.value});focusedRedraw('[data-captain-setting="'+id+'"]');}return;}
  const channel=audioControls.find(c=>e.target.matches('[data-captain-'+c.mute+']'));
  if(channel){root.MareAudio?.[channel.setMute]?.(!e.target.checked);return;}
  if(e.target.matches('[data-captain-larger]')){store({largerText:e.target.checked});focusedRedraw('[data-captain-larger]');}
 });
 document.addEventListener('input',e=>{
  const channel=audioControls.find(c=>e.target.matches('[data-captain-'+c.range+']'));
  if(channel)root.MareAudio?.[channel.setVolume]?.(Number(e.target.value)/100);
 });
 document.addEventListener('mare-audio-change',e=>syncAudio(e.detail));
 root.MarePlayerHub=Object.freeze({discordUrl,configure,render,hydrate,refresh,unmount,invalidateJournal,selectJournalPage,selectInterfaceSettings,welcomeHidden,getPreferences:()=>({...prefs}),readHudPositions:()=>({...prefs.hudPositions}),saveHudPositions:positions=>store({hudPositions:{...positions}}),saveInterface:patch=>store(Object.fromEntries(['hudMinimized','chatExpanded','tutorialStatus'].filter(key=>Object.hasOwn(patch,key)).map(key=>[key,patch[key]])))});
 root.MareAccountPreferences?.subscribe(preferences=>{readPreferences(preferences);apply();});
})(globalThis);

