(function(root,factory){
 'use strict';const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.MareCrewExpeditionArena=api;
})(typeof globalThis==='object'?globalThis:this,function(root){
 'use strict';
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),number=n=>Math.floor(Math.max(0,Number(n)||0)).toLocaleString('pt-BR');
 const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const professionNames={doctor:'Suprimentos médicos',command:'Planos de combate',cook:'Provisões',carpenter:'Madeira naval',navigator:'Cartas náuticas'};
 function readout(data,receivedAt,now){
  const run=data?.run,shot=run?.snapshot||{},player=shot.player||{},finished=!!run&&run.status!=='active';
  const remaining=clamp(Number(data?.remainingMs??shot.remainingMs)||0,0,90000)-Math.max(0,now-receivedAt);
  return {seconds:finished?0:Math.ceil(Math.max(0,remaining)/1000),finished,status:run?.status||'active',
   damage:Math.max(0,Number(run?.damage??shot.damage)||0),coins:finished?(run?.coins||0):(shot.estimatedCoins||0),materials:finished?(run?.materials||0):0,crewXp:finished?(run?.crewXp||0):0,
   hp:clamp(Number(player.hp)||0,0,Number(player.maxHP)||1),maxHP:Math.max(1,Number(player.maxHP)||1),
   energy:clamp(Number(player.energy)||0,0,Number(player.maxEnergy)||1),maxEnergy:Math.max(1,Number(player.maxEnergy)||1)};
 }
 function mapIntent(point){
  if(!Number.isFinite(point?.x)||!Number.isFinite(point?.y)||point.x<0||point.y<0||point.x>768||point.y>576)return null;
  return point.x<400?{type:'target'}:{type:'move',x:clamp(point.x,400,624),y:clamp(point.y,256,480)};
 }
 function create(options={}){
  const doc=options.document||root.document;
  if(!doc||typeof options.command!=='function')throw Error('Expedição indisponível.');
  const clock=options.now||(()=>root.performance.now());
  const dialog=doc.createElement('dialog');dialog.className='crew-expedition-window';dialog.setAttribute('aria-labelledby','crew-arena-title');
  dialog.innerHTML='<div class="crew-arena-shell"><header class="crew-arena-heading"><div><small>EXPEDIÇÃO DA TRIPULAÇÃO</small><h2 id="crew-arena-title">Rei dos Mares</h2></div><div class="crew-arena-heading-actions"><button type="button" data-arena-help aria-label="Como funciona a expedição" aria-expanded="false">?</button><button type="button" data-arena-exit>Sair</button></div></header>'+
   '<div class="crew-arena-help" data-arena-instructions hidden><strong>Resista por 90 segundos.</strong> O Rei dos Mares não morre. Seu dano rende moedas com crescimento decrescente. Toque no chefe para atacar ou no convés para se mover. A ressaca atinge todo o convés. Os materiais são enviados à tripulação ao concluir uma tentativa válida.</div>'+
   '<section class="crew-arena-score" aria-label="Pontuação da expedição"><div><small>TEMPO</small><strong data-arena-time>90 s</strong></div><div><small>DANO TOTAL</small><strong data-arena-damage>0</strong></div><div><small data-arena-coin-label>MOEDAS PREVISTAS</small><strong data-arena-coins>0</strong></div></section>'+
   '<div class="crew-arena-stage"><canvas width="768" height="576" data-crew-arena-canvas tabindex="0" aria-label="Arena do Rei dos Mares. Toque no chefe para atacar ou no convés para se mover. Use as setas para movimento."></canvas><span class="crew-arena-scene-label">ENSEADA DO REI DOS MARES</span><div class="crew-arena-loading" data-arena-loading role="status">Preparando a enseada…</div><section class="crew-arena-result" data-arena-result hidden aria-live="polite"></section><section class="crew-arena-leave" data-arena-leave hidden aria-labelledby="crew-arena-leave-title"><h3 id="crew-arena-leave-title">Sair da arena?</h3><p>Ao fechar, o tempo continua no servidor. Abandonar usa a tentativa de hoje e encerra o desafio sem recompensas.</p><div><button type="button" data-arena-keep>Continuar</button><button type="button" data-arena-dismiss>Fechar e retomar</button><button type="button" data-arena-confirm-leave>Abandonar</button></div></section></div>'+
   '<div class="crew-arena-bottom"><div class="crew-arena-resources"><label>VIDA <span data-arena-hp></span><meter data-arena-hp-meter min="0" max="100" value="100"></meter></label><label>ENERGIA <span data-arena-energy></span><meter data-arena-energy-meter min="0" max="100" value="100"></meter></label></div><div class="crew-arena-controls" data-arena-controls aria-label="Controles de combate"></div><div class="crew-arena-status"><span data-arena-status role="status">Preparando o combate…</span><button type="button" data-arena-retry hidden>Reconectar</button></div></div></div>';
  doc.body.append(dialog);
  const el=name=>dialog.querySelector('[data-arena-'+name+']'),canvas=dialog.querySelector('canvas');
  let data=null,receivedAt=0,renderer=null,ready=false,preparing=false,disposed=false,opened=false,busy=false,timer=null,uiTimer=null,generation=0,lastControls='',lastResult='',pendingIntent=null,leaveRequested=false,focusReturn=null,lastSentAt=-Infinity;
  const active=()=>data?.run?.status==='active';
  const allowed=()=>opened&&ready&&active()&&(busy||(options.canWrite?.()??true));
  function status(message,retry=false){el('status').textContent=message;el('retry').hidden=!retry;}
  function controls(){
   const player=data?.run?.snapshot?.player||{};
   const buttons=[{action:'auto',label:player.auto?'Pausar':'Atacar',key:'Espaço',pressed:!!player.auto}];
   for(const [index,skill] of (player.skills||[]).entries())buttons.push({action:'skill',value:index,label:skill.name,key:index?'5':'4',disabled:(player.cooldowns?.[index]||0)>0||player.energy<skill.cost,cooldown:player.cooldowns?.[index]||0});
   for(const skill of player.fruitSkills||[])if(['1','2','3'].includes(skill.key))buttons.push({action:'fruit',value:skill.key,label:skill.name,key:skill.key});
   if(player.canTransform)buttons.push({action:'transform',label:player.transformed?'Reverter':'Transformar',key:'T',pressed:!!player.transformed});
   for(const branch of player.hakiBranches||[])buttons.push(branch==='conqueror'?{action:'haki',label:'Conquistador',key:'K'}:
    {action:'haki-toggle',value:branch,label:branch==='armament'?'Armamento':'Observação',key:branch==='armament'?'H':'J',pressed:player.hakiActive===branch});
   const potionCd=Math.max(0,(player.potionReadyAt||0)-(data?.serverNow||0)-(clock()-receivedAt));
   buttons.push({action:'potion',value:'health',label:'Poção de vida',key:'Q',count:player.potions||0,disabled:!player.potions||potionCd>0},
    {action:'potion',value:'mana',label:'Poção de energia',key:'E',count:player.manaPotions||0,disabled:!player.manaPotions||potionCd>0});
   const html=buttons.map(b=>'<button type="button" data-arena-action="'+b.action+'"'+(b.value==null?'':' data-value="'+escape(b.value)+'"')+' title="'+escape(b.label)+' ('+b.key+')" aria-label="'+escape(b.label)+'"'+(b.pressed==null?'':' aria-pressed="'+b.pressed+'"')+(!allowed()||b.disabled?' disabled':'')+'><kbd>'+b.key+'</kbd><span>'+escape(b.label)+'</span>'+(b.count==null?'':'<em>'+number(b.count)+'</em>')+(b.cooldown>0?'<em>'+Math.ceil(b.cooldown)+' s</em>':'')+'</button>').join('');
   if(lastControls!==html){const focused=doc.activeElement?.dataset?.arenaAction,value=doc.activeElement?.dataset?.value;el('controls').innerHTML=html;lastControls=html;
    if(focused){const replacement=[...el('controls').querySelectorAll('button')].find(b=>b.dataset.arenaAction===focused&&b.dataset.value===value);if(replacement&&!replacement.disabled)replacement.focus({preventScroll:true});}}
  }
  function paint(){
   if(!opened||!data)return;
   const m=readout(data,receivedAt,clock());
   el('time').textContent=m.seconds+' s';el('time').classList.toggle('urgent',m.seconds<=10&&!m.finished);
   el('damage').textContent=number(m.damage);el('coins').textContent=number(m.coins);
   el('coin-label').textContent=m.finished?'MOEDAS RECEBIDAS':'MOEDAS PREVISTAS';
   el('hp').textContent=number(m.hp)+' / '+number(m.maxHP);el('hp-meter').value=m.hp/m.maxHP*100;
   el('energy').textContent=number(m.energy)+' / '+number(m.maxEnergy);el('energy-meter').value=m.energy/m.maxEnergy*100;
   el('exit').textContent=m.finished?'Voltar':'Sair';
   controls();
   if(m.finished){
    el('leave').hidden=true;el('result').hidden=false;
    const heading=m.status==='abandoned'?'Desafio abandonado':m.status==='defeated'?'Desafio encerrado':'Expedição concluída';
    const text='<small>RESULTADO CONFIRMADO</small><h3>'+heading+'</h3><strong>'+number(m.damage)+' <span>de dano</span></strong><p>'+number(m.coins)+' moedas de contribuição</p>'+
     (m.materials?'<p class="crew-arena-materials">+'+number(m.materials)+' '+escape(professionNames[data.run.profession]||'materiais profissionais')+'<small>Enviados à sua tripulação</small></p>':'<p class="crew-arena-muted">Nenhum material recebido nesta tentativa.</p>')+
     (m.crewXp?'<p class="crew-arena-materials">+'+number(m.crewXp)+' XP para a tripulação</p>':'')+'<button type="button" data-arena-back>Voltar à tripulação</button>';
    if(text!==lastResult){el('result').innerHTML=text;lastResult=text;el('result').querySelector('button').focus({preventScroll:true});}
    status('Sua tentativa diária foi registrada.');
   }else if(m.seconds===0&&!busy)status('Confirmando o resultado com o servidor…');
   if(active()&&!ready&&!preparing)status('Tente preparar a aparência novamente para continuar.',true);
  }
  function update(next){
   if(!next?.run||next.run.id!==data?.run?.id)return false;
   data=next;receivedAt=clock();renderer?.update(next.run.snapshot);paint();
   if(!active()){root.clearTimeout(timer);timer=null;pendingIntent=null;leaveRequested=false;}
   return true;
  }
  function schedule(delay=750){root.clearTimeout(timer);if(opened&&active())timer=root.setTimeout(()=>void send(),delay);}
  async function send(){
   if(!opened||busy||!active())return;
   if(!(options.canWrite?.()??true)){status('Aguardando a conexão do personagem…',true);schedule(1200);return;}
   const wait=350-(clock()-lastSentAt);if(wait>0){schedule(wait);return;}
   root.clearTimeout(timer);timer=null;busy=true;paint();const token=generation;
   const leaving=leaveRequested,command=pendingIntent;pendingIntent=null;
   try{
    lastSentAt=clock();
    const receipt=await options.command('crew.expedition',{op:leaving?'leave':'advance',encounterId:data.run.id,...(!leaving&&command?{command}:{})});
    if(!opened||token!==generation)return;
    if(!update(receipt?.crewExpedition))throw Error('crew_expedition_snapshot_missing');
    status(active()?'Toque no chefe para atacar. A ressaca alcança todo o convés.':'Sua tentativa diária foi registrada.');
   }catch(error){
    if(!opened||token!==generation)return;
    const messages={control_required:'Assuma o controle do personagem para retomar.',control_conflict:'Este personagem está em uso em outra janela.',crew_expedition_missing:'Não foi possível localizar esta tentativa.',crew_expedition_unavailable:'A expedição está temporariamente indisponível.',command_rate_limited:'Aguardando um instante para continuar.',pending_command:'Reconectando à tentativa em andamento…',state_version_conflict:'Atualizando o estado do personagem…'};
    status(messages[error?.code]||'A conexão foi interrompida. O tempo do desafio continua no servidor.',true);
   }finally{if(opened&&token===generation){busy=false;paint();schedule(pendingIntent||leaveRequested?150:750);}}
  }
  function intent(command){if(!opened||!ready||!active()||!command)return;pendingIntent=command;void send();}
  function action(name,value){
   const p=data?.run?.snapshot?.player||{};
   if(name==='auto')intent({type:'auto',enabled:!p.auto});
   else if(name==='skill')intent({type:'skill',index:Number(value)});
   else if(name==='fruit')intent({type:'fruit',key:value});
   else if(name==='haki')intent({type:'haki'});
   else if(name==='haki-toggle')intent({type:'haki-toggle',branch:value});
   else if(name==='transform')intent({type:'transform',enabled:!p.transformed});
   else if(name==='potion')intent({type:'potion',kind:value});
  }
  function askExit(){if(!active()){close();return;}el('leave').hidden=false;el('leave').querySelector('[data-arena-keep]').focus();}
  function close(){
   if(!opened)return;opened=false;generation++;pendingIntent=null;leaveRequested=false;preparing=false;
   root.clearTimeout(timer);root.clearInterval(uiTimer);timer=uiTimer=null;renderer?.dispose();renderer=null;
   dialog.close();focusReturn?.isConnected&&focusReturn.focus({preventScroll:true});options.onClose?.(data);
  }
  dialog.addEventListener('cancel',event=>{event.preventDefault();askExit();});
  dialog.addEventListener('click',event=>{
   const button=event.target.closest('button');if(!button||button.disabled)return;
   if(button.hasAttribute('data-arena-exit')||button.hasAttribute('data-arena-back'))askExit();
   else if(button.hasAttribute('data-arena-keep')){el('leave').hidden=true;canvas.focus();}
   else if(button.hasAttribute('data-arena-dismiss'))close();
   else if(button.hasAttribute('data-arena-confirm-leave')){leaveRequested=true;button.disabled=true;void send();}
   else if(button.hasAttribute('data-arena-retry')){if(!ready)void prepare();void send();}
   else if(button.hasAttribute('data-arena-help')){el('instructions').hidden=!el('instructions').hidden;button.setAttribute('aria-expanded',String(!el('instructions').hidden));}
   else if(button.dataset.arenaAction)action(button.dataset.arenaAction,button.dataset.value);
  });
  canvas.addEventListener('pointerdown',event=>{if(event.button!==0||!el('leave').hidden)return;event.preventDefault();canvas.focus({preventScroll:true});intent(mapIntent(renderer?.toWorld(event.clientX,event.clientY)));});
  dialog.addEventListener('keydown',event=>{
   event.stopPropagation();if(event.ctrlKey||event.metaKey||event.altKey)return;
   if(event.key==='Escape'){event.preventDefault();if(!el('leave').hidden){el('leave').hidden=true;canvas.focus();}else askExit();return;}
   if(event.repeat||!active()||!el('leave').hidden||event.target.matches('button')&&['Enter',' '].includes(event.key))return;
   const key=event.key.toLowerCase(),p=data?.run?.snapshot?.player;
   const directions={arrowleft:[-48,0],arrowright:[48,0],arrowup:[0,-48],arrowdown:[0,48],a:[-48,0],d:[48,0],w:[0,-48],s:[0,48]};
   if(directions[key]&&p){event.preventDefault();const [x,y]=directions[key];intent({type:'move',x:clamp(p.hero.x+x,400,624),y:clamp(p.hero.y+y,256,480)});return;}
   const shortcuts={' ':['auto'],4:['skill','0'],5:['skill','1'],1:['fruit','1'],2:['fruit','2'],3:['fruit','3'],t:['transform'],k:['haki'],h:['haki-toggle','armament'],j:['haki-toggle','observation'],q:['potion','health'],e:['potion','mana']};
   if(shortcuts[key]){event.preventDefault();action(...shortcuts[key]);}
  });
  async function open(expedition){
   if(disposed||!expedition?.run?.snapshot)throw Error('Tentativa indisponível.');
   if(opened){update(expedition);return;}
   data=expedition;receivedAt=clock();opened=true;ready=false;busy=false;generation++;lastControls=lastResult='';lastSentAt=-Infinity;
   focusReturn=doc.activeElement;el('leave').hidden=true;el('confirm-leave').disabled=false;el('result').hidden=true;el('loading').hidden=false;
   dialog.showModal();
   renderer=(options.createRenderer||root.MareCrewExpeditionRenderer?.create)({canvas});renderer.update(data.run.snapshot);
   uiTimer=root.setInterval(paint,200);paint();schedule(0);
   await prepare();
  }
  async function prepare(){
   if(!opened||preparing||!renderer)return;preparing=true;const token=generation;
   el('loading').hidden=false;el('loading').textContent='Preparando a enseada…';
   try{await renderer.prepare(data.run.snapshot.player);if(!opened||token!==generation)return;ready=true;el('loading').hidden=true;paint();canvas.focus({preventScroll:true});}
   catch(error){if(!opened||token!==generation)return;el('loading').textContent='Não foi possível preparar a aparência. Sua tentativa pode ser retomada.';status(error?.message||'Falha ao preparar a arena.',true);}
   finally{if(token===generation)preparing=false;}
  }
  return {open,update,close,dispose(){close();disposed=true;dialog.remove();},get opened(){return opened;},get data(){return data;}};
 }
 return {create,readout,mapIntent};
});
