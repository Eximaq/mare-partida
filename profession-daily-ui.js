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
  const {host,profession,seed}=options,rules=root.MareProfessionDailyRules;
  const version=options.version??(typeof options.onAction==='function'?2:1);
  const meta=rules?.getMetadata?.(profession,version)||rules?.metadata[profession];
  if(!host||!meta)throw Error('Profissão indisponível.');
  const challenge=rules.createChallenge(profession,seed,version),motionQuery=root.matchMedia('(prefers-reduced-motion: reduce)');
  const accents={doctor:'#38d6b4',command:'#f06b6b',cook:'#f7bc4b',carpenter:'#a58aff',navigator:'#55baff'};
  let state=rules.createState(challenge),actions=[],selected=null,selectedSlot=null,rotation=0,heat=50;
  let destroyed=false,saving=false,waiting=false,receipt=null,saveError='',notice='',paused=false,element=null,effectTimer=null,pendingAction=null,confirmEnding=false;
  const verify=log=>rules.verifySolution(profession,seed,log,version);
  if(Array.isArray(options.actions)&&options.actions.length){
   const proof=verify(options.actions);
   if(!proof.valid)throw Error('Não foi possível restaurar a tentativa. Atualize sua profissão.');
   state=proof.state;actions=options.actions.map(a=>({...a}));
   if(Number.isFinite(state.heat))heat=state.heat;
  }
  const terminal=()=>!!receipt?.completed||state.phase!=='playing';
  const score=()=>Math.max(0,Math.min(100,Number(receipt?.score??state.score??(state.phase==='complete'?100:0))||0));
  const itemName=id=>challenge.items?.find(item=>item.id===id)?.label||id;
  const blocked=()=>waiting||saving||!!pendingAction||confirmEnding;
  const button=(action,text,disabled=false,extra='')=>'<button type="button" class="pd-button '+extra+'" data-pd-action="'+action+'"'+(disabled?' disabled':'')+'>'+text+'</button>';
  const help='<button type="button" class="hud-help-trigger" data-hud-help="profession-game-help" aria-label="Como jogar e regras da tentativa" aria-haspopup="dialog" aria-controls="hudContextHelp" aria-expanded="false"><span aria-hidden="true">?</span></button>';
  function helpContent(){
   return '<template id="profession-game-help" data-hud-help-title="'+E(meta.title)+'"><p>'+E(meta.objective)+'</p><ol>'+meta.instructions.map(text=>'<li>'+E(text)+'</li>').join('')+'</ol><p>Uma tentativa por dia. Fechar esta janela permite continuar a mesma atividade. Não é possível reiniciar a tentativa.</p><p>'+(version===1?'Esta tentativa foi iniciada nas regras anteriores. Suas ações originais estão preservadas e a conclusão concede até 50 XP.':'O desempenho válido determina a recompensa: 60% rende 30 dos 50 XP possíveis. Decisões confirmadas, erros, materiais e energia gastos permanecem na tentativa.')+'</p><p>As animações podem ser pausadas sem alterar as regras do desafio.</p></template>';
  }
  function stock(id){return state.stock&&Number.isFinite(state.stock[id])?'<small class="pd-stock">'+state.stock[id]+' disponíveis</small>':'';}
  function doctor(){
   const round=challenge.rounds[state.round];
   return {title:round.title,scene:'<div class="pd-kits">'+round.needs.map((item,i)=>{
    const placed=state.placements[i],label=version===1?itemName(item):(round.steps?.[i]||'Cuidado '+(i+1));
    return '<button type="button" class="pd-kit-slot" data-pd-slot="'+i+'" data-filled="'+!!placed+'" aria-label="Compartimento '+(i+1)+': '+E(label)+(placed?', '+E(itemName(placed)):'')+'"><span class="pd-slot-number">'+(i+1)+'</span>'+icon(placed||(version===1?item:'manual'))+'<strong>'+E(placed?itemName(placed):label)+'</strong><small>'+(placed?'Selecionado':version===1?'Coloque aqui':'Escolha o material')+'</small></button>';
   }).join('')+'</div>',controls:'<div class="pd-tray" aria-label="Materiais do kit">'+challenge.items.map(item=>'<button type="button" class="pd-item" data-pd-item="'+item.id+'" aria-pressed="'+(selected===item.id)+'" aria-label="'+E(item.label)+(item.description?'. '+E(item.description):'')+'"'+(state.stock?.[item.id]===0?' disabled':'')+'>'+icon(item.id)+'<span>'+E(item.label)+'</span>'+(item.role?'<small class="pd-item-role">'+E(item.role)+'</small>':'')+stock(item.id)+'</button>').join('')+'</div><div class="pd-action-row"><p>'+E(round.brief||'Organize os cuidados antes de selar o kit.')+'</p>'+button('seal','Selar kit',version===1&&!state.placements.every(Boolean),'pd-primary')+'</div>'};
  }
  function command(){
   const round=challenge.rounds[state.round];
   return {title:round.title,scene:'<div class="pd-lanes">'+round.lanes.map(lane=>'<button type="button" class="pd-lane" data-pd-unit="'+lane.id+'" aria-pressed="'+(selected===lane.id)+'"><strong>'+E(lane.name)+'</strong><span class="pd-threat">'+E(lane.label)+'</span><span class="pd-enemy-line">'+pawn(true)+'<b>'+lane.enemies+(lane.reinforcements?' + '+lane.reinforcements:'')+'</b></span><span class="pd-cargo">'+(lane.cargo||lane.threat==='incoming'?'<i></i><i></i><span>Carga</span>':'')+'</span><span class="pd-allies">'+pawn()+'<b>'+lane.allies+(lane.cover?' + '+lane.cover:'')+'</b></span><span class="pd-order">'+(orderLabels[state.orders[lane.id]]||'Escolha a ordem')+'</span></button>').join('')+'</div>',
    controls:'<div class="pd-orders">'+challenge.orders.map(order=>'<button type="button" class="pd-button" data-pd-order="'+order.id+'"'+(selected===null?' disabled':'')+'>'+icon(order.id==='protect'?'shield':order.id==='advance'?'flag':'ship')+E(order.label)+'</button>').join('')+'</div><div class="pd-action-row"><p>'+(selected===null?'Selecione uma posição para definir a ordem.':E(round.lanes.find(lane=>lane.id===selected)?.hint||''))+'</p>'+button('execute','Executar manobra',!state.orders.every(Boolean),'pd-primary')+'</div>'};
  }
  function cook(){
   const round=challenge.rounds[state.round],ready=version>=2||state.ingredients.length===3,locked=version>=2&&state.cooked;
   return {title:round.title,scene:'<div class="pd-recipe"><strong>'+E(round.title)+'</strong><div>'+round.ingredients.map((id,i)=>'<span data-ready="'+state.ingredients.includes(id)+'">'+icon(id)+'<span>'+(version>=2?(i+1)+'. ':'')+E(itemName(id))+'</span></span>').join('')+'</div></div><div class="pd-stove"><div class="pd-steam"><i></i><i></i><i></i></div><div class="pd-pan">'+state.ingredients.map(id=>icon(id)).join('')+(state.ingredients.length?'':'<span>Monte a receita</span>')+'</div><div class="pd-fire"><i></i><i></i><i></i><i></i><i></i></div></div>',
    controls:'<div class="pd-tray pd-food-tray" aria-label="Ingredientes">'+challenge.items.map(item=>'<button type="button" class="pd-item" data-pd-ingredient="'+item.id+'" aria-pressed="'+state.ingredients.includes(item.id)+'"'+(locked||state.stock?.[item.id]===0&&!state.ingredients.includes(item.id)?' disabled':'')+'>'+icon(item.id)+'<span>'+E(item.label)+'</span>'+(item.role?'<small class="pd-item-role">'+E(item.role)+'</small>':'')+stock(item.id)+'</button>').join('')+'</div><div class="pd-cook-controls"><label class="pd-heat-label">Fogo <output data-pd-heat-value>'+heat+'</output><span>Faixa indicada: '+round.heat.min+'–'+round.heat.max+'</span><span class="pd-heat-meter" style="--heat:'+heat+';--heat-min:'+round.heat.min+'%;--heat-width:'+(round.heat.max-round.heat.min)+'%"><i></i><b data-pd-needle></b></span><input data-pd-heat type="range" min="0" max="100" step="1" value="'+heat+'" aria-label="Regular intensidade do fogo"'+(locked?' disabled':'')+'></label><div class="pd-cooking-actions">'+button('cook',state.cooked?'Prato preparado':'Preparar prato',!ready||locked,'pd-primary')+button('serve','Servir pedido',!state.cooked,'pd-primary')+'</div></div>'};
  }
  function carpenter(){
   const piece=challenge.pieces.find(p=>p.id===selected);
   return {title:'Restaure o casco do navio',scene:'<div class="pd-hull">'+challenge.slots.map(slot=>{
    const placement=state.placements[slot.id],correct=placement&&(placement.correct!==false);
    return '<button type="button" class="pd-hull-slot" data-pd-slot="'+slot.id+'" data-filled="'+!!placement+'" data-correct="'+!!correct+'" aria-pressed="'+(selectedSlot===slot.id)+'" aria-label="Abertura '+E(slot.label)+(placement?', decisão confirmada':'')+'"'+(placement?' disabled':'')+'>'+shape(slot.cells,!!correct)+'<strong>'+E(slot.label)+'</strong><small>'+(placement?(correct?'Reparado ✓':'Material utilizado'):'Encaixe a peça')+'</small></button>';
   }).join('')+'</div><div class="pd-shavings" aria-hidden="true"><i></i><i></i><i></i><i></i></div>',
    controls:'<div class="pd-carpenter-controls"><div class="pd-piece-tray" aria-label="Peças de madeira">'+challenge.pieces.map(p=>'<button type="button" class="pd-piece" data-pd-piece="'+p.id+'" aria-pressed="'+(selected===p.id)+'"'+(state.usedPieces?.includes(p.id)||state.placements.some(x=>x?.piece===p.id)?' disabled':'')+'>'+shape(selected===p.id?rules.rotateCells(p.cells,rotation):p.cells,true)+'<span>'+E(p.label)+'</span></button>').join('')+'</div><div class="pd-piece-actions">'+button('rotate','Girar 90°',!piece)+button('fit','Fixar peça',!piece||selectedSlot===null,'pd-primary')+'<small>Fixar consome o material escolhido.</small></div></div>'};
  }
  function navigator(){
   const directions={north:'↑',east:'→',south:'↓',west:'←'},flowNames={north:'norte',east:'leste',south:'sul',west:'oeste'};
   const route=state.route||state.path||[],points=route.map(id=>{const c=challenge.cells[id];return (c.x*100+50)+','+(c.y*100+50);}).join(' ');
   return {title:'Visite os marcos e alcance a bandeira',scene:'<div class="pd-chart"><svg class="pd-route" viewBox="0 0 700 500" preserveAspectRatio="none" aria-hidden="true"><polyline points="'+points+'" fill="none" stroke="#ffe3a2" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/></svg><div class="pd-ocean-grid">'+challenge.cells.map(c=>{
    const checkpoint=challenge.checkpoints.indexOf(c.id),current=state.position===c.id,from=challenge.cells[state.position],neighbor=Math.abs(from.x-c.x)+Math.abs(from.y-c.y)===1;
    const label=(current?'Navio, ':c.id===challenge.goal?'Destino, ':checkpoint>=0?'Marco '+(checkpoint+1)+', ':'')+(c.kind==='storm'?'Tempestade':c.kind==='current'?'Corrente para '+flowNames[c.direction]:'Mar calmo')+', linha '+(c.y+1)+', coluna '+(c.x+1);
    const art=current?icon('ship','pd-boat'):c.id===challenge.goal?icon('flag'):checkpoint>=0?icon('compass'):c.kind==='storm'?icon('storm'):c.kind==='current'?'<span class="pd-current">'+directions[c.direction]+'</span>':'<span class="pd-water-mark">≈</span>';
    return '<button type="button" class="pd-cell" data-pd-cell="'+c.id+'" data-kind="'+c.kind+'" data-neighbor="'+(neighbor&&c.kind!=='storm')+'" data-visited="'+route.includes(c.id)+'" aria-label="'+E(label)+'"'+(current?' aria-current="location"':'')+'>'+art+(c.kind==='current'&&(current||checkpoint>=0)?'<span class="pd-current-indicator" aria-hidden="true">'+directions[c.direction]+'</span>':'')+(checkpoint>=0?'<b class="pd-checkpoint-number">'+(checkpoint+1)+'</b>':'')+'</button>';
   }).join('')+'</div></div>',controls:'<div class="pd-navigation-summary"><span>Marcos: <b>'+state.visitedCheckpoints.length+'/2</b></span><span>Energia: <b>'+Math.max(0,challenge.budget-state.energyUsed)+'/'+challenge.budget+'</b></span></div><div class="pd-navigation-actions"><nav class="pd-directions" aria-label="Mover o navio">'+Object.entries(directions).map(([direction,label])=>'<button type="button" class="pd-button" data-pd-nav="'+direction+'" aria-label="Navegar para '+flowNames[direction]+'">'+label+'</button>').join('')+'</nav>'+(version===1?button('undo','Desfazer passo',route.length<=1):'')+button('confirm','Confirmar chegada',state.position!==challenge.goal||state.visitedCheckpoints.length!==2,'pd-primary')+'</div><p class="pd-navigation-note">'+(version===1?'A navegação desta tentativa mantém as regras anteriores.':'Voltar a uma casa anterior também consome energia.')+'</p>'};
  }
  const scenes={doctor,command,cook,carpenter,navigator};
  function resourceLine(){
   if(version===1)return '';
   if(profession==='command')return 'Proteções: '+state.protectionLeft+' · Custo: '+(challenge.rounds[state.round]?.protectionCost||0)+' · Integridade: '+state.integrity;
   if(profession==='carpenter')return 'Materiais: '+state.materialsLeft+' · Integridade: '+state.integrity;
   return '';
  }
  function completion(){
   const confirmed=receipt?.completed===true,earned=Number(receipt?.earnedXp??(version===1&&state.phase==='complete'?50:Math.floor(score()/2))),xp=confirmed?receipt.awardedXp:null;
   const outcome=receipt?.outcome||state.phase,perfect=outcome==='complete';
   const title=confirmed?(perfect?'Atividade concluída':'Tentativa encerrada'):'Registrando resultado';
   const credit=confirmed?(xp>0?'+'+xp+' XP profissional':earned>0?'Profissão no nível máximo':'Nenhum XP nesta tentativa'):saving?'Aguarde a confirmação do servidor.':'Seu progresso está preservado.';
   return '<section class="pd-result"'+(confirmed?' data-pd-complete':'')+' data-outcome="'+E(outcome)+'"><h3>'+title+'</h3><div class="pd-result-values"><strong class="pd-score">'+score()+'<small> / 100</small><span>Desempenho</span></strong><div><strong class="pd-earned">'+E(credit)+'</strong>'+(confirmed&&earned>xp&&xp>0?'<small>Limite de XP da profissão aplicado.</small>':'')+'</div></div><p>'+(confirmed?(score()===0&&!perfect&&earned===0&&xp===0?'A tentativa terminou sem progresso válido.':'O desempenho obtido foi registrado.'):(saveError?'Não foi possível confirmar. Registre novamente a mesma tentativa.':'O resultado só é concluído após a confirmação.'))+'</p><span class="pd-score-note">'+(confirmed?'Nova atividade no próximo dia.':'Não é necessário refazer a atividade.')+'</span><div>'+(saveError?button('retry-save','Registrar resultado',saving,'pd-primary'):'')+button('close','Minha profissão')+'</div></section>';
  }
  function render(){
   if(destroyed)return;
   const active=host.contains(document.activeElement)?document.activeElement:null;
   const focusAttr=active&&Array.from(active.attributes).find(a=>a.name.startsWith('data-pd-'));
   const finished=terminal(),scene=finished?null:scenes[profession](),round=Math.min(3,(Number(state.round)||0)+1);
   const previous=element,wrapper=document.createElement('section');wrapper.className='pd-game';wrapper.dataset.profession=profession;
   wrapper.dataset.motionPaused=String(paused||motionQuery.matches);wrapper.dataset.hidden=String(document.hidden);wrapper.dataset.pending=String(waiting||saving);
   wrapper.style.setProperty('--pd-accent',accents[profession]||meta.accent);
   const progress=finished?'Resultado':profession==='navigator'?'Marcos em ordem':'Etapa '+round+' de 3';
   const pips=[0,1,2].map(i=>'<i data-done="'+(i<(Number(state.round)||Number(state.progress)||0))+'" aria-hidden="true"></i>').join('');
   const status=saveError||notice||(waiting?'Confirmando sua ação…':saving?'Registrando resultado…':receipt?'Tentativa registrada.':state.feedback?.text||'');
   const ending=confirmEnding?'<div class="pd-end-confirm" role="alert"><p>Encerrar com '+score()+'% de desempenho? A tentativa de hoje será utilizada.</p><div>'+button('cancel-end','Continuar atividade')+button('confirm-end','Encerrar e registrar',saving,'pd-danger')+'</div></div>':'';
   wrapper.innerHTML='<header class="pd-heading"><div><small>'+E(meta.name)+'</small><h3>'+E(meta.title)+'</h3></div><div class="pd-heading-actions"><span class="pd-reward">Até 50 XP</span>'+help+'</div></header>'+helpContent()+'<div class="pd-layout"><main class="pd-main"><div class="pd-progress"><span>'+progress+'</span><span class="pd-progress-pips" aria-label="'+progress+'">'+pips+'</span><strong class="pd-live-score">'+score()+'%</strong></div>'+(!finished&&resourceLine()?'<p class="pd-resources">'+resourceLine()+'</p>':'')+'<div class="pd-scene"><img class="pd-backdrop" src="assets/ui/profession-daily/scenes/'+profession+'.webp" alt="" width="1672" height="941"><div class="pd-ambient" aria-hidden="true"><i></i><i></i><i></i></div>'+(finished?completion():'<div class="pd-scene-caption">'+E(scene.title)+'</div><div class="pd-playfield">'+scene.scene+'</div>')+'</div>'+(finished?'':'<div class="pd-controls">'+scene.controls+'</div>')+'<p class="pd-status" data-pd-status data-kind="'+(saveError?'error':notice?'info':state.feedback?.kind||'info')+'" role="status" aria-live="polite">'+E(status)+'</p>'+(pendingAction&&!waiting?'<div class="pd-sync-actions">'+button('retry-step','Confirmar ação novamente',false,'pd-primary')+'<small>O progresso confirmado permanece salvo.</small></div>':'')+'</main></div>'+ending+'<footer class="pd-footer"><div>'+button('close','Minha profissão')+(!finished?button('end','Encerrar tentativa',waiting||saving||!!pendingAction||confirmEnding,'pd-end'):'')+'</div>'+button('motion',motionQuery.matches?'Movimento reduzido':paused?'Ativar animações':'Pausar animações',motionQuery.matches,'pd-motion-toggle')+'</footer>';
   if(blocked())for(const control of wrapper.querySelectorAll('.pd-playfield button,.pd-controls button,.pd-controls input'))control.disabled=true;
   if(previous?.parentNode===host)previous.replaceWith(wrapper);else host.append(wrapper);
   element=wrapper;root.MareHudHelp?.refresh(host);
   if(active){
    const matching=focusAttr&&[...wrapper.querySelectorAll('['+focusAttr.name+']')].find(n=>n.getAttribute(focusAttr.name)===focusAttr.value&&!n.disabled);
    const fallback=finished?wrapper.querySelector('.pd-result'):wrapper.querySelector('.pd-controls button:not(:disabled),.pd-playfield button:not(:disabled),[data-pd-action="close"]');
    if(!matching&&fallback?.classList.contains('pd-result'))fallback.tabIndex=-1;
    (matching||fallback)?.focus({preventScroll:true});
   }
  }
  function effect(kind){if(!element||motionQuery.matches||paused)return;clearTimeout(effectTimer);element.dataset.effect=kind;effectTimer=setTimeout(()=>{if(element)delete element.dataset.effect;},650);}
  function update(snapshot){
   if(destroyed||!snapshot)return false;
   const previousView=JSON.stringify([actions,receipt?.completed,receipt?.score,receipt?.earnedXp,receipt?.awardedXp,receipt?.outcome,!!pendingAction,confirmEnding,saveError]);
   const daily=snapshot.professionDaily||snapshot,log=daily.attempt?.actions;
   if(Array.isArray(log)){
    if(log.length<actions.length||daily.attempt.seed!==undefined&&daily.attempt.seed!==seed)return false;
    const proof=verify(log);if(!proof.valid)return false;
    const changed=JSON.stringify(actions)!==JSON.stringify(log),previousRound=state.round;
    state=proof.state;actions=log.map(a=>({...a}));
    if(changed){notice='';saveError='';if(state.round!==previousRound){selected=null;selectedSlot=null;rotation=0;heat=50;}if(Number.isFinite(state.heat)&&state.cooked)heat=state.heat;}
    if(pendingAction&&log.length>pendingAction.sequence)pendingAction=null;
   }
   if(daily.completed===true&&Number.isInteger(daily.awardedXp)&&daily.awardedXp>=0&&daily.awardedXp<=50){receipt=daily;pendingAction=null;confirmEnding=false;saveError='';}
   const nextView=JSON.stringify([actions,receipt?.completed,receipt?.score,receipt?.earnedXp,receipt?.awardedXp,receipt?.outcome,!!pendingAction,confirmEnding,saveError]);
   if(previousView!==nextView)render();return true;
  }
  async function sendStep(){
   if(destroyed||waiting||!pendingAction)return;
   const submitted=pendingAction;waiting=true;saveError='';notice='';render();
   try{
    const snapshot=await options.onAction({...submitted.action},submitted.sequence);
    if(destroyed)return;
    if(!Array.isArray((snapshot?.professionDaily||snapshot)?.attempt?.actions)||(snapshot.professionDaily||snapshot).attempt.actions.length<=submitted.sequence||!update(snapshot))throw Error('A ação ainda não foi confirmada. Consulte a conexão e confirme novamente.');
    pendingAction=null;effect(state.feedback?.kind==='error'?'error':submitted.action.type);
   }catch(error){if(!destroyed)saveError=error?.message||'Não foi possível confirmar a ação.';}
   finally{waiting=false;if(!destroyed){render();if(terminal()&&!receipt&&!pendingAction)void submit();}}
  }
  function act(action){
   if(destroyed||blocked()||terminal())return;
   const next=rules.applyAction(challenge,state,action);
   if(!next.validAction){notice=next.feedback?.text||'Essa ação não está disponível nesta etapa.';render();return;}
   if(typeof options.onAction==='function'){pendingAction={action:{...action},sequence:actions.length};void sendStep();return;}
   if(version>=2){saveError='Conecte-se ao servidor para registrar esta tentativa.';render();return;}
   const before=state.round;state=next;actions.push({...action});notice='';
   if(state.round!==before){selected=null;selectedSlot=null;rotation=0;heat=50;}
   render();effect(state.feedback?.kind==='error'?'error':action.type);if(terminal())void submit();
  }
  async function submit(voluntary=false){
   if(destroyed||saving||waiting||pendingAction||receipt||!terminal()&&!voluntary)return;
   saving=true;saveError='';confirmEnding=false;render();
   try{
    if(typeof options.onComplete!=='function')throw Error('Não foi possível registrar a tentativa. Confira sua conexão.');
    const confirmation=await options.onComplete(actions.map(a=>({...a})),verify(actions),{voluntary});
    if(!confirmation?.completed||!Number.isInteger(confirmation.awardedXp)||confirmation.awardedXp<0||confirmation.awardedXp>50)throw Error('O servidor ainda não confirmou. Registre novamente a mesma tentativa.');
    if(!destroyed){update(confirmation);receipt=confirmation;}
   }catch(error){if(!destroyed)saveError=error?.message||'Não foi possível registrar o resultado.';}
   finally{saving=false;if(!destroyed){render();if(receipt)effect('complete');}}
  }
  function sail(direction){const offsets={north:[0,-1],east:[1,0],south:[0,1],west:[-1,0]},delta=offsets[direction];if(!delta)return;const from=challenge.cells[state.position],x=from.x+delta[0],y=from.y+delta[1];if(x>=0&&x<challenge.width&&y>=0&&y<challenge.height)act({type:'sail',cell:y*challenge.width+x});}
  function click(event){
   const node=event.target.closest('button');if(!node||!element?.contains(node)||node.disabled)return;const d=node.dataset;
   if(d.pdAction==='close'){if(options.onClose)options.onClose();else destroy();return;}
   if(d.pdAction==='motion'){paused=!paused;render();return;}
   if(d.pdAction==='retry-save'){void submit(true);return;}
   if(d.pdAction==='retry-step'){void sendStep();return;}
   if(d.pdAction==='cancel-end'){confirmEnding=false;render();return;}
   if(d.pdAction==='confirm-end'){void submit(true);return;}
   if(blocked()||terminal())return;
   if(d.pdAction==='end'){confirmEnding=true;render();element.querySelector('[data-pd-action="cancel-end"]')?.focus();return;}
   if(d.pdItem!==undefined){selected=d.pdItem;render();return;}
   if(d.pdUnit!==undefined){selected=Number(d.pdUnit);render();return;}
   if(d.pdOrder!==undefined&&selected!==null){act({type:'order',unit:selected,order:d.pdOrder});return;}
   if(d.pdIngredient!==undefined){act({type:state.ingredients.includes(d.pdIngredient)?'remove':'ingredient',item:d.pdIngredient});return;}
   if(d.pdPiece!==undefined){selected=d.pdPiece;rotation=0;render();return;}
   if(d.pdSlot!==undefined){
    if(profession==='doctor'&&selected)act({type:'place',slot:Number(d.pdSlot),item:selected});
    else if(profession==='carpenter'){selectedSlot=Number(d.pdSlot);render();}
    else{notice='Escolha primeiro um material na bandeja.';render();}return;
   }
   if(d.pdCell!==undefined){act({type:'sail',cell:Number(d.pdCell)});return;}
   if(d.pdNav!==undefined){sail(d.pdNav);return;}
   if(d.pdAction==='rotate'){rotation=(rotation+1)%4;render();return;}
   if(d.pdAction==='fit'){act({type:'fit',slot:selectedSlot,piece:selected,rotation});return;}
   if(d.pdAction==='cook'){act({type:'cook',heat});return;}
   if(d.pdAction==='undo'&&version===1){act({type:'undo'});return;}
   if(['seal','execute','serve','confirm'].includes(d.pdAction))act({type:d.pdAction});
  }
  function input(event){if(!event.target.matches('[data-pd-heat]')||blocked()||terminal())return;heat=Math.max(0,Math.min(100,Math.round(Number(event.target.value))));element.querySelector('[data-pd-heat-value]').textContent=String(heat);element.querySelector('.pd-heat-meter').style.setProperty('--heat',heat);}
  function keydown(event){
   if(profession==='navigator'&&!terminal()&&event.target.matches('[data-pd-cell]')){const direction={ArrowUp:'north',ArrowRight:'east',ArrowDown:'south',ArrowLeft:'west'}[event.key];if(direction){event.preventDefault();event.stopPropagation();sail(direction);}}
   if(!['Escape','Tab'].includes(event.key))event.stopPropagation();
  }
  function visibility(){if(element)element.dataset.hidden=String(document.hidden);}
  function destroy(){if(destroyed)return;destroyed=true;clearTimeout(effectTimer);root.MareHudHelp?.close(host);host.removeEventListener('click',click);host.removeEventListener('input',input);host.removeEventListener('keydown',keydown);document.removeEventListener('visibilitychange',visibility);motionQuery.removeEventListener('change',render);element?.remove();element=null;}
  host.addEventListener('click',click);host.addEventListener('input',input);host.addEventListener('keydown',keydown);document.addEventListener('visibilitychange',visibility);motionQuery.addEventListener('change',render);
  render();if(terminal())queueMicrotask(()=>void submit());
  return {destroy,update,snapshot:()=>({profession,seed,version,actions:actions.map(a=>({...a})),state:JSON.parse(JSON.stringify(state))})};
 }
 root.MareProfessionDailyUI={create};
})(globalThis);
