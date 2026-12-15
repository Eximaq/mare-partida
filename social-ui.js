/* The existing Social menu, modal and port chat host all four online views. */
(function (root) {
  'use strict';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const tabs = {friends:'Amigos',messages:'Mensagens',mail:'Correio',trade:'Trocas'};
  const icons = {friends:'assets/ui/social/party.png',messages:'assets/ui/port-chat/send.png',mail:'assets/ui/hud-expedition/contract.png',trade:'assets/ui/inventory-final/icons/equipment.png'};
  const badgeKey = {friends:'friendRequests',mail:'pending',trade:'tradeInvites'};
  const reasons = {
    social_unavailable:'O servidor ainda não disponibiliza o Social.', social_contact_blocked:'Contato bloqueado.',
    contact_blocked:'Contato bloqueado.', friend_exists:'A amizade já existe.', friend_request_pending:'Já existe uma solicitação.',
    friend_already_added:'A amizade já existe.', friend_request_received:'Há uma solicitação desse jogador para aceitar.', friend_rate_limited:'Limite de solicitações atingido. Aguarde antes de tentar novamente.', message_friend_required:'Adicione este jogador como amigo para começar uma conversa.', friend_request_not_found:'A solicitação não está mais disponível.', social_rate_limited:'Aguarde um pouco antes de enviar novamente.',
    message_rate_limited:'Você enviou mensagens muito rápido. Aguarde um pouco.', friend_required:'Envie uma solicitação de amizade primeiro.',
    party_not_joined:'Crie ou entre em um grupo primeiro.', party_leader_required:'Somente o líder pode convidar.', party_already_joined:'Este jogador já tem um grupo.', party_activity_active:'Encerre a atividade do grupo para convidar.', party_player_unavailable:'Jogador offline ou em atividade individual.', party_invite_pending:'Convite já enviado.', crew_invite_pending:'Convite já enviado.', crew_already_joined:'Já pertence a uma tripulação.', party_full:'O grupo já tem quatro jogadores.', party_not_leader:'Somente o líder pode convidar.', party_target_busy:'Este jogador já tem um grupo.',
    crew_full:'A tripulação atingiu a capacidade.', crew_forbidden:'Sem permissão para convidar.', crew_level_required:'O nível não atende aos requisitos.',
    crew_entry_blocked:'O prazo para entrar em outra tripulação ainda não terminou.', crew_already_member:'Já pertence a uma tripulação.',
    trade_offer_changed:'A oferta mudou. Revise a nova versão.', trade_stale_offer:'A oferta mudou. Revise a nova versão.',
    trade_inventory_full:'Não há espaço para concluir a troca. Nenhum item mudou de dono.', trade_busy:'Já existe uma negociação em andamento.',
    trade_peer_busy:'O outro jogador está concluindo uma ação. Tente novamente.', trade_peer_offline:'O outro jogador precisa estar online.', trade_empty:'Inclua pelo menos um item antes de confirmar.', trade_offers_unlocked:'Os dois jogadores precisam travar as ofertas antes de confirmar.', trade_item_ineligible:'Este item não pode ser negociado.', trade_already_active:'Um dos jogadores já está em uma troca.', trade_closed:'A sessão foi encerrada. Confira o histórico.', trade_target_missing:'Jogador não encontrado ou nome ambíguo.', mail_reward_pending:'Resgate os anexos antes de arquivar.', trade_expired:'O prazo da negociação terminou.', trade_target_offline:'Este jogador não está online.', trade_target_not_found:'Jogador não encontrado.',
    trade_unavailable:'Trocas estão indisponíveis no momento.', trade_item_reserved:'Este item está reservado em uma negociação.',
    inventory_full:'A mochila está cheia. As entregas continuam no Correio.', state_version_conflict:'O personagem foi atualizado. Revise e tente novamente.',
    control_required:'Assuma o controle do personagem nesta aba.', control_conflict:'O personagem está sob controle de outra sessão.',
    pending_command:'Há uma ação aguardando reconciliação com o servidor.',
  };
  const errorMessage = error => reasons[error?.code] || 'Não foi possível concluir a ação. Confira o estado atualizado e tente novamente.';
  const stamp = date => {
    const d=new Date(date??'');if(!Number.isFinite(+d))return '—';
    const time=d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
    return (d.toDateString()===new Date().toDateString()?'Hoje':d.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'}))+', '+time;
  };
  const status=p=>p.online?'Online':p.lastActivity?'Última atividade: '+stamp(p.lastActivity):'Presença indisponível';
  const attr=(key,value)=>' '+key+'="'+esc(value)+'"';
  // Original inline vectors for negotiation controls; item artwork remains canonical.
  const tradeIcons={
    exchange:'<path d="M4 7h15m-4-4 4 4-4 4M20 17H5m4-4-4 4 4 4"/>',
    edit:'<path d="m14 5 5 5M4 20l5-1L20 8a2 2 0 0 0-5-5L4 14Z"/>',
    lock:'<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
    check:'<path d="m5 12 4 4L19 6"/>',
    close:'<path d="m6 6 12 12M18 6 6 18"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    bag:'<rect x="4" y="7" width="16" height="14" rx="3"/><path d="M8 7V5a4 4 0 0 1 8 0v2M4 12h16m-9-2v4h2v-4"/>'
  };
  const tradeIcon=name=>'<svg class="trade-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+tradeIcons[name]+'</svg>';
  const tradeActionIcon={'trade-lock':'lock','trade-confirm':'check','trade-accept':'check','trade-cancel':'close','trade-decline':'close','offer-close':'close'};
  // Original vectors for the compact Friends action row.
  const friendIcons={
    private:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/>',
    profile:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
    party:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m1-15a3 3 0 0 1 0 6m2 3a6 6 0 0 1 3 5"/>',
    crew:'<circle cx="12" cy="5" r="2"/><path d="M12 7v14M8 11h8M3 14v3l3-1m15-2v3l-3-1M3 17a10 10 0 0 0 18 0"/>',
    'trade-person':'<path d="M4 7h15m-4-4 4 4-4 4M20 17H5m4-4-4 4 4 4"/>',
    remove:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m2-8h5"/>',
    block:'<circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/>'
  };
  const friendIcon=name=>'<svg class="friend-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+friendIcons[name]+'</svg>';
  const button=(label,action,id='',opts={})=>'<button type="button" class="social-button'+(opts.primary?' social-primary':'')+'"'+attr('data-social-action',action)+attr('data-social-id',id)+(opts.disabled?' disabled':'')+(opts.title?attr('title',opts.title):'')+(opts.label?attr('aria-label',opts.label):'')+'>'+(opts.icon?friendIcon(opts.icon):tradeActionIcon[action]?tradeIcon(tradeActionIcon[action]):'')+esc(opts.icon&&opts.label?'':label)+'</button>';
  const blank=text=>'<p class="social-empty">'+esc(text)+'</p>';
  const sections = [
    ['friends','Amigos'],
    ['mail','Correio'],
    ['trade','Trocas'],
  ];
  const menu=()=>sections.map(([id,label])=>'<button type="button" role="menuitem" data-social-open="'+id+'"><img src="'+icons[id]+'" alt="" draggable="false"><span><b>'+label+'</b></span><span class="social-badge" data-social-badge="'+id+'" hidden></span></button>').join('');
  function playerMenuAttributes(player,{focusable=true}={}){
    const id=player?.id||player?.player_id;
    if(typeof id!=='string'||!id||id===root.MareGameSession?.data?.character?.id)return '';
    return attr('data-player-menu-id',id)+attr('data-player-menu-name',player.name||'Jogador')+
      (focusable?' role="button" tabindex="0" aria-haspopup="dialog"'+attr('aria-label','Ações de '+(player.name||'jogador')):'');
  }
  function portrait(p,source='social'){
    const target=source==='crew'?'data-crew-portrait':source==='hierarchy'?'data-hierarchy-portrait':'data-social-portrait';
    const initial=Array.from(p.name||'')[0]||'';
    return '<span class="contact-face"'+playerMenuAttributes(p)+'><span aria-hidden="true">'+esc(initial)+'</span><canvas aria-hidden="true" width="48" height="52" '+target+'="'+esc(p.id)+'"></canvas></span>';
  }
  // A transparent silhouette in the front-facing idle pose establishes where
  // the head actually begins, independently of source margins and foot pivots.
  function headCrop(image,x,feet,aspect){
    const {data,width,height}=image;
    const opaque=(px,py)=>data[(py*width+px)*4+3]>64;
    const onBody=(y,radius)=>{
      let count=0;
      for(let px=Math.max(0,x-radius);px<=Math.min(width-1,x+radius);px++)if(opaque(px,y))count++;
      return count>=2;
    };
    const last=Math.min(height-1,feet+8);
    let top=-1,bottom=-1;
    for(let y=0;y<=last;y++){
      if(!onBody(y,15))continue;
      if(top<0&&y+1<=last&&onBody(y+1,15))top=y;
      bottom=y;
    }
    if(top<0||bottom-top<12)return null;
    const bodyHeight=bottom-top+1;
    const headHeight=Math.max(18,Math.ceil(bodyHeight*.46));
    let left=x,right=x;
    for(let y=top;y<top+bodyHeight*.28;y++){
      for(let px=Math.max(0,Math.floor(x-headHeight/2));px<=Math.min(width-1,Math.floor(x+headHeight/2));px++){
        if(opaque(px,y)){left=Math.min(left,px);right=Math.max(right,px);}
      }
    }
    const h=Math.min(height,Math.max(headHeight,Math.ceil((right-left+5)/aspect)));
    const w=Math.min(width,Math.round(h*aspect));
    const startX=Math.max(0,Math.min(width-w,Math.round((left+right-w)/2)));
    const startY=Math.max(0,Math.min(height-h,top-Math.max(2,Math.round(h*.08))));
    return [startX,startY,w,h];
  }
  function createPortraits(draw){
    const cache=new Map(),painted=new WeakMap();
    const source=document.createElement('canvas');
    source.width=192;source.height=192;
    const src=source.getContext('2d',{willReadFrequently:true});
    const x=source.width/2,feet=source.height-17;
    return function paint(canvas,player){
      const key=JSON.stringify([player.classId,player.factionId,player.appearance96,player.hideHeadgear,player.equipment,player.cosmetics,!!player.zoanTransformed,canvas.width,canvas.height]);
      if(painted.get(canvas)===key)return;
      const ctx=canvas.getContext('2d');
      ctx.clearRect(0,0,canvas.width,canvas.height);
      delete canvas.dataset.ready;
      painted.delete(canvas);
      let frame=cache.get(key);
      if(!frame){
        src.clearRect(0,0,source.width,source.height);
        if(!draw(src,player,{x,y:feet}))return;
        const crop=headCrop(src.getImageData(0,0,source.width,source.height),x,feet,canvas.width/canvas.height);
        if(!crop)return;
        frame=document.createElement('canvas');frame.width=canvas.width;frame.height=canvas.height;
        const destination=frame.getContext('2d');destination.imageSmoothingEnabled=false;
        destination.drawImage(source,...crop,0,0,frame.width,frame.height);
        cache.set(key,frame);
        if(cache.size>64)cache.delete(cache.keys().next().value);
      }
      ctx.imageSmoothingEnabled=false;
      ctx.drawImage(frame,0,0);
      canvas.dataset.ready='true';
      painted.set(canvas,key);
    };
  }
  function create(o) {
    let view='',viewEpoch=0,model=null,signature='',panelPending=false,badgePending=false,threadPending=false,mutating=false,badges={},statusText='',failed=false;
    let search='',friendsFilter='',mailTab='pending',mailPages=[],mailExpanded='',target=null,thread=null,privateOn=false,oldestAvailable=false,threadEpoch=0,readThrough=null,readWaitUntil=0;
    let tradeTarget=null,tradeHistory=[],tradeOutcome=null,profile=null,slotEdit=null,inventorySearch='',inventoryCategory='all',inventoryRarity='all',inventorySort='recent',tradeName='';
    let openedTradeOwner=null,tradeObservationEpoch=0;
    const openedTradeIds=new Set();
    let profileRequest=0,profilePhase='idle',profileTab='gear',profileTitlePage=0,profileGearPage=0;
    const people=new Map(),tileItems=new Map(),dismissedTabs=new Set();
    const chat=o.chat,bar=chat.querySelector('.chat-tabs'),log=chat.querySelector('#gameLog'),input=chat.querySelector('#chatInput');
    const threadNode=document.createElement('section');threadNode.className='social-thread';threadNode.hidden=true;log.before(threadNode);
    const privateQuote=document.createElement('div'),privateSuggestion=document.createElement('button'),composer=chat.querySelector('#chatForm');
    privateQuote.className='port-chat-draft';privateQuote.hidden=true;
    privateSuggestion.type='button';privateSuggestion.className='port-chat-suggestions port-chat-suggestion';privateSuggestion.hidden=true;
    composer.before(privateQuote,privateSuggestion);
    let quoteMessage=null,mentionTag='',wantedFocus=null;
    const localInput={placeholder:input.placeholder,maxLength:input.maxLength,label:input.getAttribute('aria-label'),sendLabel:composer.querySelector('button')?.getAttribute('aria-label')};
    const privateViews=new Map();
    let privateOwner=o.selfId(),privateSwitchSaved=false;
    const privateReplyIcon='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5-6 6 6 6M3 11h10a7 7 0 0 1 7 7"/></svg>';
    const online=()=>o.available();
    const canWrite=()=>o.canWrite()&&!mutating;
    const self=()=>o.selfId();
    function remember(data){
      for(const p of [...(data?.friends||[]),...(data?.matches||[]),...(data?.blocked||[]),...(data?.incoming||[]).map(r=>r.character),...(data?.outgoing||[]).map(r=>r.character),...(data?.conversations||[]).map(r=>r.character)])if(p?.id)people.set(p.id,p);
    }
    const inviteTray=document.createElement('section');
    inviteTray.className='incoming-activity-invites';inviteTray.hidden=true;
    inviteTray.setAttribute('aria-label','Convites recebidos');document.getElementById('app').append(inviteTray);
    const inviteTypes={
      trade:{label:'Convite de troca',icon:'assets/ui/crew/tabs/store.svg',action:'trade.respond',key:'tradeId'},
      party:{label:'Convite de Party',icon:'assets/ui/social/party.png',action:'party.respond',key:'inviteId'},
      crew:{label:'Convite de tripulação',icon:'assets/ui/crew/tabs/ship.svg',action:'crew.respond',key:'requestId'},
    };
    let invitations=[],inviteStamp='',inviteBusy=false;
    function observeActiveTrade(id){
      const owner=self();
      if(!online()||!owner)return;
      if(openedTradeOwner!==owner){openedTradeOwner=owner;openedTradeIds.clear();tradeObservationEpoch++;}
      if(typeof id!=='string'||!id)return;
      if(view!=='trade'&&(document.hidden||document.querySelector('.confirmation-overlay')))return;
      // A server-confirmed session opens once. Closing the window never cancels
      // the exchange, and subsequent badges respect that explicit dismissal.
      if(openedTradeIds.has(id))return;
      openedTradeIds.add(id);tradeObservationEpoch++;
      if(view!=='trade')o.openPanel('trade');
    }
    function paintInvites(){
      const valid=invitations.filter(i=>Object.hasOwn(inviteTypes,i.kind));
      const stamp=JSON.stringify([valid,inviteBusy,o.canWrite()]);
      if(stamp===inviteStamp)return;
      inviteStamp=stamp;
      const active=document.activeElement;
      const focusId=inviteTray.contains(active)?active.closest('[data-invite-id]')?.dataset.inviteId:null;
      inviteTray.hidden=!valid.length;
      inviteTray.innerHTML=valid.map(invite=>{
        const {label,icon}=inviteTypes[invite.kind];
        const crew=invite.crewName?(invite.crewTag?'<b>['+esc(invite.crewTag)+']</b> ':'')+esc(invite.crewName):'Sem Tripulação';
        return '<article class="activity-invite-card" data-invite-id="'+esc(invite.id)+'" aria-label="'+label+' de '+esc(invite.name)+'">'+
          '<header><span class="activity-invite-icon"><img src="'+icon+'" alt=""></span>'+
          '<div class="activity-invite-identity"><span>'+label+'</span><strong>'+esc(invite.name)+'</strong><small>'+crew+'</small></div></header>'+
          '<footer><button class="ui-button activity-invite-accept" type="button" data-answer="yes"><span aria-hidden="true">✓</span>Aceitar</button>'+
          '<button class="ui-button activity-invite-decline" type="button" data-answer="no">Recusar</button></footer></article>';
      }).join('');
      for(const button of inviteTray.querySelectorAll('button')){
        button.disabled=inviteBusy||!o.canWrite();
        if(focusId&&button.closest('[data-invite-id]').dataset.inviteId===focusId&&button.dataset.answer===active.dataset.answer)
          button.focus({preventScroll:true});
      }
    }
    inviteTray.addEventListener('click',async event=>{
      const button=event.target.closest('[data-answer]');if(!button||button.disabled||inviteBusy)return;
      const invite=invitations.find(i=>i.id===button.closest('[data-invite-id]').dataset.inviteId);if(!invite)return;
      const {action,key}=inviteTypes[invite.kind],accept=button.dataset.answer==='yes';
      inviteBusy=true;paintInvites();
      try{
        await o.command(action,{[key]:invite.id,accept});
        invitations=invitations.filter(i=>i.id!==invite.id);
        if(accept&&invite.kind==='trade')observeActiveTrade(invite.id);
        else o.alert(accept?'Convite aceito.':'Convite recusado.');
      }catch(error){o.alert(errorMessage(error));}
      finally{inviteBusy=false;paintInvites();void pollBadge();}
    });
    let inbox=[],inboxPending=false,inboxUnread=0,inboxUpdatedAt=0;
    function setBadges(next){
      badges=next;invitations=next.incomingInvites||[];paintInvites();
      observeActiveTrade(next.activeTradeId);
      for(const [key,name] of Object.entries(badgeKey)){
        const b=document.querySelector('[data-social-badge="'+key+'"]'),n=Number(next[name])||0;
        if(b){b.hidden=n===0;b.textContent=n>99?'99+':String(n);b.setAttribute('aria-label',n+' pendências');}
      }
      o.marketBadge?.(Number(next.marketPending)||0);
      const unread=Number(next.unreadMessages)||0;
      const launcher=document.getElementById('chatCornerToggle');
      if(launcher){
        if(unread)launcher.dataset.privateUnread=unread>99?'99+':String(unread);
        else delete launcher.dataset.privateUnread;
        launcher.setAttribute('aria-label',unread?'Canal do Porto · '+unread+' mensagens privadas não lidas':'Canal do Porto');
      }
      const notice=document.querySelector('[data-social-attention]'),has=[...Object.values(badgeKey),'marketPending'].some(k=>Number(next[k])>0);
      if(notice)notice.hidden=!has;
      // Keep private notices current even while chat is closed. Periodic refresh
      // also catches a read in another session offset by a new incoming message.
      if(unread!==inboxUnread||unread>0&&Date.now()-inboxUpdatedAt>=15000)void refreshInbox();
    }
    async function pollBadge(){
      const owner=self(),observation=tradeObservationEpoch;
      if(!online()||!owner||badgePending||document.hidden)return;
      badgePending=true;
      try{
        const next=await o.read({view:'badge'});
        // A trade panel can observe a newer session while this request is in
        // flight. Its older badge must not undo a subsequent manual close.
        if(!online()||self()!==owner||observation!==tradeObservationEpoch)return;
        setBadges(next);
      }catch{}finally{badgePending=false;}
    }
    async function refreshInbox(){
      const owner=self();
      if(!online()||!owner||inboxPending)return;
      if(privateOwner!==owner)resetPrivateSession();
      inboxPending=true;
      try{
        const data=await o.read({view:'contacts'});
        if(privateOwner!==self())resetPrivateSession();
        if(owner!==self()||!online())return;
        updateInbox(data);
      }catch{}finally{inboxPending=false;}
    }
    function updateInbox(data){
      remember(data);inbox=data.conversations||[];
      inboxUnread=inbox.reduce((total,c)=>total+(Number(c.unread)||0),0);inboxUpdatedAt=Date.now();
      updateChatTabs();
    }
    function person(p){
      if(!p)return '';
      const faction=o.faction(p.factionId),profile=view==='friends'?p.publicProfile:null;
      const emblem=faction?'<img src="assets/ui/faction-emblems/'+esc(p.factionId)+'.png" width="14" height="14" alt="">':'';
      const rank=profile?.title?'<span>'+esc(profile.title)+'</span>':'';
      const power=Number.isFinite(profile?.power)?'<strong class="friend-power">Poder '+profile.power.toLocaleString('pt-BR')+'</strong>':'';
      return '<div class="social-person">'+portrait(p)+'<span class="social-person-meta">'+
        '<b>'+(p.crew?.tag?o.identity(p.crew,p.name):esc(p.name))+'</b>'+
        '<small>'+emblem+'Nv. '+esc(p.level)+' · '+esc(o.className(p.classId))+(faction&&root.MareUI?.factionLabel?' · '+root.MareUI.factionLabel(p.factionId):'')+'</small>'+
        (rank||power?'<small class="friend-rank">'+rank+power+'</small>':'')+
        '<small class="friend-presence'+(p.online?' social-online':'')+'">'+esc(status(p))+'</small></span></div>';
    }
    const explain=value=>reasons[value]||'Indisponível para este contato.';
    function contactActions(p,{friend=false,trade=true,showProfile=true}={}){
      const control=(label,action,id,opts)=>button(label,action,id,{...opts,icon:view==='friends'?action:undefined});
      const why=p.actions||{},crew=why.crew;
      return '<div class="social-actions">'+control('✉','private',p.id,{label:'Mensagem privada',title:why.message?explain(why.message):'Mensagem privada',disabled:!!why.message})+
        (showProfile?control('◈','profile',p.id,{label:'Ver perfil',title:'Ver perfil'}):'')+
        control('♟','party',p.id,{label:'Convidar para Party',title:why.party?explain(why.party):'Convidar para Party',disabled:!!why.party||!canWrite()})+
        (['crew_forbidden','crew_not_joined','crew_officer_required','contact_blocked'].includes(crew)?'':control('⚓','crew',p.id,{label:'Convidar para Tripulação',title:crew?explain(crew):'Convidar para Tripulação',disabled:!!crew||!canWrite()}))+
        (trade?control('⇄','trade-person',p.id,{label:'Convidar para troca',title:p.online?'Convidar para troca':'Jogador offline',disabled:!p.online||p.blockedByYou||!canWrite()}):'')+
        (friend?control('−','remove',p.id,{label:'Remover amigo',title:'Remover amigo',disabled:!canWrite()}):'')+
        control(p.blockedByYou?'Desbloquear':'Bloquear','block',p.id,{disabled:!canWrite()})+'</div>';
    }
    const profileNumber=new Intl.NumberFormat('pt-BR');
    function publicProfile(p){
      if(profilePhase==='unavailable'||p.blockedByYou||p.actions?.message==='contact_blocked'){
        return '<section class="social-public-profile">'+blank('Perfil indisponível para este contato.')+button('Voltar','profile-close')+'</section>';
      }
      const info=p.publicProfile, faction=o.faction(p.factionId),classIcon=o.profileClassIcon?.(p.classId);
      const tag=p.crew?.tag?'<span class="social-profile-guild" title="Sigla da tripulação">['+esc(p.crew.tag)+']</span>':'';
      const titleOptions=Array.isArray(info?.titles?.options)?info.titles.options.filter(item=>typeof item?.id==='string'&&typeof item?.label==='string'):[];
      const selectedTitle=titleOptions.find(item=>item.id===info?.titles?.selected);
      const banner=['ocean','ember','forest'].includes(info?.bannerId)?info.bannerId:'ocean';
      const badge=faction?'<span class="social-profile-faction"><img src="assets/ui/faction-emblems/'+esc(p.factionId)+'.png" alt="" width="18" height="18">'+(root.MareUI?.factionLabel(p.factionId)||'<span>'+esc(faction)+'</span>')+'</span>':'';
      const titleIcon=item=>root.MareDisplayTitleUI?.icon(item,p.factionId)||'';
      const activeTitle=info?.title?'<div class="social-profile-active-title"><small>Título em uso</small><span class="profile-title-display">'+titleIcon(selectedTitle||p.displayTitle)+'<strong class="social-profile-title'+(selectedTitle?.gold?' golden-display-title':'')+'">'+esc(info.title)+'</strong></span></div>':'';
      const bounty=typeof info?.bounty==='string'&&/^\d+$/.test(info.bounty)?profileNumber.format(BigInt(info.bounty)):null;
      const metrics='<dl class="social-profile-metrics">'+
        (Number.isFinite(info?.power)?'<div class="social-profile-power"><dt>Poder</dt><dd>'+profileNumber.format(info.power)+'</dd></div>':'')+
        '<div class="social-profile-bounty"><dt>Recompensa</dt><dd>'+
        (bounty==null?'<small role="status">'+(profilePhase==='loading'?'Consultando…':'Indisponível')+'</small>':
          '<img src="assets/ui/inventory-final/berry.png" alt=""><span>'+bounty+' Berry</span>')+'</dd></div></dl>';
      const portraitHeader='<header class="social-profile-banner" data-profile-banner="'+banner+'">'+portrait(p)+'<div class="social-profile-identity">'+
        '<h3><span>'+esc(p.name)+'</span> '+tag+'</h3><span class="social-profile-class">'+
        (classIcon?'<img src="'+esc(classIcon)+'" alt="">':'')+esc(o.className(p.classId))+' · Nv. '+esc(p.level)+'</span>'+
        badge+activeTitle+'<span class="social-profile-presence'+(p.online?' social-online':'')+'">'+esc(status(p))+'</span></div>'+metrics+'</header>';
      const gear=info?.equipmentHidden?[]:o.profileEquipment?.(p.equipment,info?.items,p.classId)||[];
      const gearPageCount=Math.max(1,Math.ceil(gear.length/4));
      profileGearPage=Math.min(profileGearPage,gearPageCount-1);
      const gearPagination=gear.length>4?'<nav class="social-gear-pagination" aria-label="Páginas de equipamentos">'+button('Anterior','profile-gear-page',String(profileGearPage-1),{disabled:profileGearPage===0})+'<span role="status">'+(profileGearPage+1)+' / '+gearPageCount+'</span>'+button('Próxima','profile-gear-page',String(profileGearPage+1),{disabled:profileGearPage+1>=gearPageCount})+'</nav>':'';
      const gearSection=info?.equipmentHidden?'<p class="social-profile-gear-note">Equipamentos ocultos.</p>':
        gear.length?'<section class="social-profile-gear" aria-label="Equipamentos visíveis"><ul>'+gear.map((item,index)=>{
          const pageClass=Math.floor(index/4)===profileGearPage?' class="is-mobile-page-visible"':'';
          const content=(item.icon?'<img src="'+esc(item.icon)+'" alt="" width="36" height="36" decoding="async">':'')+'<span><small>'+esc(item.slot)+'</small><strong>'+esc(item.name)+'</strong></span>';
          if(!item.detail)return '<li'+pageClass+'><div class="social-profile-item">'+content+'</div></li>';
          const key='profile:'+item.key;
          tileItems.set(key,{profileDetail:item.detail});
          return '<li'+pageClass+'><button type="button" class="social-profile-item" data-social-profile-item'+attr('data-social-item',key)+'>'+content+'</button></li>';
        }).join('')+'</ul>'+gearPagination+'</section>':blank(profilePhase==='loading'?'Consultando equipamentos…':'Nenhum equipamento visível.');
      const pageCount=Math.max(1,Math.ceil(titleOptions.length/6));
      profileTitlePage=Math.min(profileTitlePage,pageCount-1);
      const titleSection='<section class="social-profile-titles" aria-label="Títulos do personagem">'+(titleOptions.length?'<ul>'+titleOptions.slice(profileTitlePage*6,(profileTitlePage+1)*6).map(item=>'<li data-public-title="'+esc(item.id)+'"'+(item.id===info?.titles?.selected?' class="is-active"':'')+'>'+titleIcon(item)+'<strong'+(item.gold?' class="golden-display-title"':'')+'>'+esc(item.label)+'</strong><small>'+(item.id===info?.titles?.selected?'Em uso':'Desbloqueado')+'</small></li>').join('')+'</ul>':blank(profilePhase==='loading'?'Consultando títulos…':'Nenhum título público disponível.'))+(pageCount>1?'<nav class="social-title-pagination" aria-label="Páginas de títulos">'+button('Anterior','profile-titles-page',String(profileTitlePage-1),{disabled:profileTitlePage===0})+'<span role="status">'+(profileTitlePage+1)+' / '+pageCount+'</span>'+button('Próxima','profile-titles-page',String(profileTitlePage+1),{disabled:profileTitlePage+1>=pageCount})+'</nav>':'')+'</section>';
      const tabs='<nav class="social-profile-tabs" aria-label="Seções do perfil">'+[['gear','Equipamentos'],['titles','Títulos']].map(([id,label])=>'<button type="button" class="social-button" data-social-action="profile-tab" data-social-id="'+id+'" aria-pressed="'+(profileTab===id)+'" aria-controls="social-profile-section">'+label+'</button>').join('')+'</nav>';
      const retry=profilePhase==='error'?'<div class="social-profile-retry" role="status">Não foi possível atualizar o perfil. '+button('Tentar novamente','profile-retry',p.id)+'</div>':'';
      return '<section class="social-public-profile" data-social-profile="'+esc(p.id)+'" aria-label="Perfil do personagem">'+
        portraitHeader+tabs+'<div id="social-profile-section">'+(profileTab==='titles'?titleSection:gearSection)+'</div>'+retry+'<footer>'+contactActions(p,{showProfile:false})+button('Voltar','profile-close')+'</footer></section>';
    }
    const line=(p,content)=>'<article class="social-line">'+person(p)+content+'</article>';
    const group=(title,content)=>'<section class="social-group"><h3>'+esc(title)+'</h3>'+content+'</section>';
    function friends(data){
      const f=data.friends.length>1?friendsFilter.trim().toLocaleLowerCase('pt-BR'):'';
      const list=data.friends.filter(p=>p.name.toLocaleLowerCase('pt-BR').includes(f))
        .sort((a,b)=>Number(!!b.online)-Number(!!a.online));
      const help='<button type="button" class="hud-help-trigger" data-hud-help="friendsCompactHelp" aria-label="Ajuda de Amigos" aria-haspopup="dialog" aria-expanded="false"><span aria-hidden="true">?</span></button><template id="friendsCompactHelp" data-hud-help-title="Amigos"><p>Busque pelo nome público do personagem para enviar uma solicitação. A amizade começa quando o outro jogador aceitar.</p><p>Os botões de cada contato abrem o perfil, a mensagem ou os convites. O clique direito no retrato também abre o menu do jogador.</p><p>Use o filtro para encontrar quem já está na sua lista.</p></template>';
      const section=(id,title,content)=>'<section class="social-group" data-friends-section="'+id+'"><h3>'+esc(title)+'</h3>'+content+'</section>';
      const matches=search?section('search','Resultados da busca',data.matches.map(p=>line(p,p.friendState==='none'?button('Adicionar amigo','add',p.id,{disabled:!canWrite()}):'<small>'+esc({accepted:'Já é seu amigo',incoming:'Solicitação recebida',outgoing:'Solicitação enviada'}[p.friendState])+'</small>')).join('')||blank('Nenhum personagem encontrado.')):'';
      const incoming=data.incoming.map(r=>line(r.character,'<div class="social-actions">'+button('Aceitar','friend-accept',r.id,{primary:true,disabled:!canWrite()})+button('Recusar','friend-decline',r.id,{disabled:!canWrite()})+'</div>'));
      const outgoing=data.outgoing.map(r=>line(r.character,button('Cancelar','friend-cancel',r.id,{disabled:!canWrite()})));
      return '<section class="friends-desk friends-clean" aria-label="Contatos e solicitações"><header class="friends-overview"><strong>'+Number(data.onlineCount||0)+' online</strong><span>'+data.friends.length+' no total</span>'+help+'</header><form class="social-tools friends-search" data-social-form="friends"><label for="socialFriendSearch">Adicionar</label><input id="socialFriendSearch" name="q" type="search" autocomplete="off" spellcheck="false" placeholder="Nome público do personagem…" maxlength="40" required value="'+esc(search)+'"><button class="social-button social-primary">Buscar</button></form><div class="friends-list" tabindex="0" role="region" aria-label="Lista de contatos">'+matches+
        (incoming.length||outgoing.length?section('requests','Solicitações · '+(incoming.length+outgoing.length),incoming.concat(outgoing).join('')):'')+
        section('contacts','Seus amigos',(data.friends.length>1?'<label class="social-field">Filtrar <input id="socialFriendsFilter" name="contactFilter" type="search" spellcheck="false" placeholder="Nome do amigo…" autocomplete="off" data-social-filter="friends" maxlength="40" value="'+esc(friendsFilter)+'"></label>':'')+
          (list.map(p=>line(p,contactActions(p,{friend:true}))).join('')||(data.friends.length?blank('Nenhum amigo corresponde ao filtro.'):'<div class="friends-welcome">'+blank('Você ainda não adicionou amigos.')+'</div>')))+
        (data.blocked.length?section('blocked','Contatos bloqueados',data.blocked.map(p=>line(p,button('Desbloquear','block',p.id,{disabled:!canWrite()}))).join('')):'')+'</div></section>';
    }
    function messages(data){
      return group('Conversas privadas',data.conversations.map(({character:p,lastMessage,unread})=>line(p,'<div class="social-message-summary"><small>'+esc(stamp(lastMessage?.sentAt))+'</small><span>'+esc(lastMessage?.body||'')+'</span></div>'+
        button(unread?'Abrir · '+unread+' não lidas':'Abrir conversa','private',p.id,{primary:unread>0}))).join('')||blank('Nenhuma conversa. Abra uma mensagem privada pela lista de Amigos.'));
    }
    // Local shortlist only. Every quantity still has to be reviewed and applied
    // against the current offer version. Selecting never reserves an item.
    const tradeSelection=new Set();
    let selectingOffers=false;
    function clearSelection(){tradeSelection.clear();selectingOffers=false;slotEdit=null;}
    function tile(entry,action,scope){
      const item=entry.item||entry, qty=entry.quantity??item.qty??item.quantity??1, detail=o.item(item);
      if(!detail)return '';
      const key=scope+':'+item.id;tileItems.set(key,{item,qty});
      const title=detail.name+' · LV '+(detail.level||1)+(qty>1?' ×'+qty:'');
      return '<button type="button" class="social-tile rarity-'+esc(detail.rarity||'common')+'"'+attr('data-social-item',key)+(action?attr('data-social-action',action)+attr('data-social-id',item.id)+(action==='offer-add'?(selectingOffers?attr('aria-pressed',String(tradeSelection.has(item.id))):' draggable="true"'):''):'')+attr('aria-label',title)+attr('title',title)+'>'+
        (detail.icon?'<img'+attr('src',detail.icon)+' alt="" draggable="false" loading="lazy">':'<span aria-hidden="true">✦</span>')+(qty>1?'<small>×'+qty+'</small>':'')+(detail.binding?'<i aria-label="Vinculado">◆</i>':'')+'</button>';
    }
    function mail(data){
      const current=mailTab==='pending';
      const rewardDot='<span class="reward-pending-dot" role="img" aria-label="Recompensa disponível" title="Recompensa disponível"></span>';
      const envelope='<svg class="mail-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/></svg>';
      const chevron='<svg class="mail-chevron" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg>';
      const tab=(label,id,selected)=>button(label,'mail-tab',id,{primary:selected}).replace('type="button"','type="button" aria-pressed="'+selected+'"').replace('</button>',(id==='pending'&&data.pending?rewardDot:'')+'</button>');
      const letter=l=>{
        const expanded=mailExpanded===l.id,state=l.claimedAt?'claimed':l.readAt?'read':'new';
        const source={dungeon:'Masmorra de Chefes',event:'Evento oficial',system:'Sistema',market:'Mercado dos Mares'}[l.source]||'Entrega oficial';
        const attachments=l.attachments||[],detailId='mail-detail-'+l.id;
        return '<article class="social-letter"'+attr('data-mail-id',l.id)+attr('data-mail-state',state)+attr('data-mail-open',expanded)+'><div class="mail-row">'+
          '<button type="button" class="mail-open" data-social-action="mail-toggle"'+attr('data-social-id',l.id)+attr('aria-expanded',expanded)+attr('aria-controls',detailId)+attr('aria-label',(expanded?'Recolher ':'Ler ')+l.title)+'><span class="mail-emblem">'+envelope+'</span><span class="mail-heading"><strong class="mail-title">'+esc(l.title)+(l.claimedAt?'':rewardDot)+'</strong><span class="mail-meta">'+esc(source)+' · '+esc(stamp(l.createdAt))+'</span><span class="mail-preview">'+esc(l.message)+'</span></span>'+chevron+'</button>'+
          '<div class="mail-delivery-summary"><span class="social-tag">'+(l.claimedAt?'Resgatada':l.readAt?'Pendente':'Nova')+'</span><div class="mail-item-preview">'+
          (expanded?'<small>'+attachments.length+' '+(attachments.length===1?'item':'itens')+'</small>':attachments.slice(0,2).map(item=>tile(item,null,'mail:'+l.id)).join('')+(attachments.length>2?'<span class="mail-extra-count" title="Abra a entrega para ver todos os itens">+'+(attachments.length-2)+'</span>':''))+'</div></div><div class="social-actions">'+
          (!l.readAt&&!l.claimedAt?button('Lida','mail-read',l.id,{label:'Marcar como lida',title:'Marcar como lida',disabled:!canWrite()}):'')+
          (l.claimedAt?button('Arquivar','mail-archive',l.id,{disabled:!canWrite()}):button('Resgatar','mail-claim',l.id,{primary:true,disabled:!canWrite()}))+'</div></div>'+
          '<div class="mail-expanded"'+attr('id',detailId)+(expanded?'':' hidden')+'>'+(expanded?'<p class="mail-message">'+esc(l.message)+'</p><div class="mail-attachments"><span>Conteúdo da entrega</span><div class="social-grid">'+attachments.map(item=>tile(item,null,'mail:'+l.id)).join('')+'</div></div>':'')+'</div></article>';
      };
      return '<section class="mail-desk" aria-label="Entregas do Correio"><div class="mail-toolbar"><div class="mail-tabs" role="group" aria-label="Filtrar entregas">'+
        tab('A resgatar · '+data.pending,'pending',current)+tab('Resgatadas','claimed',!current)+'</div>'+
        (current?button('Resgatar tudo','mail-claim-all','',{primary:true,disabled:!canWrite()||!data.pending}):button('Arquivar resgatadas','mail-archive-claimed','',{disabled:!canWrite()||!data.letters.length}))+'</div>'+
        '<p class="mail-hint">'+(current?'Clique no título para ler a entrega. Selecione um item para ver os detalhes.':'Entregas já recebidas. Arquivar mantém os itens na mochila.')+'</p>'+
        '<div class="mail-list" tabindex="0" role="region" aria-label="Lista de entregas"><div class="mail-cards">'+
        (data.letters.map(letter).join('')||'<div class="mail-empty">'+envelope+blank(current?'Nenhuma recompensa pendente.':'Nenhuma recompensa resgatada.')+'<span>'+(current?'Novas entregas aparecerão aqui.':'As entregas resgatadas ficam disponíveis nesta aba.')+'</span></div>')+'</div>'+
        (data.nextCursor?button('Carregar mais','mail-more',data.nextCursor):'')+'</div></section>';
    }
    function trade(data){
      const t=data.trade, active=t?.status==='active',history=data.history||[];
      const items=(data.eligibleItems||[]).filter(item=>{const i=o.item(item);return i&&(!inventorySearch||i.name.toLocaleLowerCase('pt-BR').includes(inventorySearch.toLocaleLowerCase('pt-BR')))&&(inventoryCategory==='all'||o.category(item)===inventoryCategory)&&(inventoryRarity==='all'||i.rarity===inventoryRarity);});
      if(inventorySort==='name')items.sort((a,b)=>o.item(a).name.localeCompare(o.item(b).name,'pt-BR'));
      else if(inventorySort==='rarity'){const order=['common','uncommon','rare','epic','legendary','supreme'];items.sort((a,b)=>order.indexOf(o.item(b).rarity)-order.indexOf(o.item(a).rarity));}
      else items.sort((a,b)=>(b.obtainedAt||0)-(a.obtainedAt||0));
      const summary=rows=>rows.map(({item,quantity})=>esc(o.item(item)?.name||'Item')+' ×'+quantity).join(', ')||'Nenhum item';
      const pill=(icon,label)=>'<span class="trade-pill">'+tradeIcon({'✓':'check','◆':'lock','✎':'edit','◷':'clock'}[icon]||'exchange')+label+'</span>';
      const offer=(title,who,rows,locked,confirmed,own)=>{
        const tone=confirmed?'confirmed':locked?'accepted':'proposed';
        const state=confirmed?pill('✓','Confirmada'):locked?pill('◆','Travada'):pill('✎','Em edição');
        const count=rows.reduce((total,row)=>total+(row.quantity??1),0);
        return '<section class="social-offer" data-trade-tone="'+tone+'"'+(own&&!locked?' data-social-drop':'')+
          '><header class="trade-offer-head"><div><h3>'+title+'</h3><p>'+esc(who)+'</p></div>'+state+'</header>'+
          '<div class="social-grid">'+(rows.map(row=>tile(row,own&&!locked?'offer-edit':null,own?'own':'peer')).join('')||
          blank(own&&!locked?'Selecione na mochila.':'Nenhum item nesta oferta.'))+'</div>'+
          '<small class="trade-offer-count">'+count+(count===1?' item':' itens')+'</small></section>';
      };
      const edit=slotEdit&&!t?.ownLocked?'<form class="social-tools trade-quantity" data-social-form="quantity">'+
        '<label for="socialTradeQuantity">Quantidade <strong>'+esc(o.item(slotEdit.item)?.name)+'</strong></label>'+
        '<input id="socialTradeQuantity" name="quantity" type="number" min="0" max="'+slotEdit.max+'" required value="'+slotEdit.value+'">'+
        (slotEdit.max>1?'<span class="trade-amounts"><button type="button" data-trade-qty="one">1</button><button type="button" data-trade-qty="half">Metade</button><button type="button" data-trade-qty="all">Tudo</button></span>':'')+
        '<button class="social-button social-primary"'+(!canWrite()?' disabled':'')+'>Aplicar</button>'+button('Fechar','offer-close')+
        (t.ownItems.some(row=>row.item.id===slotEdit.item.id)?'<small>Use 0 para retirar o item.</small>':'')+'</form>':'';
      const selects=(id,label,options,value)=>'<label class="social-field">'+esc(label)+' <select id="'+id+'" data-social-filter="'+id+'">'+options.map(([k,label])=>'<option value="'+k+'"'+(k===value?' selected':'')+'>'+esc(label)+'</option>').join('')+'</select></label>';
      const help='<button type="button" class="hud-help-trigger" data-hud-help="tradeCompactHelp" aria-label="Como funciona a troca" aria-haspopup="dialog" aria-expanded="false"><span aria-hidden="true">?</span></button><template id="tradeCompactHelp" data-hud-help-title="Troca de itens"><p>Convide pelo nome do personagem. Ao aceitar, a negociação abre para os dois jogadores.</p><p>Selecione os itens, revise os dois lados e trave sua oferta. A transferência só ocorre depois que os dois confirmam. Destravar invalida as confirmações anteriores.</p><p>Fechar a janela não cancela a negociação. Use Cancelar para encerrá-la. A janela permanece aberta ao concluir ou encerrar a troca.</p></template>';
      const receipts='<details class="trade-history" data-trade-details="history"><summary>Histórico</summary>'+
        (history.map(r=>'<details class="social-receipt" data-trade-tone="confirmed"'+attr('data-trade-details','receipt-'+r.id)+'><summary>'+
          esc(r.partnerName)+' · '+esc(stamp(r.completedAt))+' '+pill('✓','Concluída')+'</summary><small>Comprovante '+esc(r.id)+'</small><p>Entregou: '+
          summary(r.sent)+'</p><p>Recebeu: '+summary(r.received)+'</p><div class="social-grid">'+
          [...r.sent,...r.received].map((row,n)=>tile(row,null,'receipt:'+r.id+':'+n)).join('')+'</div></details>').join('')||
          blank('Nenhuma troca concluída.'))+(data.nextHistory?button('Mais comprovantes','trade-more',data.nextHistory.id):'')+'</details>';

      if(!active){
        const inviteForm=(!t||t.initiatorId!==self())?'<form class="social-tools trade-invite-form" data-social-form="trade">'+
          '<label for="socialTradeName">Convidar jogador</label><input id="socialTradeName" name="name" maxlength="40" required placeholder="Nome público do personagem" value="'+esc(tradeName)+'">'+
          '<button class="social-button social-primary"'+(!canWrite()?' disabled':'')+'>Enviar convite</button></form>':'';
        const invites=[...(t?[t]:[]),...(data.invites||[]).filter(i=>i.id!==t?.id)].map(i=>{
          const sent=i.initiatorId===self();
          return '<article class="trade-invite" data-trade-tone="proposed"><div><b>'+esc(i.partnerName)+'</b><small>Válido até '+esc(stamp(i.expiresAt))+'</small></div>'+
            pill('◷',sent?'Aguardando aceite':'Convite recebido')+'<div class="social-actions">'+
            (sent?button('Cancelar','trade-cancel',i.id,{disabled:!canWrite()}):button('Aceitar','trade-accept',i.id,{primary:true,disabled:!canWrite()})+
            button('Recusar','trade-decline',i.id,{disabled:!canWrite()}))+'</div></article>';
        }).join('');
        const outcome=tradeOutcome?'<div class="trade-outcome" role="status" data-trade-tone="'+tradeOutcome.tone+'">'+
          '<strong>'+tradeOutcome.title+'</strong><p>'+tradeOutcome.text+'</p></div>':'';
        return '<div class="trade-desk trade-desk-idle">'+outcome+'<div class="trade-lobby"><span>'+
          (invites?'Convites de troca':'Convide alguém para trocar itens.')+'</span>'+help+'</div>'+inviteForm+
          (invites?'<section class="trade-invitations" aria-label="Convites de troca">'+invites+'</section>':'')+receipts+'</div>';
      }

      const review=t.ownLocked&&t.peerLocked;
      const hasItems=t.ownItems.length>0||t.peerItems.length>0;
      const current=review?2:t.ownLocked||t.peerLocked?1:0;
      let guidance='Selecione os itens e trave sua oferta.';
      if(t.ownConfirmed)guidance='Sua confirmação foi registrada. Aguardando a confirmação do outro jogador.';
      else if(review)guidance=hasItems?'Confira o que você entrega e recebe antes de confirmar.':'Destrave a oferta e inclua pelo menos um item.';
      else if(t.ownLocked)guidance='Aguardando o outro jogador travar a oferta.';
      else if(t.peerLocked)guidance='O outro jogador travou a oferta. Revise os itens e trave a sua.';
      const steps=['Propor itens','Travar ofertas','Confirmar troca'].map((label,n)=>'<li'+
        (n===current?' aria-current="step"':n<current?' class="trade-step-done"':'')+
        '><span class="trade-step-icon">'+tradeIcon(n<current?'check':['bag','lock','exchange'][n])+'</span>'+label+'</li>').join('');
      const inventory='<section class="social-inventory trade-stock"><header><h3>Seu inventário negociável</h3><small>'+
        items.length+(items.length===1?' opção':' opções')+'</small>'+
        (!t.ownLocked?'<span class="trade-pick">'+button(selectingOffers?'Sair':'Selecionar','offer-select')+
          (tradeSelection.size?button('Revisar ('+tradeSelection.size+')','offer-review'):'')+'</span>':'')+'</header><div class="social-tools trade-filters">'+
        '<label class="social-field">Buscar <input id="socialInventorySearch" type="search" data-social-filter="inventory" maxlength="40" placeholder="Nome do item" value="'+esc(inventorySearch)+'"></label>'+
        selects('socialCategory','Tipo',[['all','Tudo'],['weapons','Armas'],['armor','Armaduras'],['fruits','Akuma no Mi'],['consumables','Consumíveis'],['materials','Materiais'],['pearls','Pérolas']],inventoryCategory)+
        selects('socialRarity','Raridade',[['all','Todas'],['common','Comum'],['uncommon','Incomum'],['rare','Raro'],['epic','Épico'],['legendary','Lendário'],['supreme','Supremo']],inventoryRarity)+
        selects('socialSort','Ordem',[['recent','Recentes'],['name','Nome'],['rarity','Raridade']],inventorySort)+'</div>'+edit+
        '<div class="social-grid social-bag-grid">'+(items.map(item=>tile(item,!t.ownLocked?'offer-add':null,'eligible')).join('')||
        blank('Nenhum item negociável para exibir.'))+'</div></section>';
      const reviewPanel='<section class="social-review trade-review"><div><b>Você entrega</b><p>'+summary(t.ownItems)+
        '</p></div><div><b>Você recebe</b><p>'+summary(t.peerItems)+'</p></div></section>';
      const editable=!t.ownLocked;
      return '<div class="trade-desk trade-desk-active"><div class="trade-workspace"><ol class="trade-steps" aria-label="Etapas da troca">'+steps+'</ol>'+
        '<p class="trade-guidance" role="status">'+guidance+'</p><div class="social-offers">'+
        offer('Sua oferta',o.selfName(),t.ownItems,t.ownLocked,t.ownConfirmed,true)+
        offer('Outra oferta',t.partnerName,t.peerItems,t.peerLocked,t.peerConfirmed,false)+'</div>'+
        (review?reviewPanel:inventory)+'</div><footer class="trade-actions">'+
        button('Cancelar','trade-cancel',t.id,{label:'Cancelar troca',disabled:!canWrite()})+
        button(editable?'Travar oferta':'Destravar','trade-lock',t.id,{label:editable?'Travar minha oferta':'Destravar minha oferta',disabled:!canWrite(),primary:editable})+
        button('Confirmar','trade-confirm',t.id,{label:'Confirmar troca',disabled:!canWrite()||!review||!hasItems||t.ownConfirmed,primary:review&&!t.ownConfirmed})+
        '</footer><div class="trade-links">'+receipts+help+'</div></div>';
    }
    function refreshPortraits(rootNode){for(const c of rootNode.querySelectorAll('[data-social-portrait]')){const p=people.get(c.dataset.socialPortrait);if(p)o.draw(c,p);}}
    function replace(node,html){
      const focus=document.activeElement,focused=node.contains(focus);
      const list=[...node.querySelectorAll('.social-bag-grid, .social-content, .trade-workspace, .mail-list, .friends-list')],scrolls=list.map(el=>el.scrollTop);
      const controls='button,input,select,summary,[tabindex]';
      const locator=focused&&[...node.querySelectorAll(controls)].indexOf(focus);
      const tradeControl=focused&&focus.closest('.trade-desk,.mail-desk')?
        [...focus.attributes].filter(({name})=>['id','data-social-action','data-social-id','data-social-item'].includes(name)).map(({name,value})=>[name,value]):null;
      const tradeDetails=focused&&focus.matches('summary')?focus.parentElement.dataset.tradeDetails:null;
      const mailFocus=focused?focus.closest('[data-mail-id]')?.dataset.mailId:null;
      const edit=focused&&focus instanceof HTMLInputElement&&focus.id?{id:focus.id,value:focus.value,pos:focus.selectionStart,end:focus.selectionEnd}:null;
      const openDetails=new Set([...node.querySelectorAll('details[data-trade-details][open]')].map(el=>el.dataset.tradeDetails));
      node.innerHTML=html;
      for(const details of node.querySelectorAll('details[data-trade-details]'))details.open=openDetails.has(details.dataset.tradeDetails);
      const nextControls=[...node.querySelectorAll(controls)];
      let el=tradeDetails?nextControls.find(x=>x.matches('summary')&&x.parentElement.dataset.tradeDetails===tradeDetails):
        tradeControl?.length?nextControls.find(x=>tradeControl.every(([name,value])=>x.getAttribute(name)===value)):
        focused?nextControls[locator]:null;
      if(mailFocus&&(!el||el.disabled))el=nextControls.find(x=>x.classList.contains('mail-open')&&x.dataset.socialId===mailFocus)||node.querySelector('.mail-list');
      if(el&&focused){el.focus({preventScroll:true});if(edit&&el.id===edit.id){el.value=edit.value;if(edit.pos!=null)el.setSelectionRange(edit.pos,edit.end);}}
      [...node.querySelectorAll('.social-bag-grid, .social-content, .trade-workspace, .mail-list, .friends-list')].forEach((x,n)=>x.scrollTop=scrolls[n]||0);
      refreshPortraits(node);
      root.MareHudHelp?.refresh(node);
    }
    function paint(){
      if(!view)return;
      tileItems.clear();
      if(view==='friends')o.profileMode?.(!!profile);
      const body=profile?publicProfile(profile):
        !online()?blank('Entre no servidor para usar este recurso.'):
        failed&&!model?blank('Não foi possível carregar os dados.')+button('Tentar novamente','refresh'):
        !model?blank('Carregando…'):{friends,messages,mail,trade}[view](model);
      const html='<div class="social-content"><p class="social-notice" role="status"'+(!statusText?' hidden':'')+'>'+esc(statusText)+'</p>'+body+'</div>';
      if(signature!==html||!o.body.querySelector('.social-content')){signature=html;replace(o.body,html);}
    }
    async function refreshPanel(){
      if(!view||profile||!online()||panelPending||document.hidden)return;
      const epoch=viewEpoch, selected=view;
      panelPending=true;
      try{
        const query=selected==='mail'?{view:'mail',tab:mailTab}:selected==='trade'?{view:'trade'}:{view:'contacts',q:selected==='friends'?search:''};
        const data=await o.read(query);if(epoch!==viewEpoch)return;
        if(selected==='mail'&&mailPages.length){const seen=new Set(data.letters.map(l=>l.id));data.letters.push(...mailPages.flatMap(p=>p.letters).filter(l=>!seen.has(l.id)));data.nextCursor=mailPages.at(-1).nextCursor;}
        if(selected==='friends'||selected==='messages')updateInbox(data);
        if(selected==='trade'){
          const previous=model?.trade;
          if(data.trade?.ownLocked||data.trade?.status!=='active'||previous?.id!==data.trade?.id)clearSelection();
          for(const id of tradeSelection)if(!data.eligibleItems?.some(i=>i.id===id))tradeSelection.delete(id);
          if(data.trade?.ownLocked||previous?.id!==data.trade?.id||previous?.offerVersion!==data.trade?.offerVersion)slotEdit=null;
          if(data.trade?.status==='active'){tradeOutcome=null;observeActiveTrade(data.trade.id);}
          else if(previous&&![data.trade,...(data.invites||[])].some(invite=>invite?.id===previous.id)){
            const completed=(data.history||[]).some(receipt=>receipt.id===previous.id);
            tradeOutcome=completed?{tone:'confirmed',title:'Troca concluída',text:'Abra o histórico para consultar o comprovante.'}:
              {tone:'closed',title:'Negociação encerrada',text:'Envie um novo convite para voltar a negociar.'};
          }
          if(tradeHistory.length){const ids=new Set(data.history.map(r=>r.id));data.history.push(...tradeHistory.flatMap(p=>p.history).filter(r=>!ids.has(r.id)));data.nextHistory=tradeHistory.at(-1).nextHistory;}
        }
        model=data;failed=false;paint();
      }catch{if(epoch===viewEpoch){failed=true;paint();}}finally{panelPending=false;if(epoch!==viewEpoch&&view)void refreshPanel();}
    }
    function clearPublicProfile(){
      ++profileRequest;
      profile=null;
      profilePhase='idle';
      profileTab='gear';profileTitlePage=0;profileGearPage=0;
    }
    function openPublicProfile(person){
      if(!person||!online())return false;
      if(view!=='friends')o.openPanel('friends');
      if(profile?.id!==person.id){profileTab='gear';profileTitlePage=0;profileGearPage=0;}
      profile=person;
      profilePhase='loading';
      const request=++profileRequest;
      paint();
      void (async()=>{
        try{
          const {character}=await o.read({view:'profile',target:person.id});
          if(request!==profileRequest)return;
          if(character?.id!==person.id){profilePhase='unavailable';return;}
          profile=character;
          people.set(character.id,character);
          profilePhase='ready';
        }catch(error){
          if(request===profileRequest)profilePhase=['contact_blocked','contact_missing','contact_self'].includes(error?.code)?'unavailable':'error';
        }finally{
          if(request===profileRequest)paint();
        }
      })();
      return true;
    }
    function closePublicProfile(){
      clearPublicProfile();
      paint();
      void refreshPanel();
    }
    function open(id,personToTrade){
      if(view!==id){clearSelection();view=id;viewEpoch++;model=null;clearPublicProfile();statusText='';failed=false;mailPages=[];mailExpanded='';tradeHistory=[];tradeTarget=null;tradeOutcome=null;signature='';}
      if(personToTrade){tradeName=personToTrade.name;tradeTarget=personToTrade;}
      paint();void refreshPanel();
    }
    function close(){clearSelection();if(view){view='';viewEpoch++;model=null;clearPublicProfile();signature='';tileItems.clear();}}
    async function send(action,payload,{quiet=false}={}){
      if(!canWrite())return false;
      mutating=true;if(!quiet)statusText='';paint();
      try{
        const receipt=await o.command(action,payload);
        if(action==='mail.claim'||action==='mail.claim-all'){
          mailPages=[];
          statusText=(receipt?.mail?.claimed?.length||0)+' entrega(s) resgatada(s).'+(receipt?.mail?.reason==='inventory_full'?' Algumas continuam pendentes: mochila cheia.':'');
          o.mailReceived(receipt?.mail?.claimed||[]);
        }else if(!quiet){statusText=({ 'friend.request':'Solicitação enviada.', 'party.invite':'Convite de grupo enviado.', 'crew.invite':'Convite de tripulação enviado.', 'trade.invite':'Convite de troca enviado.'})[action]||'';}
        if(action==='mail.archive'||action==='mail.archive-claimed')mailPages=[];
        return true;
      }catch(error){
        if(quiet){if(action==='message.send')o.alert(errorMessage(error));}
        else {statusText=errorMessage(error);if(!view)o.alert(statusText);}
        return false;
      }finally{mutating=false;paint();void pollBadge();void refreshPanel();}
    }
    function updateChatTabs(){
      chat.dispatchEvent(new CustomEvent('mare-private-chat-notices',{detail:inbox.flatMap(({character,attention,lastMessage,unread})=>{
        if(!character||!(unread>0)||character.blockedByYou||character.actions?.message==='contact_blocked')return [];
        // The latest message may be our own reply while an older incoming
        // message is still unread. Open that conversation without a false jump.
        const notice=attention||{kind:'message',...(lastMessage?.senderId&&lastMessage.senderId!==self()?{id:lastMessage.id}:{})};
        return [{...notice,targetId:character.id,name:character.name,channel:'private',count:Number(unread)}];
      })}));
      const current=new Map(inbox.filter(c=>c.character).map(c=>[c.character.id,c]));
      if(target&&!current.has(target.id))current.set(target.id,{character:target,unread:0});
      for(const existing of bar.querySelectorAll('[data-private-tab]')){
        if(!current.has(existing.dataset.privateTab)||(dismissedTabs.has(existing.dataset.privateTab)&&!current.get(existing.dataset.privateTab)?.unread))existing.remove();
      }
      for(const [id,{character,unread}] of current){
        if(dismissedTabs.has(id)&&!unread)continue;
        let b=[...bar.querySelectorAll('[data-private-tab]')].find(el=>el.dataset.privateTab===id);
        if(!b){b=document.createElement('button');b.type='button';b.dataset.privateTab=id;bar.append(b);}
        const title=character.name+(unread?' ('+unread+')':'');
        if(b.textContent!==title)b.textContent=title;
        b.title='Mensagem privada · '+character.name;
        b.setAttribute('aria-label','Mensagem privada com '+character.name+(unread?' · '+unread+' não lidas':''));
        b.setAttribute('aria-pressed',String(privateOn&&id===target?.id));
      }
    }
    function setPrivateReply(message){
      quoteMessage=message;
      privateQuote.hidden=!message;
      privateQuote.replaceChildren();
      if(!message)return;
      const text=document.createElement('span'),cancel=document.createElement('button');
      text.className='port-chat-quote-text';
      text.textContent=(message.senderId===self()?o.selfName():target.name)+' · '+message.body.slice(0,100);
      cancel.type='button';cancel.className='port-chat-quote-cancel';cancel.textContent='×';
      cancel.setAttribute('aria-label','Cancelar resposta');
      cancel.onclick=()=>{setPrivateReply(null);input.focus();};
      privateQuote.append(text,cancel);
    }
    function privateMentionToken(){
      if(!privateOn||!target||input.disabled)return null;
      const end=input.selectionStart??input.value.length,start=input.value.lastIndexOf('@',end-1);
      if(start<0||start>0&&!/[\s(]/u.test(input.value[start-1]))return null;
      const term=input.value.slice(start+1,end);
      const normalize=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR');
      return term.trim()&&/^[\p{L}\p{M}\p{N}_ -]{1,40}$/u.test(term)&&normalize(target.name).startsWith(normalize(term))?{start,end}:null;
    }
    const selectPrivateMention=()=>{
      const token=privateMentionToken();if(!token)return;
      mentionTag='@'+target.name;
      if(input.value.length-(token.end-token.start)+mentionTag.length+1<=input.maxLength){
        input.setRangeText(mentionTag+' ',token.start,token.end,'end');
      }
      privateSuggestion.hidden=true;input.focus();
    };
    input.addEventListener('input',()=>{
      const token=privateMentionToken();privateSuggestion.hidden=!token;
      if(token)privateSuggestion.textContent='@'+target.name;
    });
    input.addEventListener('blur',()=>{privateSuggestion.hidden=true;});
    privateSuggestion.onpointerdown=e=>e.preventDefault();
    privateSuggestion.onclick=selectPrivateMention;
    input.addEventListener('keydown',e=>{
      if(privateSuggestion.hidden)return;
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();privateSuggestion.hidden=true;}
      if(e.key==='Enter'||e.key==='Tab'){e.preventDefault();selectPrivateMention();}
    });
    function chatPaint({older=false,initial=false,restored=null}={}){
      if(!privateOn||!target)return;
      const stream=threadNode.querySelector('.social-chat-log'),prevTop=stream?.scrollTop??0,prevHeight=stream?.scrollHeight??0;
      const atEnd=!stream||prevHeight-stream.clientHeight-prevTop<35;
      const last=thread?.messages||[];
      const writable=!target.actions?.message&&!target.blockedByYou;
      const headerHTML='<button type="button" class="private-chat-person" data-social-action="profile"'+attr('data-social-id',target.id)+attr('aria-label','Ver perfil de '+target.name)+'>'+portrait(target)+'<span><strong>'+esc(target.name)+'</strong><small'+(target.online?' class="social-online"':'')+attr('title',status(target))+'>'+esc(target.online?'Online':'Offline')+'</small></span></button>'+
        '<details class="social-thread-menu"><summary'+attr('aria-label','Ações da conversa com '+target.name)+' title="Ações da conversa">⋯</summary>'+contactActions(target,{trade:false})+'</details>'+button('×','private-close',target.id,{label:'Fechar conversa',title:'Fechar conversa'});
      let header=threadNode.querySelector(':scope > header'),box=stream;
      if(!header){header=document.createElement('header');threadNode.prepend(header);}
      if(header.dataset.markup!==headerHTML){
        const active=document.activeElement,focused=header.contains(active),action=active?.dataset.socialAction,id=active?.dataset.socialId,summary=active?.matches('summary');
        const opened=header.querySelector('details')?.open;
        header.dataset.markup=headerHTML;header.innerHTML=headerHTML;
        if(opened)header.querySelector('details').open=true;
        refreshPortraits(header);
        if(focused){const next=summary?header.querySelector('summary'):[...header.querySelectorAll('[data-social-action]')].find(el=>el.dataset.socialAction===action&&el.dataset.socialId===id);next?.focus({preventScroll:true});}
      }
      if(!box){box=document.createElement('div');box.className='social-chat-log';box.setAttribute('role','log');box.setAttribute('aria-live','polite');box.setAttribute('aria-relevant','additions text');threadNode.append(box);}
      box.setAttribute('aria-label','Conversa privada com '+target.name);
      // Keep unchanged rows mounted: arriving messages must not replace a
      // focused reply control or reset selection while the player is reading.
      const entries=[];
      if(oldestAvailable)entries.push(['older','div',button('Mensagens anteriores','private-more')]);
      for(let i=0;i<last.length;i++){
        const m=last[i],previous=last[i-1],date=new Date(m.sentAt),valid=Number.isFinite(+date),day=valid?date.toLocaleDateString('pt-BR'):'';
        const sameDay=previous&&new Date(previous.sentAt).toLocaleDateString('pt-BR')===day;
        if(!sameDay)entries.push(['day:'+m.id,'div','<span>'+esc(day||'Data indisponível')+'</span>','private-chat-day']);
        const own=m.senderId===self(),continued=previous&&previous.senderId===m.senderId&&sameDay&&+date-+new Date(previous.sentAt)<300000;
        const clock=valid?date.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'—';
        const html=(!continued?'<b class="private-message-author">'+esc(own?'Você':target.name)+'</b>':'')+(m.replyTo?'<small class="port-chat-reference">↪ '+esc(m.replyTo.name?m.replyTo.name+' · '+m.replyTo.snippet:'Mensagem indisponível')+'</small>':'')+'<p>'+esc(m.body)+'</p><footer><time'+(valid?attr('datetime',date.toISOString()):'')+attr('title',stamp(m.sentAt))+'>'+esc(clock)+'</time>'+(writable?button('','private-reply',m.id,{label:'Responder à mensagem',title:'Responder'}).replace('</button>',privateReplyIcon+'</button>'):'')+'</footer>';
        entries.push(['message:'+m.id,'article',html,(own?'social-self':m.replyTo?.authorId===self()||m.mentionTarget?'port-chat-addressed':'')+(continued?' private-message-continuation':''),String(m.id)]);
      }
      if(!last.length)entries.push(['empty','div',blank(thread?'Nenhuma mensagem nesta conversa.':'Carregando conversa…')]);
      const existing=new Map([...box.children].map(node=>[node.dataset.privateKey,node]));let cursor=box.firstElementChild;
      for(const [key,tag,html,className='',messageId] of entries){
        let node=existing.get(key);existing.delete(key);
        if(!node){node=document.createElement(tag);node.dataset.privateKey=key;}
        if(node.className!==className)node.className=className;
        if(messageId)node.dataset.privateMessage=messageId;
        if(node.dataset.markup!==html){node.dataset.markup=html;node.innerHTML=html;}
        if(node!==cursor)box.insertBefore(node,cursor);else cursor=cursor.nextElementSibling;
      }
      for(const node of existing.values())node.remove();
      if(restored){
        const anchor=restored.trimmed&&[...box.querySelectorAll('[data-private-message]')].find(el=>el.dataset.privateMessage===restored.anchor);
        box.scrollTop=restored.atEnd?box.scrollHeight:anchor?anchor.offsetTop-restored.anchorOffset:restored.top;
      }else box.scrollTop=older?prevTop+box.scrollHeight-prevHeight:initial||atEnd?box.scrollHeight:prevTop;
      updateChatTabs();
      input.placeholder=writable?'Mensagem privada para '+target.name+'…':explain(target.actions?.message);
      input.setAttribute('aria-label','Mensagem privada para '+target.name);
      input.disabled=!writable;
      chat.querySelector('#chatForm button').disabled=!writable;
      chat.querySelector('#chatForm button').setAttribute('aria-label','Enviar mensagem privada');
    }
    async function refreshThread({older=false,initial=false,focus}={}){
      if(!online()||privateOwner!==self()||!privateOn||!target||document.hidden||!chat.classList.contains('hud-open'))return;
      if(threadPending){if(focus)wantedFocus=focus;return;}
      const epoch=threadEpoch, id=target.id,owner=privateOwner;
      threadPending=true;
      try{
        const previous=thread?.messages||[],first=previous[0]?.id, last=previous.at(-1)?.id;
        const data=await o.read({view:'messages',target:id,...(focus?{focus}:older&&first?{before:first}:!initial&&last?{after:last}:{})});
        if(owner!==self()){if(privateOwner!==self())resetPrivateSession();return;}
        if(epoch!==threadEpoch)return;
        if(data.character){target=data.character;people.set(id,target);}
        const rows=older?[...data.messages,...previous]:initial?data.messages:[...previous,...data.messages];
        thread={...data,messages:[...new Map(rows.map(m=>[m.id,m])).values()]};
        if(initial||older||!last)oldestAvailable=data.hasMore;
        chatPaint({older,initial});
        if(focus){
          const line=[...threadNode.querySelectorAll('[data-private-message]')].find(el=>el.dataset.privateMessage===String(focus));
          if(!line){o.alert('A mensagem não está mais disponível.');return;}
          line.classList.add('port-chat-found');line.tabIndex=-1;
          line.scrollIntoView({block:'center',inline:'nearest'});line.focus({preventScroll:true});
          setTimeout(()=>line.classList.remove('port-chat-found'),2800);
        }
        await maybeRead();
      }catch(error){if(initial&&epoch===threadEpoch){thread={messages:[]};chatPaint();o.alert(errorMessage(error));}}
      finally{
        threadPending=false;
        const focus=wantedFocus;wantedFocus=null;
        if(focus&&privateOn)void refreshThread({initial:true,focus});
        else if(epoch!==threadEpoch&&privateOn)void refreshThread({initial:true});
      }
    }
    async function maybeRead(){
      if(privateOwner!==self()||document.hidden||view||o.chatObscured()||chat.closest('[data-hud-state="minimized"]')||!privateOn||!chat.classList.contains('hud-open')||!canWrite()||Date.now()<readWaitUntil)return;
      const box=threadNode.querySelector('.social-chat-log');
      if(!box||box.scrollHeight-box.clientHeight-box.scrollTop>35)return;
      const inbound=[...(thread?.messages||[])].reverse().find(m=>m.senderId!==self());
      if(!inbound||inbound.id===readThrough)return;
      const id=target.id,epoch=threadEpoch;readWaitUntil=Date.now()+1500;
      if(await send('message.read',{targetId:id,throughId:inbound.id},{quiet:true})){
        if(epoch===threadEpoch)readThrough=inbound.id;
        void refreshInbox();
      }
    }
    function rememberPrivateView(){
      if(!privateOn||!target||privateOwner!==self())return;
      const box=threadNode.querySelector('.social-chat-log'),top=box?.scrollTop||0,atEnd=!box||box.scrollHeight-box.clientHeight-top<35;
      const anchor=[...(box?.querySelectorAll('[data-private-message]')||[])].find(node=>node.offsetTop+node.offsetHeight>=top);
      const messages=thread?.messages||[],index=Math.max(0,messages.findIndex(m=>String(m.id)===anchor?.dataset.privateMessage));
      const start=atEnd?Math.max(0,messages.length-300):Math.max(0,Math.min(index-40,messages.length-300));
      privateViews.delete(target.id);
      privateViews.set(target.id,{thread:thread?{...thread,messages:messages.slice(start,start+300)}:null,oldest:oldestAvailable||start>0,read:readThrough,text:input.value,start:input.selectionStart,end:input.selectionEnd,reply:quoteMessage,mention:mentionTag,top,atEnd,trimmed:start>0,anchor:anchor?.dataset.privateMessage,anchorOffset:anchor?anchor.offsetTop-top:0});
      while(privateViews.size>8)privateViews.delete(privateViews.keys().next().value);
    }
    function resetPrivateSession(){
      privateOwner=null;localChannel();privateViews.clear();target=null;thread=null;readThrough=null;oldestAvailable=false;
      threadNode.replaceChildren();inbox=[];inboxUnread=0;inboxUpdatedAt=0;
      dismissedTabs.clear();updateChatTabs();
      for(const tab of bar.querySelectorAll('[data-private-tab]'))tab.remove();
      privateOwner=self();
    }
    function privateOpen(p,focus){
      if(!p)return;
      o.openChat();
      if(privateOwner!==self())resetPrivateSession();
      let restored=null;
      if(!privateOn||target?.id!==p.id){
        if(!privateSwitchSaved)rememberPrivateView();
        restored=privateViews.get(p.id);privateViews.delete(p.id);
        target=p;thread=restored?.thread||null;readThrough=restored?.read||null;threadEpoch++;oldestAvailable=!!restored?.oldest;wantedFocus=null;
        input.value=restored?.text||'';mentionTag=restored?.mention||'';setPrivateReply(restored?.reply||null);privateSuggestion.hidden=true;
        if(restored?.start!=null)input.setSelectionRange(restored.start,restored.end);
        threadNode.replaceChildren();
      }
      chat.dispatchEvent(new Event('mare-private-chat-open'));
      dismissedTabs.delete(p.id);privateOn=true;log.hidden=true;threadNode.hidden=false;input.maxLength=500;
      for(const b of bar.querySelectorAll('[data-chat-channel]'))b.setAttribute('aria-pressed','false');
      chatPaint({restored});
      bar.querySelector('[data-private-tab][aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'});
      void refreshThread({initial:!!focus||!thread,focus});if(!focus)input.focus({preventScroll:true});
    }
    function localChannel(){
      if(!privateOn)return;
      if(!privateSwitchSaved)rememberPrivateView();
      privateOn=false;setPrivateReply(null);mentionTag='';wantedFocus=null;privateSuggestion.hidden=true;threadEpoch++;threadNode.hidden=true;log.hidden=false;input.value='';input.disabled=false;input.placeholder=localInput.placeholder;input.maxLength=localInput.maxLength;chat.querySelector('#chatForm button').disabled=false;updateChatTabs();
      input.setAttribute('aria-label',localInput.label||localInput.placeholder);
      composer.querySelector('button').setAttribute('aria-label',localInput.sendLabel||'Enviar mensagem');
    }
    // Port chat uses this same composer and clears it in its own bubbling
    // handler. Snapshot the private draft before any channel listener runs.
    bar.addEventListener('click',e=>{if(!e.target.closest('[data-private-tab],[data-chat-channel]'))return;rememberPrivateView();privateSwitchSaved=true;queueMicrotask(()=>{privateSwitchSaved=false;});},true);
    bar.addEventListener('click',e=>{
      const b=e.target.closest('[data-private-tab]');if(b){const p=people.get(b.dataset.privateTab);if(p)privateOpen(p);}
      else if(e.target.closest('[data-chat-channel]'))localChannel();
    });
    chat.addEventListener('mare-private-chat-jump',e=>privateOpen(people.get(e.detail.targetId),e.detail.id));
    threadNode.addEventListener('scroll',()=>{void maybeRead();},true);
    function submitChat(){
      if(!privateOn)return false;
      if(privateOwner!==self()){resetPrivateSession();return true;}
      const body=input.value.trim(),id=target?.id;
      if(body&&id){
        const owner=privateOwner,replyTo=quoteMessage?.id,offset=mentionTag?body.indexOf(mentionTag):-1;
        const mentionTarget=offset>=0&&!/[\p{L}\p{N}_-]/u.test(body[offset+mentionTag.length]||'');
        void send('message.send',{targetId:id,body,...(replyTo?{replyTo}:{}),...(mentionTarget?{mentionTarget}:{})},{quiet:true}).then(ok=>{
          if(!ok||owner!==privateOwner||owner!==self())return;
          const saved=privateViews.get(id);
          if(saved){if(saved.text.trim()===body){saved.text='';saved.mention='';saved.start=saved.end=0;}if(saved.reply?.id===replyTo)saved.reply=null;}
          if(privateOn&&id===target?.id){
            if(input.value.trim()===body){input.value='';mentionTag='';}
            if(quoteMessage?.id===replyTo)setPrivateReply(null);
            void refreshThread();
          }
        });
      }
      return true;
    }
    async function action(e){
      const b=e.target.closest('[data-social-action]');if(!b||b.disabled)return;
      const key=b.dataset.socialAction,id=b.dataset.socialId,p=profile?.id===id?profile:people.get(id);
      if(key==='private'){privateOpen(p);return;}
      if(key==='private-close'){dismissedTabs.add(id);bar.querySelector('[data-chat-channel="all"]').click();target=null;thread=null;updateChatTabs();return;}
      if(key==='private-more'){void refreshThread({older:true});return;}
      if(key==='private-reply'){const message=thread?.messages.find(m=>String(m.id)===id);if(message){setPrivateReply(message);input.focus();}return;}
      if(key==='profile'){openPublicProfile(p);return;}
      if(key==='profile-close'){closePublicProfile();return;}
      if(key==='profile-retry'){openPublicProfile(profile);return;}
      if(key==='profile-tab'&&profile&&['gear','titles'].includes(id)){profileTab=id;paint();o.body.querySelector('[data-social-action="profile-tab"][data-social-id="'+id+'"]')?.focus({preventScroll:true});return;}
      if(key==='profile-titles-page'&&profile){const page=Number(id),count=profile.publicProfile?.titles?.options?.length||0;if(Number.isSafeInteger(page)&&page>=0&&page<Math.ceil(count/6)){profileTitlePage=page;paint();o.body.querySelector('.social-profile-tabs [data-social-id="titles"]')?.focus({preventScroll:true});}return;}
      if(key==='profile-gear-page'&&profile){const page=Number(id),info=profile.publicProfile,count=info?.equipmentHidden?0:(o.profileEquipment?.(profile.equipment,info?.items,profile.classId)||[]).length;if(Number.isSafeInteger(page)&&page>=0&&page<Math.ceil(count/4)){profileGearPage=page;paint();o.body.querySelector('.social-profile-tabs [data-social-id="gear"]')?.focus({preventScroll:true});}return;}
      if(key==='trade-person'){o.openPanel('trade');open('trade',p);return;}
      if(key==='refresh'){void refreshPanel();return;}
      if(key==='mail-tab'){mailTab=id;mailPages=[];mailExpanded='';model=null;viewEpoch++;paint();void refreshPanel();return;}
      if(key==='mail-toggle'){
        const letter=model?.letters?.find(l=>l.id===id);if(!letter)return;
        mailExpanded=mailExpanded===id?'':id;paint();
        if(mailExpanded&&!letter.readAt&&!letter.claimedAt&&canWrite())void send('mail.read',{mailId:id});
        return;
      }
      if(key==='mail-more'){
        const epoch=viewEpoch;
        try{const more=await o.read({view:'mail',tab:mailTab,before:id});if(epoch!==viewEpoch||!model||model.nextCursor!==id)return;mailPages.push(more);model.letters.push(...more.letters);model.nextCursor=more.nextCursor;paint();}catch(error){statusText=errorMessage(error);paint();}
        return;
      }
      if(key==='trade-more'){
        const cursor=model?.nextHistory,epoch=viewEpoch;if(cursor?.id!==id)return;
        try{const page=await o.read({view:'trade',beforeAt:cursor.at,beforeId:cursor.id});if(epoch!==viewEpoch||!model||model.nextHistory?.id!==id)return;tradeHistory.push(page);model.history.push(...page.history);model.nextHistory=page.nextHistory;paint();}catch(error){statusText=errorMessage(error);paint();}
        return;
      }
      if(key==='offer-close'){slotEdit=null;paint();return;}
      const t=model?.trade;
      if(t&&!t.ownLocked&&t.status==='active'&&!mutating){
        if(key==='offer-select'){
          if(selectingOffers)clearSelection();else{selectingOffers=true;slotEdit=null;}
          paint();return;
        }
        if(key==='offer-add'&&(selectingOffers||e.ctrlKey||e.metaKey)){
          selectingOffers=true;slotEdit=null;
          if(tradeSelection.has(id))tradeSelection.delete(id);else tradeSelection.add(id);
          paint();return;
        }
        if(key==='offer-review'){
          const item=model.eligibleItems.find(row=>row.id===tradeSelection.values().next().value);
          if(!item)return;
          const offered=t.ownItems.find(row=>row.item.id===item.id);
          slotEdit={item,max:item.qty??item.quantity??1,value:offered?.quantity??1,version:t.offerVersion};
          paint();document.getElementById('socialTradeQuantity')?.focus();return;
        }
      }
      if(['offer-add','offer-edit'].includes(key)&&t&&!t.ownLocked){
        const item=tileItems.get((key==='offer-add'?'eligible':'own')+':'+id);if(!item)return;
        slotEdit={item:item.item,max:item.item.qty??item.item.quantity??1,value:key==='offer-edit'?item.qty:1,version:t.offerVersion};
        paint();document.getElementById('socialTradeQuantity')?.focus();return;
      }
      const commands={
        add:['friend.request',{targetId:id}],remove:['friend.remove',{targetId:id}],block:['contact.block',{targetId:id,blocked:!p?.blockedByYou}],
        'friend-accept':['friend.respond',{requestId:id,accept:true}], 'friend-decline':['friend.respond',{requestId:id,accept:false}], 'friend-cancel':['friend.cancel',{requestId:id}],
        party:['party.invite',{targetId:id}],crew:['crew.invite',{targetId:id}],
        'mail-read':['mail.read',{mailId:id}],'mail-claim':['mail.claim',{mailId:id}],'mail-claim-all':['mail.claim-all',{}],'mail-archive':['mail.archive',{mailId:id}],'mail-archive-claimed':['mail.archive-claimed',{}],
        'trade-accept':['trade.respond',{tradeId:id,accept:true}],'trade-decline':['trade.respond',{tradeId:id,accept:false}],'trade-cancel':['trade.cancel',{tradeId:id}],
        'trade-lock':['trade.lock',{tradeId:id,expectedOfferVersion:t?.offerVersion,locked:!t?.ownLocked}],
        'trade-confirm':['trade.confirm',{tradeId:id,expectedOfferVersion:t?.offerVersion}],
      }[key];
      if(commands&&await send(...commands)&&key==='block'&&profile?.id===id)closePublicProfile();
    }
    function submit(e){
      const form=e.target.closest('[data-social-form]');if(!form)return;
      e.preventDefault();const data=new FormData(form),name=String(data.get('name')||'').trim();
      if(form.dataset.socialForm==='friends'){search=String(data.get('q')||'').trim();viewEpoch++;void refreshPanel();return;}
      if(form.dataset.socialForm==='trade'&&name){tradeName=name;void send('trade.invite',tradeTarget?.name===name?{targetId:tradeTarget.id}:{name});return;}
      if(form.dataset.socialForm==='quantity'&&slotEdit&&model?.trade){const quantity=Number(data.get('quantity')),edit=slotEdit;if(Number.isSafeInteger(quantity)&&quantity>=0&&quantity<=edit.max){
        if(!canWrite()||edit.version!==model.trade.offerVersion||model.trade.ownLocked)return;
        const tradeId=model.trade.id,epoch=viewEpoch;
        slotEdit=null;void send('trade.offer',{tradeId,expectedOfferVersion:edit.version,itemId:edit.item.id,quantity}).then(ok=>{
          if(!ok||epoch!==viewEpoch||tradeId!==model?.trade?.id||!tradeSelection.delete(edit.item.id))return;
          if(!tradeSelection.size)selectingOffers=false;
          paint();
        });
      }}
    }
    function filter(e){
      const key=e.target.dataset.socialFilter;if(!key)return;
      if(key==='friends')friendsFilter=e.target.value;
      if(key==='inventory')inventorySearch=e.target.value;
      if(key==='socialCategory')inventoryCategory=e.target.value;
      if(key==='socialRarity')inventoryRarity=e.target.value;
      if(key==='socialSort')inventorySort=e.target.value;
      paint();
    }
    o.body.addEventListener('click',action);threadNode.addEventListener('click',action);
    o.body.addEventListener('submit',submit);
    o.body.addEventListener('input',e=>{if(e.target.matches('input[data-social-filter]'))filter(e);});
    o.body.addEventListener('change',e=>{if(e.target.matches('select[data-social-filter]'))filter(e);});
    o.body.addEventListener('dragstart',e=>{const item=e.target.closest('[data-social-action="offer-add"]');if(item)e.dataTransfer?.setData('application/x-kaizoku-trade',item.dataset.socialId);});
    o.body.addEventListener('dragover',e=>{if(e.target.closest('[data-social-drop]')&&e.dataTransfer?.types.includes('application/x-kaizoku-trade'))e.preventDefault();});
    o.body.addEventListener('drop',e=>{if(!e.target.closest('[data-social-drop]'))return;const id=e.dataTransfer?.getData('application/x-kaizoku-trade');if(!id)return;e.preventDefault();[...o.body.querySelectorAll('[data-social-action="offer-add"]')].find(b=>b.dataset.socialId===id)?.click();});
    let timer=null;
    function start(){
      if(timer||!online())return;
      void pollBadge();let ticks=0;
      document.addEventListener('visibilitychange',()=>{
        if(document.hidden)return;
        void pollBadge();
        if(view)void refreshPanel();
      });
      timer=setInterval(()=>{
        if(privateOwner!==self())resetPrivateSession();
        if(!online()){inviteTray.hidden=true;inviteStamp='';return;}
        if(document.hidden)return;
        paintInvites();
        if(++ticks%3===0)void pollBadge();
        if(view&&(view==='trade'||ticks%3===0))void refreshPanel();
        if(chat.classList.contains('hud-open')&&privateOn&&ticks%2===0)void refreshThread();
      },1800);
    }
    function openContact(person,action){
      if(!person||!online())return false;
      people.set(person.id,person);
      if(action==='profile')return openPublicProfile(person);
      if(action==='private'&&person.actions?.message===null){privateOpen(person);return true;}
      if(action==='party'&&person.actions?.party===null)return send('party.invite',{targetId:person.id});
      return false;
    }
    return {open,close,start,submitChat,openContact,refreshBadge:pollBadge,chatOpened(){if(online()){void refreshInbox();if(privateOn)void refreshThread();}},
      findItem:key=>tileItems.get(key),refreshPortraits(){refreshPortraits(o.body);refreshPortraits(threadNode);}};
  }
  root.MareSocialUI={menu,create,errorMessage,tabs,portrait,createPortraits,playerMenuAttributes};
  function portraitMenu(event){
    if(event.type==='keydown'&&!(event.key==='ContextMenu'||event.key==='F10'&&event.shiftKey||event.key==='Enter'||event.key===' '))return;
    const anchor=event.target.closest?.('[data-player-menu-id]'),id=anchor?.dataset.playerMenuId;
    if(!id||id===root.MareGameSession?.data?.character?.id)return;
    event.preventDefault();event.stopPropagation();
    root.document.dispatchEvent(new CustomEvent('mare-player-menu',{detail:{id,name:anchor.dataset.playerMenuName,anchor}}));
  }
  root.document?.addEventListener('contextmenu',portraitMenu);
  root.document?.addEventListener('keydown',portraitMenu);
})(globalThis);

