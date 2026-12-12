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
  function healthView(fighter={}){
    const maxHP=Number.isFinite(fighter.maxHP)?Math.max(0,fighter.maxHP):0;
    const hp=Number.isFinite(fighter.hp)?Math.max(0,Math.min(maxHP,fighter.hp)):0;
    const available=maxHP>0;
    return {hp,maxHP,percent:available?hp/maxHP*100:0,available,defeated:available&&hp===0};
  }
  function countdown(endsAt,serverTime){
    const end=Date.parse(endsAt);
    if(!Number.isFinite(end)||!Number.isFinite(serverTime))return '—';
    const seconds=Math.max(0,Math.ceil((end-serverTime)/1000)),pad=n=>String(n).padStart(2,'0');
    return pad(Math.floor(seconds/86400))+'D'+pad(Math.floor(seconds/3600)%24)+':'+pad(Math.floor(seconds/60)%60)+':'+pad(seconds%60);
  }
  const rules=root.MareColiseuRules||(typeof module==='object'&&module.exports?require('./coliseu-rules.js'):null);
  const factions=[['all','Todas'],['pirate','Pirata'],['marine','Marinha'],['revolutionary','Exército Revolucionário'],['government','Governo Mundial']];
  const classes={sword:'Espadachim',brawler:'Lutador',gunner:'Atirador',rogue:'Assassino',cyborg:'Ciborgue',strategist:'Mago',healer:'Curandeiro'};
  const tiers={bronze:'Bronze',prata:'Prata',ouro:'Ouro',platina:'Platina',diamante:'Diamante',mestre:'Mestre dos Mares',lenda:'Lenda dos Mares'};
  const titles={diamante:'Gladiador de Diamante',mestre:'Mestre do Coliseu',lenda:'Lenda do Coliseu'};
  const errors={
    coliseu_no_opponent:'Nenhum adversário compatível está disponível. Tente novamente mais tarde; seu desafio foi preservado.',
    coliseu_hall_changed:'A lista de adversários foi atualizada. Escolha novamente; nenhum desafio foi gasto.',
    coliseu_opponent_unavailable:'Este adversário não está mais disponível para a sua faixa de poder e elo. Escolha outro; nenhum desafio foi gasto.',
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
  const badge=(elo,large=false)=>'<img class="coliseu-elo-badge'+(large?' is-large':'')+'" src="assets/ui/crew/elos/'+tierId(elo?.id)+'.webp" alt="" width="'+(large?156:44)+'" height="'+(large?156:44)+'">';
  const eloText=elo=>'<strong class="coliseu-elo" data-elo="'+tierId(elo?.id)+'">'+esc(title(elo))+'</strong>';
  const playerText=p=>'<strong class="coliseu-player-name" data-faction="'+factionId(p?.factionId)+'">'+esc(p?.name||'Navegante')+'</strong><small class="coliseu-player-details"><span data-class="'+esc(p?.classId)+'">'+esc(classes[p?.classId]||p?.classId||'')+'</span> · Nv. '+fmt(p?.level)+(p?.hierarchy?' · <span data-faction="'+factionId(p.factionId)+'">'+esc(p.hierarchy)+'</span>':'')+'</small>';
  const portrait=(p,kind='self',match='')=>'<span class="coliseu-profile-face"'+(root.MareSocialUI?.playerMenuAttributes?.(p)||'')+'><span aria-hidden="true">'+esc(Array.from(p?.name||'?')[0])+'</span><canvas aria-hidden="true" data-coliseu-portrait="'+esc(p?.id||'')+'" data-portrait-kind="'+kind+'"'+(match?' data-portrait-match="'+esc(match)+'"':'')+' width="96" height="104"></canvas></span>';
  const playerIdentity=(p,kind,match)=>'<div class="coliseu-player-identity">'+portrait(p,kind,match)+'<div>'+playerText(p)+'</div></div>';
  const op=(name,label,extra='',disabled=false)=>'<button type="button" data-coliseu-op="'+name+'"'+(disabled?' disabled':'')+extra+'>'+label+'</button>';
  const rewardDot='<span class="reward-pending-dot" role="img" aria-label="Recompensa disponível" title="Recompensa disponível"></span>';
  const pendingRewards=data=>(data?.pendingRewards||[]).filter(reward=>!reward.claimed);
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
    return {disabled:false,reason:''};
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
    const opponents=(data.opponents||[]).slice(0,5),available=opponents.filter(p=>p.available!==false).length;
    const hall='<section class="coliseu-opponent-hall" aria-label="Hall de adversários"><header><h3>Escolha seu adversário</h3><span>'+available+' disponíve'+(available===1?'l':'is')+'</span></header>'+
      (opponents.length?'<div class="coliseu-hall-list">'+opponents.map(rival=>'<article class="coliseu-hall-row">'+playerIdentity({...rival,hierarchy:null},'opponent')+'<div class="coliseu-hall-stats"><div class="coliseu-hall-rating">'+eloText(rival.elo)+'<small>'+fmt(rival.points)+' pontos</small></div><p class="coliseu-hall-power"><span>Poder</span><strong>'+fmt(rival.power)+'</strong></p></div>'+op('challenge',options.sending?'Preparando…':rival.available===false?'Indisponível':'Lutar',' data-opponent="'+esc(rival.id)+'" class="coliseu-hall-fight" aria-label="Lutar contra '+esc(rival.name)+'"',state.disabled||!data.hall?.id||rival.available===false)+'</article>').join('')+'</div>':'<div class="coliseu-hall-empty"><p>Nenhum adversário compatível está disponível agora.</p>'+op('refresh','Atualizar','',options.sending)+'</div>')+
      (state.reason?'<p class="coliseu-hall-status" role="status">'+esc(state.reason)+'</p>':'')+
      (active?op('watch',viewed?'Rever combate':'Acompanhar combate',' data-match="'+esc(active.id)+'" class="coliseu-watch"'):'')+'</section>';
    return '<section class="coliseu-arena-overview coliseu-hall-overview" aria-label="Seu elo e desafios"><aside class="coliseu-profile"><h3>Seu gladiador</h3><div class="coliseu-profile-body">'+portrait(p)+'<div>'+playerText(p)+'<p>Poder <b>'+fmt(p.power)+'</b></p><small>'+(p.position?'Posição geral '+fmt(p.position)+'ª':p.wins==null?'Combate em andamento':fmt(p.wins)+' vitórias'+(p.resultPending?' antes do combate':''))+'</small></div></div></aside>'+
      '<div class="coliseu-current-elo coliseu-framed" data-elo="'+tierId(e.id)+'"><h3 class="coliseu-kicker">Seu elo</h3>'+classification+(p.resultPending&&p.elo?'<span class="coliseu-result-pending">Combate em andamento · seu elo anterior</span>':'')+'</div>'+
      '<aside class="coliseu-daily"><h3>Desafios restantes</h3><span class="coliseu-duel-mark" aria-hidden="true">⚔</span><strong>'+fmt(Math.min(limit,whole(d.remaining)))+' / '+fmt(limit)+'</strong><small>Renovação diária às 00h</small></aside></section>'+
      hall+scoreRules()+
      '<details class="coliseu-how"><summary>Como funciona o Coliseu</summary><p>Escolha entre até cinco jogadores de poder e elo próximos, online ou offline. A lista renova após cada desafio. Cada luta confirmada consome uma das dez tentativas diárias e altera apenas os seus pontos. Uma vitória contra um adversário com '+fmt(data.policy?.lowerEloGapPoints||root.MareColiseuRules?.policy?.lowerEloGapPoints||400)+' ou mais pontos abaixo de você rende 5 pontos; nas demais vitórias, 10 pontos. A derrota retira até 10 pontos. Empates mantêm a pontuação.</p><p>O combate é automático e sem poções. Equipamentos e habilidades ficam definidos no início da luta. Pausar a visualização ou fechar esta janela não interrompe o combate nem devolve o desafio.</p></details>';
  }
  function renderRanking(data,options){
    const rows=(data.ranking||[]).slice(0,30),page=Math.max(1,Math.min(Math.ceil(rows.length/10)||1,whole(options.page)||1)),self=data.self;
    const scope=factionId(options.faction||'all'),scopeName=scope==='all'?'Geral':factions.find(([id])=>id===scope)[1];
    const row=original=>{
      const p=original.id===self?.id&&self.resultPending?{...original,points:self.points,elo:self.elo,wins:self.wins,position:null,resultPending:true}:original;
      return '<tr'+(p.id===self?.id?' class="is-self"':'')+'><td class="coliseu-position" data-label="Posição">'+visibleNumber(p.position)+'</td><td class="coliseu-identity-cell">'+playerIdentity(p,'ranking')+(p.resultPending?'<small class="coliseu-result-pending">Combate em andamento</small>':'')+'</td><td class="coliseu-number" data-label="Poder">'+fmt(p.power)+'</td><td data-label="Elo">'+visibleElo(p)+'</td><td class="coliseu-number" data-label="Pontos">'+visibleNumber(p.points)+'</td><td class="coliseu-number" data-label="Vitórias">'+visibleNumber(p.wins)+'</td></tr>';
    };
    return '<header class="coliseu-section-heading"><h3>Ranking do Coliseu <span>Top 30</span></h3></header><nav class="coliseu-factions" aria-label="Filtrar ranking por facção">'+factions.map(([id,label])=>'<button type="button" data-coliseu-faction="'+id+'" aria-pressed="'+(id===scope)+'"><i data-faction="'+id+'" aria-hidden="true"></i>'+label+'</button>').join('')+'</nav><div class="coliseu-ranking-caption"><span>Classificação: '+esc(scopeName)+'</span><button type="button" class="coliseu-power-info" data-coliseu-op="power-help" aria-label="Sobre o poder no ranking" aria-describedby="coliseuPowerHelp">Sobre o poder <span aria-hidden="true">ⓘ</span></button></div>'+
      '<div class="coliseu-table-wrap" tabindex="0" role="region" aria-label="Classificação dos jogadores"><table class="coliseu-table coliseu-ranking-table"><thead><tr><th scope="col">Posição</th><th scope="col">Jogador</th><th scope="col">Poder</th><th scope="col">Elo</th><th scope="col">Pontos</th><th scope="col">Vitórias</th></tr></thead><tbody>'+rows.slice((page-1)*10,page*10).map(row).join('')+'</tbody></table>'+(rows.length?'':'<p class="coliseu-empty">Ainda não há jogadores classificados'+(scope!=='all'?' nesta facção':'')+'. Os primeiros desafios formarão o ranking.</p>')+'</div>'+
      '<p id="coliseuPowerHelp" class="coliseu-tooltip" role="tooltip" popover="manual">Poder registrado na última participação. O pareamento usa o poder atual.</p>'+
      (self?'<div class="coliseu-self-rank"><span>Sua posição geral'+(self.resultPending?' · em atualização':self.position?' · '+fmt(self.position)+'ª':' · sem classificação')+'</span>'+playerIdentity(self,'self')+visibleElo(self)+'<b>'+visibleNumber(self.points)+' pontos</b><span>'+visibleNumber(self.wins)+' vitórias</span></div>':'')+pagination(rows.length,page,'ranking');
  }
  function renderHistory(data,options){
    const rows=data.history||[],page=Math.max(1,Math.min(Math.ceil(rows.length/10)||1,whole(options.page)||1)),visible=rows.slice((page-1)*10,page*10);
    const pendingId=resultViewed(data,options)?null:data.activeMatch?.id;
    const finished=visible.filter(r=>r.id!==pendingId),pending=visible.length-finished.length;
    const wins=finished.filter(r=>r.result==='win').length,losses=finished.filter(r=>r.result==='loss').length,balance=finished.reduce((sum,r)=>sum+(Number(r.pointDelta)||0),0);
    const row=r=>{
      const active=r.id===pendingId;
      const result=active?'<strong class="is-gold">Em andamento</strong>':'<strong class="'+(r.result==='win'?'is-positive':r.result==='loss'?'is-negative':'is-muted')+'">'+({win:'Vitória',loss:'Derrota',draw:'Empate'}[r.result]||'Concluído')+'</strong>'+(r.result==='win'&&r.pointDelta===5?'<small>Elo muito inferior</small>':'');
      return '<tr><td class="coliseu-date-cell"><time datetime="'+esc(r.createdAt)+'">'+esc(stamp(r.createdAt))+'</time></td><td class="coliseu-identity-cell">'+playerIdentity(r.opponent,'history',r.id)+'</td><td class="coliseu-number" data-label="Poder">'+fmt(r.opponent?.power)+'</td><td data-label="Elo">'+eloText(r.opponent?.elo)+'</td><td data-label="Resultado">'+result+'</td><td class="coliseu-number '+(active?'is-muted':r.pointDelta>0?'is-positive':r.pointDelta<0?'is-negative':'')+'" data-label="Pontos">'+(active?'—':signed(r.pointDelta))+'</td><td class="coliseu-watch-cell">'+op('watch',active?'Acompanhar':'Assistir',' data-match="'+esc(r.id)+'" aria-label="Assistir combate contra '+esc(r.opponent?.name)+'"')+'</td></tr>';
    };
    return '<header class="coliseu-section-heading"><h3>Histórico de combates</h3></header><div class="coliseu-history-summary"><span>'+fmt(finished.length)+' concluído'+(finished.length===1?'':'s')+'</span>'+(pending?'<span class="is-gold">'+fmt(pending)+' em andamento</span>':'')+'<span><b class="is-positive">'+fmt(wins)+'</b> vitórias</span><span><b class="is-negative">'+fmt(losses)+'</b> derrotas</span><span>Saldo <b class="'+(balance<0?'is-negative':'is-positive')+'">'+signed(balance)+'</b></span></div>'+
      '<div class="coliseu-table-wrap" tabindex="0" role="region" aria-label="Seus últimos combates"><table class="coliseu-table coliseu-history-table"><thead><tr><th scope="col">Data / hora</th><th scope="col">Adversário</th><th scope="col">Poder</th><th scope="col">Elo</th><th scope="col">Resultado</th><th scope="col">Pontos</th><th scope="col"><span class="coliseu-sr-only">Reprodução</span></th></tr></thead><tbody>'+visible.map(row).join('')+'</tbody></table>'+(rows.length?'':'<p class="coliseu-empty">Seu primeiro desafio aparecerá aqui. Volte à Arena para encontrar um adversário.</p>')+'</div>'+scoreRules()+pagination(rows.length,page,'history');
  }
  function renderRewards(data,options){
    const p=data.self,catalog=Array.isArray(data.rewards)?data.rewards:[],pending=pendingRewards(data),blocked=!!options.sending||!options.session?.controlled||!!options.session?.busy||!!options.session?.pending;
    return '<header class="coliseu-section-heading"><h3>Recompensas por elo</h3><p>Recompensa conforme o elo ao encerrar a temporada.</p></header><p class="coliseu-reward-current">'+(p?.resultPending?'Elo antes do combate: ':'Seu elo atual: ')+visibleElo(p)+'</p><div class="coliseu-rewards-grid">'+catalog.map(r=>{
      const id=tierId(r.eloId),exclusive=r.skinStatus==='pending'||!!r.titleId,current=p?.elo?.id===id;
      return '<article class="coliseu-reward coliseu-framed'+(exclusive?' is-exclusive':'')+(current?' is-current':'')+'" data-elo="'+id+'"><header><h4>'+tiers[id]+'</h4>'+badge({id})+(current?'<span class="coliseu-current-tag">Seu elo</span>':'')+'</header><p class="coliseu-reward-berry">'+fmt(r.berry)+' Berry</p>'+(r.titleId?'<p class="coliseu-reward-title"><span>Título exclusivo</span><strong>'+esc(r.titleName||titles[id])+'</strong></p>':'')+(r.skinStatus==='pending'?'<p class="coliseu-skin-pending"><strong>Skin exclusiva</strong><span>Pendente</span></p>':'')+'</article>';
    }).join('')+'</div>'+(pending.length?'<section class="coliseu-pending-rewards"><h4>Recompensas para receber '+rewardDot+'</h4>'+op('claim-all',options.sending?'Resgatando…':'Resgatar tudo ('+pending.length+')',' class="coliseu-primary"',blocked)+pending.map(r=>'<div><p>'+rewardDot+esc(r.seasonName||'Temporada concluída')+' · '+eloText(r.elo)+'<small>'+fmt(r.berry)+' Berry'+(r.skinId?' + skin e título exclusivos':'')+'</small></p>'+op('claim','Receber recompensa',' data-season="'+esc(r.seasonId)+'"',blocked)+'</div>').join('')+'</section>':'<p class="coliseu-reward-note">Disponível ao encerrar a temporada. Apenas a recompensa do elo final é concedida.</p>');
  }
  function render(view,data,options={}){
    if(!options.session?.data?.character)return '<div class="coliseu-empty"><h3>A Liga espera por você</h3><p>Entre no modo online para disputar o Coliseu com outros jogadores.</p></div>';
    if(!data)return options.error?'<div class="coliseu-empty"><p>Não foi possível consultar sua classificação.</p>'+op('refresh','Tentar novamente')+'</div>':'<div class="coliseu-empty"><p>Carregando a Liga do Coliseu…</p></div>';
    return ({arena:renderArena,ranking:renderRanking,history:renderHistory,rewards:renderRewards}[view]||renderArena)({...data,self:presentedSelf(data,options)},options);
  }
  function createController({session=()=>root.MareGameSession,onChange=()=>{},now=()=>root.performance.now()}={}){
    let data=null,error='',sending=false,reading=false,serial=0,commandSerial=0,identity=null,faction='all',received=0;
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
      const batch=Array.isArray(payload),queue=batch?payload:[payload];
      if(!queue.length)return null;
      if(payload.op==='challenge'&&challengeState(data,s,false).disabled)return null;
      const version=++commandSerial;
      sending=true;error='';notify();
      try{
        let receipt;
        for(const intent of queue){
          if(version!==commandSerial||!current(s,id)||!s.available||!s.controlled||s.busy||s.pending)return null;
          if(batch&&!pendingRewards(data).some(reward=>reward.seasonId===intent.seasonId))continue;
          receipt=await s.command('coliseu.execute',intent);
          if(version!==commandSerial||!current(s,id))return null;
          if(intent.op==='challenge'&&(receipt?.coliseu||receipt?.result?.coliseu)?.matchId){
            // The confirmed match can load while the hall/ranking reconciles.
            // Keep another challenge disabled even if that read is slow or fails.
            data={...data,canChallenge:false,challengeBlockedReason:'coliseu_match_in_progress'};
            void read();
            return receipt.coliseu||receipt.result.coliseu;
          }
          const refreshed=await read();
          if(batch&&!refreshed)return null;
        }
        return receipt?.coliseu||receipt?.result?.coliseu||null;
      }catch(e){
        if(version===commandSerial&&current(s,id)){
          const detail=message(e);
          if(['coliseu_hall_changed','coliseu_opponent_unavailable'].includes(e?.code))await read();
          if(version===commandSerial&&current(s,id))error=detail;
        }
        return null;
      }
      finally{if(version===commandSerial){sending=false;notify();}}
    }
    return {
      get data(){return data;},get error(){return error;},get reading(){return reading;},get sending(){return sending;},
      get serverTime(){const time=Date.parse(data?.serverNow);return Number.isFinite(time)?time+Math.max(0,now()-received):NaN;},
      get combatLocked(){return identity===session()?.data?.character?.id&&!!data?.activeMatch&&Date.parse(data.activeMatch.endsAt)>Date.parse(data.serverNow)+Math.max(0,now()-received);},
      read,challenge:async opponentId=>{
        if(!data?.hall?.id||!data.opponents?.some(p=>p.id===opponentId&&p.available!==false))return null;
        const result=await execute({op:'challenge',hallId:data.hall.id,opponentId});return result?.matchId||null;
      },
      claim:seasonId=>execute({op:'claim',seasonId}),
      claimAll:()=>execute([...new Set(pendingRewards(data).map(reward=>reward.seasonId))].map(seasonId=>({op:'claim',seasonId}))),
      async replay(id){const s=session(),owner=s?.data?.character?.id;if(!owner)return null;const replay=await s.api('/v1/characters/'+encodeURIComponent(owner)+'/coliseu/matches/'+encodeURIComponent(id));return current(s,owner)?replay:null;},
      reset(){++serial;++commandSerial;data=null;error='';reading=false;sending=false;identity=null;notify();}
    };
  }
  // The presentation owns only its screen and renderer. Closing it invalidates
  // late network/render callbacks; the confirmed challenge remains server-owned.
  function createPresentation({controller,session=()=>root.MareGameSession,createViewer=options=>root.MareColiseuArena.create(options),onState=()=>{},onResult=()=>{}}){
    let serial=0,viewer=null,battle=null,state={phase:'idle',error:'',complete:false,viewer:{}};
    const publish=next=>{state={...state,...next};onState({...state});};
    function release(){const previous=viewer;viewer=null;battle=null;previous?.dispose();}
    function close(){++serial;release();publish({phase:'idle',error:'',complete:false,viewer:{}});}
    function begin(phase){
      const ticket={version:++serial,session:session(),owner:session()?.data?.character?.id};
      release();publish({phase,error:'',complete:false,viewer:{}});return ticket;
    }
    function current(ticket){
      if(ticket.version!==serial)return false;
      if(!ticket.owner||ticket.session!==session()||ticket.owner!==session()?.data?.character?.id){close();return false;}
      return true;
    }
    function fail(ticket,error){
      if(!current(ticket))return;
      ++serial;release();publish({phase:'error',error,complete:false,viewer:{}});
    }
    async function load(id,ticket){
      if(!current(ticket))return null;
      publish({phase:'loading',error:'',complete:false,viewer:{}});
      try{
        const recorded=await controller.replay(id);
        if(!current(ticket))return null;
        if(!recorded)throw new Error('missing replay');
        battle=recorded;
        let resultsShown=0;
        const candidate=createViewer({onState:next=>{if(current(ticket))publish({viewer:next||{},complete:next?.elapsedMs<next?.durationMs?false:state.complete});},onEnded:()=>{
          if(!current(ticket)||state.phase!=='watching'||state.complete||!state.viewer.ready||!Number.isFinite(state.viewer.durationMs)||state.viewer.durationMs<=0||!Number.isFinite(state.viewer.elapsedMs)||state.viewer.elapsedMs<state.viewer.durationMs)return;
          publish({complete:true});onResult(recorded,{replay:resultsShown++>0});
        }});
        viewer=candidate;
        const loaded=await candidate.load(recorded);
        if(!current(ticket)){candidate.dispose();return null;}
        if(loaded===false)throw new Error('replay unavailable');
        publish({phase:'watching'});candidate.play();return recorded.id;
      }catch(e){fail(ticket,errors[e?.code]||'Não foi possível carregar o combate. Seu desafio permanece registrado no Histórico.');return null;}
    }
    return {
      get state(){return {...state};},get viewer(){return viewer;},get battle(){return battle;},
      get active(){return state.phase!=='idle';},get blocking(){return ['searching','loading','watching'].includes(state.phase);},
      close,watch:id=>load(id,begin('loading')),
      async challenge(opponentId){
        if(['searching','loading','watching'].includes(state.phase)||controller.sending)return null;
        const ticket=begin('searching');
        try{
          const id=await controller.challenge(opponentId);
          if(!current(ticket))return null;
          if(!id){fail(ticket,controller.error||'Não foi possível iniciar o desafio. Volte à Liga para atualizar a Arena.');return null;}
          return load(id,ticket);
        }catch(e){fail(ticket,errors[e?.code]||'Não foi possível iniciar o desafio. Volte à Liga para atualizar a Arena.');return null;}
      }
    };
  }
  const API={render,createController,createPresentation,challengeState,countdown,healthView};
  root.MareColiseuUI=API;
  if(typeof module==='object'&&module.exports)module.exports=API;
  if(!root.document)return;

  function boot(){
    const doc=root.document,menu=doc.getElementById('modesQuickMenu');
    if(!menu)return;
    const entry=doc.createElement('button');entry.type='button';entry.id='coliseuMenu';entry.setAttribute('role','menuitem');
    entry.innerHTML='<img src="assets/ui/hud-icons/coliseum.webp" alt="" width="28" height="28"><span>Liga do Coliseu</span>'+rewardDot.replace('class="','hidden class="');menu.append(entry);
    const dialog=doc.createElement('dialog');dialog.className='coliseu-dialog';dialog.id='coliseuDialog';dialog.setAttribute('aria-labelledby','coliseuTitle');
    dialog.innerHTML='<header class="coliseu-header"><span>Kaizoku Idle</span><h2 id="coliseuTitle">Liga do Coliseu</h2><button type="button" data-coliseu-close aria-label="Fechar Liga do Coliseu">×</button></header>'+
      '<nav class="coliseu-tabs" role="tablist" aria-label="Seções do Coliseu">'+[['arena','Arena'],['ranking','Ranking'],['history','Histórico'],['rewards','Recompensas']].map(([id,label],i)=>'<button type="button" role="tab" id="coliseuTab-'+id+'" data-coliseu-tab="'+id+'" aria-selected="'+!i+'" aria-controls="coliseuContent" tabindex="'+(i?-1:0)+'">'+label+(id==='rewards'?rewardDot.replace('class="','hidden class="'):'')+'</button>').join('')+'</nav>'+
      '<div class="coliseu-season" data-coliseu-season hidden><div class="coliseu-season-copy"><strong data-season-name></strong><span data-season-deadline></span></div><div class="coliseu-season-clock"><span data-season-clock-label>Tempo restante</span><time data-season-countdown role="timer" aria-live="off">—</time></div></div>'+
      '<div class="coliseu-message" role="status" aria-live="polite" hidden></div><div class="coliseu-content" id="coliseuContent" role="tabpanel" aria-labelledby="coliseuTab-arena"></div>';
    const shield=doc.createElement('div');shield.className='coliseu-input-shield';shield.hidden=true;shield.setAttribute('aria-hidden','true');
    const viewerPanel=doc.createElement('section');viewerPanel.id='coliseuBattleStage';viewerPanel.className='coliseu-viewer coliseu-battle-stage';viewerPanel.hidden=true;viewerPanel.tabIndex=-1;viewerPanel.setAttribute('role','dialog');viewerPanel.setAttribute('aria-modal','true');viewerPanel.setAttribute('aria-label','Combate no Coliseu de Dressrosa');
    viewerPanel.innerHTML='<header class="coliseu-stage-header" aria-label="Coliseu de Dressrosa"><section class="coliseu-combatant" data-coliseu-fighter="0" aria-label="Seu personagem"></section><div class="coliseu-match-clock"><h3>Coliseu</h3><p data-coliseu-view-status role="timer" aria-live="off"></p></div><section class="coliseu-combatant is-rival" data-coliseu-fighter="1" aria-label="Adversário"></section>'+op('dismiss','×',' class="coliseu-stage-close" aria-label="Fechar visualização e voltar ao jogo"')+'</header><canvas width="1440" height="900" aria-label="Reprodução do combate do Coliseu">Acompanhe as barras de vida no topo e o resultado do combate abaixo.</canvas><footer><p data-coliseu-replay-result aria-live="polite"></p><div class="coliseu-view-controls">'+op('pause','Pausar',' aria-label="Pausar visualização"')+op('speed','1×',' aria-label="Alterar velocidade da visualização, atual 1 vez"')+op('restart','Rever',' aria-label="Rever combate do início"')+op('back','Voltar à Liga')+'</div></footer>';
    const status=doc.createElement('section');status.className='coliseu-match-status';status.hidden=true;status.setAttribute('role','dialog');status.setAttribute('aria-modal','true');status.setAttribute('aria-label','Preparação do combate');
    status.innerHTML=op('dismiss','×',' class="coliseu-status-close" aria-label="Fechar acompanhamento do desafio"')+'<div role="status" aria-live="polite"><button type="button" class="coliseu-search-button" disabled tabindex="-1"><span class="coliseu-search-spinner" aria-hidden="true"></span><span data-coliseu-search-label>Preparando combate</span></button><p data-coliseu-search-message></p></div>'+op('back','Voltar à Liga',' class="coliseu-status-return" hidden');
    doc.body.append(dialog,shield,viewerPanel,status);
    const content=dialog.querySelector('.coliseu-content'),season=dialog.querySelector('[data-coliseu-season]'),message=dialog.querySelector('.coliseu-message'),canvas=viewerPanel.querySelector(':scope > canvas');
    let tab='arena',faction='all',page=1,observed=null,observedSession=null,subscription=null,unsubscribe=null,poll=null,clockTick=null,portraitRenderer=null,portraitPainter=null,portraitFrame=0,lastMarkup='',lastPhase='idle';
    const portraitPending=new Set(),portraitReady=new Set();
    const viewedKey='mare-coliseu-viewed-v1';let revealedMatches=[];
    try{const saved=JSON.parse(root.sessionStorage.getItem(viewedKey)||'[]');if(Array.isArray(saved))revealedMatches=saved.filter(id=>typeof id==='string'&&id.length<=128).slice(0,30);}catch{}
    function rememberResult(id){
      if(!id)return;
      revealedMatches=[id,...revealedMatches.filter(match=>match!==id)].slice(0,30);
      try{root.sessionStorage.setItem(viewedKey,JSON.stringify(revealedMatches));}catch{}
    }
    const session=()=>root.MareGameSession;
    const controller=createController({onChange:paint});
    const presentation=createPresentation({controller,session,createViewer:options=>root.MareColiseuArena.create({...options,canvas}),onState:paintPresentation,onResult:(battle,options)=>{
      const replay=options.replay||revealedMatches.includes(battle.id);
      rememberResult(battle.id);paintResult(battle);
      root.MarePvpResult?.show({key:'coliseu:'+session()?.data?.character?.id+':'+battle.id,outcome:battle.result,mode:'Liga do Coliseu',detail:signed(battle.pointDelta)+' pontos',host:viewerPanel,replay});
      void controller.read(faction);
    }});
    function paintSeason(){
      const current=controller.data?.season;season.hidden=!current;
      if(!current)return;
      season.querySelector('[data-season-name]').textContent=current.number===1||current.id==='coliseu-1'||current.name==='Temporada 1'?'Temporada 1 - NOVA ERA - BETA TESTERS.':current.name;
      season.querySelector('[data-season-deadline]').textContent='Até '+stamp(current.endsAt);
      const target=season.querySelector('[data-season-countdown]'),value=countdown(current.endsAt,controller.serverTime);
      target.textContent=value;target.dateTime=current.endsAt;
      target.setAttribute('aria-label',value.replace(/^(\d+)D(\d+):(\d+):(\d+)$/,'$1 dias, $2 horas, $3 minutos e $4 segundos restantes'));
      const ended=value==='00D00:00:00';season.classList.toggle('is-ended',ended);
      season.querySelector('[data-season-clock-label]').textContent=ended?'Temporada encerrada':'Tempo restante';
    }
    function paint(){
      const rewardBadge=dialog.querySelector('[data-coliseu-tab="rewards"] .reward-pending-dot');
      if(rewardBadge)rewardBadge.hidden=!pendingRewards(controller.data).length;
      entry.querySelector('.reward-pending-dot').hidden=!pendingRewards(controller.data).length;
      if(!dialog.open)return;
      dialog.setAttribute('aria-busy',String(controller.reading||controller.sending));
      dialog.dataset.view=tab;
      message.hidden=!controller.error;message.textContent=controller.error;paintSeason();
      const html=render(tab,controller.data,{session:session(),sending:controller.sending,error:controller.error,faction,page,revealedMatches});
      if(html!==lastMarkup){lastMarkup=html;content.innerHTML=html;}
      paintPortraits();
      for(const button of dialog.querySelectorAll('[data-coliseu-faction]'))button.disabled=controller.sending;
    }
    function paintPortraits(){
      if((!dialog.open&&viewerPanel.hidden)||!root.MareSocialUI?.createPortraits||!root.MarePlayerVisual)return;
      const data=controller.data;
      portraitRenderer??=root.MarePlayerVisual.create({sharedLobby:true,onChange:()=>{if(!portraitFrame&&(dialog.open||!viewerPanel.hidden))portraitFrame=root.requestAnimationFrame(()=>{portraitFrame=0;paintPortraits();});}});
      portraitPainter??=root.MareSocialUI.createPortraits((ctx,player,{x,y})=>{
        return portraitRenderer.draw(ctx,root.MarePlayerVisual.portraitPlayer({...player,preferences:{hideHeadgear:player.hideHeadgear}}),{scene:'lobby',action:'idle',direction:'south',time:0,x,y,scale:.77,consumer:'social-portrait'});
      });
      const targets=[...(dialog.open?content.querySelectorAll('[data-coliseu-portrait]'):[]),...(!viewerPanel.hidden?viewerPanel.querySelectorAll('[data-coliseu-portrait]'):[])];
      for(const target of targets){
        const kind=target.dataset.portraitKind;
        const p=kind==='battle'?presentation.battle?.actors?.find(actor=>actor.id===target.dataset.coliseuPortrait):kind==='history'?data?.history?.find(r=>r.id===target.dataset.portraitMatch)?.opponent:kind==='ranking'?data?.ranking?.find(r=>r.id===target.dataset.coliseuPortrait):kind==='opponent'?data?.opponents?.find(r=>r.id===target.dataset.coliseuPortrait):data?.self;
        if(!p)continue;
        const actor=root.MarePlayerVisual.portraitPlayer({...p,preferences:{hideHeadgear:p.hideHeadgear}});
        const complete=root.MareVisualCompletoRenderer,key=JSON.stringify([actor.classId,actor.appearance96,actor.equipment,actor.cosmetics,actor.hideHeadgear]);
        if(complete?.equipped(actor)&&!portraitReady.has(key)){
          if(!portraitPending.has(key)){
            portraitPending.add(key);
            portraitRenderer.prepareVisual(actor,{action:'idle',direction:'south',consumer:'social-portrait'}).then(ready=>{
              portraitPending.delete(key);if(ready){portraitReady.add(key);paintPortraits();}
            }).catch(()=>portraitPending.delete(key));
          }
          continue;
        }
        portraitPainter(target,p);
      }
    }
    function setTab(next){
      if(!['arena','ranking','history','rewards'].includes(next))return;
      tab=next;page=1;
      for(const b of dialog.querySelectorAll('[data-coliseu-tab]')){const selected=b.dataset.coliseuTab===tab;b.setAttribute('aria-selected',String(selected));b.tabIndex=selected?0:-1;}
      content.setAttribute('aria-labelledby','coliseuTab-'+tab);lastMarkup='';paint();
    }
    function powerHelp(show,button=content.querySelector('.coliseu-power-info')){
      const help=content.querySelector('#coliseuPowerHelp');if(!help)return;
      if(!show){if(help.matches(':popover-open'))help.hidePopover();return;}
      if(!button)return;
      if(!help.matches(':popover-open'))help.showPopover();
      const anchor=button.getBoundingClientRect(),box=help.getBoundingClientRect(),scale=root.MareUI?.hudScaleFor?.(help)||1;
      help.style.left=Math.max(12,Math.min(anchor.left+(anchor.width-box.width)/2,root.innerWidth-box.width-12))/scale+'px';
      help.style.top=Math.max(12,anchor.bottom+box.height+20>root.innerHeight?anchor.top-box.height-8:anchor.bottom+8)/scale+'px';
    }
    function paintResult(battle){
      viewerPanel.querySelector('[data-coliseu-replay-result]').textContent=battle?({win:'Vitória',loss:'Derrota',draw:'Empate'}[battle.result]||'Combate concluído')+' · '+signed(battle.pointDelta)+' pontos':'';
    }
    function paintViewer(state){
      canvas.classList.toggle('is-pending',!state?.ready);canvas.setAttribute('aria-hidden',String(!state?.ready));
      const elapsed=whole(state?.elapsedMs/1000),duration=whole(state?.durationMs/1000),clock=viewerPanel.querySelector('[data-coliseu-view-status]');
      const time=value=>String(Math.floor(value/60)).padStart(2,'0')+':'+String(value%60).padStart(2,'0');
      clock.textContent=state?.error?'—':time(elapsed);clock.title=state?.error||time(elapsed)+' / '+time(duration);
      clock.setAttribute('aria-label',state?.error||elapsed+' de '+duration+' segundos');
      let portraitsChanged=false;
      for(const [index,slot] of [...viewerPanel.querySelectorAll('[data-coliseu-fighter]')].entries()){
        const fighter=state?.fighters?.[index];
        if(!fighter){if(slot.dataset.fighterId){slot.replaceChildren();delete slot.dataset.fighterId;}continue;}
        if(slot.dataset.fighterId!==fighter.id){
          slot.dataset.fighterId=fighter.id;slot.innerHTML=portrait(fighter,'battle')+'<div class="coliseu-combatant-info"><div class="coliseu-combatant-caption"><strong data-fighter-name></strong><span data-fighter-state aria-hidden="true"></span></div><div class="coliseu-combatant-life" role="meter" aria-label="Vida" aria-valuemin="0"><i aria-hidden="true"></i></div><small data-fighter-health></small></div>';portraitsChanged=true;
        }
        const name=slot.querySelector('[data-fighter-name]'),hp=slot.querySelector('.coliseu-combatant-life');
        name.textContent=fighter.name;name.title=fighter.name;
        const health=healthView(fighter),healthText=health.available?fmt(health.hp)+' / '+fmt(health.maxHP):'Vida indisponível';
        hp.setAttribute('aria-valuemax',String(Math.max(1,health.maxHP)));hp.setAttribute('aria-valuenow',String(health.hp));hp.setAttribute('aria-label','Vida de '+fighter.name);
        hp.setAttribute('aria-valuetext',healthText+(health.defeated?' · K.O.':''));
        hp.querySelector('i').style.width=health.percent+'%';
        slot.querySelector('[data-fighter-health]').textContent=healthText;
        slot.querySelector('[data-fighter-state]').textContent=health.defeated?'K.O.':'';
        slot.classList.toggle('is-defeated',health.defeated);
      }
      if(portraitsChanged||!viewerPanel.hidden&&viewerPanel.querySelector('[data-coliseu-portrait]:not([data-ready])'))paintPortraits();
      const pause=viewerPanel.querySelector('[data-coliseu-op="pause"]'),speed=viewerPanel.querySelector('[data-coliseu-op="speed"]');
      pause.textContent=state?.playing?'Pausar':'Continuar';pause.setAttribute('aria-label',pause.textContent+' visualização');
      speed.textContent=(state?.speed||1)+'×';speed.setAttribute('aria-label','Alterar velocidade da visualização, atual '+(state?.speed||1)+' vezes');
      for(const b of viewerPanel.querySelectorAll('[data-coliseu-op]'))if(!['back','dismiss'].includes(b.dataset.coliseuOp))b.disabled=!state?.ready;
    }

    function paintPresentation(next){
      const phase=next.phase,watching=phase==='watching',floating=['searching','loading','error'].includes(phase);
      if(phase!=='idle'&&dialog.open)dialog.close();
      viewerPanel.hidden=!watching;status.hidden=!floating;shield.hidden=!floating;status.classList.toggle('is-error',phase==='error');
      doc.body.classList.toggle('coliseu-in-battle',watching);
      doc.body.classList.toggle('coliseu-presentation-open',phase!=='idle');
      status.querySelector('[data-coliseu-search-label]').textContent=phase==='searching'?'Preparando combate':phase==='error'?'Desafio indisponível':'Entrando no Coliseu';
      status.querySelector('[data-coliseu-search-message]').textContent=next.error||'';
      status.querySelector('.coliseu-status-return').hidden=phase!=='error';
      paintViewer(next.viewer);
      if(!watching||!next.complete){paintResult(null);root.MarePvpResult?.dismiss({host:viewerPanel});}
      if(phase!==lastPhase){
        root.dispatchEvent(new Event('blur'));
        if(watching)viewerPanel.focus({preventScroll:true});
        else if(floating)status.querySelector('[data-coliseu-op="dismiss"]').focus({preventScroll:true});
      }
      lastPhase=phase;updateTimers();
    }
    function identityChanged(){return observed!==session()?.data?.character?.id||observedSession!==session();}
    function refresh(){
      const s=session(),id=s?.data?.character?.id;
      if(identityChanged()){
        observed=id;observedSession=s;presentation.close();controller.reset();portraitPending.clear();portraitReady.clear();setTab('arena');
      }
      if(subscription!==s){unsubscribe?.();subscription=s;unsubscribe=s?.subscribe(()=>{if(identityChanged())refresh();else paint();});}
      if(dialog.open&&!controller.sending)void controller.read(faction);
    }
    function updateTimers(){
      if(dialog.open||presentation.active){
        poll??=root.setInterval(()=>{if(identityChanged()){refresh();return;}if(dialog.open&&!doc.hidden&&!controller.sending&&!controller.reading)void controller.read(faction);},7000);
        clockTick??=root.setInterval(()=>{if(identityChanged()){refresh();return;}if(dialog.open&&!doc.hidden)paintSeason();},1000);
      }else{root.clearInterval(poll);root.clearInterval(clockTick);poll=null;clockTick=null;}
    }
    function open(){
      presentation.close();menu.classList.add('hidden');doc.getElementById('modesMenuTrigger')?.setAttribute('aria-expanded','false');
      root.dispatchEvent(new Event('blur'));if(!dialog.open)dialog.showModal();setTab('arena');refresh();updateTimers();
    }
    function close(){
      presentation.close();if(dialog.open)dialog.close();else doc.getElementById('modesMenuTrigger')?.focus();updateTimers();
    }
    Object.assign(API,{open,close,combatLocked:()=>controller.combatLocked||controller.sending||presentation.blocking,isOpen:()=>dialog.open||presentation.active});
    entry.addEventListener('click',open);
    doc.getElementById('modesMenuTrigger')?.addEventListener('click',()=>root.queueMicrotask(()=>{
      if(menu.hidden||menu.classList.contains('hidden'))return;
      refresh();
      if(session()?.available&&!controller.reading&&!controller.sending)void controller.read(faction);
    }));
    dialog.querySelector('[data-coliseu-close]').addEventListener('click',()=>dialog.close());
    dialog.addEventListener('close',()=>{updateTimers();if(!presentation.active)doc.getElementById('modesMenuTrigger')?.focus();});
    dialog.addEventListener('keydown',event=>{
      event.stopPropagation();
      if(event.key==='Escape'&&content.querySelector('#coliseuPowerHelp:popover-open')){event.preventDefault();powerHelp(false);return;}
      const current=event.target.closest('[data-coliseu-tab]');
      if(!current||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
      event.preventDefault();const buttons=[...dialog.querySelectorAll('[data-coliseu-tab]')],index=buttons.indexOf(current),next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;
      setTab(buttons[next].dataset.coliseuTab);buttons[next].focus();
    });
    function click(event){
      const b=event.target.closest('button');if(!b||b.disabled)return;
      if(b.dataset.coliseuTab){setTab(b.dataset.coliseuTab);return;}
      if(b.dataset.coliseuFaction){faction=factionId(b.dataset.coliseuFaction);page=1;void controller.read(faction);return;}
      if(b.dataset.coliseuPage){page=whole(b.dataset.coliseuPage);paint();return;}
      const operation=b.dataset.coliseuOp,viewer=presentation.viewer,viewerState=presentation.state.viewer;
      if(operation==='refresh')void controller.read(faction);
      if(operation==='power-help')powerHelp(true,b);
      if(operation==='challenge')void presentation.challenge(b.dataset.opponent);
      if(operation==='watch')void presentation.watch(b.dataset.match);
      if(operation==='claim')void controller.claim(b.dataset.season);
      if(operation==='claim-all')void controller.claimAll();
      if(operation==='pause'){if(viewerState.playing)viewer?.pause();else viewer?.play();}
      if(operation==='speed')viewer?.setSpeed(viewerState.speed===2?1:2);
      if(operation==='restart'){viewer?.seek(0);viewer?.play();}
      if(operation==='back')open();
      if(operation==='dismiss')close();
    }
    for(const surface of [dialog,viewerPanel,status])surface.addEventListener('click',click);
    for(const type of ['pointerdown','click','wheel'])shield.addEventListener(type,event=>{event.preventDefault();event.stopPropagation();},{passive:false});
    // A focused control normally stops shortcuts at its surface. Capture also
    // covers focus restored to the document by the browser or another overlay.
    doc.addEventListener('keydown',event=>{
      if(root.MarePvpResult?.isOpen()||!presentation.active||viewerPanel.contains(event.target)||status.contains(event.target)||event.ctrlKey||event.metaKey||event.altKey||['F5','F12'].includes(event.key))return;
      event.preventDefault();event.stopImmediatePropagation();
      if(event.key==='Escape'){close();return;}
      (viewerPanel.hidden?status:viewerPanel).querySelector('button:not(:disabled):not([hidden])')?.focus();
    },true);
    for(const surface of [viewerPanel,status])surface.addEventListener('keydown',event=>{
      event.stopPropagation();
      if(event.key==='Escape'){event.preventDefault();close();return;}
      if(event.key==='Tab'){
        const buttons=[...surface.querySelectorAll('button:not(:disabled):not([hidden])')],first=buttons[0],last=buttons.at(-1);
        if(event.shiftKey&&(doc.activeElement===first||doc.activeElement===surface)){event.preventDefault();last?.focus();}
        else if(!event.shiftKey&&(doc.activeElement===last||doc.activeElement===surface)){event.preventDefault();first?.focus();}
      }
    });
    content.addEventListener('pointerover',event=>{const b=event.target.closest('.coliseu-power-info');if(b)powerHelp(true,b);});
    content.addEventListener('pointerout',event=>{if(event.target.closest('.coliseu-power-info,.coliseu-tooltip')&&!event.relatedTarget?.closest?.('.coliseu-power-info,.coliseu-tooltip')&&!doc.activeElement?.matches('.coliseu-power-info'))powerHelp(false);});
    content.addEventListener('focusin',event=>{const b=event.target.closest('.coliseu-power-info');if(b)powerHelp(true,b);});
    content.addEventListener('focusout',event=>{if(event.target.closest('.coliseu-power-info'))powerHelp(false);});
    dialog.addEventListener('pointerdown',event=>{if(!event.target.closest('.coliseu-power-info,.coliseu-tooltip'))powerHelp(false);});
    doc.addEventListener('visibilitychange',()=>{if(doc.hidden)presentation.viewer?.pause();else if(dialog.open)void controller.read(faction);});
    root.addEventListener('pagehide',event=>{if(event.persisted){presentation.viewer?.pause();return;}close();unsubscribe?.();portraitRenderer?.dispose?.();if(portraitFrame)root.cancelAnimationFrame(portraitFrame);});
  }
  if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})(globalThis);
