'use strict';
/* DOM-only presentation primitives. Never reads/writes game state or storage. */
((root)=>{
  const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const attrs=o=>Object.entries(o||{}).filter(([k])=>/^(data-[\w-]+|aria-[\w-]+|id|title|type|role|tabindex)$/.test(k)).map(([k,v])=>`${k}="${escape(v)}"`).join(' ');
  const button=({label,variant='secondary',disabled=false,attributes={}})=>`<button type="button" class="ui-button" data-variant="${escape(variant)}" ${disabled?'disabled':''} ${attrs(attributes)}>${escape(label)}</button>`;
  const card=({title,body=''})=>`<section class="ui-card"><h3>${escape(title)}</h3>${body}</section>`;
  const notice=({text,tone='info'})=>`<p class="ui-notice" data-tone="${escape(tone)}" role="${tone==='error'?'alert':'status'}">${escape(text)}</p>`;
  const empty=({title,description=''})=>`<div class="ui-empty"><strong>${escape(title)}</strong><p>${escape(description)}</p></div>`;
  const tabs=({label,items,selected,attribute='data-ui-tab'})=>`<nav class="ui-tabs" aria-label="${escape(label)}">${items.map(i=>button({label:i.label,disabled:i.disabled,attributes:{[attribute]:i.id,'aria-pressed':String(i.id===selected)}})).join('')}</nav>`;
  const slot=({label,image,selected=false,attributes={}})=>`<button type="button" class="ui-slot" aria-label="${escape(label)}" aria-pressed="${selected}" ${attrs(attributes)}><img src="${escape(image)}" alt="" draggable="false"></button>`;
  const windowHTML=({id,title,body=''})=>`<div id="${escape(id)}" class="overlay ui-modal hidden" data-ui-modal role="dialog" aria-modal="true" aria-labelledby="${escape(id)}-title"><section class="ui-window"><header class="ui-window-header"><h2 id="${escape(id)}-title">${escape(title)}</h2><button type="button" class="ui-close" data-ui-close aria-label="Fechar janela">×</button></header><div class="ui-window-body">${body}</div></section></div>`;
  const number=n=>Number.isFinite(n)?new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2}).format(n):'—';
  const art=({icon,name=''})=>icon?'<span class="ui-art" data-art-status="loading"><img data-ui-art src="'+escape(icon)+'" alt="'+escape(name)+'" decoding="async" draggable="false"><span class="ui-art-fallback" aria-hidden="true">?</span></span>':'';
  const confirmation=({title,message,acceptLabel,cancelLabel,danger,model})=>{
    const m=model||{},costs=m.costs||[],changes=m.changes||[];
    return '<section class="confirmation-card" role="alertdialog" aria-modal="true" aria-labelledby="confirmationTitle" aria-describedby="confirmationMessage"><header><small>KAIZOKU IDLE · CONFIRMAÇÃO</small><h2 id="confirmationTitle">'+escape(m.title||title)+'</h2></header><div class="confirmation-content" role="region" aria-label="Resumo da operação" tabindex="0"><p id="confirmationMessage">'+escape(message||'Confira a seleção e os recursos antes de continuar.')+'</p>'+(m.requirements?'<ul class="confirmation-requirements">'+m.requirements.map(r=>'<li>'+(r.icon?'<img src="'+escape(r.icon)+'" alt="" width="36" height="36">':'')+'<div><strong>'+escape(r.label)+'</strong><small>'+escape(r.detail||'')+'</small></div><b data-met="'+String(!!r.met)+'">'+(r.met?'Atendido':'Não atendido')+'</b></li>').join('')+'</ul>':'')+(m.subject?'<div class="confirmation-subject">'+art(m.subject)+'<div><strong>'+escape(m.subject.name)+'</strong><small>'+escape(m.subject.detail||'')+'</small></div></div>':'')+(costs.length?'<section class="confirmation-costs"><h3>'+(m.transfer?'SERÁ TRANSFERIDO':'SERÁ CONSUMIDO')+'</h3><div class="confirmation-cost-labels"><span>Recurso</span><span>Necessário</span><span>Disponível</span><span>Após</span></div>'+costs.map(c=>'<div class="confirmation-cost" '+(c.available<c.needed?'data-insufficient':'')+'>'+art(c)+'<div class="confirmation-resource"><strong>'+escape(c.name)+'</strong>'+(c.detail?'<small>'+escape(c.detail)+'</small>':'')+'</div><b>'+number(c.needed)+'</b><span>'+number(c.available)+'</span><span>'+number(c.remaining)+'</span></div>').join('')+'</section>':'')+(changes.length?'<section class="confirmation-changes"><h3>ALTERAÇÕES</h3>'+changes.map(x=>'<div><span>'+escape(x.name)+'</span><b>'+escape(x.before)+' → '+escape(x.after)+'</b></div>').join('')+'</section>':'')+(m.guidance?'<section class="confirmation-guidance"><h3>'+escape(m.guidance.title)+'</h3><ul>'+m.guidance.points.map(point=>'<li>'+escape(point)+'</li>').join('')+'</ul></section>':'')+(m.result?'<section class="confirmation-result"><h3>'+escape(m.resultLabel||'RESULTADO')+(m.chance!==undefined&&m.chance<1?' POSSÍVEL':'')+'</h3><strong>'+escape(m.result)+'</strong>'+(m.chance!==undefined?'<p class="confirmation-chance">Chance de sucesso <b>'+number(m.chance*100)+'%</b></p>':'')+(m.success?'<p>'+escape(m.success)+'</p>':'')+'</section>':'')+(m.failure?'<section class="confirmation-risk"><h3>EM CASO DE FALHA</h3><p>'+escape(m.failure)+'</p></section>':'')+(m.notice?'<p class="confirmation-note">'+escape(m.notice)+'</p>':'')+(m.error?notice({text:m.error,tone:'error'}):'')+'</div><footer>'+button({label:cancelLabel||'CANCELAR',attributes:{'data-confirm-cancel':''}})+button({label:m.acceptLabel||acceptLabel||'CONTINUAR',disabled:!!m.error,variant:danger?'danger':'primary',attributes:{'data-confirm-accept':''}})+'</footer></section>';
  };
  const inspectedImages=new WeakSet(),missingImages=new Set();
  function inspectImages(el){for(const im of el.querySelectorAll('img.item-icon,img[data-ui-art]')){
    if(inspectedImages.has(im))continue;inspectedImages.add(im);
    let settled=false;const state=ok=>{if(settled)return;settled=true;const wrapper=im.closest('.ui-art');if(wrapper){wrapper.dataset.artStatus=ok?'ready':'error';if(!ok){wrapper.setAttribute('role','img');wrapper.setAttribute('aria-label','Imagem indisponível: '+im.alt);}}else if(!ok){im.dataset.artStatus='error';const fallback=document.createElement('span');fallback.className='item-art-missing';fallback.setAttribute('role','img');fallback.setAttribute('aria-label','Imagem indisponível: '+im.alt);fallback.textContent='?';im.after(fallback);}if(!ok&&!missingImages.has(im.src)){missingImages.add(im.src);console.warn('Asset de interface indisponível:',im.getAttribute('src'));}};
    im.addEventListener('load',()=>state(true),{once:true});im.addEventListener('error',()=>state(false),{once:true});if(im.complete)state(im.naturalWidth>0);
  }}
  // Pointer/viewport rectangles use screen pixels; CSS positions inside zoom use local pixels.
  function hudScaleFor(element){
    let scale=1;
    for(let node=element;node;node=node.parentElement)scale*=Number(getComputedStyle(node).zoom)||1;
    return scale;
  }
  const selectBindings=new WeakMap();let activeSelect=null,selectSerial=0,swallowSelectClick=false;
  function closeSelect(restore=false){if(!activeSelect)return;const a=activeSelect;activeSelect=null;a.list.remove();a.trigger.setAttribute('aria-expanded','false');a.trigger.removeAttribute('aria-activedescendant');if(restore&&a.trigger.isConnected)a.trigger.focus({preventScroll:true});}
  function enhanceSelects(el){for(const select of el.querySelectorAll('select:not([multiple])')){
    if(selectBindings.has(select)){selectBindings.get(select).sync?.();continue;}if(select.size>1)continue;
    const wrap=document.createElement('span'),trigger=document.createElement('button'),id='ui-options-'+(++selectSerial),priorTab=select.getAttribute('tabindex');wrap.className='ui-select';trigger.type='button';trigger.className='ui-select-trigger';trigger.setAttribute('role','combobox');trigger.setAttribute('aria-haspopup','listbox');trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-controls',id);selectBindings.set(select,{trigger,wrap});select.before(wrap);wrap.append(select,trigger);select.classList.add('ui-select-native');select.setAttribute('tabindex','-1');select.setAttribute('aria-hidden','true');
    const label=()=>select.getAttribute('aria-label')||select.labels?.[0]?.textContent.trim()||select.title||'Selecionar opção';
    const sync=()=>{trigger.textContent=select.selectedOptions[0]?.textContent||'Selecionar';trigger.disabled=select.disabled||select.options.length===0;trigger.title=trigger.textContent;trigger.setAttribute('aria-label',label()+': '+trigger.textContent);if(priorTab!==null)trigger.tabIndex=Number(priorTab);};selectBindings.get(select).sync=sync;sync();select.addEventListener('change',()=>{sync();if(activeSelect?.select===select)closeSelect(true);});select.addEventListener('focus',()=>trigger.focus());
    function show(){
      closeSelect();if(select.disabled)return;const list=document.createElement('div');list.className='ui-select-list';list.id=id;list.setAttribute('role','listbox');list.setAttribute('aria-label',label());
      const options=Array.from(select.options);let current=Math.max(0,select.selectedIndex),search='',searchAt=0;
      const disabled=i=>options[i].disabled||options[i].parentElement?.disabled;
      options.forEach((o,i)=>{const row=document.createElement('div');row.id=id+'-'+i;row.className='ui-select-option';row.setAttribute('role','option');row.setAttribute('aria-selected',String(i===select.selectedIndex));row.setAttribute('aria-disabled',String(!!disabled(i)));row.textContent=o.textContent;row.title=o.textContent;row.addEventListener('pointerdown',e=>e.preventDefault());row.addEventListener('click',e=>{e.stopPropagation();choose(i);});list.append(row);});
      function highlight(i){current=i;Array.from(list.children).forEach((r,n)=>r.classList.toggle('is-focused',n===i));trigger.setAttribute('aria-activedescendant',id+'-'+i);list.children[i]?.scrollIntoView({block:'nearest'});}
      function choose(i){if(select.disabled){closeSelect(true);return;}if(disabled(i))return;select.selectedIndex=i;closeSelect(true);sync();const scope=select.closest('#dialogBody,#startOverlay,[data-ui-modal]')||document.body,position=Array.from(scope.querySelectorAll('select')).indexOf(select),identity=Array.from(select.attributes).filter(a=>a.name==='name'||a.name.startsWith('data-')).map(a=>[a.name,a.value]);select.dispatchEvent(new Event('input',{bubbles:true}));select.dispatchEvent(new Event('change',{bubbles:true}));queueMicrotask(()=>{if(trigger.isConnected){trigger.focus({preventScroll:true});return;}const choices=Array.from((scope.isConnected?scope:document.body).querySelectorAll('select')),replacement=select.id?document.getElementById(select.id):identity.length?choices.find(x=>identity.every(([k,v])=>x.getAttribute(k)===v)):choices[position];selectBindings.get(replacement)?.trigger.focus({preventScroll:true});});}
      const top=topModal(),z=top?Number(getComputedStyle(top).zIndex)||100:40;list.style.zIndex=String(z+2);(top||document.body).append(list);const r=trigger.getBoundingClientRect(),scale=hudScaleFor(list),margin=8,spaceBelow=innerHeight-r.bottom-margin,spaceAbove=r.top-margin,above=spaceBelow<Math.min(list.scrollHeight*scale,180)&&spaceAbove>spaceBelow,max=Math.max(48,Math.min(300*scale,above?spaceAbove:spaceBelow));list.style.width=Math.min(Math.max(r.width,170*scale),innerWidth-margin*2)/scale+'px';list.style.maxHeight=max/scale+'px';list.style.left=Math.max(margin,Math.min(r.left,innerWidth-list.getBoundingClientRect().width-margin))/scale+'px';list.style.top=(above?Math.max(margin,r.top-Math.min(list.scrollHeight*scale,max)):r.bottom)/scale+'px';
      activeSelect={select,trigger,list,key(e){if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();closeSelect(true);return;}if(e.key==='Tab'){closeSelect();return;}if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();let next=e.key==='Home'?0:e.key==='End'?options.length-1:current+(e.key==='ArrowDown'?1:-1),step=e.key==='ArrowUp'||e.key==='End'?-1:1;while(next>=0&&next<options.length&&disabled(next))next+=step;if(next>=0&&next<options.length)highlight(next);return;}if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopImmediatePropagation();choose(current);return;}if(e.key.length===1&&!e.ctrlKey&&!e.metaKey){e.preventDefault();e.stopImmediatePropagation();const now=Date.now();search=now-searchAt>700?e.key:search+e.key;searchAt=now;const prefix=search.toLocaleLowerCase('pt-BR'),index=options.findIndex((o,i)=>!disabled(i)&&o.textContent.trim().toLocaleLowerCase('pt-BR').startsWith(prefix));if(index>=0)highlight(index);}}};trigger.setAttribute('aria-expanded','true');trigger.focus({preventScroll:true});highlight(current);
    }
    trigger.addEventListener('click',e=>{e.stopPropagation();if(activeSelect?.select===select)closeSelect();else show();});trigger.addEventListener('keydown',e=>{if(!activeSelect&&['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();e.stopPropagation();show();}});
  }}
  const modalBindings=new Map(),focusOrigins=new WeakMap();
  const visible=el=>el&&!el.classList.contains('hidden')&&!el.hidden&&el.getClientRects().length>0&&getComputedStyle(el).visibility==='visible';
  const focusable=el=>{
    const selector='button:not(:disabled),input:not(:disabled),select:not(:disabled):not([aria-hidden=true]),textarea:not(:disabled),a[href],summary,[tabindex="0"]';
    const nodes=[...el.querySelectorAll(selector)];
    if(el.id==='panelOverlay')nodes.push(...document.querySelectorAll('#kaizokuGuide :is(button:not(:disabled),summary)'));
    return nodes.filter(e=>visible(e)&&!e.closest('[inert]'));
  };
  const topModal=()=>[...document.querySelectorAll('#startOverlay,#panelOverlay,.confirmation-overlay,[data-ui-modal]')].filter(visible).sort((a,b)=>(Number(getComputedStyle(a).zIndex)||0)-(Number(getComputedStyle(b).zIndex)||0)).at(-1);
  function rememberFocus(el){if(!visible(el)){let prior=document.activeElement;if(prior?.closest('#characterQuickMenu'))prior=document.getElementById('characterMenuTrigger');if(prior?.closest('#modesQuickMenu'))prior=document.getElementById('modesMenuTrigger');if(prior?.closest('#captainQuickMenu'))prior=document.getElementById('captainMenuTrigger');focusOrigins.set(el,prior);}}
  function restoreFocus(el){syncModals();const prior=focusOrigins.get(el);const target=prior?.id==='hudSettingsShortcut'&&prior.hidden?document.getElementById('captainMenuTrigger'):prior;if(visible(target))target.focus({preventScroll:true});focusOrigins.delete(el);}
  function bindModal(el,onClose){
    if(!modalBindings.has(el)&&el.classList.contains('ui-modal'))el.addEventListener('click',e=>{if(e.target===el||e.target.closest('[data-ui-close]'))modalBindings.get(el)?.();});
    modalBindings.set(el,onClose);if(el.id==='panelOverlay')el.setAttribute('aria-labelledby','dialogTitle');
  }
  function open(el){rememberFocus(el);el.classList.remove('hidden');upgrade(el);syncModals();}
  function close(el){el.classList.add('hidden');restoreFocus(el);}
  function createWindow(options){
    if(!/^[a-zA-Z][\w-]*$/.test(options.id)||document.getElementById(options.id))throw Error('Use um id de janela válido e único.');
    const container=document.createElement('div');container.innerHTML=windowHTML(options);const el=container.firstElementChild;document.body.append(el);
    bindModal(el,()=>{close(el);options.onClose?.();});return el;
  }
  function destroy(el){close(el);modalBindings.delete(el);el.remove();}
  function upgrade(el){
    if(!el)return;inspectImages(el);enhanceSelects(el);
    if(el.closest?.('.ui-hd'))for(const b of el.querySelectorAll('.op-action,.op-best-btn,.op-pagination button'))b.classList.add('hd-control');
    for(const b of el.querySelectorAll('button'))if(!b.matches('.op-item,.op-equip-slot,.forge2-tile,.forge2-pearl,.forge2-material-slot,.talent-node,.constellation-node,[data-talent-node],.voyage-ship,.island-card,.class-choice,.faction-choice,.close-button,.op-close,.ui-close'))b.classList.add('ui-button');
    for(const tab of el.querySelectorAll('.forge2-tabs,.op-tabs,.op-category-tabs,.voyage-region-tabs,.akuma-rank-tabs'))tab.classList.add('ui-tabs');
  }
  function mountMusicControl(utilities){
    const dock=document.createElement('details');
    dock.id='mareMusicDock';
    dock.innerHTML=`
      <summary aria-label="Controles de música" title="Controles de música">
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M3 9h4l5-4v14l-5-4H3z"/>
          <path data-sound-on d="M16 8.5a5 5 0 0 1 0 7M19 5.5a9 9 0 0 1 0 13"/>
          <path data-sound-off d="m16 9 6 6m0-6-6 6"/>
        </svg>
      </summary>
      <div class="music-controls">
        <label>Música <input type="checkbox"></label>
        <label for="hudMusicVolume">Volume <output for="hudMusicVolume"></output></label>
        <input id="hudMusicVolume" aria-label="Volume da música" type="range" min="0" max="100" step="1">
      </div>`;
    utilities.append(dock);
    const trigger=dock.querySelector('summary'),enabled=dock.querySelector('[type=checkbox]');
    const volume=dock.querySelector('[type=range]'),value=dock.querySelector('output');
    function sync(state){
      enabled.checked=!state.muted && state.volume>0;
      dock.dataset.muted=String(!enabled.checked);
      volume.value=String(Math.round(state.volume*100));
      value.value=volume.value+'%';
      volume.setAttribute('aria-valuetext',value.value);
      trigger.setAttribute('aria-label',enabled.checked?'Controles de música, som ligado':'Controles de música, som desligado');
    }
    if(root.MareAudio)sync(root.MareAudio.getState());
    else document.addEventListener('DOMContentLoaded',()=>{if(root.MareAudio)sync(root.MareAudio.getState());},{once:true});
    document.addEventListener('mare-audio-change',event=>sync(event.detail));
    enabled.addEventListener('change',()=>root.MareAudio.setMuted(!enabled.checked));
    volume.addEventListener('input',()=>root.MareAudio.setVolume(Number(volume.value)/100));
    dock.addEventListener('keydown',event=>{
      event.stopPropagation();
      if(event.key==='Escape' && dock.open){
        event.preventDefault();dock.open=false;trigger.focus();
      }
    });
    dock.addEventListener('focusout',event=>{if(!dock.contains(event.relatedTarget))dock.open=false;});
    document.addEventListener('pointerdown',event=>{if(dock.open && !dock.contains(event.target))dock.open=false;});
  }

  function mountPortChat(chat,bar,log,session,mobileHud){
    if(!session)return;
    const form=chat.querySelector('#chatForm'),input=form.querySelector('input'),button=form.querySelector('button');
    const make=(tag,cls,text)=>{const e=document.createElement(tag);e.className=cls;if(text)e.textContent=text;return e;};
    const status=make('small','port-chat-status'),quote=make('div','port-chat-draft'),suggestions=make('div','port-chat-suggestions');
    status.setAttribute('role','status');status.hidden=quote.hidden=suggestions.hidden=true;
    form.before(status,quote,suggestions);
    const alerts=make('details','port-chat-alerts'),alertToggle=make('summary','port-chat-alert-toggle'),alertList=make('div','port-chat-alert-list');
    alerts.hidden=true;alerts.append(alertToggle,alertList);bar.before(alerts);
    const returnLatest=make('button','port-chat-latest','Voltar às recentes');
    returnLatest.type='button';returnLatest.hidden=true;log.before(returnLatest);
    const active=()=>{
      if(log.hidden)return null;
      const channel=bar.querySelector('[data-chat-channel][aria-pressed="true"]')?.dataset.chatChannel;
      return channel==='all'||channel==='crew'?channel:null;
    };
    const actor=()=>session.available&&session.portChatAvailable&&session.data?.character?.id;
    const route=id=>'/v1/characters/'+encodeURIComponent(id)+'/port-chat';
    const url=(id,channel,query={})=>{
      const params=new URLSearchParams(query);
      if(channel==='crew')params.set('channel','crew');
      return route(id)+(params.size?'?'+params:'');
    };
    let owner=null,shownChannel=null,reading=false,sending=false,retry=null,member=false;
    let draftReply=null,highlighted=null,history=false,noticeSignature='',jump=0;
    let publicNotices=[],privateNotices=[];
    chat.addEventListener('mare-private-chat-notices',e=>{privateNotices=e.detail;showNotices();});
    let choice=-1,choices=[],suggestionTimer=0,suggestionToken=0;
    const selectedMentions=new Map();
    chat.addEventListener('mare-private-chat-open',()=>{setReply(null);selectedMentions.clear();closeSuggestions();resetHistory();jump++;});
    const clear=()=>log.querySelectorAll('[data-port-message]').forEach(line=>line.remove());
    function notice(message){status.textContent=message;status.hidden=!message||!active();}
    function setup(channel){
      input.disabled=button.disabled=channel==='crew'&&!member;
      input.placeholder=channel==='crew'?'Mensagem para a tripulação…':'Mensagem para todos…';
      input.setAttribute('aria-label',input.placeholder);
      button.setAttribute('aria-label','Enviar mensagem');
    }
    function setReply(value){
      draftReply=value;quote.replaceChildren();quote.hidden=!value;
      if(value){
        const label=make('span','port-chat-quote-text',value.name+' · '+value.body.slice(0,100));
        const cancel=make('button','port-chat-quote-cancel','×');
        cancel.type='button';cancel.setAttribute('aria-label','Cancelar resposta');
        cancel.onclick=()=>{setReply(null);input.focus();};
        quote.append(label,cancel);
      }
    }
    function addLine(m,channel,id){
      const line=make('div','log-line port-chat-line'),time=make('time',''),name=make(m.senderId===id||!m.senderId?'strong':'button','port-chat-sender');
      line.dataset.portMessage=m.id;line.dataset.portChannel=channel;line.dataset.chatAt=String(Date.parse(m.sentAt));
      if(m.senderId!==id&&(m.replyTo?.authorId===id||m.mentions?.includes(id)))line.classList.add('port-chat-addressed');
      time.textContent=new Date(m.sentAt).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
      name.dataset.faction=m.factionId||'';
      if(name.tagName==='BUTTON'){
        name.type='button';
        const open=e=>{
          e.preventDefault();e.stopPropagation();
          document.dispatchEvent(new CustomEvent('mare-player-menu',{detail:{id:m.senderId,name:m.name,anchor:name}}));
        };
        name.addEventListener('click',open);name.addEventListener('contextmenu',open);
      }
      if(m.crewTag)name.append(make('span','port-chat-tag','['+m.crewTag+'] '));
      name.append(document.createTextNode(m.name));
      const message=make('span','port-chat-message');
      if(m.replyTo)message.append(make('small','port-chat-reference',m.replyTo.name?'↪ '+m.replyTo.name+' · '+m.replyTo.snippet:'↪ Mensagem indisponível'));
      message.append(name,document.createTextNode(': '+m.body));
      const reply=make('button','port-chat-reply','↩');
      reply.type='button';reply.title='Responder';reply.setAttribute('aria-label','Responder à mensagem de '+m.name);
      reply.onclick=()=>{if(active()!==channel)return;setReply({...m,channel});input.focus();};
      line.append(time,message,reply);
      const next=Array.from(log.children).find(other=>Number(other.dataset.chatAt)>Number(line.dataset.chatAt));
      log.insertBefore(line,next||null);
    }
    function showMessages(messages,channel,id){
      const visible=new Set(messages.map(m=>String(m.id))),existing=new Set();
      for(const line of log.querySelectorAll('[data-port-message]')){
        if(!visible.has(line.dataset.portMessage))line.remove();else existing.add(line.dataset.portMessage);
      }
      for(const m of messages)if(!existing.has(String(m.id)))addLine(m,channel,id);
      while(log.children.length>90)log.firstElementChild.remove();
    }
    function showNotices(){
      const notices=[...publicNotices,...privateNotices];
      const signature=JSON.stringify(notices);
      if(signature===noticeSignature)return;
      noticeSignature=signature;
      alerts.hidden=!notices.length;
      alertToggle.textContent=notices.length+' '+(notices.length===1?'notificação não lida':'notificações não lidas');
      alertList.replaceChildren(...notices.map(message=>{
        const kind=message.kind==='reply'?'Resposta':message.kind==='message'?'Mensagem':'Menção';
        const action=make('button','port-chat-alert',kind+' de '+message.name+' · '+(message.channel==='crew'?'Tripulação':message.channel==='private'?'Privada':'Geral')+(message.count>1?' · '+message.count+' não lidas':''));
        action.type='button';action.onclick=()=>{if(message.channel==='private'){alerts.open=false;chat.dispatchEvent(new CustomEvent('mare-private-chat-jump',{detail:message}));}else void showNotice(message);};return action;
      }));
    }
    async function showNotice({id:messageId,channel}){
      const id=actor();if(!id)return;
      alerts.open=false;
      if(active()!==channel)bar.querySelector('[data-chat-channel="'+channel+'"]')?.click();
      const token=++jump;
      try{
        const result=await session.api(url(id,channel,{focus:messageId}));
        if(token!==jump||id!==actor()||active()!==channel)return;
        if(!result.messages?.some(m=>String(m.id)===String(messageId))){notice('A mensagem não está mais disponível.');return;}
        history=true;returnLatest.hidden=false;
        showMessages(result.messages,channel,id);
        const line=Array.from(log.querySelectorAll('[data-port-message]')).find(el=>el.dataset.portMessage===String(messageId));
        if(!line||!chat.classList.contains('hud-open'))return;
        highlighted?.classList.remove('port-chat-found');highlighted=line;
        line.classList.add('port-chat-found');
        line.tabIndex=-1;line.focus({preventScroll:true});line.scrollIntoView({block:'center',inline:'nearest'});
        setTimeout(()=>line.classList.remove('port-chat-found'),2800);
        await session.api(route(id)+'/read',{channel,messageId:String(messageId)});
        void refresh();
      }catch{if(token===jump&&id===actor())notice('Não foi possível localizar a mensagem.');}
    }
    function resetHistory(){
      history=false;returnLatest.hidden=true;
    }
    returnLatest.onclick=()=>{resetHistory();void refresh();};
    let noticeOwner=null,patchId=null,announced=new Set(),toastTimer=0,noticeRoot=null,patchButton=null,alertBox=null;
    function clearBroadcasts(){
      clearTimeout(toastTimer);noticeRoot?.remove();noticeRoot=patchButton=alertBox=null;
      noticeOwner=null;patchId=null;announced.clear();
      document.querySelector('[data-captain-section="journal"]')?.classList.remove('has-staff-patch');
    }
    function displayBroadcasts(id,items){
      if(noticeOwner!==id){if(noticeOwner)clearBroadcasts();noticeOwner=id;}
      if(!items.length&&!patchId)return;
      if(!noticeRoot){
        noticeRoot=make('aside','staff-news');
        noticeRoot.setAttribute('aria-label','Comunicados da equipe');
        alertBox=make('div','staff-news-alert');alertBox.hidden=true;
        alertBox.setAttribute('role','status');
        patchButton=make('button','staff-news-button','Novo patch · Ver no Jornal');
        patchButton.type='button';patchButton.hidden=true;
        patchButton.onclick=()=>window.dispatchEvent(new CustomEvent('mare-open-patch'));
        noticeRoot.append(alertBox,patchButton);document.body.append(noticeRoot);
      }
      const patch=items.find(x=>x.kind==='patch');
      if(patch?.id!==patchId&&patch)window.MarePlayerHub?.invalidateJournal?.();
      patchId=patch?.id??null;
      patchButton.hidden=!patchId;
      document.querySelector('[data-captain-section="journal"]')?.classList.toggle('has-staff-patch',!!patchId);
      const fresh=items.filter(x=>x.kind==='alert'&&!announced.has(x.id));
      announced=new Set(items.map(x=>x.id));
      if(fresh.length){
        clearTimeout(toastTimer);
        alertBox.replaceChildren(make('strong','','Aviso da equipe'),make('span','',fresh[0].body));
        const close=make('button','','×');close.type='button';close.setAttribute('aria-label','Fechar aviso');
        close.onclick=()=>{alertBox.hidden=true;};alertBox.append(close);alertBox.hidden=false;
        toastTimer=setTimeout(()=>{alertBox.hidden=true;},14000);
      }
    }
    window.addEventListener('mare-patch-read',e=>{
      if(patchId===e.detail&&noticeOwner===actor())displayBroadcasts(noticeOwner,[...announced].map(id=>({id})));
    });
    let nextPreviewRead=0;
    async function refresh(){
      const id=actor(),current=active(),channel=current||'all',open=chat.classList.contains('hud-open');
      if(noticeOwner&&id!==noticeOwner)clearBroadcasts();
      if(id!==owner||(current&&current!==shownChannel)){
        clear();retry=null;member=false;owner=id;shownChannel=current;nextPreviewRead=0;resetHistory();
        if(current)setup(current);
      }
      if(!id||reading||document.hidden)return;
      const now=Date.now();
      if((!open||!current)&&now<nextPreviewRead)return;
      nextPreviewRead=now+7500;
      reading=true;
      try{
        const {messages,available,notices=[],broadcasts=[]}=await session.api(url(id,channel));
        if(id!==actor())return;
        displayBroadcasts(id,broadcasts);
        publicNotices=notices;showNotices();
        if(!current||current!==active())return;
        if(channel==='crew'){member=available===true;setup(channel);}
        if(!history){
          const follow=log.scrollHeight-log.clientHeight-log.scrollTop<=32;
          showMessages(messages,channel,id);
          if(follow)log.scrollTop=log.scrollHeight;
        }
        if(channel==='crew'&&!member)notice('Entre em uma tripulação para conversar.');
        else if(status.dataset.failure==='read'||status.textContent==='Entre em uma tripulação para conversar.'){notice('');delete status.dataset.failure;}
      }catch{
        if(open&&current&&id===actor()&&channel===active()){status.dataset.failure='read';notice('Não foi possível atualizar este canal.');}
      }finally{reading=false;if(active()&&channel!==active())void refresh();}
    }
    function closeSuggestions(){
      suggestionToken++;clearTimeout(suggestionTimer);choices=[];choice=-1;suggestions.hidden=true;suggestions.replaceChildren();
    }
    function mentionAtCursor(){
      const end=input.selectionStart??input.value.length,start=input.value.lastIndexOf('@',end-1);
      if(start<0||start>0&&!/[\s(]/u.test(input.value[start-1]))return null;
      const search=input.value.slice(start+1,end);
      if(!/^[\p{L}\p{M}\p{N}_ -]{1,40}$/u.test(search)||!search.trim()||search.endsWith(' ')&&[...selectedMentions.values()].includes('@'+search.trim()))return null;
      return {start,end,search};
    }
    function selectMention(candidate){
      const token=mentionAtCursor();if(!token)return;
      const tag='@'+candidate.name,value=tag+' ';
      if(input.value.length-(token.end-token.start)+value.length>input.maxLength){
        notice('A menção ultrapassa o limite da mensagem.');closeSuggestions();return;
      }
      input.setRangeText(value,token.start,token.end,'end');
      selectedMentions.set(candidate.id,tag);closeSuggestions();input.focus();
    }
    input.addEventListener('input',()=>{
      closeSuggestions();
      const channel=active(),token=mentionAtCursor(),id=actor(),seq=suggestionToken;
      if(!channel||!token||!id)return;
      suggestionTimer=setTimeout(async()=>{
        try{
          const result=await session.api(url(id,channel,{suggest:token.search.trim()}));
          if(seq!==suggestionToken||channel!==active()||id!==actor()||document.activeElement!==input)return;
          choices=(result.suggestions||[]).slice(0,3);
          suggestions.replaceChildren(...choices.map(candidate=>{
            const option=make('button','port-chat-suggestion','@'+candidate.name);option.type='button';
            option.onpointerdown=e=>e.preventDefault();option.onclick=()=>selectMention(candidate);return option;
          }));
          suggestions.hidden=!choices.length;
        }catch{if(seq===suggestionToken)closeSuggestions();}
      },160);
    });
    input.addEventListener('blur',closeSuggestions);
    input.addEventListener('keydown',e=>{
      if(!choices.length)return;
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeSuggestions();return;}
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){
        e.preventDefault();choice=choice<0?(e.key==='ArrowDown'?0:choices.length-1):(choice+choices.length+(e.key==='ArrowDown'?1:-1))%choices.length;
        for(const [i,option] of [...suggestions.children].entries())option.classList.toggle('active',i===choice);
      }
      if(e.key==='Enter'&&choice>=0){e.preventDefault();selectMention(choices[choice]);}
    });
    form.addEventListener('submit',async e=>{
      const channel=active();
      if(!channel||!session.portChatAvailable)return;
      e.preventDefault();e.stopImmediatePropagation();
      const id=actor(),body=input.value.trim();
      if(!body||sending||channel==='crew'&&!member)return;
      if(!id||!session.controlled){notice('Aguarde a conexão com o personagem para enviar.');return;}
      const mentions=[...selectedMentions].filter(([,tag])=>{
        const starts=body.indexOf(tag);
        return starts>=0&&!/[\p{L}\p{N}_-]/u.test(body[starts+tag.length]||'');
      }).map(([target])=>target);
      const replyTo=draftReply?.channel===channel?String(draftReply.id):undefined;
      const signature=JSON.stringify([id,channel,body,replyTo,mentions]);
      if(retry?.signature!==signature)retry={signature,requestId:crypto.randomUUID()};
      sending=true;
      try{
        await session.api(route(id)+'/send',{requestId:retry.requestId,body,...(channel==='crew'?{channel}:{}),...(replyTo?{replyTo}:{}),...(mentions.length?{mentions}:{})});
        if(id!==actor()||channel!==active())return;
        retry=null;
        if(input.value.trim()===body){input.value='';selectedMentions.clear();}
        if(draftReply?.id===replyTo||String(draftReply?.id)===replyTo)setReply(null);
        closeSuggestions();resetHistory();notice(/^\/(aviso|patch)\s/i.test(body)?'Comunicado publicado.':'');void refresh();
      }catch(error){
        if(id!==actor()||channel!==active())return;
        if(error.code==='staff_forbidden'){notice('Apenas ADM e DEV podem enviar avisos.');return;}
        if(/^\/(aviso|patch)\b/i.test(body)&&error.code==='invalid_request'){notice('Use o Geral, sem resposta ou menções. Exemplo de uso: /aviso Evento em 5 minutos.');return;}
        if(error.code==='crew_chat_membership_required'){member=false;clear();setup(channel);notice('Entre em uma tripulação para conversar.');}
        else if(error.code==='chat_reply_unavailable')notice('A mensagem original não está mais disponível.');
        else if(error.code==='chat_mention_unavailable')notice('Uma menção ficou indisponível. Selecione o personagem novamente.');
        else notice(error.code==='message_rate_limited'?'Aguarde um minuto para enviar outra mensagem.':'Falha no envio. Tente novamente.');
      }finally{sending=false;}
    },true);
    let lastChannel='all';
    bar.addEventListener('click',e=>{
      const tab=e.target.closest('button');if(!tab)return;
      const channel=tab.dataset.chatChannel||'private';
      if(channel!==lastChannel){
        input.value='';selectedMentions.clear();setReply(null);closeSuggestions();resetHistory();jump++;
      }
      lastChannel=channel;
      queueMicrotask(()=>{
        notice('');
        if(active()){setup(active());void refresh();}
        else if(!log.hidden){
          input.disabled=button.disabled=false;
          input.placeholder='Escreva uma anotação local…';
          input.setAttribute('aria-label','Anotação local');
          button.setAttribute('aria-label','Enviar anotação');
        }
      });
    });
    bar.setAttribute('aria-label','Canais de mensagens');
    setup('all');
    new MutationObserver(()=>{if(chat.classList.contains('hud-open'))void refresh();else closeSuggestions();}).observe(chat,{attributes:true,attributeFilter:['class']});
    document.addEventListener('visibilitychange',refresh);
    setInterval(refresh,2500);
    void refresh();
  }

  function mountHUD(){
    const app=document.getElementById('app'),action=document.querySelector('.action-row'),journey=document.getElementById('journeyHud');
    if(!app||!action||!journey||document.getElementById('hudUtilities'))return;
    const utilities=document.createElement('div');utilities.id='hudUtilities';app.append(utilities);
    mountMusicControl(utilities);
    const mobileHud=matchMedia('(max-width: 760px), (max-width: 950px) and (max-height: 520px)');
    const profile=app.querySelector('.nautical-profile');
    if(profile){
      const details=document.createElement('button');
      const meta=profile.querySelector('.hud-meta'),resources=profile.querySelector('.hud-resources');
      meta.id='mobileProfileMeta';resources.id='mobileProfileResources';
      details.type='button';details.className='mobile-profile-toggle';details.hidden=!mobileHud.matches;
      details.setAttribute('aria-controls','mobileProfileMeta mobileProfileResources');
      const setExpanded=open=>{
        profile.classList.toggle('mobile-profile-expanded',open);
        details.setAttribute('aria-expanded',String(open));
        details.setAttribute('aria-label',open?'Recolher detalhes do personagem':'Expandir detalhes do personagem');
        details.textContent=open?'−':'＋';
      };
      setExpanded(false);
      details.addEventListener('click',()=>setExpanded(details.getAttribute('aria-expanded')!=='true'));
      profile.querySelector('.hud-captain').append(details);
      mobileHud.addEventListener('change',()=>{details.hidden=!mobileHud.matches;});
    }
    // All fixed HUD surfaces share one stacking context, independent of canvas wrappers.
    for(const el of [document.getElementById('mainMenu'),document.querySelector('.action-panel'),document.getElementById('floatingChat'),journey,document.querySelector('.world-command'),document.getElementById('targetHud'),document.getElementById('floatingExpedition'),document.getElementById('floatingStatus')])if(el)app.append(el);
    const location=document.querySelector('.location-heading');if(location)app.append(location);
    if(location&&root.MarePlayerHub?.discordUrl){
      const discord=document.createElement('a');discord.className='chat-discord-link';
      discord.href=root.MarePlayerHub.discordUrl;discord.target='_blank';discord.rel='noopener noreferrer';
      discord.title='Discord do Kaizoku Idle (abre em nova aba)';discord.setAttribute('aria-label',discord.title);
      discord.innerHTML='<svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M20.32 4.37a19.8 19.8 0 0 0-4.89-1.52c-.21.38-.46.89-.63 1.29a18.4 18.4 0 0 0-5.43 0c-.18-.4-.43-.91-.64-1.29a19.9 19.9 0 0 0-4.89 1.52C.75 8.94-.09 13.4.33 17.8a20 20 0 0 0 6 3.03c.49-.66.92-1.36 1.29-2.1-.71-.27-1.39-.6-2.03-.98l.5-.39a14.2 14.2 0 0 0 11.82 0l.5.39c-.64.38-1.32.71-2.03.98.37.74.8 1.44 1.29 2.1a19.9 19.9 0 0 0 6-3.03c.5-5.1-.84-9.52-3.35-13.43ZM8.02 15.11c-1.18 0-2.15-1.09-2.15-2.42s.95-2.42 2.15-2.42 2.17 1.1 2.15 2.42c0 1.33-.95 2.42-2.15 2.42Zm7.96 0c-1.18 0-2.15-1.09-2.15-2.42s.95-2.42 2.15-2.42 2.17 1.1 2.15 2.42c0 1.33-.95 2.42-2.15 2.42Z"/></svg>';
      app.append(discord);
    }
    const powerLabel=document.querySelector('.profile-power>span');powerLabel.textContent='Poder';powerLabel.title='Poder de combate';
    action.append(document.getElementById('hakiQuickCast'));
    const controls=document.createElement('div');controls.className='journey-controls';
    controls.append(document.getElementById('autoToggle'));
    const expedition=document.getElementById('floatingExpedition');
    expedition.setAttribute('role','dialog');expedition.setAttribute('aria-modal','false');
    const expeditionTitle=expedition.querySelector('.floating-title>span');expeditionTitle.id='expeditionWindowTitle';expeditionTitle.textContent='Expedição';expedition.setAttribute('aria-labelledby',expeditionTitle.id);
    journey.querySelector('.journey-heading').after(controls);
    expedition.querySelector('.expedition-actions').append(document.getElementById('huntRoute'));
    document.getElementById('journeyToggle').firstChild.textContent='';
    document.getElementById('journeyToggle').querySelector('span:not(.journey-chevron)').textContent='Expedição';
    const launcher=document.getElementById('journeyToggle');launcher.setAttribute('aria-keyshortcuts','O');launcher.setAttribute('aria-controls','floatingExpedition');launcher.setAttribute('aria-expanded','false');launcher.querySelector('.journey-chevron').textContent='O';
    launcher.setAttribute('aria-label','Expedição (O)');
    const chat=document.getElementById('floatingChat'),log=document.getElementById('gameLog');
    chat.setAttribute('aria-label','Chat');
    chat.querySelector('.floating-title>span').textContent='';
    const xpHeading=document.querySelector('#huntXpTracker .hunt-xp-top span');
    if(xpHeading){xpHeading.textContent='XP/h';xpHeading.title='Experiência por hora';}
    const tabBar=document.createElement('nav');tabBar.className='chat-tabs';tabBar.setAttribute('aria-label','Mensagens locais');
    tabBar.innerHTML='<button type="button" data-chat-channel="all" aria-pressed="true">Geral</button><button type="button" data-chat-channel="system" aria-pressed="false">Sistema</button><button type="button" data-chat-channel="notes" aria-pressed="false">Anotações</button>';
    if(root.MareGameSession?.enabled)tabBar.querySelector('[data-chat-channel="all"]').insertAdjacentHTML('afterend','<button type="button" data-chat-channel="crew" aria-pressed="false">Tripulação</button>');
    chat.querySelector('.floating-title').after(tabBar);
    let channel='all',unread=0;
    function filter(){
      for(const line of log.children){
        const note=line.classList.contains('local-note');
        const scope=line.dataset.portChannel;
        line.hidden=scope ? channel!==scope : channel==='crew'||(channel==='notes'&&!note)||(channel==='system'&&note);
      }
    }
    document.getElementById('chatForm').addEventListener('submit',()=>{
      if(channel==='system' && !tabBar.querySelector('[data-private-tab][aria-pressed=true]') && document.getElementById('chatInput').value.trim()){
        tabBar.querySelector('[data-chat-channel="notes"]').click();
      }
    },true);
    tabBar.addEventListener('click',e=>{const b=e.target.closest('[data-chat-channel]');if(!b)return;channel=b.dataset.chatChannel;tabBar.querySelectorAll('button').forEach(t=>t.setAttribute('aria-pressed',String(t===b)));filter();if(mobileHud.matches)updatePreview();});
    mountPortChat(chat,tabBar,log,root.MareGameSession,mobileHud);
    const chatToggle=document.getElementById('chatCornerToggle');
    chatToggle.setAttribute('aria-controls',chat.id);
    chatToggle.setAttribute('aria-expanded',String(chat.classList.contains('hud-open')));
    const preview=document.createElement('span');
    preview.className='mobile-chat-preview';
    preview.hidden=!mobileHud.matches;
    chatToggle.append(preview);
    function updatePreview(){
      const lines=log.querySelectorAll('[data-port-message]:not([hidden]) .port-chat-message');
      preview.textContent=lines[lines.length-1]?.textContent||'';
    }
    mobileHud.addEventListener('change',()=>{
      preview.hidden=!mobileHud.matches;
      if(mobileHud.matches)updatePreview();
    });
    updatePreview();

    const input=chat.querySelector('#chatInput'),viewport=window.visualViewport;
    if(viewport){
      let pending=0;
      function fitComposer(){
        if(pending)return;
        pending=requestAnimationFrame(()=>{
          pending=0;
          const editing=mobileHud.matches&&document.activeElement===input&&viewport.scale===1&&chat.classList.contains('hud-open');
          const bottom=editing?Math.max(0,innerHeight-viewport.height-viewport.offsetTop):0;
          const keyboard=editing&&viewport.height<innerHeight-60;
          chat.classList.toggle('mobile-chat-keyboard',keyboard);
          chat.classList.toggle('mobile-chat-keyboard-short',keyboard&&viewport.height<140);
          if(keyboard){
            const scale=hudScaleFor(chat);
            chat.style.setProperty('--mobile-keyboard-bottom',Math.round(bottom/scale)+'px');
            chat.style.setProperty('--mobile-keyboard-height',Math.floor(viewport.height/scale)+'px');
          }else{
            chat.style.removeProperty('--mobile-keyboard-bottom');
            chat.style.removeProperty('--mobile-keyboard-height');
          }
        });
      }
      for(const event of ['resize','scroll'])viewport.addEventListener(event,fitComposer,{passive:true});
      for(const event of ['focus','blur'])input.addEventListener(event,fitComposer);
      mobileHud.addEventListener('change',fitComposer);
    }
    function measure(){
      const r=document.querySelector('.topbar').getBoundingClientRect(),a=document.querySelector('.action-panel').getBoundingClientRect(),m=document.getElementById('mainMenu').getBoundingClientRect();
      const scale=hudScaleFor(document.querySelector('.topbar')),style=document.documentElement.style;style.setProperty('--profile-bottom',Math.ceil(r.bottom/scale)+'px');style.setProperty('--rpg-action-height',Math.ceil((a.height)/scale)+'px');style.setProperty('--menu-bottom',Math.ceil((m.bottom)/scale)+'px');style.setProperty('--journey-height',Math.ceil((journey.getBoundingClientRect().height)/scale)+'px');style.setProperty('--utilities-bottom',Math.ceil((utilities.getBoundingClientRect().bottom)/scale)+'px');style.setProperty('--target-height',Math.ceil((document.getElementById('targetHud').getBoundingClientRect().height)/scale)+'px');
      // Anchor the map to whichever port channel control is on screen.
      const channel=(chat.classList.contains('hud-open')?chat:chatToggle).getBoundingClientRect();
      style.setProperty('--channel-top',channel.top/scale+'px');
      style.setProperty('--channel-left',channel.left/scale+'px');
      if(location)style.setProperty('--location-width',location.getBoundingClientRect().width/scale+'px');
      style.setProperty('--profile-right',Math.ceil((r.right)/scale)+'px');style.setProperty('--menu-left',Math.floor(m.left/scale)+'px');style.setProperty('--journey-reserved-bottom',Math.ceil((innerHeight-journey.getBoundingClientRect().top)/scale)+'px');
    }
    const resize=new ResizeObserver(measure);for(const el of [document.querySelector('.topbar'),document.querySelector('.action-panel'),document.getElementById('mainMenu'),journey,utilities,chat,chatToggle,document.getElementById('targetHud')])resize.observe(el);
    if(location)resize.observe(location);
    addEventListener('resize',measure,{passive:true});
    const observer=new MutationObserver(records=>{
      let changed=false;for(const r of records){if(r.target===log&&r.type==='childList'){changed=true;if(!chat.classList.contains('hud-open'))unread+=r.addedNodes.length;}}
      if(changed){filter();if(mobileHud.matches)updatePreview();}if(chat.classList.contains('hud-open'))unread=0;
      const chatButton=document.getElementById('chatCornerToggle');if(chatButton.dataset.unread!==String(Math.min(99,unread)))chatButton.dataset.unread=String(Math.min(99,unread));
      const auto=document.getElementById('autoToggle'),pressed=String(auto.classList.contains('active'));if(auto.getAttribute('aria-pressed')!==pressed)auto.setAttribute('aria-pressed',pressed);
    });
    observer.observe(app,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});measure();
  }
  const lootHud=':is(.topbar,.hud-launcher,.location-heading,.chat-discord-link,.action-panel,#mainMenu,.character-quick-menu,.floating-window,.floating-chat,#chatCornerToggle,#targetHud,.utility-tray,#huntXpTracker,#journeyHud,#partyCompact,#worldRecovery > div,#worldLoading,#toastContainer,.boss-banner,.world-hint,.world-command,#npcTooltip,#devLauncher)';
  function lootSpace(lane){
    if(topModal()||document.hidden)return false;
    const a=lane.getBoundingClientRect();
    if(a.left<0||a.top<0||a.bottom>innerHeight||a.right>innerWidth||!a.width)return false;
    for(const el of document.querySelectorAll(lootHud)){
      if(!el.getClientRects().length||getComputedStyle(el).visibility==='hidden')continue;
      const b=el.getBoundingClientRect();
      if(b.width&&b.height&&a.left<b.right+6&&a.right>b.left-6&&a.top<b.bottom+6&&a.bottom>b.top-6)return false;
    }
    return true;
  }
  function positionQuickMenu(trigger){
    const menu=document.getElementById(trigger.getAttribute('aria-controls'));
    if(!menu||menu.classList.contains('hidden'))return;
    const button=trigger.getBoundingClientRect();
    const scale=hudScaleFor(menu),width=menu.getBoundingClientRect().width;
    const center=(button.left+button.right)/2;
    const left=Math.max(8,Math.min(innerWidth-width-8,center-width/2));
    menu.style.setProperty('--quick-shift',(left+width/2-center)/scale+'px');
    const flipped=innerHeight-button.bottom<Math.min(menu.scrollHeight*scale+18,210)&&button.top>innerHeight-button.bottom;
    trigger.parentElement.classList.toggle('quick-above',flipped);
    menu.style.setProperty('--quick-room',Math.max(54,(flipped?button.top:innerHeight-button.bottom)-18)/scale+'px');
  }

  const windowHandles='.dialog-header,.creation-top,.ui-window-header,.confirmation-card > header,.forge-presentation-eyebrow,.op-topbar,.floating-title,#characterPoster .wanted-sheet,.hud-move-handle';
  const windowSurfaces='.dialog,.creation-dialog,.ui-window,.confirmation-card,.forge-presentation,#floatingChat,#floatingExpedition,#floatingStatus,#characterPoster,#hudProfileBlock,#mainMenu,#hudActionBlock';
  let panelPositions={},positionsLoaded=false;
  let positionObserver;
  function loadWindowPositions(){
    if(positionsLoaded||!root.MarePlayerHub)return;
    panelPositions=root.MarePlayerHub.readHudPositions();
    positionsLoaded=true;
  }
  let activeDrag=null,lastPanelKey=null;
  function arrangement(){
    if(!matchMedia('(max-width: 760px), (max-width: 950px) and (max-height: 520px)').matches)return 'desktop';
    return matchMedia('(orientation: portrait)').matches?'portrait':'landscape';
  }
  function windowKey(surface){
    const overlay=surface.parentElement;
    if(overlay?.id==='panelOverlay')return arrangement()+'/panel/'+(overlay.dataset.uiPanel||'')+'/'+(overlay.querySelector('#dialogTitle')?.textContent||'');
    return surface.id?arrangement()+'/block/'+surface.id:null;
  }
  function saveWindowPositions(){
    root.MarePlayerHub?.saveHudPositions(panelPositions);
  }
  function resetWindowPositions(){
    positionsLoaded=true;panelPositions={};saveWindowPositions();
    document.querySelectorAll(windowSurfaces).forEach(surface=>{surface.style.translate='';});
    lastPanelKey=null;syncWindowPosition();
  }
  function windowTranslation(surface){
    const [x,y]=getComputedStyle(surface).translate.split(/\s+/).map(parseFloat);
    return {x:Number.isFinite(x)?x:0,y:Number.isFinite(y)?y:0};
  }
  function windowPosition(surface){
    loadWindowPositions();
    const key=windowKey(surface);
    const saved=key&&panelPositions[key];
    if(Number.isFinite(saved?.x)&&Number.isFinite(saved?.y))return saved;
    // The shared dialog may still carry the previous panel's inline position.
    // With no saved drag, use this panel's responsive stylesheet position.
    surface.style.translate='';
    return windowTranslation(surface);
  }
  function fitWindow(surface,x,y,remember=false){
    const applied=windowTranslation(surface),scale=hudScaleFor(surface);
    const rect=surface.getBoundingClientRect();
    const left=rect.left-applied.x*scale,top=rect.top-applied.y*scale;
    const clamp=(value,min,max)=>Math.max(min,Math.min(value,Math.max(min,max)));
    const viewport=root.visualViewport,app=document.getElementById('app');
    const css=app&&getComputedStyle(app);
    const edge=name=>parseFloat(css?.getPropertyValue('--mobile-inset-'+name))||4;
    const minX=(viewport?.offsetLeft??0)+edge('left'),minY=(viewport?.offsetTop??0)+edge('top');
    const maxX=(viewport?.offsetLeft??0)+(viewport?.width??innerWidth)-edge('right');
    const maxY=(viewport?.offsetTop??0)+(viewport?.height??innerHeight)-(parseFloat(css?.getPropertyValue('--mobile-bottom'))||4);
    const position={x:clamp(x,(minX-left)/scale,(maxX-rect.width-left)/scale),y:clamp(y,(minY-top)/scale,(maxY-rect.height-top)/scale)};
    // Keep an explicit zero so returning to the origin does not reactivate a CSS offset.
    surface.style.translate=position.x+'px '+position.y+'px';
    if(remember){
      const key=windowKey(surface);
      positionObserver.observe(surface);
      if(key)panelPositions[key]=position;
    }
  }
  function syncWindowPosition(){
    const surface=document.querySelector('#panelOverlay:not(.hidden) > .dialog');
    if(!surface){lastPanelKey=null;return;}
    const key=windowKey(surface);
    if(key===lastPanelKey)return;
    lastPanelKey=key;
    const {x,y}=windowPosition(surface);
    fitWindow(surface,x,y);
  }
  const groupBlocks='#hudProfileBlock,#mainMenu,#hudActionBlock';
  const groupSurfaces=()=>Array.from(document.querySelectorAll(groupBlocks)).filter(visible);
  function dragStart(surfaces){
    return surfaces.map(surface=>({surface,...windowTranslation(surface)}));
  }
  function moveSurfaces(starts,dx,dy){
    for(const {surface,x,y} of starts){const scale=hudScaleFor(surface);fitWindow(surface,x+dx/scale,y+dy/scale,true);}
  }
  function bindWindowDragging(){
    positionObserver=new ResizeObserver(entries=>{
      for(const {target} of entries){
        if(!visible(target))continue;
        const {x,y}=windowPosition(target);
        fitWindow(target,x,y);
      }
    });
    document.addEventListener('pointerdown',event=>{
      const handle=event.target.closest(windowHandles);
      const surface=handle?.closest(windowSurfaces);
      const group=handle?.id==='hudLayoutGroup';
      if((!surface&&!group)||!event.isPrimary||event.button!==0)return;
      if(!handle.matches('.hud-move-handle')&&event.target.closest('button,a,input,textarea,select,summary,[contenteditable]'))return;
      if(handle.matches('.op-topbar')&&!event.target.closest('.op-title-banner'))return;
      activeDrag={id:event.pointerId,starts:dragStart(group?groupSurfaces():[surface]),startX:event.clientX,startY:event.clientY};
      handle.setPointerCapture(event.pointerId);
      event.preventDefault();
    });
    document.addEventListener('pointermove',event=>{
      if(activeDrag?.id!==event.pointerId)return;
      const {starts,startX,startY}=activeDrag;
      moveSurfaces(starts,event.clientX-startX,event.clientY-startY);
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture']){
      document.addEventListener(type,event=>{if(activeDrag?.id===event.pointerId){activeDrag=null;saveWindowPositions();}});
    }
    document.addEventListener('keydown',event=>{
      if(!event.altKey||event.target.closest('input,textarea,select,[role=combobox],[contenteditable]'))return;
      const direction={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
      const surface=event.target.closest(windowSurfaces);
      const group=event.target.id==='hudLayoutGroup';
      if(!direction||(!surface&&!group))return;
      event.preventDefault();event.stopImmediatePropagation();
      moveSurfaces(dragStart(group?groupSurfaces():[surface]),direction[0]*16,direction[1]*16);saveWindowPositions();
    },true);
    const restore=()=>{
      loadWindowPositions();
      document.querySelectorAll(windowSurfaces).forEach(surface=>{
        const key=windowKey(surface);
        if(!visible(surface)||(!surface.style.translate&&!panelPositions[key]))return;
        const {x,y}=windowPosition(surface);
        fitWindow(surface,x,y);
      });
      document.querySelectorAll('#mainMenu [aria-haspopup=menu][aria-expanded=true]').forEach(positionQuickMenu);
    };
    addEventListener('resize',restore);
    root.visualViewport?.addEventListener('resize',restore);
    restoreWindows=restore;
  }
  let restoreWindows=()=>{},observedTop=null,noticeRoot=null;
  // Native dialogs are in the browser's top layer, above any CSS z-index.
  // Keep their opening order without changing the HUD's focus or input handling.
  const nativeModals=new Set();
  let shadeOwner=null;
  function trackDialog(dialog){
    nativeModals.delete(dialog);
    if(dialog.open&&(!root.CSS?.supports('selector(:modal)')||dialog.matches(':modal')))nativeModals.add(dialog);
  }
  function syncWindowShade(top){
    let next=top||null;
    for(const dialog of nativeModals){
      if(!dialog.isConnected||!dialog.open)nativeModals.delete(dialog);
      else next=dialog;
    }
    if(next===shadeOwner)return;
    document.body.toggleAttribute('data-window-open',!!next);
    shadeOwner?.removeAttribute('data-window-shade');
    next?.setAttribute('data-window-shade','');
    shadeOwner=next;
  }
  function syncModals(){
    if(activeSelect&&!activeSelect.select.isConnected)closeSelect();
    const top=topModal(),app=document.getElementById('app');if(!app)return;
    syncWindowShade(top);
    const minimized=app.dataset.hudState==='minimized';
    const chat=document.getElementById('floatingChat'),fallback=!minimized&&innerWidth<=760&&chat?.classList.contains('hud-open')?chat:app;
    const notices=document.getElementById('toastContainer')||noticeRoot,destination=top?.querySelector('.confirmation-card,.dialog,.ui-window')||fallback;
    if(notices)noticeRoot=notices;
    if(notices&&notices.parentElement!==destination)destination.append(notices);
    const invites=app.querySelector('.incoming-activity-invites'),inviteHost=top?.id==='panelOverlay'?top:app;
    // Invitations belong to the active HUD's focus scope. Keeping the tray as
    // an app sibling made its visible Accept button inert behind every HUD.
    if(invites&&invites.parentElement!==inviteHost){inviteHost.append(invites);invites.inert=false;}
    app.inert=document.getElementById('gameLoading')?.hidden===false||!!top&&(top.classList.contains('confirmation-overlay')||!app.contains(top));
    for(const child of app.children){
      const auxiliary=top?.id==='panelOverlay'&&child.id==='kaizokuGuide';
      child.inert=!!top&&child!==top&&!auxiliary||minimized&&child.id==='panelOverlay'&&child.dataset.uiPanel!=='settings';
    }
    for(const el of document.querySelectorAll('.ui-modal'))el.inert=!!top&&el!==top;
    if(top&&top!==observedTop&&!top.contains(document.activeElement)){const target=focusable(top)[0];target?.focus({preventScroll:true});}
    observedTop=top;syncWindowPosition();
  }
  function boot(){
    const panel=document.getElementById('panelOverlay');panel?.setAttribute('aria-labelledby','dialogTitle');
    for(const dialog of document.querySelectorAll('dialog[open]'))trackDialog(dialog);
    const observer=new MutationObserver(records=>{
      for(const r of records){
        if(r.type!=='attributes')continue;
        if(r.attributeName==='open'&&r.target.tagName==='DIALOG')trackDialog(r.target);
        const select=r.target.closest?.('select');if(select){selectBindings.get(select)?.sync?.();if(select.disabled&&activeSelect?.select===select)closeSelect();}
      }
      for(const r of records)if(r.type==='childList'){const select=r.target.closest?.('select');if(select&&activeSelect?.select===select)closeSelect();}
      for(const r of records)if(r.type==='childList')for(const n of r.addedNodes)if(n.nodeType===1&&n.closest('#panelOverlay,#startOverlay,.confirmation-overlay,.ui-modal'))upgrade(n.parentElement||n);
      syncModals();
    });
    observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','hidden','disabled','selected','data-ui-panel','open']});
    upgrade(document.getElementById('startOverlay'));bindWindowDragging();syncModals();
    document.addEventListener('pointerdown',e=>{if(activeSelect&&!activeSelect.list.contains(e.target)&&!activeSelect.trigger.contains(e.target)){e.preventDefault();e.stopImmediatePropagation();swallowSelectClick=true;closeSelect(true);}},true);
    document.addEventListener('click',e=>{if(swallowSelectClick){swallowSelectClick=false;e.preventDefault();e.stopImmediatePropagation();}},true);
    addEventListener('resize',()=>closeSelect());document.addEventListener('scroll',e=>{if(activeSelect&&!activeSelect.list.contains(e.target))closeSelect();},true);
    document.addEventListener('keydown',e=>{if(activeSelect){activeSelect.key(e);if(e.defaultPrevented)return;}const top=topModal();if(!top)return;if(e.key==='Tab'){const xs=focusable(top),first=xs[0],last=xs.at(-1);
      if(top.id==='panelOverlay'&&xs.some(node=>node.closest('#kaizokuGuide'))){
        const current=xs.indexOf(document.activeElement),delta=e.shiftKey?-1:1;
        const index=current<0?(e.shiftKey?xs.length-1:0):(current+delta+xs.length)%xs.length;
        e.preventDefault();e.stopPropagation();xs[index]?.focus();return;
      }if(!xs.length){e.preventDefault();return;}if(e.shiftKey&&(document.activeElement===first||!xs.includes(document.activeElement)&&!top.contains(document.activeElement))){e.preventDefault();last.focus();}else if(!e.shiftKey&&(document.activeElement===last||!xs.includes(document.activeElement)&&!top.contains(document.activeElement))){e.preventDefault();first.focus();}e.stopPropagation();}
      if(e.key==='Escape'&&!e.target.closest('#kaizokuGuide')&&modalBindings.has(top)){e.preventDefault();e.stopImmediatePropagation();modalBindings.get(top)();}
    },true);
  }
  // Inventory is a visual layout only: capacity is enforced by the inventory rules.
  const inventoryGrid=(viewportWidth,{width:gridWidth=0,height=0,gap=6}={})=>{
    const width=Number(viewportWidth)||0;
    const columns=width>1180?9:width>1024?8:width>760?7:width>=390?6:5;
    // On the shared desktop/tablet row, fill the measured height with square
    // sockets. Stacked phone panels retain their natural seven-row height.
    const cell=(gridWidth-(columns-1)*gap)/columns;
    const rows=width>760&&cell>0&&height>0?Math.max(1,Math.floor((height+gap)/(cell+gap))):7;
    return {columns,rows,pageSize:columns*rows};
  };
  const inventoryPageAtResize=(page,oldPageSize,newPageSize)=>{
    const current=Math.max(0,Math.floor(Number(page)||0));
    return oldPageSize>0&&newPageSize>0?Math.floor(current*oldPageSize/newPageSize):current;
  };
  // Presentation only: callers supply the canonical power results.
  const inventoryNumericRows=rows=>rows.filter(row=>row.value!==0);
  const inventoryPowerState=({equipped=false,compatible=true,hasReference=false,beforePower,afterPower}={})=>{
    if(equipped)return {state:'equipped',delta:null};
    if(!compatible)return {state:'incompatible',delta:null};
    if(!hasReference)return {state:'empty',delta:null};
    if(!Number.isFinite(beforePower)||!Number.isFinite(afterPower))return {state:'unavailable',delta:null};
    const delta=afterPower-beforePower;
    return {state:delta>0?'better':delta<0?'worse':'equal',delta};
  };
  const factionText=id=>Object.hasOwn(root.MareCharacterCatalog?.factionNames||{},id)?root.MareCharacterCatalog.factionNames[id]:'';
  const factionLabel=id=>factionText(id)?'<strong class="faction-label" data-faction="'+escape(id)+'">'+factionText(id)+'</strong>':'';
  function setFactionLabel(element,id){if(element){const label=factionText(id);if(!element.classList.contains('faction-label'))element.classList.add('faction-label');if(element.dataset.faction!==id)element.dataset.faction=id;if(element.textContent!==label)element.textContent=label;}}
  root.MareUI={hudScaleFor,factionText,factionLabel,setFactionLabel,lootSpace,escape,button,card,notice,empty,tabs,slot,window:windowHTML,createWindow,open,close,destroy,confirmation,art,inspectImages,rememberFocus,restoreFocus,bindModal,upgrade,mountHUD,mountPortChat,syncModals,restoreWindows:()=>restoreWindows(),resetWindowPositions,positionQuickMenu,inventoryGrid,inventoryPageAtResize,inventoryNumericRows,inventoryPowerState};
  if(typeof document!=='undefined')document.readyState==='loading'?document.addEventListener('DOMContentLoaded',boot,{once:true}):boot();
  if(typeof module!=='undefined')module.exports=root.MareUI;
})(globalThis);

