/* Playable profession scenes. Progress is local; rewards require a confirmed receipt. */
(function(root){
 'use strict';
 const E=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const drawings={
  bandage:'<g transform="rotate(-25 32 32)"><rect x="9" y="19" width="46" height="28" rx="7" fill="#fff1cd"/><path d="M20 19v28m24-28v28" stroke="#c99864"/><rect x="25" y="25" width="14" height="16" rx="2" fill="#e1bb8c"/><path d="M29 29h6m-6 5h6" stroke="#a77e58"/></g>',
  vial:'<path d="M24 7h16v13l9 10v24H15V30l9-10z" fill="#c8f6f5"/><path d="M18 35h28v16H18z" fill="#1baebe"/><path d="M23 39v8" stroke="#a8ffef"/><rect x="23" y="5" width="18" height="9" rx="2" fill="#d3944f"/><circle cx="38" cy="39" r="3" fill="#8bf3b7"/>',
  manual:'<path d="M10 11h39v44H13q-5 0-5-5V16z" fill="#267c84"/><path d="M17 11v43M16 48h33" stroke="#f5dc96"/><path d="M28 22h9v7h7v8h-7v7h-9v-7h-7v-8h7z" fill="#fff6d8"/>',
  herbs:'<path d="M16 55L42 11M28 35Q1 33 8 12q24 0 20 23M34 26Q31 2 51 5q5 19-17 21M23 45Q31 20 56 31q-8 24-33 14" fill="#66b83d"/><path d="M16 55L42 11m-13 23L14 18m10 26l24-9" fill="none" stroke="#206944"/>',
  splint:'<g transform="rotate(20 32 32)"><rect x="15" y="6" width="13" height="51" rx="3" fill="#d69747"/><rect x="36" y="6" width="13" height="51" rx="3" fill="#efb866"/><path d="M15 20h34v8H15zm0 22h34v8H15z" fill="#fff1ce"/><path d="M20 10v8m21 20v-7" stroke="#8c5b2d"/></g>',
  fish:'<path d="M9 32L2 18v28zm0 0q20-29 49 0Q29 61 9 32z" fill="#59bfe1"/><path d="M29 15l11-9 6 15m-17 29 11 8 6-15" fill="#ed9754"/><path d="M43 22q-9 10 0 20" fill="none"/><circle cx="49" cy="29" r="3" fill="#183b48"/>',
  vegetables:'<path d="M36 18L10 55q-3 6 6 3l34-29z" fill="#f39432"/><path d="M37 20Q24 1 36 5l7 11Q47-8 53 6l-4 14q18-9 11 3l-14 6" fill="#69b53e"/><path d="M26 34l8 6m-18 7 5 4" stroke="#b65f24"/>',
  spice:'<path d="M20 20h24l5 34H15z" fill="#eea15b"/><rect x="20" y="9" width="24" height="12" rx="3" fill="#a85f33"/><rect x="22" y="31" width="20" height="14" rx="2" fill="#ffedbb"/><path d="M31 34v8m-4-4h9" stroke="#b76b35"/>',
  broth:'<path d="M7 30h50q-2 26-25 26T7 30z" fill="#e4ebe3"/><ellipse cx="32" cy="31" rx="25" ry="8" fill="#e59c3f"/><path d="M20 13q-8 6 1 12m12-17q-8 6 1 13m12-8q-8 6 1 12" fill="none" stroke="#f5f5d9"/><path d="M18 31h8m9 2h9" stroke="#6eac4c"/>',
  meat:'<path d="M10 38L5 45q-7-1-2 7-1 8 7 4l9-10m29-29 8-7q7 2 6-6-4-6-10-1l-9 8" fill="#fff1ce"/><path d="M14 23q13-19 30-12l12 14q5 19-15 27-23 5-30-9z" fill="#cf6f38"/><path d="M20 25l17 18m-8-27 18 18" stroke="#f8ba64"/>',
  rice:'<path d="M8 32q1-22 24-22t24 22" fill="#fff6d6"/><path d="M8 31h48q-4 27-24 27T8 31z" fill="#d94c45"/><path d="M11 35h42M22 47h20" stroke="#ffe8ae"/><path d="M19 23l5-4m8 6 5-4m4-3 4 3" stroke="#d6bd87"/>',
  ship:'<path d="M7 42h51L47 56H19z" fill="#b66c2e"/><path d="M32 5v37m-1-35L11 35h20zm5 5 18 23H36z" fill="#fff1c8"/><path d="M4 58q7-5 14 0t14 0 14 0 14 0" fill="none" stroke="#8bf5ed"/><path d="M32 5h14l-6 7h-8" fill="#e35c45"/>',
  storm:'<path d="M12 35q-13-14 5-20 6-20 22-9 20-4 18 16 12 16-5 18H14z" fill="#61739f"/><path d="M31 26L20 47h12l-4 15 20-25H35l6-11z" fill="#ffe58b"/>',
  compass:'<circle cx="32" cy="32" r="26" fill="#f4d88c"/><circle cx="32" cy="32" r="19" fill="#fdf3d1"/><path d="M40 14L35 36 23 49l5-22z" fill="#de6b54"/><path d="M28 27l7 9-12 13z" fill="#238f9d"/><circle cx="32" cy="32" r="4" fill="#fff8db"/>',
  flag:'<path d="M16 57V7m1 2h35l-9 12 9 12H17" fill="#ee8b48"/><path d="M12 57h17" stroke="#fff6cb"/><path d="M24 15h10v10H24z" fill="#ffe9b1"/>',
  hammer:'<path d="M24 25l10 6-15 30-10-5z" fill="#d19242"/><path d="M13 10l33 15 10-7 4 10-17 9L6 20z" fill="#8acbd1"/><path d="M14 9l-7 13" stroke="#dcebdc"/>',
  check:'<circle cx="32" cy="32" r="26" fill="#d2ed9a"/><path d="M17 32l10 10 21-23" stroke="#39794f" stroke-width="6" fill="none"/>',
  shield:'<path d="M32 5L9 14v18q3 20 23 28 20-8 23-28V14z" fill="#4b9cc0"/><path d="M32 12v39M16 24h32" stroke="#d8f4d8"/>'
 };
 function icon(id,extra=''){return '<svg class="pd-icon '+extra+'" viewBox="0 0 64 64" width="64" height="64" aria-hidden="true" focusable="false"><g stroke="#493b2b" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">'+(drawings[id]||drawings.compass)+'</g></svg>';}
 function pawn(enemy=false){return '<svg class="pd-pawn'+(enemy?' pd-enemy':'')+'" viewBox="0 0 40 60" width="40" height="60" aria-hidden="true"><g stroke="#40352b" stroke-width="2" stroke-linejoin="round"><path d="M11 36h18l4 14-10 2-3-9-4 9-10-2z" fill="#374e68"/><path d="M9 24h22l5 18-9 2-7-7-7 7-9-2z" fill="'+(enemy?'#bc5062':'#e65f46')+'"/><circle cx="20" cy="18" r="9" fill="#ffd09a"/><path d="M7 13h26l-5-7H13z" fill="'+(enemy?'#67758d':'#f1cf6c')+'"/><path d="M6 13h28M17 18h1m6 0h1" fill="none"/></g></svg>';}
 function shape(cells,filled=false){
  const maxX=Math.max(...cells.map(p=>p[0])),maxY=Math.max(...cells.map(p=>p[1]));
  return '<svg class="pd-shape" viewBox="0 0 88 88" width="88" height="88" aria-hidden="true"><g transform="translate('+((88-(maxX+1)*23)/2)+' '+((88-(maxY+1)*23)/2)+')">'+cells.map(([x,y])=>'<rect x="'+x*23+'" y="'+y*23+'" width="23" height="23" rx="2" fill="'+(filled?'#e4ae5e':'#344c50')+'" stroke="'+(filled?'#815125':'#e7c182')+'" stroke-width="2"/>'+(filled?'<path d="M'+(x*23+5)+' '+(y*23+8)+'h12m-9 8h7" stroke="#b67e3a" stroke-width="1.5"/>':'')).join('')+'</g></svg>';
 }
 const orderLabels={advance:'Avançar',protect:'Proteger',retreat:'Recuar'};
 function create(options){
  const {host,profession,seed}=options, rules=root.MareProfessionDailyRules, meta=rules?.metadata[profession];
  if(!host||!meta)throw new Error('Profissão indisponível.');
  const challenge=rules.createChallenge(profession,seed),motionQuery=root.matchMedia('(prefers-reduced-motion: reduce)');
  let state=rules.createState(challenge),actions=[],selected=null,selectedSlot=null,rotation=0,heat=50;
  let destroyed=false,saving=false,receipt=null,saveError='',paused=false,element=null,effectTimer=null;
  if(Array.isArray(options.actions)&&options.actions.length){
   const verified=rules.verifySolution(profession,seed,options.actions);
   if(verified.valid){state=verified.state;actions=options.actions.map(a=>({...a}));}
  }
  const itemName=id=>challenge.items?.find(item=>item.id===id)?.label||id;
  const button=(action,text,disabled=false,extra='')=>'<button type="button" class="pd-button '+extra+'" data-pd-action="'+action+'"'+(disabled?' disabled':'')+'>'+text+'</button>';
  function doctor(){
   const round=challenge.rounds[state.round];
   return {title:round.title,scene:'<div class="pd-kits">'+round.needs.map((item,i)=>'<button type="button" class="pd-kit-slot" data-pd-slot="'+i+'" data-filled="'+!!state.placements[i]+'" aria-label="Compartimento '+(i+1)+': '+E(itemName(item))+(state.placements[i]?', organizado':'')+'"><span class="pd-slot-number">'+(i+1)+'</span>'+icon(state.placements[i]||item)+'<strong>'+E(itemName(item))+'</strong><small>'+(state.placements[i]?'Pronto ✓':'Coloque aqui')+'</small></button>').join('')+'</div>',
    controls:'<div class="pd-tray" aria-label="Materiais do kit">'+challenge.items.map(item=>'<button type="button" class="pd-item" data-pd-item="'+item.id+'" aria-pressed="'+(selected===item.id)+'">'+icon(item.id)+'<span>'+E(item.label)+'</span></button>').join('')+'</div><div class="pd-action-row"><p>Escolha um material e toque no compartimento correspondente.</p>'+button('seal','Selar kit '+icon('check'),!state.placements.every(Boolean),'pd-primary')+'</div>'};
  }
  function command(){
   const round=challenge.rounds[state.round];
   return {title:round.title,scene:'<div class="pd-lanes">'+round.lanes.map(lane=>'<button type="button" class="pd-lane" data-pd-unit="'+lane.id+'" aria-pressed="'+(selected===lane.id)+'" data-report="'+(state.report[lane.id]===false?'error':'')+'"><strong>'+E(lane.name)+'</strong><span class="pd-threat">'+E(lane.label)+'</span><span class="pd-enemy-line">'+Array.from({length:lane.enemies},()=>pawn(true)).join('')+'</span><span class="pd-cargo">'+(lane.threat==='incoming'?'<i></i><i></i>':'')+'</span><span class="pd-allies">'+pawn()+pawn()+'</span><span class="pd-order">'+(orderLabels[state.orders[lane.id]]||'Escolha a ordem')+'</span></button>').join('')+'</div>',
    controls:'<div class="pd-orders">'+challenge.orders.map(order=>'<button type="button" class="pd-button" data-pd-order="'+order.id+'"'+(selected===null?' disabled':'')+'>'+icon(order.id==='protect'?'shield':order.id==='advance'?'flag':'ship')+E(order.label)+'</button>').join('')+'</div><div class="pd-action-row"><p>'+(selected===null?'Selecione uma posição da tripulação.':E(round.lanes[selected].hint))+'</p>'+button('execute','Executar manobra',!state.orders.every(Boolean),'pd-primary')+'</div>'};
  }
  function cook(){
   const round=challenge.rounds[state.round],ready=state.ingredients.length===3;
   return {title:round.title,scene:'<div class="pd-recipe"><span>PEDIDO '+(state.round+1)+'</span><strong>'+E(round.title)+'</strong><div>'+round.ingredients.map(id=>'<span data-ready="'+state.ingredients.includes(id)+'">'+icon(id)+E(itemName(id))+'</span>').join('')+'</div></div><div class="pd-stove"><div class="pd-steam"><i></i><i></i><i></i></div><div class="pd-pan">'+state.ingredients.map(id=>icon(id)).join('')+(state.ingredients.length?'':'<span>Monte a receita</span>')+'</div><div class="pd-fire"><i></i><i></i><i></i><i></i><i></i></div></div>',
    controls:'<div class="pd-tray pd-food-tray" aria-label="Ingredientes">'+challenge.items.map(item=>'<button type="button" class="pd-item" data-pd-ingredient="'+item.id+'" aria-pressed="'+state.ingredients.includes(item.id)+'">'+icon(item.id)+'<span>'+E(item.label)+'</span></button>').join('')+'</div><div class="pd-cook-controls"><label class="pd-heat-label">Fogo <output data-pd-heat-value>'+heat+'</output><span>Faixa ideal: '+round.heat.min+'–'+round.heat.max+'</span><span class="pd-heat-meter" style="--heat:'+heat+';--heat-min:'+round.heat.min+'%;--heat-width:'+(round.heat.max-round.heat.min)+'%"><i></i><b data-pd-needle></b></span><input data-pd-heat type="range" min="0" max="100" step="1" value="'+heat+'" aria-label="Regular intensidade do fogo"></label><div class="pd-cooking-actions">'+button('cook',state.cooked?'Ponto perfeito ✓':'Preparar prato',!ready,'pd-primary')+button('serve','Servir pedido',!state.cooked,'pd-primary')+'</div></div>'};
  }
  function carpenter(){
   const piece=challenge.pieces.find(p=>p.id===selected);
   return {title:'Restaure o casco do navio',scene:'<div class="pd-hull">'+challenge.slots.map(slot=>'<button type="button" class="pd-hull-slot" data-pd-slot="'+slot.id+'" data-filled="'+!!state.placements[slot.id]+'" aria-pressed="'+(selectedSlot===slot.id)+'" aria-label="Abertura '+E(slot.label)+(state.placements[slot.id]?', reparada':'')+'"'+(state.placements[slot.id]?' disabled':'')+'>'+shape(slot.cells,!!state.placements[slot.id])+'<strong>'+E(slot.label)+'</strong><small>'+(state.placements[slot.id]?'Reparado ✓':'Encaixe a peça')+'</small></button>').join('')+'</div><div class="pd-shavings" aria-hidden="true"><i></i><i></i><i></i><i></i></div>',
    controls:'<div class="pd-carpenter-controls"><div class="pd-piece-tray" aria-label="Peças de madeira">'+challenge.pieces.map(p=>'<button type="button" class="pd-piece" data-pd-piece="'+p.id+'" aria-pressed="'+(selected===p.id)+'"'+(state.placements.some(x=>x?.piece===p.id)?' disabled':'')+'>'+shape(selected===p.id?rules.rotateCells(p.cells,rotation):p.cells,true)+'<span>'+E(p.label)+'</span></button>').join('')+'</div><div class="pd-piece-actions">'+button('rotate','Girar 90°',!piece)+button('fit',icon('hammer')+'Fixar peça',!piece||selectedSlot===null,'pd-primary')+'<small>Escolha a peça, gire e selecione a abertura.</small></div></div>'};
  }
  function navigator(){
   const directions={north:'↑',east:'→',south:'↓',west:'←'},flowNames={north:'norte',east:'leste',south:'sul',west:'oeste'};
   const points=state.route.map(id=>{const c=challenge.cells[id];return (c.x*100+50)+','+(c.y*100+50);}).join(' ');
   return {title:'Visite os 2 marcos e alcance a bandeira',scene:'<div class="pd-chart"><svg class="pd-route" viewBox="0 0 700 500" preserveAspectRatio="none" aria-hidden="true"><polyline points="'+points+'" fill="none" stroke="#ffe3a2" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/></svg><div class="pd-ocean-grid">'+challenge.cells.map(c=>{
    const checkpoint=challenge.checkpoints.indexOf(c.id),current=state.position===c.id,from=challenge.cells[state.position],neighbor=Math.abs(from.x-c.x)+Math.abs(from.y-c.y)===1;
    const label=(current?'Navio, ':c.id===challenge.goal?'Destino, ':checkpoint>=0?'Marco '+(checkpoint+1)+', ':'')+(c.kind==='storm'?'Tempestade':c.kind==='current'?'Corrente para '+flowNames[c.direction]:'Mar calmo')+', linha '+(c.y+1)+', coluna '+(c.x+1);
    const art=current?icon('ship','pd-boat'):c.id===challenge.goal?icon('flag'):checkpoint>=0?icon('compass'):c.kind==='storm'?icon('storm'):c.kind==='current'?'<span class="pd-current">'+directions[c.direction]+'</span>':'<span class="pd-water-mark">≈</span>';
    return '<button type="button" class="pd-cell" data-pd-cell="'+c.id+'" data-kind="'+c.kind+'" data-neighbor="'+(neighbor&&c.kind!=='storm')+'" data-visited="'+state.route.includes(c.id)+'" aria-label="'+E(label)+'"'+(current?' aria-current="location"':'')+'>'+art+(checkpoint>=0?'<b class="pd-checkpoint-number">'+(checkpoint+1)+'</b>':'')+'</button>';
   }).join('')+'</div></div>',
   controls:'<div class="pd-navigation-summary"><span>'+icon('compass')+'Marcos: <b>'+state.visitedCheckpoints.length+'/2</b></span><span>'+icon('ship')+'Energia: <b>'+(challenge.budget-state.energyUsed)+'/'+challenge.budget+'</b></span></div><div class="pd-action-row"><p>Toque numa casa vizinha. Contra a corrente: 2 de energia. Demais passos: 1.</p><div>'+button('undo','Desfazer',state.route.length===1)+button('confirm','Confirmar rota',state.position!==challenge.goal||state.visitedCheckpoints.length!==2,'pd-primary')+'</div></div>'};
  }
  const scenes={doctor,command,cook,carpenter,navigator};
  function completion(){
   const confirmed=!!receipt;
   const xp=confirmed?receipt.awardedXp:null;
   return '<div class="pd-result"'+(confirmed?' data-pd-complete':'')+'>'+icon(confirmed?'check':'compass')+'<small>'+E(meta.mentor)+' agradece à tripulação!</small><h3>'+(confirmed?'Tarefa diária concluída!':'Desafio resolvido!')+'</h3><p>'+(confirmed?(xp>0?'+'+xp+' XP profissional recebidos':'Nível máximo da profissão alcançado. Tarefa registrada!'):saving?'Registrando tarefa diária…':saveError?'Seu resultado está pronto. Tente registrar novamente.':'Preparando seu resultado…')+'</p><strong class="pd-score">'+Math.max(0,100-state.mistakes*5)+' / 100 pontos</strong><span class="pd-score-note">A pontuação não altera os 50 XP da tarefa.</span><div>'+(saveError?button('retry-save','Registrar resultado novamente',saving,'pd-primary'):'')+button('close',confirmed?'Voltar à minha profissão':'Voltar')+'</div></div>';
  }
  function render(){
   if(destroyed)return;
   const active=host.contains(document.activeElement)?document.activeElement:null;
   const focusAttr=active&&Array.from(active.attributes).find(a=>a.name.startsWith('data-pd-'));
   const finished=state.phase==='complete', scene=finished?null:scenes[profession]();
   const previous=element;
   const wrapper=document.createElement('section');wrapper.className='pd-game';wrapper.dataset.profession=profession;
   wrapper.dataset.motionPaused=String(paused||motionQuery.matches);wrapper.dataset.hidden=String(document.hidden);
   wrapper.style.setProperty('--pd-accent',meta.accent);
   wrapper.innerHTML='<header class="pd-heading"><div><small>TAREFA DIÁRIA · '+E(meta.name)+'</small><h3>'+E(meta.title)+'</h3></div><span class="pd-reward">+50 XP <small>profissional</small></span></header><div class="pd-layout"><main class="pd-main"><div class="pd-progress"><span>'+(finished?'Desafio resolvido':profession==='navigator'?'Rota de navegação':'Etapa '+Math.min(3,state.progress+1)+' de 3')+'</span><span class="pd-progress-pips" aria-label="'+state.progress+' de 3 objetivos">'+[0,1,2].map(i=>'<i data-done="'+(i<state.progress)+'"></i>').join('')+'</span></div><div class="pd-scene"><img class="pd-backdrop" src="assets/ui/profession-daily/scenes/'+profession+'.webp" alt="" width="1672" height="941"><div class="pd-ambient" aria-hidden="true"><i></i><i></i><i></i><i></i></div>'+(finished?completion():'<div class="pd-scene-caption">'+E(scene.title)+'</div><div class="pd-playfield">'+scene.scene+'</div>')+'</div>'+(finished?'':'<div class="pd-controls">'+scene.controls+'</div>')+'<p class="pd-status" data-pd-status data-kind="'+(saveError?'error':state.feedback.kind)+'" role="status" aria-live="polite">'+E(saveError|| (saving?'Registrando tarefa diária…':receipt?'Recompensa registrada. Volte amanhã para um novo desafio.':state.feedback.text))+'</p></main><aside class="pd-mentor"><div class="pd-portrait"><img src="assets/ui/crew/portraits/'+profession+'.webp" alt="'+E(meta.mentor)+'" width="480" height="600"></div><div class="pd-mentor-copy"><small>SEU MENTOR</small><strong>'+E(meta.mentor)+'</strong><p>'+E(meta.objective)+'</p></div><details class="pd-help" open><summary>Como jogar</summary><ol>'+meta.instructions.map(t=>'<li>'+E(t)+'</li>').join('')+'</ol></details></aside></div><footer class="pd-footer"><div>'+button('close','← Minha profissão')+(!finished?button('restart','Reiniciar desafio'):'')+'</div>'+button('motion',motionQuery.matches?'Movimento reduzido':paused?'Ativar animações':'Pausar animações',motionQuery.matches,'pd-motion-toggle')+'</footer>';
   if(previous?.parentNode===host)previous.replaceWith(wrapper);else host.append(wrapper);
   element=wrapper;
   if(active){
    const matching=focusAttr&&[...wrapper.querySelectorAll('['+focusAttr.name+']')].find(n=>n.getAttribute(focusAttr.name)===focusAttr.value&&!n.disabled);
    const fallback=finished?wrapper.querySelector('.pd-result'):wrapper.querySelector('.pd-controls button:not(:disabled),.pd-playfield button:not(:disabled)');
    if(!matching&&fallback?.classList.contains('pd-result'))fallback.tabIndex=-1;
    (matching||fallback)?.focus({preventScroll:true});
   }
  }
  function effect(kind){
   if(!element||motionQuery.matches||paused)return;
   clearTimeout(effectTimer);element.dataset.effect=kind;
   effectTimer=setTimeout(()=>{if(element)delete element.dataset.effect;},650);
  }
  function act(action){
   if(destroyed||state.phase!=='playing')return;
   const before=state.progress,next=rules.applyAction(challenge,state,action);
   if(!next.validAction){state={...state,feedback:{kind:'error',text:'Reinicie o desafio para continuar esta partida.'}};render();return;}
   state=next;actions.push({...action});
   if(state.progress>before){selected=null;selectedSlot=null;rotation=0;heat=50;}
   render();effect(state.feedback.kind==='error'?'error':action.type);
   if(state.phase==='complete')void submit();
  }
  async function submit(){
   if(destroyed||saving||receipt||state.phase!=='complete')return;
   saving=true;saveError='';render();
   try{
    const result=rules.verifySolution(profession,seed,actions);
    if(!result.valid||!result.completed)throw Error('Reinicie a tarefa para preparar um novo resultado.');
    if(typeof options.onComplete!=='function')throw Error('Não foi possível registrar a tarefa. Tente novamente.');
    const confirmation=await options.onComplete(actions.map(a=>({...a})),result);
    if(!confirmation?.completed||!Number.isInteger(confirmation.awardedXp)||confirmation.awardedXp<0||confirmation.awardedXp>50)throw Error('A tarefa ainda não foi confirmada. Tente registrar novamente.');
    if(!destroyed)receipt=confirmation;
   }catch(error){if(!destroyed)saveError=error?.message||'Não foi possível registrar. Confira sua conexão e tente novamente.';}
   finally{saving=false;if(!destroyed){render();if(receipt)effect('complete');}}
  }
  function click(event){
   const node=event.target.closest('button');if(!node||!element?.contains(node)||node.disabled)return;
   const d=node.dataset;
   if(d.pdAction==='close'){if(options.onClose)options.onClose();else destroy();return;}
   if(d.pdAction==='motion'){paused=!paused;render();return;}
   if(d.pdAction==='retry-save'){void submit();return;}
   if(d.pdAction==='restart'){restart();return;}
   if(state.phase!=='playing')return;
   if(d.pdItem!==undefined){selected=d.pdItem;render();return;}
   if(d.pdUnit!==undefined){selected=Number(d.pdUnit);render();return;}
   if(d.pdOrder!==undefined&&selected!==null){act({type:'order',unit:selected,order:d.pdOrder});return;}
   if(d.pdIngredient!==undefined){act({type:state.ingredients.includes(d.pdIngredient)?'remove':'ingredient',item:d.pdIngredient});return;}
   if(d.pdPiece!==undefined){selected=d.pdPiece;rotation=0;render();return;}
   if(d.pdSlot!==undefined){
    if(profession==='doctor'&&selected)act({type:'place',slot:Number(d.pdSlot),item:selected});
    else if(profession==='carpenter'){selectedSlot=Number(d.pdSlot);render();}
    else{state={...state,feedback:{kind:'info',text:'Escolha primeiro um material na bandeja abaixo.'}};render();}
    return;
   }
   if(d.pdCell!==undefined){act({type:'sail',cell:Number(d.pdCell)});return;}
   if(d.pdAction==='rotate'){rotation=(rotation+1)%4;render();effect('rotate');return;}
   if(d.pdAction==='fit'){act({type:'fit',slot:selectedSlot,piece:selected,rotation});return;}
   if(d.pdAction==='cook'){act({type:'cook',heat});return;}
   if(['seal','execute','serve','undo','confirm'].includes(d.pdAction))act({type:d.pdAction});
  }
  function input(event){
   if(!event.target.matches('[data-pd-heat]'))return;
   heat=Math.max(0,Math.min(100,Math.round(Number(event.target.value))));
   element.querySelector('[data-pd-heat-value]').textContent=String(heat);
   element.querySelector('.pd-heat-meter').style.setProperty('--heat',heat);
  }
  function keydown(event){
   if(profession==='navigator'&&state.phase==='playing'&&event.target.matches('[data-pd-cell]')){
    const dir={ArrowUp:[0,-1],ArrowRight:[1,0],ArrowDown:[0,1],ArrowLeft:[-1,0]}[event.key];
    if(dir){event.preventDefault();event.stopPropagation();const from=challenge.cells[state.position],x=from.x+dir[0],y=from.y+dir[1];if(x>=0&&x<challenge.width&&y>=0&&y<challenge.height){act({type:'sail',cell:y*challenge.width+x});element?.querySelector('[data-pd-cell="'+state.position+'"]')?.focus({preventScroll:true});}}
   }
   if(!['Escape','Tab'].includes(event.key))event.stopPropagation();
  }
  function visibility(){if(element)element.dataset.hidden=String(document.hidden);}
  function restart(){if(destroyed||saving||receipt)return;state=rules.createState(challenge);actions=[];selected=null;selectedSlot=null;rotation=0;heat=50;saveError='';render();}
  function destroy(){if(destroyed)return;destroyed=true;clearTimeout(effectTimer);host.removeEventListener('click',click);host.removeEventListener('input',input);host.removeEventListener('keydown',keydown);document.removeEventListener('visibilitychange',visibility);motionQuery.removeEventListener('change',render);element?.remove();element=null;}
  host.addEventListener('click',click);host.addEventListener('input',input);host.addEventListener('keydown',keydown);document.addEventListener('visibilitychange',visibility);motionQuery.addEventListener('change',render);
  render();if(state.phase==='complete')queueMicrotask(()=>void submit());
  return {destroy,restart,snapshot:()=>({profession,seed,actions:actions.map(a=>({...a})),state:JSON.parse(JSON.stringify(state))})};
 }
 root.MareProfessionDailyUI={create};
})(globalThis);
