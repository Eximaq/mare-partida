/* Liga do Coliseu: server-owned challenges and an isolated combat viewer. */
(function(root){
  'use strict';
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const number=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:0});
  const date=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Fortaleza',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const whole=value=>Math.max(0,Math.floor(Number(value)||0));
  const fmt=value=>number.format(whole(value));
  const signed=value=>Number(value)>0?'+'+fmt(value):Number(value)<0?'−'+fmt(-value):'0';
  const stamp=value=>Number.isFinite(Date.parse(value))?date.format(new Date(value)):'—';
  const rules=root.MareColiseuRules||(typeof module==='object'&&module.exports?require('./coliseu-rules.js'):null);
  const factions=[['all','Todas'],['pirate','Pirata'],['marine','Marinha'],['revolutionary','Exército Revolucionário'],['government','Governo Mundial']];
  const classes={sword:'Espadachim',brawler:'Lutador',gunner:'Atirador',rogue:'Assassino',cyborg:'Ciborgue',strategist:'Mago',healer:'Curandeiro'};
  const tiers={bronze:'Bronze',prata:'Prata',ouro:'Ouro',platina:'Platina',diamante:'Diamante',mestre:'Mestre dos Mares',lenda:'Lenda dos Mares'};
  const titles={diamante:'Gladiador de Diamante',mestre:'Mestre do Coliseu',lenda:'Lenda do Coliseu'};
  const errors={
    coliseu_no_opponent:'Nenhum adversário compatível está disponível. Tente novamente mais tarde; seu desafio foi preservado.',
    coliseu_daily_limit:'Você já utilizou os dez desafios de hoje. Aguarde a renovação diária.',
    coliseu_active_match:'Seu combate ainda está em andamento. Acompanhe a luta antes do próximo desafio.',
    coliseu_activity_locked:'Aguarde o término do combate do Coliseu para alterar seu personagem.',
    coliseu_potions_forbidden:'Poções não podem ser usadas no Coliseu.',
    coliseu_leave_activity:'Retorne ao Porto das Correntes para iniciar um desafio.',
    coliseu_reward_not_ready:'A recompensa estará disponível ao encerrar a temporada.',
    coliseu_reward_claimed:'Esta recompensa já foi recebida.',
    coliseu_match_not_found:'Este combate não está mais disponível para reprodução.',
    coliseu_unavailable:'O Coliseu ainda não está disponível neste servidor. Tente novamente mais tarde.',
    coliseu_calendar_changed:'O calendário do Coliseu está sendo atualizado. Tente novamente mais tarde.',
    coliseu_season_not_started:'A temporada ainda não começou. Confira a data no cabeçalho.',
    coliseu_match_in_progress:'Seu combate está em andamento. Acompanhe a luta antes do próximo desafio.',
    coliseu_combat_locked:'Aguarde o término do combate do Coliseu para usar itens ou alterar seu personagem.',
    coliseu_return_to_port:'Retorne ao Porto das Correntes para iniciar um desafio.',
    coliseu_fighter_unavailable:'A configuração do personagem está indisponível. Atualize o jogo e tente novamente.',
    coliseu_season_active:'A recompensa estará disponível ao encerrar a temporada.',
    coliseu_reward_unavailable:'Não há uma recompensa pendente para esta temporada.',
    control_required:'Assuma o controle do personagem nesta aba para desafiar.',
    control_conflict:'Outra aba está controlando o personagem. Retome o controle para desafiar.',
    pending_command:'Uma ação está sendo confirmada. Aguarde antes de tentar novamente.',
    war_activity_locked:'Saia da Guerra dos Reinos antes de iniciar o Coliseu.'
  };
  const factionId=value=>value==='revolution'?'revolutionary':factions.some(([id])=>id===value)?value:'all';
  const tierId=value=>Object.hasOwn(tiers,value)?value:'bronze';
  const title=elo=>elo?.label||[elo?.name||tiers[tierId(elo?.id)],elo?.division].filter(Boolean).join(' ');
  const badge=(elo,large=false)=>'<img class="coliseu-elo-badge'+(large?' is-large':'')+'" src="assets/ui/crew/elos/'+tierId(elo?.id)+'.png" alt="" width="'+(large?156:44)+'" height="'+(large?156:44)+'">';
  const eloText=elo=>'<strong class="coliseu-elo" data-elo="'+tierId(elo?.id)+'">'+esc(title(elo))+'</strong>';
  const playerText=p=>'<strong class="coliseu-player-name" data-faction="'+factionId(p?.factionId)+'">'+esc(p?.name||'Navegante')+'</strong><small class="coliseu-player-details"><span data-class="'+esc(p?.classId)+'">'+esc(classes[p?.classId]||p?.classId||'')+'</span> · Nv. '+fmt(p?.level)+(p?.hierarchy?' · <span data-faction="'+factionId(p.factionId)+'">'+esc(p.hierarchy)+'</span>':'')+'</small>';
  const op=(name,label,extra='',disabled=false)=>'<button type="button" data-coliseu-op="'+name+'"'+(disabled?' disabled':'')+extra+'>'+label+'</button>';
  const scoreRules=()=>'<p class="coliseu-score-rules"><span>Vitória <b class="is-positive">+10</b></span><span>Vitória contra elo muito inferior <b class="is-gold">+5</b></span><span>Derrota <b class="is-negative">−10</b></span></p>';
  const resultViewed=(data,options)=>!!data.activeMatch?.id&&!!options.revealedMatches?.includes(data.activeMatch.id);
  function presentedSelf(data,options){
    const p=data.self,active=data.activeMatch;
    if(!active||resultViewed(data,options)||active.seasonId&&data.season?.id&&active.seasonId!==data.season.id)return p;
    const known=typeof active.seasonId==='string'&&active.seasonId===data.season?.id&&Number.isSafeInteger(active.pointsBefore)&&active.pointsBefore>=0;
    const match=(data.history||[]).find(r=>r.id===active.id);
    return {...p,points:known?active.pointsBefore:null,elo:known?rules?.elo(active.pointsBefore):null,position:null,
      wins:known&&match?Math.max(0,whole(p.wins)-(match.result==='win'?1:0)):null,resultPending:true};
  }
  const visibleElo=p=>p?.elo?eloText(p.elo):'<strong class="is-muted">Em andamento</strong>';
  const visibleNumber=value=>value==null?'—':fmt(value);
  function challengeState(data,session,sending,viewed=false){
    if(!data||!session?.available)return {disabled:true,reason:'Entre no modo online para disputar a Liga do Coliseu.'};
    if(!session.controlled)return {disabled:true,reason:'Assuma o controle do personagem nesta aba para desafiar.'};
    if(sending||session.busy||session.pending)return {disabled:true,reason:'Confirmando sua ação no servidor…'};
    if(data.activeMatch)return {disabled:true,reason:viewed?'O resultado está disponível. Aguarde a liberação do próximo desafio.':'Seu combate está em andamento. Você pode acompanhá-lo abaixo.'};
    if(whole(data.daily?.remaining)<1)return {disabled:true,reason:'Os desafios renovam às '+stamp(data.daily?.resetsAt)+' (horário de Brasília).'};
    if(data.canChallenge===false)return {disabled:true,reason:errors[data.challengeBlockedReason]||'O personagem ainda não está disponível para desafiar. Atualize a Arena.'};
    return {disabled:false,reason:'Pareamento por elo e poder, com jogadores online ou offline.'};
  }
  function pagination(count,page,kind){
    const pages=Math.max(1,Math.ceil(count/10)),current=Math.max(1,Math.min(pages,whole(page)||1));
    if(count<=10)return '<p class="coliseu-count">'+fmt(count)+' '+(kind==='ranking'?'jogadores':'combates')+'</p>';
    return '<nav class="coliseu-pagination" aria-label="Páginas do '+(kind==='ranking'?'ranking':'histórico')+'"><span>'+((current-1)*10+1)+'–'+Math.min(current*10,count)+' de '+fmt(count)+'</span><div>'+Array.from({length:pages},(_,i)=>'<button type="button" data-coliseu-page="'+(i+1)+'" aria-current="'+(current===i+1?'page':'false')+'">'+(i+1)+'</button>').join('')+'</div></nav>';
  }
  function renderArena(data,options){
    const p=data.self,e=p.elo||{},d=data.daily||{},viewed=resultViewed(data,options),state=challengeState(data,options.session,options.sending,viewed);
    const progress=Math.max(0,Math.min(100,Number(e.progress)*100||0)),limit=whole(d.limit)||10;
    const active=data.activeMatch;
    const classification=p.elo?badge(e,true)+eloText(e)+'<span class="coliseu-progress-caption">'+(e.max?fmt(p.points)+' pontos':fmt(e.pointsWithinDivision)+' / 100 pontos')+'</span><div class="coliseu-progress" role="progressbar" aria-label="Progresso para '+esc(e.nextLabel||'o próximo elo')+'" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Math.round(e.max?100:progress)+'"><span style="width:'+(e.max?100:progress)+'%"></span></div><small>'+(e.max?'Elo máximo alcançado':esc(fmt(e.pointsToNext)+' pontos para '+(e.nextLabel||'o próximo elo')))+'</small>':'<strong class="coliseu-rating-pending">Classificação em atualização</strong><small>O resultado aparece ao término do combate.</small>';
    return '<section class="coliseu-arena-overview" aria-label="Seu elo e desafios"><aside class="coliseu-profile"><div class="coliseu-profile-face" aria-hidden="true"><span>'+esc(Array.from(p.name||'?')[0])+'</span><canvas data-coliseu-portrait width="96" height="104"></canvas></div><div>'+playerText(p)+'<p>Poder <b>'+fmt(p.power)+'</b></p><small>'+(p.position?'Posição geral '+fmt(p.position)+'ª':p.wins==null?'Combate em andamento':fmt(p.wins)+' vitórias'+(p.resultPending?' antes do combate':''))+'</small></div></aside>'+
      '<div class="coliseu-current-elo"><span class="coliseu-kicker">Seu elo</span>'+classification+(p.resultPending&&p.elo?'<span class="coliseu-result-pending">Combate em andamento · seu elo anterior</span>':'')+'</div>'+
      '<aside class="coliseu-daily"><span aria-hidden="true">⚔</span><strong>'+fmt(Math.min(limit,whole(d.remaining)))+' / '+fmt(limit)+'</strong><span>Desafios restantes</span><small>Renovação diária às 00h</small></aside></section>'+
      '<section class="coliseu-matchmaking" aria-label="Pareamento">'+op('challenge',options.sending?'Buscando adversário…':'Buscar adversário',' class="coliseu-primary"',state.disabled)+'<p>'+esc(state.reason)+'</p>'+(active?op('watch',viewed?'Rever combate':'Acompanhar combate',' data-match="'+esc(active.id)+'" class="coliseu-watch"'):'')+'<div class="coliseu-combat-policy"><span>Automático obrigatório</span><span>Sem poções</span><span>Combate visualizável</span></div>'+scoreRules()+'</section>'+
      '<details class="coliseu-how"><summary>Como funciona o Coliseu</summary><p>O pareamento procura um jogador de elo próximo e poder compatível, usando a configuração salva dele mesmo quando estiver offline. Os dois personagens lutam automaticamente no Coliseu de Dressrosa.</p><p>Cada desafio válido consome uma das dez tentativas diárias e altera apenas os seus pontos. Uma vitória contra um adversário com '+fmt(data.policy?.lowerEloGapPoints||root.MareColiseuRules?.policy?.lowerEloGapPoints||400)+' ou mais pontos abaixo de você rende 5 pontos; nas demais vitórias, 10 pontos. A derrota retira até 10 pontos. Empates mantêm a pontuação.</p><p>Equipamentos e habilidades ficam definidos no início da luta. Pausar a visualização ou fechar esta janela não interrompe o combate nem devolve o desafio.</p></details>';
  }
  function renderRanking(data,options){
    const rows=(data.ranking||[]).slice(0,30),page=Math.max(1,Math.min(Math.ceil(rows.length/10)||1,whole(options.page)||1)),self=data.self;
    const scope=factionId(options.faction||'all'),scopeName=scope==='all'?'Geral':factions.find(([id])=>id===scope)[1];
    const row=original=>{
      const p=original.id===self?.id&&self.resultPending?{...original,points:self.points,elo:self.elo,wins:self.wins,position:null,resultPending:true}:original;
      return '<tr'+(p.id===self?.id?' class="is-self"':'')+'><td class="coliseu-position">'+visibleNumber(p.position)+'</td><td>'+playerText(p)+(p.resultPending?'<small class="coliseu-result-pending">Combate em andamento</small>':'')+'</td><td class="coliseu-number">'+fmt(p.power)+'</td><td>'+visibleElo(p)+'</td><td class="coliseu-number">'+visibleNumber(p.points)+'</td><td class="coliseu-number">'+visibleNumber(p.wins)+'</td></tr>';
    };
    return '<header class="coliseu-section-heading"><h3>Ranking do Coliseu</h3><strong>Top 30</strong><p>Classificação: '+esc(scopeName)+'</p></header><nav class="coliseu-factions" aria-label="Filtrar ranking por facção">'+factions.map(([id,label])=>'<button type="button" data-coliseu-faction="'+id+'" aria-pressed="'+(id===scope)+'"><i data-faction="'+id+'" aria-hidden="true"></i>'+label+'</button>').join('')+'</nav>'+
      '<div class="coliseu-table-wrap" tabindex="0" role="region" aria-label="Classificação dos jogadores"><table class="coliseu-table"><thead><tr><th scope="col">Posição</th><th scope="col">Jogador</th><th scope="col"><button type="button" class="coliseu-power-info" data-coliseu-op="power-help" aria-label="Sobre o poder no ranking" aria-describedby="coliseuPowerHelp">Poder <span aria-hidden="true">ⓘ</span></button></th><th scope="col">Elo</th><th scope="col">Pontos</th><th scope="col">Vitórias</th></tr></thead><tbody>'+rows.slice((page-1)*10,page*10).map(row).join('')+'</tbody></table>'+(rows.length?'':'<p class="coliseu-empty">Ainda não há jogadores classificados'+(scope!=='all'?' nesta facção':'')+'. Os primeiros desafios formarão o ranking.</p>')+'</div>'+
      '<p id="coliseuPowerHelp" class="coliseu-tooltip" role="tooltip" popover="manual">Poder registrado na última participação. O pareamento usa o poder atual.</p>'+
      (self?'<div class="coliseu-self-rank"><span>Sua posição geral'+(self.resultPending?' · em atualização':self.position?' · '+fmt(self.position)+'ª':' · sem classificação')+'</span><div>'+playerText(self)+'</div>'+visibleElo(self)+'<b>'+visibleNumber(self.points)+' pontos</b><span>'+visibleNumber(self.wins)+' vitórias</span></div>':'')+pagination(rows.length,page,'ranking');
  }
  function renderHistory(data,options){
    const rows=data.history||[],page=Math.max(1,Math.min(Math.ceil(rows.length/10)||1,whole(options.page)||1)),visible=rows.slice((page-1)*10,page*10);
    const pendingId=resultViewed(data,options)?null:data.activeMatch?.id;
    const finished=visible.filter(r=>r.id!==pendingId),pending=visible.length-finished.length;
    const wins=finished.filter(r=>r.result==='win').length,losses=finished.filter(r=>r.result==='loss').length,balance=finished.reduce((sum,r)=>sum+(Number(r.pointDelta)||0),0);
    const row=r=>{
      const active=r.id===pendingId;
      const result=active?'<strong class="is-gold">Em andamento</strong>':'<strong class="'+(r.result==='win'?'is-positive':r.result==='loss'?'is-negative':'is-muted')+'">'+({win:'Vitória',loss:'Derrota',draw:'Empate'}[r.result]||'Concluído')+'</strong>'+(r.result==='win'&&r.pointDelta===5?'<small>Elo muito inferior</small>':'');
      return '<tr><td><time datetime="'+esc(r.createdAt)+'">'+esc(stamp(r.createdAt))+'</time></td><td>'+playerText(r.opponent)+'</td><td class="coliseu-number">'+fmt(r.opponent?.power)+'</td><td>'+eloText(r.opponent?.elo)+'</td><td>'+result+'</td><td class="coliseu-number '+(active?'is-muted':r.pointDelta>0?'is-positive':r.pointDelta<0?'is-negative':'')+'">'+(active?'—':signed(r.pointDelta))+'</td><td>'+op('watch',active?'Acompanhar':'Assistir',' data-match="'+esc(r.id)+'" aria-label="Assistir combate contra '+esc(r.opponent?.name)+'"')+'</td></tr>';
    };
    return '<header class="coliseu-section-heading"><h3>Histórico de combates</h3></header><div class="coliseu-history-summary"><span>'+fmt(finished.length)+' concluído'+(finished.length===1?'':'s')+'</span>'+(pending?'<span class="is-gold">'+fmt(pending)+' em andamento</span>':'')+'<span><b class="is-positive">'+fmt(wins)+'</b> vitórias</span><span><b class="is-negative">'+fmt(losses)+'</b> derrotas</span><span>Saldo <b class="'+(balance<0?'is-negative':'is-positive')+'">'+signed(balance)+'</b></span></div>'+
      '<div class="coliseu-table-wrap" tabindex="0" role="region" aria-label="Seus últimos combates"><table class="coliseu-table coliseu-history-table"><thead><tr><th scope="col">Data / hora</th><th scope="col">Adversário</th><th scope="col">Poder</th><th scope="col">Elo</th><th scope="col">Resultado</th><th scope="col">Pontos</th><th scope="col"><span class="coliseu-sr-only">Reprodução</span></th></tr></thead><tbody>'+visible.map(row).join('')+'</tbody></table>'+(rows.length?'':'<p class="coliseu-empty">Seu primeiro desafio aparecerá aqui. Volte à Arena para encontrar um adversário.</p>')+'</div>'+scoreRules()+pagination(rows.length,page,'history');
  }
  function renderRewards(data,options){
    const p=data.self,catalog=Array.isArray(data.rewards)?data.rewards:[],pending=data.pendingRewards||[];
    return '<header class="coliseu-section-heading"><h3>Recompensas por elo</h3><p>Recompensa conforme o elo ao encerrar a temporada.</p></header><p class="coliseu-reward-current">'+(p?.resultPending?'Elo antes do combate: ':'Seu elo atual: ')+visibleElo(p)+'</p><div class="coliseu-rewards-grid">'+catalog.map(r=>{
      const id=tierId(r.eloId),exclusive=r.skinStatus==='pending'||!!r.titleId,current=p?.elo?.id===id;
      return '<article class="coliseu-reward'+(exclusive?' is-exclusive':'')+(current?' is-current':'')+'" data-elo="'+id+'"><header>'+badge({id})+'<h4>'+tiers[id]+'</h4>'+(current?'<span class="coliseu-current-tag">Seu elo</span>':'')+'</header>'+(r.skinStatus==='pending'?'<p class="coliseu-skin-pending"><strong>Skin exclusiva</strong><span>Pendente</span></p>':'')+'<p class="coliseu-reward-berry">'+fmt(r.berry)+' Berry</p>'+(r.titleId?'<p class="coliseu-reward-title"><span>Título exclusivo</span><strong>'+esc(r.titleName||titles[id])+'</strong></p>':'')+'</article>';
    }).join('')+'</div>'+(pending.length?'<section class="coliseu-pending-rewards"><h4>Recompensas para receber</h4>'+pending.map(r=>'<div><p>'+esc(r.seasonName||'Temporada concluída')+' · '+eloText(r.elo)+'<small>'+fmt(r.berry)+' Berry'+(r.skinId?' + skin e título exclusivos':'')+'</small></p>'+op('claim','Receber recompensa',' data-season="'+esc(r.seasonId)+'"',!!options.sending||!options.session?.controlled||r.claimed)+'</div>').join('')+'</section>':'<p class="coliseu-reward-note">Disponível ao encerrar a temporada. Apenas a recompensa do elo final é concedida.</p>');
  }
  function render(view,data,options={}){
    if(!options.session?.data?.character)return '<div class="coliseu-empty"><h3>A Liga espera por você</h3><p>Entre no modo online para disputar o Coliseu com outros jogadores.</p></div>';
    if(!data)return options.error?'<div class="coliseu-empty"><p>Não foi possível consultar sua classificação.</p>'+op('refresh','Tentar novamente')+'</div>':'<div class="coliseu-empty"><p>Carregando a Liga do Coliseu…</p></div>';
    return ({arena:renderArena,ranking:renderRanking,history:renderHistory,rewards:renderRewards}[view]||renderArena)({...data,self:presentedSelf(data,options)},options);
  }
  function createController({session=()=>root.MareGameSession,onChange=()=>{},now=()=>root.performance.now()}={}){
    let data=null,error='',sending=false,reading=false,serial=0,identity=null,faction='all',received=0;
    const current=(s,id)=>s===session()&&id===s?.data?.character?.id;
    const notify=()=>onChange();
    const message=e=>errors[e?.code]||(!session()?.available?'Conexão interrompida. Reconecte para atualizar o Coliseu.':'Não foi possível atualizar o Coliseu. Tente novamente.');
    async function read(nextFaction=faction){
      faction=factionId(nextFaction);
      const s=session(),id=s?.data?.character?.id,version=++serial;
      if(id!==identity){identity=id;data=null;error='';}
      if(!id){reading=false;notify();return null;}
      reading=true;notify();
      try{
        const next=await s.api('/v1/characters/'+encodeURIComponent(id)+'/coliseu?faction='+faction);
        if(version!==serial||!current(s,id))return null;
        data=next;received=now();error='';return next;
      }catch(e){if(version===serial&&current(s,id))error=message(e);return null;}
      finally{if(version===serial){reading=false;notify();}}
    }
    async function execute(payload){
      const s=session(),id=s?.data?.character?.id;
      if(sending||!id||!s.available||!s.controlled||s.busy||s.pending)return null;
      if(payload.op==='challenge'&&challengeState(data,s,false).disabled)return null;
      sending=true;error='';notify();
      try{
        const receipt=await s.command('coliseu.execute',payload);
        if(!current(s,id))return null;
        await read();
        return receipt?.coliseu||receipt?.result?.coliseu||null;
      }catch(e){if(current(s,id))error=message(e);return null;}
      finally{sending=false;notify();}
    }
    return {
      get data(){return data;},get error(){return error;},get reading(){return reading;},get sending(){return sending;},
      get combatLocked(){return identity===session()?.data?.character?.id&&!!data?.activeMatch&&Date.parse(data.activeMatch.endsAt)>Date.parse(data.serverNow)+Math.max(0,now()-received);},
      read,challenge:async()=>{const result=await execute({op:'challenge'});return result?.matchId||null;},
      claim:seasonId=>execute({op:'claim',seasonId}),
      async replay(id){const s=session(),owner=s?.data?.character?.id;if(!owner)return null;const replay=await s.api('/v1/characters/'+encodeURIComponent(owner)+'/coliseu/matches/'+encodeURIComponent(id));return current(s,owner)?replay:null;},
      reset(){++serial;data=null;error='';reading=false;identity=null;notify();}
    };
  }
  const API={render,createController,challengeState};
  root.MareColiseuUI=API;
  if(typeof module==='object'&&module.exports)module.exports=API;
  if(!root.document)return;

  function boot(){
    const doc=root.document,menu=doc.getElementById('modesQuickMenu');
    if(!menu)return;
    const entry=doc.createElement('button');entry.type='button';entry.id='coliseuMenu';entry.setAttribute('role','menuitem');
    entry.innerHTML='<img src="assets/ui/crew/elos/ouro.png" alt="" width="28" height="28"><span>Liga do Coliseu</span>';menu.append(entry);
    const dialog=doc.createElement('dialog');dialog.className='coliseu-dialog';dialog.id='coliseuDialog';dialog.setAttribute('aria-labelledby','coliseuTitle');
    dialog.innerHTML='<header class="coliseu-header"><span>Kaizoku Idle</span><h2 id="coliseuTitle">Liga do Coliseu</h2><button type="button" data-coliseu-close aria-label="Fechar Liga do Coliseu">×</button></header>'+
      '<nav class="coliseu-tabs" role="tablist" aria-label="Seções do Coliseu">'+[['arena','Arena'],['ranking','Ranking'],['history','Histórico'],['rewards','Recompensas']].map(([id,label],i)=>'<button type="button" role="tab" id="coliseuTab-'+id+'" data-coliseu-tab="'+id+'" aria-selected="'+!i+'" aria-controls="coliseuContent" tabindex="'+(i?-1:0)+'">'+label+'</button>').join('')+'</nav>'+
      '<div class="coliseu-season" data-coliseu-season></div><div class="coliseu-message" role="status" aria-live="polite" hidden></div><div class="coliseu-content" id="coliseuContent" role="tabpanel" aria-labelledby="coliseuTab-arena"></div>'+
      '<section class="coliseu-viewer" aria-label="Combate do Coliseu de Dressrosa" hidden><header><h3>Coliseu de Dressrosa</h3><span>Combate automático · Sem poções</span></header><p data-coliseu-view-status role="status"></p><canvas width="1088" height="680" aria-label="Reprodução do combate automático">Acompanhe as barras de vida e o resultado do combate abaixo.</canvas><div class="coliseu-view-controls">'+op('pause','Pausar visualização')+op('speed','Velocidade 1×')+op('camera','Visão da arena')+op('restart','Rever do início')+op('back','Voltar à Arena')+'</div><p data-coliseu-replay-result aria-live="polite"></p><p class="coliseu-view-note">Os controles alteram apenas a visualização. O combate e o consumo do desafio são confirmados pelo servidor.</p></section>';
    doc.body.append(dialog);
    const content=dialog.querySelector('.coliseu-content'),season=dialog.querySelector('[data-coliseu-season]'),message=dialog.querySelector('.coliseu-message'),viewerPanel=dialog.querySelector('.coliseu-viewer'),canvas=viewerPanel.querySelector('canvas');
    let tab='arena',faction='all',page=1,viewer=null,replay=null,viewerState={},viewRequest=0,observed=null,subscription=null,poll=null,portraitRenderer=null,portraitPainter=null,portraitFrame=0,portraitPendingKey=null,portraitReadyKey=null,lastMarkup='',showingBattle=false;
    const viewedKey='mare-coliseu-viewed-v1';let revealedMatches=[];
    try{const saved=JSON.parse(root.sessionStorage.getItem(viewedKey)||'[]');if(Array.isArray(saved))revealedMatches=saved.filter(id=>typeof id==='string'&&id.length<=128).slice(0,30);}catch{}
    function rememberResult(id){
      if(!id)return;
      revealedMatches=[id,...revealedMatches.filter(match=>match!==id)].slice(0,30);
      try{root.sessionStorage.setItem(viewedKey,JSON.stringify(revealedMatches));}catch{}
    }
    const controller=createController({onChange:paint});
    const session=()=>root.MareGameSession;
    function paint(){
      if(!dialog.open)return;
      const data=controller.data;
      dialog.setAttribute('aria-busy',String(controller.reading||controller.sending));
      message.hidden=!controller.error;message.textContent=controller.error;
      season.textContent=data?.season?(data.season.name+' · Até '+stamp(data.season.endsAt)):'';
      const html=render(tab,data,{session:session(),sending:controller.sending,error:controller.error,faction,page,revealedMatches});
      if(html!==lastMarkup){lastMarkup=html;content.innerHTML=html;}
      paintPortrait();
      const busy=controller.sending;
      for(const button of dialog.querySelectorAll('[data-coliseu-faction]'))button.disabled=busy;
    }
    function paintPortrait(){
      const target=content.querySelector('[data-coliseu-portrait]'),p=controller.data?.self;
      if(!target||!p||!root.MareSocialUI?.createPortraits||!root.MarePaperDoll96Lobby)return;
      // Complete visuals prepare asynchronously outside the native wardrobe's
      // onChange callback. Warm the exact portrait, then draw it once ready.
      const actor=root.MarePaperDoll96Lobby.portraitPlayer({...p,preferences:{hideHeadgear:p.hideHeadgear}});
      const complete=root.MareVisualCompletoRenderer,key=JSON.stringify([actor.classId,actor.appearance96,actor.equipment,actor.cosmetics,actor.hideHeadgear]);
      if(complete?.equipped(actor)&&portraitReadyKey!==key){
        if(portraitPendingKey!==key){
          portraitPendingKey=key;
          Promise.resolve(complete.prepare(actor,{action:'idle',direction:'south',consumer:'social-portrait'})).then(ready=>{
            if(portraitPendingKey!==key)return;portraitPendingKey=null;
            if(ready){portraitReadyKey=key;if(dialog.open)paintPortrait();}
          }).catch(()=>{if(portraitPendingKey===key)portraitPendingKey=null;});
        }
        return;
      }
      portraitPainter??=root.MareSocialUI.createPortraits((ctx,player,{x,y})=>{
        portraitRenderer??=root.MarePaperDoll96Lobby.create({sharedLobby:true,onChange:()=>{if(!portraitFrame)portraitFrame=root.requestAnimationFrame(()=>{portraitFrame=0;paintPortrait();});}});
        return portraitRenderer.draw(ctx,root.MarePaperDoll96Lobby.portraitPlayer({...player,preferences:{hideHeadgear:player.hideHeadgear}}),{scene:'lobby',action:'idle',direction:'south',time:0,x,y,scale:.77,consumer:'social-portrait'});
      });
      portraitPainter(target,p);
    }
    function setTab(next){
      if(!['arena','ranking','history','rewards'].includes(next))return;
      tab=next;page=1;showingBattle=false;viewer?.pause();viewerPanel.hidden=true;content.hidden=false;
      for(const b of dialog.querySelectorAll('[data-coliseu-tab]')){const selected=b.dataset.coliseuTab===tab;b.setAttribute('aria-selected',String(selected));b.tabIndex=selected?0:-1;}
      content.setAttribute('aria-labelledby','coliseuTab-'+tab);lastMarkup='';paint();
    }
    function powerHelp(show,button=content.querySelector('.coliseu-power-info')){
      const help=content.querySelector('#coliseuPowerHelp');if(!help)return;
      if(!show){if(help.matches(':popover-open'))help.hidePopover();return;}
      if(!button)return;
      if(!help.matches(':popover-open'))help.showPopover();
      const anchor=button.getBoundingClientRect(),box=help.getBoundingClientRect();
      help.style.left=Math.max(12,Math.min(anchor.left+(anchor.width-box.width)/2,root.innerWidth-box.width-12))+'px';
      help.style.top=Math.max(12,anchor.bottom+box.height+20>root.innerHeight?anchor.top-box.height-8:anchor.bottom+8)+'px';
    }
    function paintViewer(state){
      viewerState=state||{};
      canvas.classList.toggle('is-pending',!state?.ready);canvas.setAttribute('aria-hidden',String(!state?.ready));
      const elapsed=whole(state?.elapsedMs/1000),duration=whole(state?.durationMs/1000);
      viewerPanel.querySelector('[data-coliseu-view-status]').textContent=state?.error|| (state?.loading?'Preparando o Coliseu de Dressrosa…':elapsed+' / '+duration+' s');
      viewerPanel.querySelector('[data-coliseu-op="pause"]').textContent=state?.playing?'Pausar visualização':'Continuar visualização';
      viewerPanel.querySelector('[data-coliseu-op="speed"]').textContent='Velocidade '+(state?.speed||1)+'×';
      viewerPanel.querySelector('[data-coliseu-op="camera"]').textContent=state?.introduction||state?.camera==='overview'?'Focar combate':'Visão da arena';
      for(const b of viewerPanel.querySelectorAll('button'))if(b.dataset.coliseuOp!=='back')b.disabled=!state?.ready;
      if(!state?.ready||state?.elapsedMs<state?.durationMs)viewerPanel.querySelector('[data-coliseu-replay-result]').textContent='';
    }
    async function watch(id){
      const request=++viewRequest;
      setTab('arena');showingBattle=true;content.hidden=true;viewerPanel.hidden=false;
      viewer?.dispose();viewer=null;replay=null;
      paintViewer({ready:false,loading:true});
      try{
        const battle=await controller.replay(id);
        if(request!==viewRequest||!dialog.open||!showingBattle)return;
        if(!battle||!root.MareColiseuArena)throw new Error('viewer unavailable');
        replay=battle;
        const candidate=root.MareColiseuArena.create({canvas,onState:state=>{if(request===viewRequest&&dialog.open&&showingBattle)paintViewer(state);},onEnded:()=>{
          if(request!==viewRequest||!dialog.open||!showingBattle)return;
          rememberResult(replay?.id);
          const result=viewerPanel.querySelector('[data-coliseu-replay-result]');
          result.textContent=({win:'Vitória',loss:'Derrota',draw:'Empate'}[replay?.result]||'Combate concluído')+' · '+signed(replay?.pointDelta)+' pontos';
          void controller.read(faction);
        }});
        viewer=candidate;
        const loaded=await candidate.load(battle);
        if(loaded===false||request!==viewRequest||!dialog.open||!showingBattle){candidate.dispose();if(viewer===candidate){viewer=null;replay=null;}return;}
        candidate.play();
      }catch(e){if(request===viewRequest){viewer?.dispose();viewer=null;replay=null;paintViewer({ready:false,loading:false,error:errors[e.code]||'Não foi possível carregar o combate. Seu desafio permanece registrado no Histórico.'});}}
    }
    function refresh(){
      const s=session(),id=s?.data?.character?.id;
      if(id!==observed){observed=id;controller.reset();++viewRequest;viewer?.dispose();viewer=null;replay=null;setTab('arena');}
      if(dialog.open&&!controller.sending)void controller.read(faction);
    }
    const open=()=>{
      menu.classList.add('hidden');doc.getElementById('modesMenuTrigger')?.setAttribute('aria-expanded','false');
      root.dispatchEvent(new Event('blur'));
      if(!dialog.open)dialog.showModal();
      if(subscription!==session()){subscription=session();subscription?.subscribe(()=>{if(dialog.open&&observed!==session()?.data?.character?.id)refresh();else paint();});}
      setTab('arena');refresh();clearInterval(poll);poll=root.setInterval(()=>{if(dialog.open&&!doc.hidden&&!controller.sending&&!controller.reading)void controller.read(faction);},7000);
    };
    Object.assign(API,{open,close:()=>dialog.close(),combatLocked:()=>controller.combatLocked||showingBattle,isOpen:()=>dialog.open});
    entry.addEventListener('click',open);
    dialog.querySelector('[data-coliseu-close]').addEventListener('click',()=>dialog.close());
    dialog.addEventListener('close',()=>{clearInterval(poll);++viewRequest;showingBattle=false;viewer?.pause();doc.getElementById('modesMenuTrigger')?.focus();});
    dialog.addEventListener('keydown',event=>{
      event.stopPropagation();
      if(event.key==='Escape'&&content.querySelector('#coliseuPowerHelp:popover-open')){event.preventDefault();powerHelp(false);return;}
      const current=event.target.closest('[data-coliseu-tab]');
      if(!current||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
      event.preventDefault();const buttons=[...dialog.querySelectorAll('[data-coliseu-tab]')],index=buttons.indexOf(current),next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;
      setTab(buttons[next].dataset.coliseuTab);buttons[next].focus();
    });
    dialog.addEventListener('click',event=>{
      const b=event.target.closest('button');if(!b||b.disabled)return;
      if(b.dataset.coliseuTab){setTab(b.dataset.coliseuTab);return;}
      if(b.dataset.coliseuFaction){faction=factionId(b.dataset.coliseuFaction);page=1;void controller.read(faction);return;}
      if(b.dataset.coliseuPage){page=whole(b.dataset.coliseuPage);paint();return;}
      const operation=b.dataset.coliseuOp;
      if(operation==='refresh')void controller.read(faction);
      if(operation==='power-help')powerHelp(true,b);
      if(operation==='challenge')void controller.challenge().then(id=>{if(id&&dialog.open)void watch(id);});
      if(operation==='watch')void watch(b.dataset.match);
      if(operation==='claim')void controller.claim(b.dataset.season);
      if(operation==='pause'){if(viewerState.playing)viewer?.pause();else viewer?.play();}
      if(operation==='speed')viewer?.setSpeed(viewerState.speed===2?1:2);
      if(operation==='camera')viewer?.setCamera(viewerState.introduction||viewerState.camera==='overview'?'duel':'overview');
      if(operation==='restart'){viewer?.seek(0);viewer?.play();}
      if(operation==='back'){++viewRequest;setTab('arena');void controller.read(faction);}
    });
    content.addEventListener('pointerover',event=>{const b=event.target.closest('.coliseu-power-info');if(b)powerHelp(true,b);});
    content.addEventListener('pointerout',event=>{if(event.target.closest('.coliseu-power-info,.coliseu-tooltip')&&!event.relatedTarget?.closest?.('.coliseu-power-info,.coliseu-tooltip')&&!doc.activeElement?.matches('.coliseu-power-info'))powerHelp(false);});
    content.addEventListener('focusin',event=>{const b=event.target.closest('.coliseu-power-info');if(b)powerHelp(true,b);});
    content.addEventListener('focusout',event=>{if(event.target.closest('.coliseu-power-info'))powerHelp(false);});
    dialog.addEventListener('pointerdown',event=>{if(!event.target.closest('.coliseu-power-info,.coliseu-tooltip'))powerHelp(false);});
    doc.addEventListener('visibilitychange',()=>{if(doc.hidden)viewer?.pause();else if(dialog.open)void controller.read(faction);});
    root.addEventListener('pagehide',event=>{if(event.persisted){viewer?.pause();return;}clearInterval(poll);viewer?.dispose();portraitRenderer?.dispose?.();if(portraitFrame)root.cancelAnimationFrame(portraitFrame);});
  }
  if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})(globalThis);
