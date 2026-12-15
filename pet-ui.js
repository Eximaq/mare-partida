'use strict';
/* Collection presentation. Ownership, eligibility and effects come from the server. */
((root)=>{
  const E=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const fold=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[-_]/g,' ').toLocaleLowerCase('pt-BR');
  const count=value=>Math.max(0,Number.isFinite(Number(value))?Math.floor(Number(value)):0);
  const number=value=>Number.isFinite(Number(value))?Number(value).toLocaleString('pt-BR'):'—';
  const rankColors=Object.freeze({D:'#aab9bc',C:'#81c49a',B:'#7dbce3',A:'#c6a1ed',S:'#efc56b'});
  const stateNames=Object.freeze({locked:'Bloqueado',available:'Disponível para desbloquear',unlocked:'Desbloqueado',equipped:'Equipado',pending:'Obtenção a definir'});
  const createState=()=>({rank:'all',filter:'all',query:'',selected:null,page:0,detailOpen:false,previewPaused:false});
  const rules=()=>root.MarePetRules||(typeof require==='function'?require('./pet-rules.js'):null);
  const acquisition=pet=>pet?.unlock?.kind||'objectives';
  const passiveText=(pet,mode)=>mode==='pvp'&&pet?.passive?.pvpDescription?pet.passive.pvpDescription:pet?.passive?.description||pet?.passive?.text||pet?.passive?.label||'';
  function entryState(pet,entry,equippedId){
    if(entry?.unlocked&&equippedId===pet.id)return 'equipped';
    if(entry?.unlocked)return 'unlocked';
    if(entry?.eligible)return 'available';
    return acquisition(pet)==='fragments'?'pending':'locked';
  }
  function actionFor(pet,entry,snapshot,ready){
    if(entry?.unlocked){
      const type=snapshot?.equippedId===pet.id?'unequip':'equip';
      return {type,label:type==='unequip'?'Desequipar':'Equipar',disabled:!ready||!!snapshot?.inCombat};
    }
    if(acquisition(pet)==='vip_purchase'||acquisition(pet)==='vip')return {type:'vip',label:'Ver VIP',disabled:!ready};
    return {type:'unlock',label:'Desbloquear',disabled:!ready||!entry?.eligible};
  }
  function model(snapshot,state,options={}){
    const catalog=rules()?.catalog||[],connected=!!snapshot&&Array.isArray(snapshot.entries),ready=connected&&options.ready!==false&&!options.busy;
    const entries=new Map((snapshot?.entries||[]).map(entry=>[entry.id,entry]));
    const rows=catalog.map(pet=>({...pet,state:entryState(pet,entries.get(pet.id),snapshot?.equippedId)})).filter(pet=>
      (state.rank==='all'||pet.rank===state.rank)&&fold(pet.name).includes(fold(state.query).trim())&&
      (state.filter==='all'||state.filter==='unlocked'&&['unlocked','equipped'].includes(pet.state)||state.filter==='available'&&pet.state==='available'));
    const pageSize=Math.max(1,count(options.pageSize)||10),pages=Math.max(1,Math.ceil(rows.length/pageSize)),page=Math.min(Math.max(0,count(state.page)),pages-1);
    const visible=rows.slice(page*pageSize,(page+1)*pageSize),selected=rows.find(pet=>pet.id===state.selected)||visible[0]||rows[0]||null;
    const entry=selected?entries.get(selected.id):null;
    const active=catalog.find(pet=>pet.id===snapshot?.equippedId&&entries.get(pet.id)?.unlocked)||null;
    const fragments=entry?.fragments?{total:count(entry.fragments.total),usable:count(entry.fragments.usable),required:count(entry.fragments.required)||20,locked:Math.max(0,count(entry.fragments.total)-count(entry.fragments.usable))}:null;
    const mode=snapshot?.mode||'pve',passiveActive=!!active&&snapshot?.passiveActive===true;
    const modeNotice=mode==='pvp'?(passiveActive&&active?.passive?.pvpDescription?active.name+': '+active.passive.pvpDescription:'Passiva inativa no PvP. Seu mascote continua visível.') :!connected?'Entre no jogo online para consultar seus desbloqueios.':snapshot?.inCombat?'Para trocar, pause a caçada e aguarde o combate encerrar.':active&&!passiveActive?'Passiva inativa neste modo. '+(active.passive.condition||''):'';
    return {rows,visible,selected,page,pages,pageSize,connected,ready,active,mode,modeNotice,passiveActive,
      unlockedCount:catalog.filter(pet=>entries.get(pet.id)?.unlocked).length,total:catalog.length,
      status:selected?{unlocked:!!entry?.unlocked,eligible:!!entry?.eligible,state:entryState(selected,entry,snapshot?.equippedId),source:entry?.source||null,requirements:entry?.requirements||null,fragments,action:actionFor(selected,entry,snapshot,ready)}:null};
  }
  const condition=pet=>pet?.passive?.condition||(pet?.id==='den_den_mushi'||pet?.id==='chouchou'?'Somente monstros da caçada normal do Mapa do Arquipélago.':pet?.id==='gonbe'?'Exploração e PvE. Não altera ataques ou recargas.':'Ativa no PvE enquanto este mascote estiver equipado.');
  const help=(id,title,content)=>`<button type="button" class="hud-help-trigger" data-hud-help="${id}" aria-label="${E(title)}" aria-haspopup="dialog" aria-expanded="false"><span aria-hidden="true">?</span></button><template id="${id}" data-hud-help-title="${E(title)}">${content}</template>`;
  const badge=pet=>`<span class="pet-rank" style="--pet-rank:${rankColors[pet.rank]||rankColors.D}" aria-label="Rank ${E(pet.rank)}">${E(pet.rank)}</span>`;
  function card(pet,selected){
    const owned=['unlocked','equipped'].includes(pet.state),available=pet.state==='available';
    return `<button type="button" class="pet-card ${owned?'is-owned':'is-locked'} ${selected===pet.id?'is-selected':''}" data-pet-select="${E(pet.id)}" data-pet-state="${pet.state}" style="--pet-rank:${rankColors[pet.rank]||rankColors.D}" aria-pressed="${selected===pet.id}" aria-label="${E(pet.name)}, Rank ${pet.rank}, ${E(stateNames[pet.state])}">${badge(pet)}<span class="pet-card-art"><img src="${E(pet.icon)}" alt="" width="96" height="96" loading="lazy" decoding="async" draggable="false">${owned?'':'<span class="pet-lock" aria-hidden="true">'+(available?'✓':'?')+'</span>'}</span><strong>${E(pet.name)}</strong><small>${E(stateNames[pet.state])}</small></button>`;
  }
  function requirementRow(label,value,id){
    const current=value?.current==null?'—':number(value.current),required=value?.required==null?'—':number(value.required);
    return `<div class="pet-requirement ${value?.met?'is-met':''}" ${id?`data-pet-objective="${E(id)}"`:''}><span class="pet-check" aria-hidden="true">${value?.met?'✓':'○'}</span><span>${E(label)}</span><strong>${E(current)} <span>/ ${E(required)}</span></strong><span class="pet-sr-only">${value?.met?'Cumprido':'Pendente'}</span></div>`;
  }
  function obtaining(pet,status){
    const kind=acquisition(pet);
    if(kind==='vip_purchase'||kind==='vip')return `<section class="pet-obtaining pet-vip" data-pet-obtaining><h3>Obtido ao comprar VIP</h3><p>Desbloqueio permanente para os personagens da conta, mesmo depois que o VIP vencer.</p>${help('pet-vip-help','Compras de VIP e Chouchou','<p>Compras confirmadas de VIP de 7 ou 30 dias, incluindo compras com Kairoseki, concedem Chouchou.</p><p>VIP promocional, de indicação ou recebido como prêmio não concede o mascote. Ter VIP ativo ou saldo de Kairoseki também não comprova uma compra.</p><p>Se uma compra anterior comprovada não aparecer, solicite a conferência à administração. Não é necessário comprar novamente.</p>')}</section>`;
    if(kind==='fragments'){
      const fragments=status.fragments,total=fragments?number(fragments.total):'—',usable=fragments?number(fragments.usable):'—',locked=fragments?.locked||0;
      return `<section class="pet-obtaining pet-fragments" data-pet-obtaining><h3>Fragmentos de ${E(pet.name)}</h3><div data-pet-fragments><div class="pet-fragment-count"><span>Utilizáveis</span><strong>${usable} <span>/ 20</span></strong></div><small>${total} no total${locked?' · '+number(locked)+' bloqueado'+(locked===1?'':'s'):''}</small></div><p>Desbloqueio: 20 fragmentos específicos.</p><p class="pet-source-pending">Obtenção dos fragmentos: a definir.</p>${help('pet-fragment-help','Uso dos fragmentos','<p>Somente fragmentos desta espécie podem ser usados. O desbloqueio consome exatamente 20 fragmentos utilizáveis da mochila.</p><p>Itens bloqueados não são consumidos. Os fragmentos ficam vinculados ao personagem e não podem ser negociados.</p><p>O mascote desbloqueado é permanente e não ocupa espaço na mochila.</p>')}</section>`;
    }
    const requirements=status.requirements,complementary=requirements?.complementary,options=complementary?.objectives||complementary?.options||[],completed=Math.min(2,count(complementary?.completed));
    return `<section class="pet-obtaining pet-objectives" data-pet-obtaining><div class="pet-section-title"><h3>Gratuito por objetivos</h3>${help('pet-objectives-help','Entender os objetivos','<p>Atinja o nível e o poder permanente mínimos. Depois, cumpra pelo menos dois dos três objetivos complementares.</p><p>Recompensa é o valor do cartaz, sem gastar Berry. Tripulação usa o nível real do grupo. Atributos e poder são confirmados pelo servidor, sem efeitos temporários ou bônus de mascote.</p><p>O desbloqueio é gratuito e permanente. Sair da tripulação ou trocar equipamentos não remove o mascote.</p>')}</div>${requirements?`${requirementRow('Nível',requirements.level)}${requirementRow('Poder permanente',requirements.power)}<p class="pet-objective-heading" data-pet-objectives>Objetivos complementares: <strong>${completed}/2</strong></p><div class="pet-alternatives">${options.map(goal=>requirementRow(goal.label,goal,goal.id)).join('')}</div><small class="pet-objective-rule">Cumpra dois dos três objetivos.</small>`:'<p>Conecte-se para consultar os requisitos e seu progresso.</p>'}</section>`;
  }
  function detail(m){
    const pet=m.selected,status=m.status;
    if(!pet)return '<div class="pet-empty"><h3>Nenhum mascote encontrado</h3><p>Altere a busca ou limpe os filtros.</p></div>';
    const salome=pet.id==='salome'?help('pet-critical-help','Dano crítico de Salome','<p>Salome acrescenta 0,10 ao multiplicador de dano crítico. Por exemplo: 1,65× passa a 1,75×.</p><p>Esse efeito não aumenta a chance de crítico e fica desativado no PvP.</p>'):'';
    return `<button type="button" class="pet-back" data-pet-back>‹ Coleção</button><div class="pet-detail-content"><div class="pet-identity"><div class="pet-preview" aria-label="Prévia de ${E(pet.name)}"><img src="${E(pet.icon)}" alt="" width="96" height="96" data-pet-preview-fallback><canvas width="280" height="240" data-pet-preview="${E(pet.id)}" role="img" aria-label="Prévia animada de ${E(pet.name)}"></canvas></div><div class="pet-identity-copy"><div class="pet-name-row">${badge(pet)}<h2>${E(pet.name)}</h2></div><span class="pet-detail-state" data-pet-detail-state>${E(stateNames[status.state])}</span><p class="pet-description">${E(pet.description)}</p><div class="pet-preview-controls"><button type="button" class="pet-interact" data-pet-interact disabled hidden>Interagir</button><button type="button" class="pet-preview-pause" data-pet-pause aria-label="Pausar prévia animada" aria-pressed="false" hidden>Pausar</button></div></div></div><section class="pet-passive"><div><h3>Passiva</h3>${salome}</div><strong>${E(passiveText(pet))}</strong><p>${E(condition(pet))}</p></section>${obtaining(pet,status)}</div><footer class="pet-actions"><button type="button" class="pet-primary" data-pet-action="${status.action.type}" ${status.action.disabled?'disabled':''}>${status.action.label}</button>${status.unlocked?'<small>Desbloqueio permanente</small>':''}</footer>`;
  }
  function shell(){
    return `<section class="pet-collection" aria-label="Coleção de mascotes"><div class="pet-overview"><div data-pet-active></div>${help('pet-collection-help','Como funcionam os mascotes','<p>Você pode desbloquear vários mascotes e equipar apenas um. Somente o equipado concede sua própria passiva.</p><p>O rank indica a raridade na coleção, sem multiplicador de atributos. Colecionar outros mascotes não soma bônus.</p><p>Troque ou desequipe fora de combate. Na caçada, pause e espere o combate terminar. A aparência continua visível no PvP.</p><p>As passivas ficam inativas no PvP, com uma exceção: Onimaru reduz em 10% o dano recebido nesse modo.</p>')}</div><p class="pet-mode-notice" data-pet-mode role="status"></p><div class="pet-workspace"><section class="pet-gallery" aria-label="Mascotes do catálogo"><div class="pet-result-line"><strong>Companheiros</strong><span data-pet-count></span><button type="button" class="pet-show-filters" data-pet-toggle aria-expanded="false" aria-controls="pet-filters">Buscar e filtrar</button></div><div id="pet-filters" class="pet-filters" hidden><label class="pet-search"><span class="pet-sr-only">Buscar mascote</span><input type="search" name="pet-query" data-pet-query placeholder="Buscar mascote…" autocomplete="off"></label><label><span class="pet-sr-only">Rank</span><select name="pet-rank" data-pet-rank aria-label="Filtrar por rank"><option value="all">Todos os ranks</option>${['D','C','B','A','S'].map(rank=>'<option value="'+rank+'">Rank '+rank+'</option>').join('')}</select></label><label><span class="pet-sr-only">Estado</span><select name="pet-state" data-pet-filter aria-label="Filtrar por estado"><option value="all">Todos</option><option value="unlocked">Desbloqueados</option><option value="available">Disponíveis</option></select></label><button type="button" data-pet-clear>Limpar filtros</button></div><div class="pet-grid" data-pet-grid></div><nav class="pet-pagination" aria-label="Páginas da coleção"><button type="button" data-pet-prev aria-label="Página anterior">‹</button><span data-pet-page aria-live="polite"></span><button type="button" data-pet-next aria-label="Próxima página">›</button></nav></section><aside class="pet-details" data-pet-details aria-label="Detalhes do mascote"></aside></div><p class="pet-message" data-pet-message role="status" aria-live="polite"></p></section>`;
  }
  let current=null;
  function mount(body,options={}){
    if(current?.body===body&&body.querySelector('.pet-collection')){current.setOptions(options);return current;}
    current?.unmount();
    let config=options,state=config.state||createState(),alive=true,pending=false,message='',frame=0,previewEpoch=0,gestureStarted=null,gestureDuration=0,lastViewKey='';
    const narrow=()=>root.matchMedia?.('(max-width:760px)')?.matches||false;
    const pageSize=()=>narrow()?4:(root.innerWidth<1180?6:10);
    const read=()=>config.getSnapshot?.()||null;
    const view=()=>model(read(),state,{pageSize:pageSize(),ready:config.isReady?.()!==false,busy:pending});
    body.innerHTML=shell();
    const section=body.querySelector('.pet-collection'),gallery=body.querySelector('.pet-gallery'),details=body.querySelector('[data-pet-details]'),grid=body.querySelector('[data-pet-grid]');
    const filters=body.querySelector('.pet-filters'),toggle=body.querySelector('[data-pet-toggle]');
    function showFilters(open){
      filters.hidden=!open;
      toggle.setAttribute('aria-expanded',String(open));
      toggle.textContent=open?'Fechar filtros':'Buscar e filtrar';
      (open?filters.querySelector('input'):toggle).focus({preventScroll:true});
    }
    function closeFilters(event){
      if(event.key!=='Escape'||filters.hidden)return;
      event.preventDefault();event.stopPropagation();showFilters(false);
    }
    function stopPreview(){previewEpoch++;if(frame)root.cancelAnimationFrame(frame);frame=0;gestureStarted=null;}
    function startPreview(pet){
      stopPreview();const renderer=root.MarePetRenderer,target=details.querySelector('[data-pet-preview]'),epoch=previewEpoch;
      if(!renderer||!target||!pet||narrow()&&!state.detailOpen)return;
      const reduced=root.matchMedia?.('(prefers-reduced-motion:reduce)')?.matches;
      const paint=time=>{
        frame=0;if(!alive||epoch!==previewEpoch||!target.isConnected||root.document.hidden)return;
        const ctx=target.getContext('2d'),seconds=gestureStarted==null?time/1000:(time-gestureStarted)/1000,action=gestureStarted==null?'idle':'gesture';
        ctx.clearRect(0,0,target.width,target.height);
        if(renderer.drawPreview(ctx,pet.id,{x:target.width/2,y:target.height*.86,size:target.height*1.6,direction:'south',seconds,action})){target.dataset.ready='true';details.querySelector('[data-pet-preview-fallback]')?.setAttribute('hidden','');}
        if(gestureStarted!=null&&seconds>=gestureDuration){gestureStarted=null;details.querySelector('[data-pet-interact]')?.removeAttribute('disabled');}
        if(!reduced&&!state.previewPaused||gestureStarted!=null)frame=root.requestAnimationFrame(paint);
      };
      renderer.prepare(pet.id).then(ready=>{
        if(!ready)throw Error('pet_preview_unavailable');
        if(!alive||epoch!==previewEpoch||!target.isConnected)return;
        const interact=details.querySelector('[data-pet-interact]');
        if(renderer.hasGesture(pet.id)){interact.hidden=false;interact.disabled=false;interact.title=renderer.metadata(pet.id)?.gestureLabel||'Ver animação';}
        const pause=details.querySelector('[data-pet-pause]');
        pause.hidden=false;pause.textContent=state.previewPaused?'Retomar':'Pausar';pause.setAttribute('aria-pressed',String(!!state.previewPaused));pause.setAttribute('aria-label',state.previewPaused?'Retomar prévia animada':'Pausar prévia animada');
        paint(root.performance.now());
      }).catch(()=>{if(alive&&epoch===previewEpoch)target.setAttribute('aria-label','Prévia indisponível: '+pet.name);});
      target.playGesture=async()=>{
        const button=details.querySelector('[data-pet-interact]');if(!button||button.disabled)return;button.disabled=true;
        try{if(!await renderer.prepare(pet.id,{gesture:true}))throw Error('pet_gesture_unavailable');if(!alive||epoch!==previewEpoch)return;message='';showMessage();gestureDuration=renderer.metadata(pet.id)?.gestureDuration||2;gestureStarted=root.performance.now();if(frame)root.cancelAnimationFrame(frame);paint(gestureStarted);config.onInteract?.(pet.id);}catch{if(alive&&epoch===previewEpoch){button.disabled=false;message='A animação não carregou. Tente novamente.';showMessage();}}
      };
    }
    function showMessage(){const target=body.querySelector('[data-pet-message]');target.textContent=pending?'Confirmando…':message;target.hidden=!target.textContent;}
    function refresh(){
      if(!alive||!body.isConnected)return;
      const m=view(),viewKey=JSON.stringify({m,query:state.query,rank:state.rank,filter:state.filter,detailOpen:state.detailOpen,pending,message});
      if(viewKey===lastViewKey)return;
      lastViewKey=viewKey;state.page=m.page;state.selected=m.selected?.id||null;
      const active=body.querySelector('[data-pet-active]');
      active.innerHTML=m.active?`<img src="${E(m.active.icon)}" width="48" height="48" alt=""><div><span>Mascote equipado</span><strong>${E(m.active.name)} <small>${m.passiveActive?'Passiva ativa':'Passiva inativa'}</small></strong><p>${E(passiveText(m.active,m.mode))}</p></div>`:'<div><strong>Nenhum mascote equipado</strong><p>Escolha um companheiro pela sua passiva.</p></div>';
      const notice=body.querySelector('[data-pet-mode]');notice.textContent=m.modeNotice;notice.hidden=!m.modeNotice;
      body.querySelector('[data-pet-count]').textContent=m.unlockedCount+' de '+m.total+' desbloqueados';
      body.querySelector('[data-pet-query]').value=state.query;body.querySelector('[data-pet-rank]').value=state.rank;body.querySelector('[data-pet-filter]').value=state.filter;
      grid.innerHTML=m.visible.map(pet=>card(pet,m.selected?.id)).join('')||'<div class="pet-empty"><h3>Nenhum mascote encontrado</h3><p>Altere a busca ou limpe os filtros.</p></div>';
      body.querySelector('[data-pet-page]').textContent=(m.page+1)+' / '+m.pages;
      body.querySelector('[data-pet-prev]').disabled=m.page===0;body.querySelector('[data-pet-next]').disabled=m.page>=m.pages-1;
      body.querySelector('.pet-pagination').hidden=m.pages===1;
      details.innerHTML=detail(m);gallery.hidden=narrow()&&state.detailOpen;details.hidden=narrow()&&!state.detailOpen;
      section.dataset.petView=state.detailOpen?'detail':'collection';
      showMessage();root.MareHudHelp?.refresh(body);startPreview(m.selected);
    }
    async function click(event){
      const button=event.target.closest('button');if(!button||!body.contains(button)||button.disabled)return;
      if(button===toggle){showFilters(filters.hidden);return;}
      if(button.hasAttribute('data-pet-select')){
        if(!filters.hidden)showFilters(false);
        state.selected=button.dataset.petSelect;state.detailOpen=true;message='';refresh();if(narrow())details.querySelector('[data-pet-back]')?.focus({preventScroll:true});}
      else if(button.hasAttribute('data-pet-back')){state.detailOpen=false;refresh();grid.querySelector('[data-pet-select="'+state.selected+'"]')?.focus({preventScroll:true});}
      else if(button.hasAttribute('data-pet-prev')||button.hasAttribute('data-pet-next')){state.page+=button.hasAttribute('data-pet-prev')?-1:1;state.selected=null;message='';refresh();grid.querySelector('button')?.focus({preventScroll:true});}
      else if(button.hasAttribute('data-pet-clear')){Object.assign(state,{query:'',rank:'all',filter:'all',page:0,selected:null});message='';refresh();body.querySelector('[data-pet-query]')?.focus();}
      else if(button.hasAttribute('data-pet-interact'))details.querySelector('[data-pet-preview]')?.playGesture?.();
      else if(button.hasAttribute('data-pet-pause')){state.previewPaused=!state.previewPaused;startPreview(view().selected);}
      else if(button.hasAttribute('data-pet-action')){
        const m=view();if(pending||!m.status||m.status.action.disabled)return;
        if(m.status.action.type==='vip'){config.viewVip?.();return;}
        if(typeof config.command!=='function')return;
        const action=m.status.action.type,id=m.selected.id;pending=true;message='';refresh();
        try{const result=await config.command(action,id);if(result===false)message='A ação não foi confirmada. Tente novamente.';}
        catch(error){message=error?.message||'Não foi possível confirmar a ação. Tente novamente.';}
        finally{pending=false;if(alive&&body.isConnected){refresh();details.querySelector('[data-pet-action]')?.focus({preventScroll:true});}}
      }
    }
    const input=event=>{if(event.target.matches('[data-pet-query]')){state.query=event.target.value;state.page=0;state.selected=null;message='';refresh();}};
    const change=event=>{if(event.target.matches('[data-pet-rank]'))state.rank=event.target.value;else if(event.target.matches('[data-pet-filter]'))state.filter=event.target.value;else return;state.page=0;state.selected=null;message='';refresh();};
    const visibility=()=>{if(root.document.hidden)stopPreview();else startPreview(view().selected);};
    body.addEventListener('keydown',closeFilters);
    body.addEventListener('click',click);body.addEventListener('input',input);body.addEventListener('change',change);root.addEventListener('resize',refresh);root.document.addEventListener('visibilitychange',visibility);
    const controller={body,refresh,setOptions(next){config=next;state=config.state||state;refresh();},unmount(){if(!alive)return;alive=false;stopPreview();root.MareHudHelp?.close(body);body.removeEventListener('keydown',closeFilters);body.removeEventListener('click',click);body.removeEventListener('input',input);body.removeEventListener('change',change);root.removeEventListener('resize',refresh);root.document.removeEventListener('visibilitychange',visibility);if(current===controller)current=null;}};
    current=controller;refresh();return controller;
  }
  const api={createState,model,rankColors,stateNames,mount,unmount:()=>current?.unmount(),refresh:()=>current?.refresh()};
  root.MarePetUI=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
