/* God Valley: the server owns seats, combat, currency and purchases. */
(function(root){
 'use strict';
 const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const number=new Intl.NumberFormat('pt-BR');
 const average=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1});
 const clock=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const factions=Object.freeze([
  {id:'pirate',name:'PIRATA',short:'Piratas'},
  {id:'marine',name:'MARINHA',short:'Marinha'},
  {id:'revolutionary',name:'REVOLUCIONÁRIO',short:'Revolucionários'},
  {id:'government',name:'GOVERNO MUNDIAL',short:'Governo Mundial'}
 ]);
 const coin='assets/good-valley/faction-coin.png';
 const assets={observation:'assets/haki/mastery/fragment-observation.png',armament:'assets/haki/mastery/fragment-armament.png'};
 const safeInteger=value=>Number.isSafeInteger(value)&&value>=0?value:0;
 const time=value=>Number.isFinite(Date.parse(value))?clock.format(new Date(value)).replace(':00','h').replace(':','h'):'';
 const ready=state=>state.available===true&&state.controlled===true&&!state.busy&&!state.pending;
 function model(data,state={},now=Date.now()){
  const available=data?.available===true, event=data?.event??null;
  const factionId=data?.factionId??state.factionId;
  const roster=factions.map(f=>({...f,count:safeInteger(event?.counts?.[f.id]),average:event?.averages?.[f.id]??null,bonus:safeInteger(event?.bonus?.[f.id]),score:safeInteger(event?.scores?.[f.id]),own:f.id===factionId}));
  const own=roster.find(f=>f.own),registered=data?.registered===true,participated=data?.registration?.status==='left';
  const dailyParticipationLocked=data?.dailyParticipationLocked===true,serverAllowsRegistration=data?.canRegister===true;
  const registration=event?.status==='registration'&&Date.parse(event.registrationOpensAt)<=now&&Date.parse(event.startsAt)>now;
  const allowed=available&&ready(state),coins=safeInteger(data?.coins),limit=safeInteger(data?.policy?.maxPerFaction)||5;
  const capacity=safeInteger(data?.policy?.maxParticipants)||20,roomIndex=safeInteger(event?.roomIndex)||null,roomCount=safeInteger(event?.roomCount)||null;
  const roomLabel=roomIndex?'Sala '+number.format(roomIndex):'Sala de God Valley';
  const inLobby=state.mapId==='lobby'&&state.hp>0&&!state.inEncounter;
  let reason='';
  if(!state.available)reason='Conecte-se ao servidor para participar.';
  else if(!available)reason='A guerra está indisponível. Tente novamente em instantes.';
  else if(!state.controlled)reason='Retome o controle do personagem para continuar.';
  else if(state.pending||state.busy)reason='Aguarde a confirmação da ação anterior.';
  else if(!own)reason='Sua facção ainda não está disponível.';
  else if(participated)reason='Sua participação nesta edição foi encerrada. Aguarde a próxima edição diária.';
  else if(registered&&registration)reason='Sua vaga está reservada na '+roomLabel+'. Esteja online e no Porto das Correntes às '+(time(event.startsAt)||'18h')+'.';
  else if(dailyParticipationLocked&&!registered)reason='Esta conta já tem uma participação nesta edição diária. Aguarde a próxima edição para se inscrever novamente.';
  else if(registration&&!inLobby)reason='Volte ao Porto das Correntes com o personagem vivo para se inscrever.';
  else if(registration&&own.count>=limit)reason='As '+limit+' vagas da sua facção nesta sala foram preenchidas. Aguarde a sala completar '+capacity+' participantes para abrir a próxima.';
  else if(event?.status==='scheduled')reason='As inscrições abrem às '+(time(event.registrationOpensAt)||'17h30')+' de Brasília.';
  else if(event?.status==='active')reason=data?.arena?'Você está participando desta guerra. Acompanhe os feitos e o placar.':'A edição de hoje já começou.';
  else if(event?.status==='cancelled')reason='Sala cancelada. São necessários '+capacity+' participantes, com '+limit+' por facção.';
  else if(event?.status==='finished')reason='A edição de hoje foi encerrada.';
  else if(!registration)reason='Inscrições encerradas. Aguarde a próxima edição.';
  else if(!registered&&!serverAllowsRegistration)reason='Inscrição indisponível. Atualize a sala e tente novamente.';
  const products=(data?.shop??[]).filter(p=>Object.hasOwn(assets,p?.branch)&&Number.isSafeInteger(p.price)&&p.price>0).map(p=>({...p,canBuy:allowed&&coins>=p.price,art:root.MareItemArt?.path({id:p.branch==='armament'?100:101})||assets[p.branch]}));
  return {available,event,roster,own,registered,coins,products,reason,limit,capacity,roomIndex,roomCount,roomLabel,total:roster.reduce((sum,f)=>sum+f.count,0),
   canRegister:allowed&&serverAllowsRegistration&&!dailyParticipationLocked&&registration&&!registered&&!participated&&!!own&&own.count<limit&&inLobby,
   canUnregister:allowed&&registration&&registered,
   canLeave:allowed&&!!data?.arena&&data.registration?.status==='active',
   active:!!data?.arena, reward:data?.reward??null,globalAverage:event?.globalAverage??null,
   stage:event?.status??'unavailable'};
 }
 function wallet(m,store){return '<div class="gv-wallet" title="Saldo de Moedas da Facção" aria-label="Saldo de Moedas da Facção: '+(m.available?number.format(m.coins):'indisponível')+'"><img src="'+coin+'" alt="">'+(store?'':'<span>Moedas da Facção</span>')+'<strong>'+(m.available?number.format(m.coins):'—')+'</strong></div>';}
 function rewards(){
  return '<details class="gv-rewards"><summary aria-label="Regras e recompensas de God Valley" title="Regras e recompensas">?</summary><div class="gv-help-content"><h4>Regras e recompensas</h4><p>Até 10 moedas por dia. Uma sala por conta em cada edição. A entrada é automática no início; permaneça vivo e online no Porto das Correntes. As médias de nível são definidas no início.</p><p>Combate entre facções com suas habilidades, Akuma no Mi, Haki e poções automáticas. Ao morrer, você renasce na sua base. Sair durante a guerra encerra sua participação sem recompensa.</p><dl>'+
   '<div><dt>Derrotar 5 inimigos diferentes</dt><dd>+1</dd></div>'+
   '<div><dt>Estar vivo ao final, com participação efetiva</dt><dd>+3</dd></div>'+
   '<div><dt>Vencer com sua facção</dt><dd>+2</dd></div>'+
   '<div><dt>Curar o equivalente a 100% da vida máxima</dt><dd>+1</dd></div>'+
   '<div><dt>Alcançar 300% da vida máxima em cura efetiva</dt><dd>+1</dd></div>'+
   '<div><dt>Causar dano equivalente a 300% da vida máxima</dt><dd>+1</dd></div>'+
   '<div><dt>Receber mais dano e terminar vivo</dt><dd>+1</dd></div></dl>'+
   '<p>Cura própria e de aliados conta somente quando recupera vida perdida. Ações sem combate e permanência inativa não geram moedas.</p>'+
   '<p>Facções abaixo da média da sala recebem +1 moeda; abaixo de 80% da média, +2. O bônus maior substitui o menor e o total diário permanece limitado a 10 moedas.</p></div></details>';
 }
 function rewardReceipt(m){
  if(!m.reward)return '';
  const earned=safeInteger(m.reward.coins);
  return '<div class="gv-receipt" role="status"><img src="'+coin+'" alt=""><span>'+ (m.reward.eligible?'Recompensa da última guerra':'Última guerra sem recompensa elegível')+'</span><strong>+'+number.format(earned)+'</strong></div>';
 }
 function war(m){
  const stage={registration:'Inscrições abertas',active:'Guerra em andamento',finished:'Guerra encerrada',cancelled:'Sala cancelada',scheduled:'Prepare sua facção',unavailable:'Conexão indisponível'}[m.stage]||'Aguardando próxima edição';
  const action=m.active?'<button type="button" class="gv-button" data-god-valley-op="leave"'+(m.canLeave?'':' disabled')+'>Voltar ao porto</button>':m.registered?'<button type="button" class="gv-button gv-secondary" data-god-valley-op="unregister"'+(m.canUnregister?'':' disabled')+'>Cancelar inscrição</button>':'<button type="button" class="gv-button" data-god-valley-op="register"'+(m.canRegister?'':' disabled')+'>Inscrever-se</button>';
  return '<section class="gv-war" id="godValleyWarPanel" role="tabpanel" aria-labelledby="godValleyWarTab">'+
   '<div class="gv-hero"><img src="assets/good-valley/faction-war-banner.png" alt="Guerra entre as quatro facções de God Valley" draggable="false"><div class="gv-hero-copy"><span class="gv-stage" data-stage="'+escape(m.stage)+'">'+stage+'</span><h3>Quatro facções. Um campo de batalha.</h3><p>Início às '+(time(m.event?.startsAt)||'18h')+' de Brasília</p></div></div>'+
   '<div class="gv-war-body"><div class="gv-room-heading"><strong>'+m.roomLabel+'</strong>'+(m.roomCount?'<span>'+number.format(m.roomCount)+(m.roomCount===1?' sala nesta edição':' salas nesta edição')+'</span>':'')+'<b>'+m.total+' / '+m.capacity+' participantes</b><progress aria-label="Ocupação da sala" value="'+m.total+'" max="'+m.capacity+'"></progress></div>'+
   '<p class="gv-reason" role="status">'+escape(m.reason)+'</p>'+
   (m.stage==='active'?'<p class="gv-clock" data-god-valley-countdown="'+escape(m.event?.endsAt)+'">Guerra em andamento</p>':'')+
   '<div class="gv-factions" aria-label="Vagas por facção nesta sala">'+m.roster.map(f=>'<div class="gv-faction" data-faction="'+f.id+'"'+(f.own?' data-own="true"':'')+'><img src="assets/ui/faction-emblems/'+f.id+'.png" alt=""><div><strong>'+f.name+'</strong><span>'+f.count+' / '+m.limit+(f.own?' <small>Sua facção</small>':'')+'</span>'+(f.average==null?'':'<p>Nível médio '+average.format(f.average)+'</p>')+(f.bonus?'<b class="gv-bonus">+'+f.bonus+' moeda'+(f.bonus===1?'':'s')+' por participação elegível</b>':'')+'</div></div>').join('')+'</div>'+
   (m.globalAverage!=null?'<p class="gv-average">Média geral desta sala: <strong>'+average.format(m.globalAverage)+'</strong></p>':'')+
   '<div class="gv-register"><div><strong>'+m.limit+' vagas por facção</strong><p>'+(m.active?'Habilidades, Akuma no Mi e Haki disponíveis.':'Entrada automática no início da guerra.')+'</p></div>'+action+'</div>'+rewardReceipt(m)+'<div class="gv-rules-row"><span>Até 10 Moedas da Facção por dia</span>'+rewards()+'</div></div></section>';
 }
 function shop(m){
  return '<section class="gv-shop" id="godValleyShopPanel" role="tabpanel" aria-labelledby="godValleyShopTab"><div class="gv-shop-intro"><h3>Loja da facção</h3><p>Troque suas moedas por fragmentos para desenvolver seu Haki.</p></div><div class="gv-products">'+m.products.map(p=>'<article class="gv-product"><div class="gv-product-art"><img src="'+p.art+'" alt="" draggable="false"></div><h4>'+escape(p.name)+'</h4><p>1 fragmento • Entrega pelo Correio</p><div class="gv-buy-row"><span class="gv-price"><img src="'+coin+'" alt="Moedas da Facção">'+number.format(p.price)+'</span><button type="button" class="gv-button" data-god-valley-buy="'+p.branch+'"'+(p.canBuy?'':' disabled')+'>Comprar</button></div>'+(!p.canBuy&&m.coins<p.price?'<small>Faltam '+number.format(p.price-m.coins)+' moedas.</small>':'')+'</article>').join('')+'</div>'+
   (!m.products.length?'<p class="gv-reason">Conecte-se ao servidor para consultar a loja.</p>':'')+'<p class="gv-footnote">Até 10 moedas por dia. O saldo acumula entre edições.</p></section>';
 }
 function render(data,state={},tab='war',now=Date.now()){
  const m=model(data,state,now),store=tab==='shop';
  return '<header class="gv-header"><h2 id="godValleyTitle">God Valley</h2>'+wallet(m,store)+'<button type="button" class="gv-close" data-god-valley-close aria-label="Fechar God Valley">×</button></header>'+
   '<div class="gv-tabs" role="tablist" aria-label="God Valley"><button type="button" id="godValleyWarTab" role="tab" data-god-valley-tab="war" aria-controls="godValleyWarPanel" aria-selected="'+!store+'" tabindex="'+(store?-1:0)+'">Guerra de facções</button><button type="button" id="godValleyShopTab" role="tab" data-god-valley-tab="shop" aria-controls="godValleyShopPanel" aria-selected="'+store+'" tabindex="'+(store?0:-1)+'">Loja da facção</button></div>'+
   '<p class="gv-message" data-god-valley-message role="status" aria-live="polite"></p>'+(store?shop(m):war(m));
 }
 function combat(data,state={}){
  if(!data?.arena||data.arena.mapId!=='good-valley'||state.mapId!=='good-valley')return '';
  const m=model(data,state);
  return '<button type="button" class="gv-combat-open" data-god-valley-open aria-label="Abrir placar e loja de God Valley"><strong>God Valley'+(m.roomIndex?' · '+m.roomLabel:'')+'</strong><span data-god-valley-countdown="'+escape(data.arena.endsAt)+'">Guerra em andamento</span></button><div class="gv-combat-scores">'+m.roster.map(f=>'<span data-faction="'+f.id+'" title="'+f.name+'"><img src="assets/ui/faction-emblems/'+f.id+'.png" alt="'+f.name+'"><b>'+number.format(f.score)+'</b></span>').join('')+'</div>';
 }
 const API={model,render,combat};root.MareGodValleyWarUI=API;
 if(typeof module==='object')module.exports=API;
 if(!root.document)return;
 function boot(){
  const doc=root.document,menu=doc.getElementById('modesQuickMenu'),trigger=doc.getElementById('modesMenuTrigger');
  if(!menu||!doc.getElementById('goodValleyMenu'))return;
  const dialog=doc.createElement('dialog');dialog.id='godValleyDialog';dialog.className='gv-dialog gv-compact';dialog.setAttribute('aria-labelledby','godValleyTitle');doc.body.append(dialog);
  const hud=doc.createElement('aside');hud.id='godValleyWarHUD';hud.hidden=true;hud.setAttribute('aria-label','Placar de God Valley');doc.body.append(hud);
  let session=null,unsubscribe=null,tab='war',busy=false,message='',signature='',hudSignature='',timer=null,nextRead=0,serverAt=0,readAt=0,lastStamp=null,observedCharacter=null,observedArena=null;
  const resultTracker=root.MarePvpResultEvents?.createGodValleyTracker();
  const data=()=>session?.data?.online?.godValley??null;
  const state=()=>{const online=session?.data?.online,b=online?.battle;return {available:session?.available===true,controlled:session?.controlled===true,busy:busy||session?.busy,pending:!!session?.pending,factionId:online?.profile?.factionId??session?.data?.character?.factionId,mapId:online?.world?.mapId,hp:b?.hp,inEncounter:!!(b?.weeklyBossInstanceId||b?.partyInstanceId||b?.prison||b?.dungeon)};};
  const now=()=>serverAt?serverAt+performance.now()-readAt:Date.now();
  function countdowns(){for(const element of [dialog,hud].flatMap(parent=>[...parent.querySelectorAll('[data-god-valley-countdown]')])){const until=Date.parse(element.dataset.godValleyCountdown);if(!Number.isFinite(until))continue;const seconds=Math.max(0,Math.ceil((until-now())/1000));element.textContent='Encerra em '+Math.floor(seconds/60)+'min '+String(seconds%60).padStart(2,'0')+'s';}}
  function refresh(){
   const character=session?.data?.character?.id;
   if(observedCharacter!==character){root.MarePvpResult?.dismiss({host:dialog});observedCharacter=character;observedArena=null;}
   const d=data(),s=state();if(d?.serverNow!==lastStamp&&Number.isFinite(Date.parse(d?.serverNow))){lastStamp=d.serverNow;serverAt=Date.parse(lastStamp);readAt=performance.now();}
   const arena=d?.arena?.mapId==='good-valley'&&s.mapId==='good-valley'?d.arena.id:null;
   const entering=!!arena&&arena!==observedArena;observedArena=arena;
   if(entering&&dialog.open)dialog.close();
   const hudHtml=combat(d,s);hud.hidden=!hudHtml;if(hudHtml!==hudSignature){hud.innerHTML=hudHtml;hudSignature=hudHtml;}
   if(dialog.open){const html=render(d,s,tab,now());if(html!==signature){const focus=doc.activeElement?.dataset,details=dialog.querySelector('details')?.open,scroll=dialog.scrollTop;dialog.dataset.view=tab;dialog.innerHTML=html;signature=html;dialog.scrollTop=scroll;if(details)dialog.querySelector('details')?.setAttribute('open','');if(focus){const selector=focus.godValleyTab?'[data-god-valley-tab="'+focus.godValleyTab+'"]':focus.godValleyBuy?'[data-god-valley-buy="'+focus.godValleyBuy+'"]':focus.godValleyOp?'[data-god-valley-op="'+focus.godValleyOp+'"]':null;if(selector)dialog.querySelector(selector)?.focus({preventScroll:true});}}
    const notice=dialog.querySelector('[data-god-valley-message]');if(notice)notice.textContent=message;
   }
   countdowns();
   if((dialog.open||!hud.hidden)&&timer===null)timer=root.setInterval(tick,1000);
   if(!dialog.open&&hud.hidden&&timer!==null){root.clearInterval(timer);timer=null;}
   const outcome=resultTracker?.update(d,character);
   if(outcome)root.MarePvpResult?.show({...outcome,host:dialog});
  }
  function connect(){if(session===root.MareGameSession)return;unsubscribe?.();session=root.MareGameSession??null;lastStamp=null;serverAt=0;unsubscribe=session?.subscribe(refresh);refresh();}
  async function read(){try{await session?.read();}catch{if(dialog.open){message='Não foi possível atualizar. Confira a conexão.';refresh();}}}
  function tick(){refresh();if(doc.hidden||!dialog.open||busy||session?.busy||performance.now()<nextRead)return;nextRead=performance.now()+10000;void read();}
  function open(){connect();menu.classList.add('hidden');trigger?.setAttribute('aria-expanded','false');message='';signature='';if(!dialog.open)dialog.showModal();refresh();nextRead=performance.now()+10000;void read();}
  API.open=open;
  const errors={god_valley_unavailable:'A guerra está indisponível no momento.',god_valley_registration_closed:'As inscrições desta edição estão encerradas.',god_valley_faction_full:'As 5 vagas da sua facção nesta sala foram preenchidas. Aguarde a sala completar 20 participantes para abrir a próxima.',god_valley_faction_required:'Sua facção ainda não está disponível.',god_valley_already_registered:'Você já tem uma participação nesta edição diária.',god_valley_not_registered:'Sua inscrição não está ativa.',god_valley_lobby_required:'Volte ao Porto das Correntes com o personagem vivo para se inscrever.',god_valley_insufficient_coins:'Você não tem Moedas da Facção suficientes.',god_valley_shop_unavailable:'A loja está indisponível no momento.',god_valley_leave_required:'Saia da guerra antes de realizar esta ação.',god_valley_registration_locked:'Sua facção permanece definida durante a inscrição.',god_valley_not_active:'Sua participação nesta guerra não está ativa.',god_valley_busy:'Aguarde a atualização da guerra e tente novamente.',control_required:'Retome o controle do personagem.',pending_command:'Aguarde a confirmação da ação anterior.',inventory_full:'Seu inventário está cheio.'};
  async function send(payload){
   const m=model(data(),state(),now()),allowed=payload.op==='register'?m.canRegister:payload.op==='unregister'?m.canUnregister:payload.op==='leave'?m.canLeave:m.products.some(p=>p.branch===payload.branch&&p.canBuy);
   if(!allowed)return;
   const current=session;busy=true;message='';refresh();
    try{await current.command('godValley.execute',payload);if(session!==current)return;message=payload.op==='register'?'Inscrição confirmada. Esteja online e no Porto das Correntes às '+(time(data()?.event?.startsAt)||'18h')+'.':payload.op==='unregister'?'Inscrição cancelada.':payload.op==='buy'?'Fragmento enviado ao Correio.':'Você retornou ao porto.';if(payload.op==='leave')dialog.close();await read();}
   catch(error){message=errors[error.code]||'Não foi possível concluir a ação. Atualize e tente novamente.';void read();}
   finally{busy=false;refresh();}
  }
  dialog.addEventListener('click',event=>{const button=event.target.closest('button');if(!button||button.disabled)return;if(button.hasAttribute('data-god-valley-close'))return dialog.close();if(button.dataset.godValleyTab){tab=button.dataset.godValleyTab;message='';refresh();dialog.querySelector('[data-god-valley-tab="'+tab+'"]')?.focus();return;}if(button.dataset.godValleyBuy)return void send({op:'buy',branch:button.dataset.godValleyBuy});if(button.dataset.godValleyOp)void send({op:button.dataset.godValleyOp});});
  dialog.addEventListener('keydown',event=>{if(!event.target.matches('[role="tab"]')||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();tab=event.key==='Home'?'war':event.key==='End'?'shop':tab==='war'?'shop':'war';refresh();dialog.querySelector('[data-god-valley-tab="'+tab+'"]')?.focus();});
  dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}});
  dialog.addEventListener('close',()=>{root.MarePvpResult?.dismiss({host:dialog});refresh();trigger?.focus({preventScroll:true});});
  hud.addEventListener('click',event=>{if(event.target.closest('[data-god-valley-open]'))open();});
  trigger?.addEventListener('click',connect);
  doc.addEventListener('visibilitychange',()=>{if(!doc.hidden&&(dialog.open||!hud.hidden))void read();});
  root.addEventListener('pagehide',()=>{root.MarePvpResult?.dismiss({host:dialog});if(timer!==null)root.clearInterval(timer);timer=null;unsubscribe?.();unsubscribe=null;session=null;});
  root.addEventListener('pageshow',connect);connect();root.queueMicrotask(connect);
 }
 if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})(globalThis);
