/* Invitations and controls for the authoritative, manual Coliseum duel. */
(function(root){
 'use strict';
 const MAP='dressrosa-colosseum';
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const errors={
  duel_unavailable:'O servidor ainda não disponibiliza duelos.',duel_self_invite:'Escolha outro jogador para duelar.',
  duel_target_unavailable:'O jogador precisa estar online, vivo e disponível para duelar.',duel_player_unavailable:'Os dois jogadores precisam estar online, vivos e disponíveis.',
  duel_busy:'Um dos jogadores já está em outra atividade. Aguarde e tente novamente.',duel_invite_pending:'Já existe um convite de duelo pendente.',
  duel_invite_missing:'Este convite não está mais disponível.',duel_invite_expired:'O convite expirou. Envie um novo convite.',
  duel_invite_not_found:'Este convite não está mais disponível.',duel_contact_blocked:'Não é possível convidar um contato bloqueado.',
  duel_not_active:'O duelo já terminou ou ainda não começou.',duel_not_fighting:'Aguarde a contagem regressiva para lutar.',
  duel_countdown:'Aguarde a contagem regressiva para lutar.',duel_manual_only:'O duelo é manual. Clique no adversário ou use o botão Atacar.',
  duel_potions_disabled:'Este duelo foi combinado sem poções.',duel_akuma_disabled:'As habilidades de Akuma no Mi estão bloqueadas neste duelo.',
  duel_action_locked:'Conclua ou abandone o duelo antes de realizar esta ação.',duel_combat_locked:'Conclua ou abandone o duelo antes de realizar esta ação.',
  duel_rate_limited:'Aguarde um pouco antes de enviar outro convite.',duel_target_invalid:'Selecione o adversário deste duelo.',
  battle_out_of_range:'Aproxime-se do adversário para atacar.',battle_no_target:'Selecione seu adversário.',
  control_required:'Retome o controle do personagem.',pending_command:'Aguarde a confirmação da ação anterior.',
  contact_blocked:'Contato bloqueado.',state_version_conflict:'O estado mudou. Atualize e tente novamente.'
 };
 Object.assign(errors,{duel_self:errors.duel_self_invite,duel_same_account:'Use personagens de contas diferentes para duelar.',duel_player_missing:errors.duel_target_unavailable,duel_player_offline:errors.duel_target_unavailable,duel_player_busy:errors.duel_busy,duel_invite_rate_limited:errors.duel_rate_limited,duel_invite_closed:errors.duel_invite_missing,duel_leave_required:errors.duel_action_locked,duel_auto_forbidden:errors.duel_manual_only,duel_akuma_forbidden:errors.duel_akuma_disabled,duel_potions_forbidden:errors.duel_potions_disabled,battle_attack_unavailable:'Aproxime-se do adversário e aguarde a recarga do ataque.',battle_controlled:'Aguarde o efeito de controle terminar.'});
 function controls(online){
  const id=online?.battle?.duelInstanceId,arena=online?.duel?.arena,active=!!(id||arena?.id);
  const matched=!!(id&&arena?.id===id&&arena.mapId===MAP);
  return {active,canAttack:matched&&arena.phase==='active',allowPotions:matched&&arena.rules?.allowPotions===true,
   allowAkuma:matched&&arena.rules?.allowAkuma===true,automatic:false};
 }
 function presentation(online,selfId){
  const arena=online?.duel?.arena,id=online?.battle?.duelInstanceId;
  if(!id||arena?.id!==id||arena.selfId!==selfId||arena.mapId!==MAP||online?.world?.mapId!==MAP)return null;
  const peer=(online.duel.peers||[]).find(p=>p.id===arena.opponentId&&p.id!==selfId&&p.connected&&p.instanceId===id&&p.world?.mapId===MAP);
  const targets=peer&&peer.hp>0?[{id:peer.id,name:peer.name,level:peer.level,classId:peer.classId,factionId:peer.factionId,
   source:'duel',type:'player',alive:true,hp:peer.hp,maxHP:peer.maxHp,x:peer.world.position.x,y:peer.world.position.y,visualHeight:96,visualWidth:48}]:[];
  return {arena,peers:peer?[peer]:[],targets};
 }
 function createController(options={}){
  const get=options.session||(()=>root.MareGameSession);let sending=false,generation=0;
  return {get sending(){return sending;},reset(){generation++;sending=false;},async send(payload){
   const session=get(),identity=session?.data?.character?.id;
   if(sending||!session?.available||!session.controlled||session.busy||session.pending||!identity)return null;
   if(!session.data.online?.duel?.available)throw Object.assign(new Error(errors.duel_unavailable),{code:'duel_unavailable'});
   const turn=++generation;sending=true;
   try{const receipt=await session.command('duel.execute',structuredClone(payload));
    return turn===generation&&get()?.data?.character?.id===identity?receipt:null;
   }finally{if(turn===generation)sending=false;}
  }};
 }
 function createResultTracker(){
  let character=null,observed=null;const seen=new Set();
  return {update(data,id){
   if(character!==id){character=id;observed=null;seen.clear();}
   if(!id||!data?.available)return null;
   if(data.arena?.id&&!seen.has(data.arena.id))observed=data.arena.id;
   const result=data.result;
   if(!result||result.matchId!==observed||seen.has(result.matchId)||!['win','loss','draw','cancelled'].includes(result.result))return null;
   seen.add(result.matchId);if(seen.size>64)seen.delete(seen.values().next().value);observed=null;
   const reasons={knockout:'Duelo decidido por nocaute.',defeat:'Duelo decidido por nocaute.',surrender:'Duelo encerrado por desistência.',leave:'Duelo encerrado por desistência.',disconnect:'Duelo encerrado por desconexão.',timeout:'Tempo do duelo encerrado.',cancelled:'Duelo cancelado.',unavailable:'Duelo cancelado: um dos jogadores ficou indisponível.',interrupted:'Duelo cancelado após uma interrupção da arena.'};
   return {key:'duel:'+id+':'+result.matchId,outcome:result.result,mode:'Duelo do Coliseu',detail:reasons[result.reason]||'Duelo encerrado.'};
  }};
 }
 const ruleSummary=rules=>'<span>'+(rules?.allowPotions?'Com poções':'Sem poções')+'</span><span>'+(rules?.allowAkuma?'Com Akuma no Mi':'Sem Akuma no Mi')+'</span>';
 function portrait(player){return '<span class="duel-face"'+(root.MareSocialUI?.playerMenuAttributes?.(player)||'')+'><canvas width="64" height="68" data-duel-portrait="'+esc(player?.id)+'" aria-label="Retrato de '+esc(player?.name)+'"></canvas></span>';}
 function inviteMarkup(target,rules){return '<header><h2 id="duelTitle">Convidar para duelo</h2><button type="button" data-duel-close aria-label="Fechar convite">×</button></header>'+
  '<div class="duel-opponent">'+portrait(target)+'<div><small>Seu adversário</small><strong>'+esc(target?.name)+'</strong><span>Coliseu de Dressrosa · 1 contra 1</span></div></div>'+
  '<form id="duelTerms"><fieldset><legend>Termos do duelo</legend>'+[['allowPotions','Poções','Com poções','Sem poções'],['allowAkuma','Akuma no Mi','Com Akuma','Sem Akuma']].map(([key,label,yes,no])=>
   '<div class="duel-rule"><span>'+label+'</span><div>'+[true,false].map(allow=>'<label><input type="radio" name="'+key+'" value="'+allow+'"'+(rules[key]===allow?' checked':'')+'><span>'+(allow?yes:no)+'</span></label>').join('')+'</div></div>').join('')+'</fieldset>'+
  '<p class="duel-note">Combate manual. Os dois entram na arena após o convite ser aceito.</p><p class="duel-feedback" data-duel-message role="status" aria-live="polite"></p><footer><button type="button" data-duel-close>Cancelar</button><button type="submit" class="duel-primary">Enviar convite</button></footer></form>';}
 let hooks={};
 const API={controls,presentation,createController,createResultTracker,inviteMarkup,errors,configure(value){hooks={...hooks,...value};},active:()=>controls(root.MareGameSession?.data?.online).active};
 root.GameDuel=API;if(typeof module==='object')module.exports=API;
 if(!root.document)return;
 function boot(){
  const doc=root.document,dialog=doc.createElement('dialog'),notices=doc.createElement('aside'),hud=doc.createElement('aside');
  dialog.id='duelDialog';dialog.className='duel-dialog';dialog.setAttribute('aria-labelledby','duelTitle');
  notices.id='duelNotices';notices.className='duel-notices';notices.hidden=true;notices.setAttribute('aria-label','Convites de duelo');
  hud.id='duelHud';hud.className='duel-hud';hud.hidden=true;hud.setAttribute('aria-label','Duelo do Coliseu');doc.body.append(dialog,notices,hud);
  let session=null,unsubscribe=null,character=null,target=null,feedback='',feedbackUntil=0,noticeStamp='',hudStamp='',serverAt=0,readAt=0,lastServer='',returnFocus=null;
  const controller=createController({session:()=>session}),tracker=createResultTracker();
  const mobile=root.matchMedia('(max-width: 760px), (max-width: 950px) and (max-height: 520px)');
  // Reuse the action dock height; reserve room for the duel and the open channel.
  function measureHud(){
   const style=doc.documentElement.style;
   if(hud.hidden||!mobile.matches){style.removeProperty('--duel-hud-height');return;}
   const scale=root.MareUI?.hudScaleFor?.(hud)||1;
   style.setProperty('--duel-hud-height',Math.ceil(hud.getBoundingClientRect().height/scale)+'px');
  }
  const hudSize=new ResizeObserver(measureHud);hudSize.observe(hud);
  const data=()=>session?.data?.online?.duel;
  const now=()=>serverAt?serverAt+performance.now()-readAt:Date.now();
  const disabled=()=>controller.sending||!session?.controlled||!session?.available||session.busy||!!session.pending;
  const message=text=>{feedback=text;feedbackUntil=performance.now()+8000;};
  function connect(){if(session===root.MareGameSession)return;unsubscribe?.();session=root.MareGameSession||null;controller.reset();unsubscribe=session?.subscribe(refresh);refresh();}
  function paint(){
   const players=[target,...(data()?.incoming||[]).map(i=>i.challenger),...(data()?.outgoing||[]).map(i=>i.target),...(data()?.peers||[])].filter(Boolean);
   for(const host of [dialog,notices,hud])if(host===dialog?dialog.open:!host.hidden)for(const canvas of host.querySelectorAll('[data-duel-portrait]')){
    const player=players.find(p=>p.id===canvas.dataset.duelPortrait);if(player)hooks.drawPortrait?.(canvas,player);
   }
  }
  function countdowns(){for(const element of doc.querySelectorAll('[data-duel-until]')){
   const seconds=Math.max(0,Math.ceil((Date.parse(element.dataset.duelUntil)-now())/1000));
   element.textContent=Number.isFinite(seconds)?(element.dataset.duelClock==='start'?'Começa em '+seconds+'s':element.dataset.duelClock==='end'?Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'):seconds+'s para responder'):'Aguardando';
  }}
  function refresh(){
   const identity=session?.data?.character?.id,d=data(),online=session?.data?.online;
   if(identity!==character){character=identity;target=null;feedback='';controller.reset();dialog.close();noticeStamp='';hudStamp='';lastServer='';serverAt=0;}
   if(d?.serverNow!==lastServer&&Number.isFinite(Date.parse(d?.serverNow))){lastServer=d.serverNow;serverAt=Date.parse(lastServer);readAt=performance.now();}
   if(performance.now()>feedbackUntil&&!dialog.open)feedback='';
   const c=controls(online),arena=d?.arena,opponent=d?.peers?.find(p=>p.id===arena?.opponentId);
   const locked=disabled(),incoming=(d?.incoming||[]).filter(i=>Date.parse(i.expiresAt)>now()),outgoing=(d?.outgoing||[]).filter(i=>Date.parse(i.expiresAt)>now());
   const cards=incoming.map(i=>'<section class="duel-invitation" data-duel-invite="'+esc(i.id)+'"><h3>Convite para duelo</h3><div class="duel-opponent">'+portrait(i.challenger)+'<div><strong>'+esc(i.challenger?.name)+'</strong><span>desafiou você no Coliseu</span></div></div><div class="duel-terms">'+ruleSummary(i.rules)+'</div><p>Combate manual</p><span data-duel-until="'+esc(i.expiresAt)+'"></span><div class="duel-notice-actions"><button type="button" data-duel-decline="'+esc(i.id)+'"'+(locked?' disabled':'')+'>Recusar</button><button type="button" class="duel-primary" data-duel-accept="'+esc(i.id)+'"'+(locked?' disabled':'')+'>Aceitar duelo</button></div></section>');
   cards.push(...outgoing.map(i=>'<section class="duel-invitation"><h3>Aguardando '+esc(i.target?.name)+'</h3><div class="duel-terms">'+ruleSummary(i.rules)+'</div><span data-duel-until="'+esc(i.expiresAt)+'"></span><button type="button" data-duel-cancel="'+esc(i.id)+'"'+(locked?' disabled':'')+'>Cancelar convite</button></section>'));
   const noticeHtml=cards.join('')+(feedback&&!dialog.open&&!(c.active&&mobile.matches)?'<p class="duel-feedback" role="status">'+esc(feedback)+'</p>':'');notices.hidden=!noticeHtml;
   if(noticeStamp!==noticeHtml){const focused=doc.activeElement?.dataset,position=notices.scrollTop;notices.innerHTML=noticeHtml;noticeStamp=noticeHtml;notices.scrollTop=position;
    if(focused)for(const key of ['duelAccept','duelDecline','duelCancel'])if(focused[key])notices.querySelector('[data-'+key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())+'="'+CSS.escape(focused[key])+'"]')?.focus({preventScroll:true});}
   const hudHtml=c.active?'<div class="duel-hud-title"><strong>Duelo do Coliseu</strong><span>'+(arena?.phase==='preparing'?'Preparando arena':arena?.phase==='countdown'?'<b data-duel-clock="start" data-duel-until="'+esc(arena.startsAt)+'"></b>':'<b data-duel-clock="end" data-duel-until="'+esc(arena?.endsAt)+'"></b>')+'</span></div><div class="duel-terms">'+ruleSummary(arena?.rules)+'</div><p>'+(opponent?'Contra '+esc(opponent.name):'Aguardando o adversário')+'</p><div class="duel-hud-actions"><button type="button" class="duel-primary" data-duel-attack'+(!c.canAttack||locked?' disabled':'')+'>Atacar <kbd>Espaço</kbd></button><button type="button" data-duel-leave'+(locked?' disabled':'')+'>Desistir</button></div><small>Clique para mover · 1–3 Akuma · 4–5 Classe</small>'+(mobile.matches&&feedback&&!dialog.open?'<p class="duel-hud-feedback" role="status">'+esc(feedback)+'</p>':''):'';
   hud.hidden=!hudHtml;if(hudHtml!==hudStamp){hud.innerHTML=hudHtml;hudStamp=hudHtml;}
   doc.body.classList.toggle('duel-active',c.active);
   if(dialog.open&&dialog.dataset.mode==='invite'){const note=dialog.querySelector('[data-duel-message]');if(note)note.textContent=feedback;
    for(const input of dialog.querySelectorAll('input,button[type=submit]'))input.disabled=locked||c.active||!d?.available;}
   const outcome=tracker.update(d,identity);if(outcome){message(outcome.detail);if(outcome.outcome!=='cancelled')root.MarePvpResult?.show(outcome);}
   if(c.active&&dialog.open&&dialog.dataset.mode==='invite')dialog.close();countdowns();paint();measureHud();
  }
  async function send(payload){
   const old=session?.data?.character?.id;feedback='';
   try{const pending=controller.send(payload);refresh();const receipt=await pending;if(!receipt||session?.data?.character?.id!==old)return;
    if(payload.op==='invite'){dialog.close();message('Convite enviado. Aguarde a resposta.');}
    else if(payload.op==='respond')message(payload.accept?'Convite aceito. Preparando o duelo…':'Convite recusado.');
    else if(payload.op==='cancel')message('Convite cancelado.');
   }catch(error){message(errors[error.code]||'Não foi possível concluir. Atualize e tente novamente.');}
   finally{refresh();}
  }
  API.invite=person=>{
   connect();if(!person?.id||person.id===character||API.active())return false;
   target={...person};feedback='';returnFocus=doc.activeElement;dialog.dataset.mode='invite';
   dialog.innerHTML=inviteMarkup(target,{allowPotions:true,allowAkuma:true});hooks.releaseKeys?.();
   if(!dialog.open)dialog.showModal();refresh();if(!data()?.available){message(errors.duel_unavailable);refresh();}
   dialog.querySelector('input:checked')?.focus();return true;
  };
  API.attack=()=>{if(!disabled()&&controls(session?.data?.online).canAttack)hooks.attack?.();};
  API.syncControls=()=>{
   for(const button of doc.querySelectorAll('[data-duel-blocked]')){if(['usePotion','useManaPotion','zoanTransform'].includes(button.id))button.disabled=false;delete button.dataset.duelBlocked;button.removeAttribute('aria-disabled');}
   const c=controls(session?.data?.online);if(!c.active)return;
   const auto=doc.getElementById('autoToggle');if(auto){auto.disabled=true;auto.classList.add('hidden');}
   const gate=(ids,allowed,reason)=>{for(const id of ids){const button=doc.getElementById(id);if(button&&!allowed){button.disabled=true;button.setAttribute('aria-disabled','true');button.dataset.duelBlocked=reason;}}};
   gate(['skill1','skill2','skill3','zoanTransform'],c.allowAkuma&&c.canAttack,errors.duel_akuma_disabled);
   gate(['usePotion','useManaPotion'],c.allowPotions&&c.canAttack,errors.duel_potions_disabled);
   gate(['classSkill1','classSkill2','hakiKing'],c.canAttack,errors.duel_countdown);
  };
  dialog.addEventListener('submit',event=>{event.preventDefault();if(!target)return;const form=new FormData(event.target);void send({op:'invite',targetId:target.id,rules:{allowPotions:form.get('allowPotions')==='true',allowAkuma:form.get('allowAkuma')==='true'}});});
  dialog.addEventListener('click',event=>{if(event.target.closest('[data-duel-close]'))dialog.close();});
  dialog.addEventListener('keydown',event=>event.stopPropagation());
  dialog.addEventListener('close',()=>{if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});refresh();});
  notices.addEventListener('click',event=>{
   const button=event.target.closest('button');if(!button||button.disabled)return;hooks.releaseKeys?.();
   if(button.dataset.duelAccept)void send({op:'respond',inviteId:button.dataset.duelAccept,accept:true});
   if(button.dataset.duelDecline)void send({op:'respond',inviteId:button.dataset.duelDecline,accept:false});
   if(button.dataset.duelCancel)void send({op:'cancel',inviteId:button.dataset.duelCancel});
  });
  hud.addEventListener('click',event=>{
   if(event.target.closest('[data-duel-attack]'))API.attack();
   if(event.target.closest('[data-duel-leave]')){hooks.releaseKeys?.();dialog.dataset.mode='leave';returnFocus=event.target;
    dialog.innerHTML='<header><h2 id="duelTitle">Desistir do duelo?</h2><button type="button" data-duel-close aria-label="Fechar">×</button></header><p>Seu adversário vencerá este duelo.</p><footer><button type="button" data-duel-close>Continuar lutando</button><button type="button" class="duel-primary" data-duel-confirm-leave>Desistir</button></footer>';
    dialog.showModal();dialog.querySelector('footer [data-duel-close]')?.focus();
   }
  });
  dialog.addEventListener('click',event=>{if(event.target.closest('[data-duel-confirm-leave]')){dialog.close();void send({op:'leave'});}});
  doc.addEventListener('keydown',event=>{if(event.target.closest('#duelNotices,#duelHud'))event.stopPropagation();});
  const timer=root.setInterval(()=>{if(!doc.hidden&&(dialog.open||!notices.hidden||!hud.hidden))refresh();},1000);
  mobile.addEventListener('change',refresh);
  root.addEventListener('pagehide',event=>{if(!event.persisted){root.clearInterval(timer);unsubscribe?.();hudSize.disconnect();mobile.removeEventListener('change',refresh);}});
  root.addEventListener('pageshow',connect);connect();root.queueMicrotask(connect);
 }
 if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})(globalThis);
