/* The authenticated server owns availability, entry and rewards. */
(function(root) {
 'use strict';

 const arenaMap='arena-espadachins';
 const timeZone='America/Sao_Paulo';
 const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const number=new Intl.NumberFormat('pt-BR');
 const time=new Intl.DateTimeFormat('pt-BR',{timeZone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const date=new Intl.DateTimeFormat('pt-BR',{timeZone,day:'2-digit',month:'2-digit'});
 const weekday=new Intl.DateTimeFormat('pt-BR',{timeZone,weekday:'short'});
 const toTime=value=>time.format(new Date(value)).replace(':00','h');
 const stamp=value=>Date.parse(value??'');
 const span=(from,until)=>[from,until].filter(value=>Number.isFinite(stamp(value))).map(toTime).join(' – ');
 const days=Object.freeze({Mon:'Segunda-feira',Tue:'Terça-feira',Wed:'Quarta-feira',Thu:'Quinta-feira',Fri:'Sexta-feira',Sat:'Sábado',Sun:'Domingo'});
 const calendarDays=Object.freeze(['Domingo','Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado']);
 const scheduleEntry=(data,id)=>data?.schedule?.entries?.find(entry=>entry.bossId===id&&Number.isInteger(entry.weekday)&&entry.weekday>=0&&entry.weekday<=6&&Number.isInteger(entry.hour)&&entry.hour>=0&&entry.hour<24);
 const scheduleLabel=entry=>entry?calendarDays[entry.weekday]+' · '+number.format(entry.hour)+'h':'Agenda indisponível';
 const admirals=Object.freeze([
  {id:'akainu',name:'Akainu',accent:'red',art:'assets/ui/weekly-boss/akainu.webp'},
  {id:'aokiji',name:'Aokiji',accent:'blue',art:'assets/ui/weekly-boss/aokiji.webp'},
  {id:'kizaru',name:'Kizaru',accent:'gold',art:'assets/ui/weekly-boss/kizaru.webp'}
 ]);
 const swordPortrait=id=>'assets/ui/sword-event/'+id+'.webp';
 const art={
  akuma:'assets/quest-dungeons/akuma-fragment.png',
  armament:'assets/haki/mastery/fragment-armament.png',
  observation:'assets/haki/mastery/fragment-observation.png',
  fragment:'assets/ui/sword-compendium/yoru-fragment.webp'
 };
 const knownAdmiral=e=>admirals.find(b=>b.name===e?.boss?.name)?.id
  ??admirals.find(b=>b.id===e?.bossId)?.id??(e?.mode==='official'?'akainu':null);
 const admiralName=e=>e.boss?.name||admirals.find(b=>b.id===knownAdmiral(e))?.name||'Almirante';
 const eventLive=(e,now)=>e?.status==='active'&&stamp(e.endsAt)>now;
 const official=e=>e.mode==='official'&&e.mapId!==arenaMap;
 const isReady=state=>state.available===true&&state.controlled===true&&!state.busy&&!state.pending;

 function adminModel(data={},state={},selected) {
  data=data||{};
  const events=Array.isArray(data.events)?data.events:[];
  const ready=isReady(state),admin=data.canManage===true;
  const boss=admirals.find(b=>b.id===selected)||admirals[0];
  const config=data.profiles?.[boss.id]??(!data.profiles&&boss.id==='akainu'?data.config:null);
  return {ready,admin,events,boss,config,current:data.current||null,canConfigure:ready&&admin,
   canTest:ready&&admin&&!data.current&&(!data.profiles||config?.balanceApproved===true),schedule:scheduleEntry(data,boss.id)};
 }

 function permission(state,{current,maxPlayers,members,open}) {
  if(!state.available)return 'Conecte-se ao servidor.';
  if(!state.controlled)return 'Retome o controle do personagem.';
  if(!open)return '';
  if(current)return 'Saia do encontro atual antes de entrar.';
  if(state.mapId&&state.mapId!=='lobby')return 'Volte ao Porto das Correntes para entrar.';
  if(state.hp<=0)return 'Aguarde o renascimento para entrar.';
  if(Number.isInteger(maxPlayers)&&members>=maxPlayers)return 'Arena lotada.';
  return '';
 }

 function weeklyModel(data={},state={},selected,now=Date.now()) {
  data=data||{};
  const current=data.current?.mapId!==arenaMap?data.current:null;
  const events=(data.events||[]).filter(official);
  const cards=admirals.map(card=>{
   const event=events.find(e=>knownAdmiral(e)===card.id);
   const recent=knownAdmiral(data.recentOfficial)===card.id?data.recentOfficial:null;
   const configuredLevel=data.admiralMinLevels?.[card.id]??(card.id==='akainu'?data.akainuMinLevel:null);
   const occurrence=event||recent;
   const active=eventLive(event,now);
   const yours=current?.mode==='official'&&knownAdmiral(current)===card.id;
   const ended=!!occurrence&&!active;
   const entry=scheduleEntry(data,card.id);
   const window=occurrence?.openedAt?weekday.format(new Date(occurrence.openedAt))+' · '+span(occurrence.openedAt,occurrence.endsAt):'';
   const schedule=entry?scheduleLabel(entry):window||'Agenda indisponível';
   const next=entry?.configured&&Number.isFinite(stamp(entry.nextStartsAt))?'Próxima abertura: '+date.format(new Date(entry.nextStartsAt))+' às '+toTime(entry.nextStartsAt):'';
   return {...card,event,occurrence,active,ended,yours,schedule,window,next,
    label:active?'Disponível agora':ended?'Encerrado':entry?(entry.configured?'Próxima abertura':'Em preparação'):'Agenda indisponível',
    status:active?'open':ended?'closed':'waiting',
    minLevel:event?.minLevel??recent?.minLevel??configuredLevel};
  });
  const card=cards.find(c=>c.id===selected)||cards.find(c=>c.yours)||cards.find(c=>c.active)||cards[0];
  const canLeave=card.yours;
  const reason=permission(state,{current:data.current,maxPlayers:card.event?.maxPlayers,members:card.event?.members,open:card.active});
  return {cards,card,canLeave,reason,ready:isReady(state),canJoin:card.active&&!reason&&isReady(state)};
 }

 function dailyModel(data={},state={},selected,now=Date.now(),rules=root.MareSwordCompendium) {
  data=data||{};
  const daily=data.daily;
  const roster=Object.entries(rules?.rotation??{});
  const todayIndex=roster.findIndex(([,id])=>id===daily?.boss);
  const today=roster[todayIndex]?.[1];
  const bounds=Number.isFinite(stamp(daily?.opensAt))?span(daily.opensAt,daily.endsAt):rules?.openingHour!=null?rules.openingHour+'h – '+rules.closingHour+'h':'';
  const cards=roster.map(([day,id],i)=>{
   const isToday=id===today;
   const status=isToday?(daily.status==='open'&&stamp(daily.endsAt)>now?'open':daily.status==='waiting'?'waiting':'closed'):'other-day';
   const countdown=Number.isFinite(stamp(daily?.opensAt))&&todayIndex>=0;
   let distance=(i-todayIndex+roster.length)%roster.length;
   if(!distance&&status==='closed')distance=roster.length;
   const next=countdown?date.format(stamp(daily.opensAt)+distance*86400000):'';
   const opens=Number.isFinite(stamp(daily?.opensAt))?toTime(daily.opensAt):rules?.openingHour+'h';
   return {id,name:rules.bossNames[id],art:swordPortrait(id),accent:'gold',isToday,status,active:status==='open',
    label:status==='open'?'Disponível agora':status==='waiting'?'Libera às '+opens:status==='closed'?'Encerrado':'Próxima abertura',
    schedule:(isToday?'Hoje':days[day])+' · '+bounds,
    next:status==='closed'||status==='other-day'?next?days[day]+' ('+next+') às '+opens:'' :''};
  });
  const card=cards.find(c=>c.id===selected)||cards.find(c=>c.isToday)||cards[0];
  const inside=data.current?.mapId===arenaMap;
  const canLeave=inside&&card?.id===(data.current?.bossId??today);
  const reason=permission(state,{current:data.current,maxPlayers:daily?.maxPlayers,members:daily?.members,open:card?.active});
  return {cards,card,canLeave,reason,ready:isReady(state),canJoin:!!card?.active&&!reason&&isReady(state)};
 }

 function help(id,title,copy) {
  return '<button type="button" class="hud-help-trigger" data-hud-help="'+id+'" aria-label="'+title+'" aria-haspopup="dialog" aria-controls="hudContextHelp" aria-expanded="false"><span aria-hidden="true">?</span></button><template id="'+id+'" data-hud-help-title="'+title+'">'+copy+'</template>';
 }
 function header(title,id,close,icon,guidance='') {
  return '<header class="event-header"><h2 id="'+id+'">'+(icon?'<img src="'+icon+'" alt="" width="36" height="36">':'')+title+'</h2><div class="event-header-tools">'+guidance+'<button class="event-close" type="button" '+close+' aria-label="Fechar">×</button></div></header>';
 }
 function status(card) {
  return '<span class="event-state" data-status="'+card.status+'">'+escape(card.label)+'</span>';
 }
 function cardsMarkup(cards,selected,selector) {
  return '<div class="event-roster" aria-label="Chefes"><h3 class="adv-list-title">'+(selector==='data-weekly-preview'?'Encontros':'Espadachins')+'</h3>'+cards.map(card=>
   '<button type="button" class="event-card" '+selector+'="'+escape(card.id)+'" data-accent="'+card.accent+'" data-status="'+card.status+'" aria-pressed="'+(card.id===selected)+'"'+(card.isToday?' aria-current="date"':'')+'>'
   +'<img src="'+card.art+'" alt="" decoding="async"><span class="event-card-content"><strong>'+escape(card.name)+'</strong><small>'+escape(card.active?(card.window||card.schedule):(card.next&&card.isToday?'Hoje · '+card.next:card.next||card.schedule))+'</small></span>'+status(card)+'</button>'
  ).join('')+'</div>';
 }
 function lootRow(image,label,odds) {
  return '<li><img src="'+image+'" alt="" loading="lazy" decoding="async"><span>'+escape(label)+'</span>'+(odds?'<strong>'+escape(odds)+'</strong>':'')+'</li>';
 }
 function weeklyLoot(r) {
  if(!r)return '';
  const items=[lootRow('assets/ui/items-hd/epic-weapon-fragment.png','Fragmento de arma épica · sobra de Peso'),
   r.rankBChance>0&&lootRow(root.MareItemArt?.path({id:106})||art.akuma,'Fragmento de Akuma no Mi · Rank B'),
   r.hakiChance*r.armamentShare>0&&lootRow(root.MareItemArt?.path({id:100})||art.armament,'Fragmento de Haki do Armamento'),
   r.hakiChance*(1-r.armamentShare)>0&&lootRow(root.MareItemArt?.path({id:101})||art.observation,'Fragmento de Haki da Observação')].filter(Boolean);
  return items.length?'<section class="event-rewards"><h3>Recompensas possíveis</h3><ul>'+items.join('')+'</ul></section>':'';
 }
 function swordLoot(rules) {
  const ranks=Object.entries(rules?.ranks??{});
  if(!ranks.length)return '';
  return '<section class="event-rewards"><h3>Fragmentos do Compêndio</h3><ul>'
   +lootRow(root.MareItemArt?.path({id:189})||art.fragment,'Fragmentos de Espada','Ranks '+ranks[0][0]+'–'+ranks.at(-1)[0])
   +'</ul></section>';
 }
 function hero(card,location) {
  return '<div class="event-hero"><img src="'+card.art+'" alt="" decoding="async"><div class="event-hero-text"><h3>'+escape(card.name)+'</h3>'+(location?'<span>'+location+'</span>':'')+'</div></div>';
 }
 function info(card,minLevel,members,maxPlayers) {
  return '<div class="event-info">'+status(card)
   +(Number.isInteger(minLevel)?'<span>Nível '+number.format(minLevel)+'+</span>':'')
   +(Number.isInteger(maxPlayers)?'<span>'+number.format(members??0)+' / '+number.format(maxPlayers)+' vagas</span>'
    :Number.isInteger(members)?'<span>'+number.format(members)+(members===1?' participante':' participantes')+'</span>':'')
   +'</div>';
 }
 function action(canLeave,canJoin,ready,joinAttr,leaveAttr,reason,label) {
  return '<div class="event-action"><p role="status" class="event-message" data-event-message>'+escape(reason)+'</p>'
   +'<button type="button" class="event-enter" '+(canLeave?leaveAttr:joinAttr)+' '+(canLeave&&ready||canJoin?'':'disabled')+'>'+label+'</button></div>';
 }
 function render(data,state,selected,now=Date.now()) {
  const m=weeklyModel(data,state,selected,now),c=m.card;
  const facts=escape(c.active?(c.window||c.schedule):(c.next||c.schedule))+' · Brasília';
  return header('BOSS SEMANAL','weeklyBossTitle','data-weekly-close','assets/ui/modes/weekly-boss.svg',help('weekly-boss-help','Como participar do Boss Semanal','<p>Entre pelo Porto das Correntes quando o encontro estiver disponível. Os horários seguem Brasília.</p><p>Vida ilimitada durante 20 minutos. Dano e posição geram Peso para até um raro. A sobra vira fragmentos pelo Correio. Cada tentativa elegível sem raro aumenta a chance base em 5% até dobrá-la.</p>'))
   +'<div class="event-layout">'+cardsMarkup(m.cards,c.id,'data-weekly-preview')
   +'<section class="event-details" data-accent="'+c.accent+'">'+hero(c,c.id==='akainu'?'Marineford':'')
   +'<div class="event-details-content"><div class="event-summary">'+info(c,c.minLevel,c.event?.members,c.event?.maxPlayers)
   +'<p class="event-schedule">'+facts+(c.active?' <span data-weekly-countdown="'+escape(c.event.endsAt)+'"></span>':'')+'</p>'
   +'</div>'
   +weeklyLoot(data?.lootRules)
   +action(m.canLeave,m.canJoin,m.ready,'data-weekly-op="join" data-event="'+escape(c.event?.id)+'"','data-weekly-op="leave"',m.reason,m.canLeave?'Voltar ao porto':'Entrar no encontro')
   +'</div></section></div>';
 }
 function renderDaily(data,state,selected,now=Date.now(),rules=root.MareSwordCompendium) {
  const m=dailyModel(data,state,selected,now,rules),c=m.card;
  const title=header('Desafio das Sete Lâminas','swordEventTitle','data-sword-event-close','assets/ui/modes/seven-blades.svg',help('sword-event-help','Como participar das Sete Lâminas','<p>Selecione um espadachim para consultar sua abertura. Entre pelo Porto das Correntes quando a arena estiver disponível.</p><p>Cause dano ou cure um aliado. A luta dura 20 minutos. O Peso por dano e posição rende até um raro e converte a sobra em fragmentos pelo Correio. Os horários seguem Brasília.</p>'));
  if(!c)return title+'<p class="event-empty">A agenda está indisponível.</p>';
  const daily=data?.daily;
  const schedule=(c.next||c.schedule)+' · Brasília';
  return title+'<div class="event-layout">'+cardsMarkup(m.cards,c.id,'data-sword-preview')
   +'<section class="event-details" data-accent="'+c.accent+'">'+hero(c,'Arena dos Espadachins')
   +'<div class="event-details-content">'+info(c,daily?.minLevel,c.isToday?daily?.members:null,c.isToday?daily?.maxPlayers:null)
   +'<p class="event-schedule">'+escape(schedule)+(c.active?' <span data-sword-event-countdown="'+escape(daily.endsAt)+'"></span>':'')+'</p>'
   +swordLoot(rules)+action(m.canLeave,m.canJoin,m.ready,'data-sword-event-join','data-sword-event-join data-event-leave',m.reason,m.canLeave?'Voltar ao porto':'Entrar na arena')
   +'</div></section></div>';
 }
 const fields=[['spawn.x','Nascimento X',0,100000],['spawn.y','Nascimento Y',0,100000],['entry.x','Entrada X',0,100000],['entry.y','Entrada Y',0,100000],['maxPlayers','Lotação',1,16],['minLevel','Nível mínimo do ensaio',1,1000],['durationMinutes','Duração (minutos)',20,20],['profile.speed','Velocidade',1,240],['profile.reach','Alcance do soco',24,160],['profile.aoeCooldown','Recarga da área (s)',4,120],['profile.aoeWindup','Aviso da área (s)',.8,5],['profile.level','Nível do chefe',1,1000],['profile.leash','Limite de perseguição',240,1200]];
 const get=(o,key)=>key.split('.').reduce((v,k)=>v?.[k],o);
 function renderAdmin(data,state,selected,referralAllowed=false) {
  const m=adminModel(data,state,selected);
  if(!m.admin)return '';
  const d=m.ready?'':' disabled';
  let html=header('Operação de eventos','weeklyBossAdminTitle','data-weekly-admin-close')
   +'<div class="event-admin-content">'+(root.MareReferralReport&&referralAllowed?'<button type="button" class="weekly-button" data-event-referral-report>Indicações e compras</button>':'')+'<p role="status" data-event-message></p><label>Almirante <select data-weekly-admiral'+d+'>'
   +admirals.map(b=>'<option value="'+escape(b.id)+'"'+(b.id===m.boss.id?' selected':'')+'>'+escape(b.name)+'</option>').join('')
   +'</select></label><div class="event-admin-actions">'
   +'<button type="button" data-weekly-op="test"'+(m.canTest?'':' disabled')+'>Teste privado</button></div>'
   +'<p class="event-admin-schedule">Abertura automática · '+escape(scheduleLabel(m.schedule))+' · Brasília</p>';
  if(!data.marinefordReady)html+='<p>Marineford indisponível.</p>';
  html+='<p>Cadência básica · 1,50 ataque/s</p>';
  if(!m.config?.balanceApproved)html+='<p>Salve a configuração de '+escape(m.boss.name)+' para habilitar os testes e a agenda automática.</p>';
  const balance=data.balance;
  if(balance)html+='<p>Vida '+number.format(balance.hp)+' · Defesa física '+number.format(balance.defense)
   +' · Defesa mágica '+number.format(balance.magicDefense)+' · Ataque-base '+number.format(100*balance.attackFraction)+'% da vida máxima do alvo.</p>';

  for(const e of m.events) {
   html+='<div class="event-admin-actions"><strong>'+(e.mode==='test'?'Ensaio privado · ':'')+escape(admiralName(e))+'</strong>';
   if(e.id===m.current?.id)html+='<button type="button" data-weekly-op="leave"'+d+'>Voltar ao porto</button>';
   else if(e.mode==='test')html+='<button type="button" data-weekly-op="join" data-event="'+escape(e.id)+'"'+d+'>Entrar no ensaio</button>';
   html+='<button type="button" data-weekly-op="cancel" data-event="'+escape(e.id)+'" data-version="'+escape(e.version)+'"'+d+'>Encerrar encontro</button></div>';
  }
  html+='<details><summary>Configuração do próximo evento</summary><form id="weeklyBossConfig" data-revision="'+escape(data.revision||1)+'"><fieldset'+(m.canConfigure?'':' disabled')+'><div class="weekly-fields">';
  for(const [key,label,min,max] of fields)
   html+='<label>'+label+'<input name="'+key+'" type="number" min="'+min+'" max="'+max+'" step="'+(['maxPlayers','minLevel','durationMinutes','profile.level'].includes(key)?'1':'any')+'" required value="'+escape(key==='durationMinutes'?20:get(m.config??data.defaults?.[m.boss.id],key)??'')+'"></label>';
  return html+'</div><label class="weekly-confirm"><input type="checkbox" name="balanceApproved" required'+(m.config?.balanceApproved?' checked':'')+'>Confirmo que o balanceamento foi revisado.</label><button type="submit" data-weekly-op="configure">Salvar configuração</button></fieldset></form></details></div>';
 }
 function renderDamageRanking(event,state,now=Date.now()) {
  if(event?.mode!=='official'||!['marineford',arenaMap].includes(event.mapId)||state.mapId!==event.mapId||
     state.weeklyInstanceId!==event.id||!eventLive(event,now)||!(event.boss?.hp>0))return '';
  const ranks=event.damageRanking;
  if(!Array.isArray(ranks)||!ranks.length)return '';
  return '<h2>Dano ao chefe</h2><ol>'+ranks.slice(0,10).map(({name,damage},i)=>
   '<li><span class="weekly-damage-position">'+(i+1)+'</span><span class="weekly-damage-name">'+escape(name)+
   '</span><span class="weekly-damage-total">'+number.format(Math.round(damage))+'</span></li>').join('')+'</ol>';
 }
 const API={model:weeklyModel,render,dailyModel,renderDaily,renderAdmin,renderDamageRanking};
 root.MareWeeklyBossUI=API;
 if(typeof module==='object')module.exports=API;
 if(!root.document)return;

 function boot() {
  const doc=root.document,menu=doc.getElementById('modesQuickMenu');
  const weeklyButton=doc.getElementById('weeklyBossMenu'),swordButton=doc.getElementById('swordEventMenu');
  if(!menu||!weeklyButton||!swordButton)return;
  const makeDialog=(id,label)=>{
   const dialog=doc.createElement('dialog');
   dialog.id=id;
   dialog.className='event-dialog';
   dialog.setAttribute('aria-labelledby',label);
   doc.body.append(dialog);
   return dialog;
  };
  const weekly=makeDialog('weeklyBossDialog','weeklyBossTitle');
  const swords=makeDialog('swordEventDialog','swordEventTitle');
  const admin=makeDialog('weeklyBossAdminDialog','weeklyBossAdminTitle');
  const captain=doc.getElementById('captainQuickMenu');
  const adminButton=doc.createElement('button');
  adminButton.id='weeklyBossAdminMenu';
  adminButton.type='button';
  adminButton.hidden=true;
  adminButton.setAttribute('role','menuitem');
  adminButton.innerHTML='<span class="character-section-glyph" aria-hidden="true">⚓</span><span>Operação de eventos</span>';
  captain?.append(adminButton);
  const hud=doc.createElement('aside');
  hud.id='weeklyBossHUD';
  hud.hidden=true;
  hud.setAttribute('aria-label','Vida do chefe');
  const ranking=doc.createElement('aside');
  ranking.id='weeklyDamageHUD';
  ranking.hidden=true;
  ranking.setAttribute('aria-label','Ranking de dano ao chefe');
  doc.body.append(hud,ranking);
  const dialogs=[weekly,swords,admin];
  const selection=new Map(),signatures=new Map(),messages=new Map();
  let session=null,unsubscribe,locked=false,dirty=false,referralOpen=false,referralAllowed=false,referralAccessGeneration=0,timer=null,nextRead=0,clock=0,clockAt=0,clockStamp=null,combatHud=null;
  const data=()=>session?.data?.online?.weeklyBoss??null;
  const state=()=>{
   const online=session?.data?.online;
   return {available:session?.available===true,controlled:session?.controlled===true,
    busy:locked||session?.busy,pending:!!session?.pending,
    mapId:online?.world?.mapId,weeklyInstanceId:online?.battle?.weeklyBossInstanceId,hp:online?.battle?.hp,level:online?.state?.level};
  };
  const now=()=>clock?clock+performance.now()-clockAt:Date.now();
  function renderDialog(dialog,html) {
   const template=doc.createElement('template');
   template.innerHTML=html;
   const content=doc.importNode(template.content,true);
   const key=img=>{
    const role=img.closest('.event-card')?'card':img.closest('.event-hero')?'hero':'detail';
    return role+'\0'+img.getAttribute('src');
   };
   const existing=new Map([...dialog.querySelectorAll('img')].map(img=>[key(img),img]));
   for(const img of content.querySelectorAll('img')) {
    const reused=existing.get(key(img));
    if(reused){existing.delete(key(img));img.replaceWith(reused);}
   }
   dialog.replaceChildren(content);
   root.MareHudHelp?.refresh?.(dialog);
  }
  function updateCombatHud(active,inside,bossId) {
   hud.hidden=!active;
   if(!active)return;
   const b=active.boss||{},hp=Math.max(0,Number(b.hp)||0),max=Math.max(1,Number(b.maxHp)||1);
   const portrait=inside&&Object.hasOwn(root.MareSwordCompendium?.bossNames??{},bossId)?swordPortrait(bossId):'';
   const key=[active.id,b.name,inside,active.mode,portrait].join('\0');
   if(combatHud?.key!==key){
    hud.classList.toggle('sword-event-combat-hud',inside);
    const title='<strong>'+escape(b.name)+' <small>'+(inside?'SETE LÂMINAS':active.mode==='test'?'TESTE PRIVADO':'BOSS SEMANAL')+'</small></strong>';
    const life='<div class="weekly-life" role="progressbar" aria-label="Vida de '+escape(b.name)+'" aria-valuemin="0"><i></i></div><span data-boss-health></span>';
    hud.innerHTML=portrait?'<img class="sword-event-combat-portrait" src="'+portrait+'" alt="" width="44" height="44"><div class="sword-event-combat-life">'+title+life+'</div>':title+life;
    combatHud={key,bar:hud.querySelector('.weekly-life'),fill:hud.querySelector('.weekly-life i'),text:hud.querySelector('[data-boss-health]'),hp:null,max:null};
   }
   if(active.mode==='official'){
    const seconds=Math.max(0,Math.ceil((stamp(active.endsAt)-now())/1000));
    if(combatHud.seconds===seconds)return;
    combatHud.seconds=seconds;
    combatHud.fill.style.width=Math.min(100,seconds/12)+'%';
    combatHud.bar.setAttribute('aria-label','Tempo restante em segundos');
    combatHud.bar.setAttribute('aria-valuemax','1200');
    combatHud.bar.setAttribute('aria-valuenow',String(seconds));
    combatHud.text.textContent='Vida ∞ · '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
    return;
   }
   if(combatHud.hp===hp&&combatHud.max===max)return;
   combatHud.fill.style.width=Math.min(100,hp/max*100)+'%';
   combatHud.bar.setAttribute('aria-valuenow',String(Math.min(hp,max)));
   combatHud.bar.setAttribute('aria-valuemax',String(max));
   combatHud.text.textContent=number.format(hp)+' / '+number.format(max);
   combatHud.hp=hp;combatHud.max=max;
  }
  function refresh() {
   const d=data(),s=state();
   const serverStamp=d?.serverNow??d?.daily?.serverNow;
   if(serverStamp!==clockStamp&&Number.isFinite(stamp(serverStamp))){
    clockStamp=serverStamp;clock=stamp(serverStamp);clockAt=performance.now();
   }
   weeklyButton.hidden=!d;
   swordButton.hidden=!d?.daily;
   adminButton.hidden=!d?.canManage;
   if(admin.open&&!d?.canManage)admin.close();
   const active=d?.current,inside=active?.mapId===arenaMap;
   const ranked=renderDamageRanking(active,s,now());
   ranking.hidden=!ranked;
   if(ranked!==signatures.get(ranking)){ranking.innerHTML=ranked;signatures.set(ranking,ranked);}
   updateCombatHud(active,inside,d?.daily?.boss);
   for(const dialog of dialogs) {
    if(!dialog.open||dialog===admin&&referralOpen)continue;
    const html=dialog===weekly?render(d,s,selection.get(dialog),now())
     :dialog===swords?renderDaily(d,s,selection.get(dialog),now()):renderAdmin(d,s,selection.get(admin),referralAllowed);
    if(dialog===admin&&dirty) {
     const fieldset=admin.querySelector('fieldset');
     if(fieldset)fieldset.disabled=!adminModel(d,s,selection.get(admin)).canConfigure;
    } else if(signatures.get(dialog)!==html) {
     const focus=doc.activeElement?.dataset;
     const selectedKey=focus?.weeklyPreview??focus?.swordPreview;
     const editOpen=dialog===admin&&dialog.querySelector('details')?.open;
     const focusAdmiral=dialog===admin&&doc.activeElement?.matches('[data-weekly-admiral]');
     const roster=dialog.querySelector('.event-roster'),x=roster?.scrollLeft||0,y=roster?.scrollTop||0;
     renderDialog(dialog,html);
     signatures.set(dialog,html);
     if(editOpen)dialog.querySelector('details')?.setAttribute('open','');
     if(focusAdmiral)dialog.querySelector('[data-weekly-admiral]')?.focus({preventScroll:true});
     dialog.querySelector('.event-roster')?.scrollTo(x,y);
     if(selectedKey)[...dialog.querySelectorAll('[data-weekly-preview],[data-sword-preview]')]
      .find(e=>e.dataset.weeklyPreview===selectedKey||e.dataset.swordPreview===selectedKey)?.focus({preventScroll:true});
    }
    const message=dialog.querySelector('[data-event-message]');
    if(message&&messages.get(dialog))message.textContent=messages.get(dialog);
   }
   tickCountdowns();
  }
  function connect() {
   if(session===root.MareGameSession)return;
   unsubscribe?.();
   session=root.MareGameSession??null;
   clock=0;clockStamp=null;
   unsubscribe=session?.subscribe(refresh);
   refresh();
  }
  function tickCountdowns() {
   for(const el of doc.querySelectorAll('dialog[open] [data-weekly-countdown],dialog[open] [data-sword-event-countdown]')) {
    const seconds=Math.max(0,Math.ceil((stamp(el.dataset.weeklyCountdown??el.dataset.swordEventCountdown)-now())/1000));
    el.textContent='· Encerra em '+Math.floor(seconds/60)+' min '+String(seconds%60).padStart(2,'0')+' s';
   }
  }
  function tick() {
   refresh();
   const d=data(),daily=d?.daily;
   const weeklyExpired=(d?.events??[]).some(e=>official(e)&&stamp(e.endsAt)<=now());
   const boundary=daily?.status==='waiting'?daily.opensAt:daily?.endsAt;
   const crossed=swords.open&&['open','waiting'].includes(daily?.status)&&stamp(boundary)<=now();
   if(!session||locked||session.busy||doc.hidden)return;
   if(!dialogs.some(dialog=>dialog.open&&(dialog!==admin||!referralOpen)))return;
   if(performance.now()<nextRead)return;
   nextRead=performance.now()+((weeklyExpired||crossed)?3500:15000);
   read();
  }
  function read() {
   return session?.read().catch(()=>{});
  }
  function open(dialog,quick,trigger,selected) {
   connect();
   quick?.classList.add('hidden');
   trigger?.setAttribute('aria-expanded','false');
   messages.delete(dialog);selection.delete(dialog);signatures.delete(dialog);
   if(selected)selection.set(dialog,selected);
   if(dialog===admin){
    dirty=false;referralOpen=false;referralAllowed=false;
    const token=++referralAccessGeneration;
    if(root.MareReferralReport)session?.api('/v1/events/referral-report-access').then(result=>{
     if(!admin.open||token!==referralAccessGeneration)return;
     referralAllowed=result.allowed===true;refresh();
    }).catch(()=>{});
   }
   if(!dialog.open)dialog.showModal();
   refresh();
   // A reopened native dialog focuses its first button. Keep the contextual
   // help from opening before the player has chosen to read it.
   (dialog.querySelector('.event-card[aria-pressed="true"]')||dialog.querySelector('[data-weekly-admiral]')||dialog.querySelector('.event-close'))?.focus({preventScroll:true});
   nextRead=performance.now()+2500;
   if(timer===null)timer=root.setInterval(tick,500);
   read();
  }
  const modesTrigger=doc.getElementById('modesMenuTrigger');
  const captainTrigger=doc.getElementById('captainMenuTrigger');
  API.openWeekly=bossId=>open(weekly,menu,modesTrigger,admirals.some(b=>b.id===bossId)?bossId:undefined);
  API.openSwords=()=>open(swords,menu,modesTrigger);
  weeklyButton.addEventListener('click',()=>open(weekly,menu,modesTrigger));
  swordButton.addEventListener('click',()=>open(swords,menu,modesTrigger));
  adminButton.addEventListener('click',()=>{if(data()?.canManage)open(admin,captain,captainTrigger);});
  for(const dialog of dialogs)dialog.addEventListener('close',()=>{
   root.MareHudHelp?.close?.(dialog);
   if(dialog===admin){if(referralOpen)admin.replaceChildren();dirty=false;referralOpen=false;referralAccessGeneration++;referralAllowed=false;}
   if(!dialogs.some(d=>d.open)&&timer!==null){root.clearInterval(timer);timer=null;}
   (dialog===admin?captainTrigger:modesTrigger)?.focus();
  });
  const errors={sword_event_closed:'A arena está encerrada ou ainda não abriu.',weekly_boss_event_unavailable:'Este encontro não está mais disponível.',
   weekly_boss_level_required:'O personagem ainda não atingiu o nível exigido.',weekly_boss_return_to_port:'Volte ao Porto das Correntes para entrar.',
   weekly_boss_full:'A arena está lotada.',weekly_boss_operator_required:'Esta conta não administra eventos.',
   weekly_boss_map_unavailable:'Marineford indisponível.',weekly_boss_balance_required:'Revise o balanceamento antes da abertura.',
   weekly_boss_config_required:'Salve a configuração do almirante selecionado.',weekly_boss_config_invalid:'Confira a configuração.',weekly_boss_spawn_blocked:'Local ou alcance inválido.',
   weekly_boss_revision_conflict:'A configuração mudou. Atualize o painel.',
   weekly_boss_scheduled_only:'Os bosses semanais abrem automaticamente no horário do calendário.',
   weekly_boss_occurrence_closed:'Esta edição do boss semanal já foi encerrada.',
   combat_visual_unavailable:'A animação de combate ainda não está disponível.',
   control_required:'Retome o controle do personagem.',pending_command:'Aguarde a confirmação da operação.',weekly_boss_busy:'O evento está ocupado. Tente novamente.'};
  function publicEntry(dialog,payload) {
   if(payload.op==='leave')return true;
   const available={...state(),busy:false},d=data(),selected=selection.get(dialog);
   if(dialog===weekly) {
    const m=weeklyModel(d,available,selected,now());
    return m.canJoin&&m.card.event.id===payload.eventId;
   }
   return dailyModel(d,available,selected,now()).canJoin;
  }
  async function send(dialog,payload,{close=false,revalidate=false}={}) {
   if(!isReady(state()))return;
   const activeSession=session;
   locked=true;
   dirty=false;
   messages.delete(dialog);
   refresh();
   try {
    if(revalidate){
     await activeSession.read();
     if(session!==activeSession)return;
     if(!publicEntry(dialog,payload))throw {code:payload.op==='join-swords'?'sword_event_closed':'weekly_boss_event_unavailable'};
    }
    await activeSession.command('weeklyBoss.execute',payload);
    if(close)dialog.close();
    read();
   } catch(err) {
    messages.set(dialog,errors[err.code]||'Não foi possível concluir. Confira a conexão e tente novamente.');
    read();
   } finally {
    locked=false;signatures.delete(dialog);refresh();
   }
  }
  weekly.addEventListener('click',e=>{
   const button=e.target.closest('button');
   if(!button||button.disabled)return;
   if(button.hasAttribute('data-weekly-close'))return weekly.close();
   if(button.dataset.weeklyPreview){
    selection.set(weekly,button.dataset.weeklyPreview);messages.delete(weekly);refresh();return;
   }
   const op=button.dataset.weeklyOp;
   if(op==='join')void send(weekly,{op,eventId:button.dataset.event},{close:true,revalidate:true});
   if(op==='leave')void send(weekly,{op},{close:true});
  });
  swords.addEventListener('click',e=>{
   const button=e.target.closest('button');
   if(!button||button.disabled)return;
   if(button.hasAttribute('data-sword-event-close'))return swords.close();
   if(button.dataset.swordPreview){
    selection.set(swords,button.dataset.swordPreview);messages.delete(swords);refresh();return;
   }
   if(button.hasAttribute('data-sword-event-join')) {
    const op=button.hasAttribute('data-event-leave')?'leave':'join-swords';
    void send(swords,{op},{close:true,revalidate:op==='join-swords'});
   }
  });
  admin.addEventListener('input',e=>{if(e.target.closest('#weeklyBossConfig'))dirty=true;});
  admin.addEventListener('change',e=>{
   if(!e.target.matches('[data-weekly-admiral]')||!admirals.some(b=>b.id===e.target.value))return;
   selection.set(admin,e.target.value);
   dirty=false;
   messages.delete(admin);
   refresh();
  });
  admin.addEventListener('click',e=>{
   const button=e.target.closest('button');
   if(!button||button.disabled)return;
   if(button.hasAttribute('data-weekly-admin-close'))return admin.close();
   if(button.hasAttribute('data-event-referral-report')&&referralAllowed&&data()?.canManage===true){
    referralOpen=true;
    root.MareReferralReport.open(admin,session,()=>{
     dirty=false;referralOpen=false;signatures.delete(admin);refresh();
     admin.querySelector('[data-event-referral-report]')?.focus();
    });
    return;
   }
   if(referralOpen)return;
   const op=button.dataset.weeklyOp,m=adminModel(data(),state(),selection.get(admin));
   if(!m.admin||!m.ready)return;
   if(op==='test'&&m.canTest)void send(admin,{op,bossId:m.boss.id},{close:true});
   if(op==='join')void send(admin,{op,eventId:button.dataset.event},{close:true});
   if(op==='leave')void send(admin,{op},{close:true});
   if(op==='cancel'&&root.confirm('Encerrar este encontro e retornar os participantes ao porto?'))
    void send(admin,{op,eventId:button.dataset.event,version:Number(button.dataset.version)});
  });
  admin.addEventListener('submit',e=>{
   if(e.target.id!=='weeklyBossConfig')return;
   e.preventDefault();
   const m=adminModel(data(),state(),selection.get(admin));
   if(!m.canConfigure||!e.target.reportValidity())return;
   const form=new FormData(e.target),config={mapId:'marineford',spawn:{},entry:{},profile:{attackSec:root.MareCharacters?.monsterAttackInterval??2/3},balanceApproved:form.get('balanceApproved')==='on'};
   for(const [name] of fields) {
    const [group,field]=name.split('.'),n=Number(form.get(name));
    if(field)config[group][field]=n;else config[group]=n;
   }
   void send(admin,{op:'configure',bossId:m.boss.id,revision:Number(e.target.dataset.revision),config});
  });
  doc.addEventListener('visibilitychange',()=>{if(!doc.hidden&&dialogs.some(d=>d.open))read();});
  doc.getElementById('modesMenuTrigger')?.addEventListener('click',connect);
  captainTrigger?.addEventListener('click',connect);
  root.addEventListener('pagehide',()=>{
   if(timer!==null)root.clearInterval(timer);
   timer=null;
   unsubscribe?.();
   unsubscribe=null;
   session=null;
  });
  root.addEventListener('pageshow',()=>{
   connect();
   if(timer===null&&dialogs.some(d=>d.open)){timer=root.setInterval(tick,500);read();}
  });
  connect();
  root.queueMicrotask(connect);
 }
 if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})(globalThis);
