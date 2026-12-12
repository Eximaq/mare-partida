/* Daily rewards use the same authenticated session and glass HUD as Indicar. */
(function(root){
 'use strict';
 const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
 const weekday=['Segunda','Terça','Quarta','Quinta','Sexta','Sábado','Domingo'];
 const details={
  'laugh-tale-star':{catalogId:255,name:'Estrela de Laugh Tale',detail:'100% de sucesso no aprimoramento.',icon:'laugh-tale-star',rarity:'legendary'},
  'kairoseki-anchor':{catalogId:256,name:'Âncora de Kairoseki',detail:'Protege o aprimoramento em caso de falha.',icon:'kairoseki-anchor',rarity:'epic'},
  'berry-box-small':{catalogId:257,name:'Caixa de Berry',detail:'1.000 a 25.000 Berry',icon:'berry-box-small',rarity:'uncommon'},
  'berry-box-large':{catalogId:258,name:'Caixa de Berry',detail:'2.000 a 35.000 Berry',icon:'berry-box-large',rarity:'rare'},
  'daily-equipment-box':{catalogId:259,name:'Caixa de Equipamento',detail:'Comum, Incomum ou Raro',rarity:'rare'},
  'daily-epic-equipment-box':{catalogId:260,name:'Caixa de Equipamento Épico',detail:'Um equipamento aleatório Épico',rarity:'epic'},
 };
 const time=seconds=>{
  const n=Math.max(0,Math.floor(Number(seconds)||0));
  return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(v=>String(v).padStart(2,'0')).join(':');
 };
 const date=new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'2-digit',timeZone:'America/Sao_Paulo'});
 function mount(dock,releaseKeys,client){
  if(!dock||!client||!root.MareDailyLogin)return null;
  const rules=root.MareDailyLogin,trigger=document.createElement('button');
  trigger.id='dailyLoginToggle';trigger.type='button';
  trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-controls','dailyLoginDialog');
  trigger.innerHTML='<img src="assets/ui/hud-icons/daily-login.webp" width="22" height="22" alt="" draggable="false"><span class="referral-label">Login Diário</span><span class="hud-notification-badge referral-badge" aria-hidden="true" hidden></span>';
  const referral=dock.querySelector('#referralToggle');if(referral)referral.after(trigger);else dock.append(trigger);
  const dialog=document.createElement('dialog');dialog.id='dailyLoginDialog';dialog.setAttribute('aria-labelledby','dailyLoginTitle');
  const extra=reward=>reward.bound?'Vinculado ao personagem':details[reward.itemId].icon?'Valor aleatório ao abrir':'No seu nível ao abrir';
  const helpRewards=[...new Map(rules.rewards.map(reward=>[reward.itemId,reward])).values()].map(reward=>{
   const d=details[reward.itemId];return '<dt>'+escape(d.name)+'</dt><dd>'+escape(d.detail)+(d.detail.endsWith('.')?'':'.')+' '+escape(extra(reward))+'.</dd>';
  }).join('');
  dialog.innerHTML='<header class="daily-login-heading"><div><h2 id="dailyLoginTitle">LOGIN DIÁRIO<button type="button" class="hud-help-trigger" data-hud-help="daily-login-help" aria-label="Ajuda: Regras e recompensas" aria-haspopup="dialog" aria-controls="hudContextHelp" aria-expanded="false"><span aria-hidden="true"><img src="assets/ui/hud-icons/help.webp" width="14" height="14" alt="" draggable="false"></span></button></h2></div><button type="button" class="referral-close" data-login-close aria-label="Fechar Login Diário">×</button></header>'+
   '<div class="daily-login-scroll"><div class="daily-login-week"><span data-login-week>Recompensas semanais</span><span>Próximo dia em <b data-login-reset>—</b></span><span class="daily-login-expiry">Recompensas não resgatadas expiram à meia-noite de Brasília.</span></div>'+
   '<section class="daily-login-playtime" aria-label="Tempo de jogo de hoje"><div><strong id="dailyLoginRequirement">Jogue 3 horas hoje</strong><span data-login-played>00:00:00 / 03:00:00</span></div><progress max="10800" value="0" aria-label="Tempo de jogo confirmado hoje"></progress></section>'+
   '<ol class="daily-login-rewards" aria-label="Recompensas de segunda a domingo">'+rules.rewards.map(reward=>{
    const d=details[reward.itemId],equipment=!d.icon,icon=root.MareItemArt?.path({id:d.catalogId})||(d.icon?'assets/ui/items-hd/'+d.icon+'.png':'assets/ui/boss-dungeons/reward-chest.webp');
    const visibleDetail=reward.itemId.startsWith('berry-box-')||reward.itemId==='daily-equipment-box';
    return '<li class="daily-login-card'+(reward.day===7?' daily-login-finale':'')+'" data-login-day="'+reward.day+'" data-state="locked"><header><strong>Dia '+reward.day+'</strong><span>'+weekday[reward.day-1]+'</span></header><div class="daily-login-item rarity-'+d.rarity+'"><img src="'+icon+'" width="96" height="96" alt="" draggable="false"><span class="daily-login-quantity">×1</span><span class="daily-login-check" aria-hidden="true">✓</span></div><h3>'+escape(d.name)+'</h3>'+(visibleDetail?'<p>'+escape(d.detail)+'</p>':'')+(reward.bound||equipment?'<small'+(reward.bound?' class="daily-login-binding"':'')+'>'+escape(extra(reward))+'</small>':'')+'<span class="daily-login-state" data-login-card-state>Aguardando o dia</span></li>';
   }).join('')+'</ol></div>'+
   '<footer class="daily-login-footer"><p id="dailyLoginStatus" data-login-status role="status" aria-live="polite"></p><button type="button" class="dialog-button" data-login-claim aria-describedby="dailyLoginRequirement dailyLoginStatus" disabled>Resgatar recompensa</button></footer>'+
   '<template id="daily-login-help" data-hud-help-title="Regras e recompensas"><p>Semana de segunda a domingo. Cada recompensa exige 3 horas de jogo no próprio dia. O dia muda à meia-noite de Brasília; recompensas não resgatadas expiram.</p><p>O tempo é acumulado ao longo do dia, inclusive durante a caçada automática conectada.</p><dl>'+helpRewards+'</dl></template>';
  document.body.append(dialog);
  const badge=trigger.querySelector('.hud-notification-badge'),claim=dialog.querySelector('[data-login-claim]'),status=dialog.querySelector('[data-login-status]');
  const progress=dialog.querySelector('progress'),cards=[...dialog.querySelectorAll('[data-login-day]')];
  let disposed=false,claiming=false,owner=null,snapshot=null,received=0,message='',refreshing=false,lastReset=null;
  const now=()=>snapshot?snapshot.serverNow+Math.max(0,performance.now()-received):0;
  function render(){
   if(disposed)return;
   const currentOwner=client.data?.character?.id??null,next=client.data?.online?.dailyLogin??null;
   if(currentOwner!==owner){owner=currentOwner;message='';snapshot=null;lastReset=null;}
   if(next!==snapshot){snapshot=next;received=performance.now();}
   const valid=snapshot?.rulesetId===rules.rulesetId,expired=valid&&now()>=snapshot.nextResetAt;
   const today=valid?snapshot.day:0,claimed=valid?snapshot.claimedDays:[],done=claimed.includes(today);
   const available=valid&&!expired&&snapshot.canClaim===true&&!done;
   const blocked=claiming||!client.available||!client.controlled||client.busy||!!client.pending;
   badge.hidden=!available;
   trigger.setAttribute('aria-label',available?'Login Diário — recompensa disponível':'Login Diário');
   progress.value=valid?snapshot.playedSeconds:0;
   dialog.querySelector('[data-login-played]').textContent=time(valid?snapshot.playedSeconds:0)+' / 03:00:00';
   dialog.querySelector('[data-login-week]').textContent=valid?'Semana de '+date.format(new Date(snapshot.weekStart+'T03:00:00Z'))+' a '+date.format(snapshot.weekEndsAt-1):'Recompensas semanais';
   dialog.querySelector('[data-login-reset]').textContent=valid?time((snapshot.nextResetAt-now())/1000):'—';
   for(const card of cards){
    const day=Number(card.dataset.loginDay),state=claimed.includes(day)?'claimed':day===today&&!expired?available?'available':'today':day<today?'missed':'locked';
    card.dataset.state=state;card.toggleAttribute('aria-current',day===today);
    if(day===today)card.setAttribute('aria-current','date');
    card.querySelector('[data-login-card-state]').textContent={claimed:'✓ Resgatado',available:'Disponível',today:'Hoje',missed:'Dia encerrado',locked:'Aguardando o dia'}[state];
   }
   claim.disabled=!available||blocked;
   claim.textContent=claiming?'Resgatando…':done?'Resgatado hoje':available?'Resgatar recompensa do dia '+today:'Resgatar recompensa';
   status.textContent=message||(!client.available?'Conecte-se para acompanhar seu tempo de jogo.':!valid?'Login Diário indisponível neste momento.':expired?'Atualizando as recompensas do novo dia…':!client.controlled?'Assuma o controle do personagem para resgatar.':available?'A recompensa será entregue na sua mochila.':done?'Volte amanhã para a próxima recompensa.':'Faltam '+time(rules.requiredSeconds-snapshot.playedSeconds)+' de jogo hoje.');
   if(expired&&lastReset!==snapshot.dayKey){lastReset=snapshot.dayKey;void refresh();}
  }
  async function refresh(){
   if(disposed||refreshing||!client.available||typeof client.read!=='function')return;
   refreshing=true;
   try{await client.read(true);}catch{if(dialog.open)message='Não foi possível atualizar. Confira sua conexão e tente novamente.';}
   finally{refreshing=false;render();}
  }
  async function collect(){
   render();if(claim.disabled||claiming||!owner)return;
   const character=owner,day=snapshot.day,dayKey=snapshot.dayKey;
   claiming=true;message='';render();
   try{
    await client.command('dailyLogin.claim',{});
    if(disposed||client.data?.character?.id!==character)return;
    const confirmed=client.data?.online?.dailyLogin;
    message=confirmed?.dayKey===dayKey&&confirmed.claimedDays.includes(day)?'Recompensa resgatada e entregue na mochila.':'Pedido confirmado. Atualizando sua recompensa…';
    if(!confirmed?.claimedDays.includes(day))await refresh();
   }catch(error){
    if(!disposed&&client.data?.character?.id===character)message={inventory_full:'Libere um espaço na mochila para resgatar.',daily_login_time_required:'Complete 3 horas de jogo hoje para resgatar.',daily_login_already_claimed:'A recompensa de hoje já foi resgatada.',control_required:'Assuma o controle do personagem para resgatar.'}[error.code]||'Não foi possível confirmar o resgate. Atualize e tente novamente.';
   }finally{claiming=false;render();}
  }
  function open(){if(disposed)return;releaseKeys?.();message='';render();if(!dialog.open)dialog.showModal();dialog.querySelector('[data-login-close]').focus({preventScroll:true});void refresh();}
  trigger.addEventListener('click',open);
  trigger.addEventListener('keydown',event=>{if(event.key==='Enter'||event.code==='Space')event.stopPropagation();});
  claim.addEventListener('click',()=>void collect());
  dialog.querySelector('[data-login-close]').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('keydown',event=>event.stopPropagation());
  dialog.addEventListener('close',()=>{root.MareHudHelp?.close(dialog);message='';trigger.focus({preventScroll:true});});
  const unsubscribe=client.subscribe(render),timer=setInterval(()=>{if(dialog.open&&!document.hidden)render();},1000);
  render();
  return {open,dispose(){disposed=true;unsubscribe?.();clearInterval(timer);root.MareHudHelp?.close(dialog);dialog.remove();trigger.remove();}};
 }
 const api={mount};root.MareDailyLoginUI=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
