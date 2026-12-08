/* Deterministic profession challenges shared by the browser and server replay. */
(function(root,factory){
  'use strict';
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else root.MareProfessionDailyRules=factory();
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';

  var rewardXP=50,maxActions=256;
  var professions=Object.freeze(['doctor','command','cook','carpenter','navigator']);
  var metadata={
    doctor:{name:'Médico',title:'Enfermaria da Tripulação',mentor:'Chopper',objective:'Prepare e sele três kits de cuidados para a tripulação.',instructions:['Observe a lista de materiais de cada kit.','Escolha um material e coloque-o no compartimento indicado.','Sele o kit completo para atender o próximo tripulante.'],accent:'#75d6c1'},
    command:{name:'Oficial de Comando',title:'Manobra de Shanks',mentor:'Shanks',objective:'Coordene três manobras e mantenha a tripulação em segurança.',instructions:['Avance quando o caminho estiver livre.','Proteja a carga quando houver uma ameaça se aproximando.','Recue quando a tripulação estiver em desvantagem numérica.','Defina uma ordem para cada posição e execute a manobra.'],accent:'#e6a76e'},
    cook:{name:'Cozinheiro',title:'Serviço do Baratie',mentor:'Sanji',objective:'Prepare três pedidos com os ingredientes e o ponto certos.',instructions:['Leia o pedido e reúna seus três ingredientes.','Ajuste o fogo para dentro da faixa indicada e prepare o prato.','Sirva o pedido pronto. Você pode retirar ingredientes e corrigir o ponto.'],accent:'#f1c46e'},
    carpenter:{name:'Carpinteiro',title:'Reparos do Navio',mentor:'Franky',objective:'Encaixe três peças e restaure o casco do navio.',instructions:['Compare o formato da peça com a abertura no casco.','Gire a peça em quartos de volta até os contornos coincidirem.','Escolha a abertura e encaixe a peça. Uma tentativa incorreta não gasta material.'],accent:'#76c8e7'},
    navigator:{name:'Navegador',title:'Rota da Nami',mentor:'Nami',objective:'Trace uma rota pelos dois marcos e chegue ao destino.',instructions:['Navegue para uma casa vizinha, na horizontal ou vertical.','Visite os dois marcos antes de confirmar a chegada.','Evite tempestades. Entrar contra uma corrente custa 2 de energia; os demais passos custam 1.','Desfaça passos para recuperar energia e ajustar a rota.'],accent:'#83c7ee'}
  };
  Object.keys(metadata).forEach(function(key){Object.freeze(metadata[key].instructions);Object.freeze(metadata[key]);});
  Object.freeze(metadata);

  var medicalItems=[
    {id:'bandage',label:'Bandagens'},{id:'vial',label:'Frasco de tônico'},
    {id:'manual',label:'Manual de cuidados'},{id:'herbs',label:'Ervas medicinais'},{id:'splint',label:'Tala'}
  ];
  var kitchenItems=[
    {id:'fish',label:'Peixe fresco'},{id:'vegetables',label:'Legumes'},{id:'spice',label:'Tempero'},
    {id:'broth',label:'Caldo'},{id:'meat',label:'Carne'},{id:'rice',label:'Arroz'}
  ];
  var hullPieces=[
    {id:'elbow',label:'Cantoneira',cells:[[0,0],[0,1],[1,1]]},
    {id:'tee',label:'Travessa',cells:[[0,0],[1,0],[2,0],[1,1]]},
    {id:'zigzag',label:'Emenda',cells:[[1,0],[2,0],[0,1],[1,1]]}
  ];
  var directions={north:[0,-1],east:[1,0],south:[0,1],west:[-1,0]};
  var responseOrders={open:'advance',incoming:'protect',overrun:'retreat'};

  function copy(value){return JSON.parse(JSON.stringify(value));}
  function integer(value,min,max){return Number.isSafeInteger(value)&&value>=min&&value<=max;}
  function assertInputs(profession,seed){
    if(professions.indexOf(profession)<0)throw new RangeError('Profissão desconhecida.');
    if(!integer(seed,0,0xffffffff))throw new RangeError('A semente deve ser um inteiro de 32 bits sem sinal.');
  }
  function assertChallenge(challenge){
    if(!challenge||challenge.version!==1)throw new TypeError('Desafio inválido.');
    assertInputs(challenge.profession,challenge.seed);
  }
  function normalizeCells(cells){
    var minX=Math.min.apply(null,cells.map(function(p){return p[0];}));
    var minY=Math.min.apply(null,cells.map(function(p){return p[1];}));
    return cells.map(function(p){return [p[0]-minX,p[1]-minY];}).sort(function(a,b){return a[1]-b[1]||a[0]-b[0];});
  }
  function rotateCells(cells,quarterTurns){
    if(!Array.isArray(cells)||!cells.length||!integer(quarterTurns,0,3)||!cells.every(function(p){return Array.isArray(p)&&p.length===2&&Number.isSafeInteger(p[0])&&Number.isSafeInteger(p[1]);}))throw new TypeError('Geometria de peça inválida.');
    var result=cells.map(function(p){return p.slice();});
    for(var i=0;i<quarterTurns;i++)result=result.map(function(p){return [-p[1],p[0]];});
    return normalizeCells(result);
  }
  function travelCost(challenge,fromId,toId){
    var from=challenge.cells[fromId],to=challenge.cells[toId],flow=directions[to.direction];
    return to.kind==='current'&&flow&&flow[0]===from.x-to.x&&flow[1]===from.y-to.y?2:1;
  }
  function navigationChallenge(seed){
    var width=7,height=5;
    // Construct a traversable course first, then add hazards outside it.
    var courses=[
      [28,29,22,15,16,17,10,11,12,5,6],
      [28,21,14,15,16,23,24,25,18,11,12,13,6],
      [28,29,30,23,24,17,18,19,12,13,6]
    ];
    var course=courses[seed%courses.length].map(function(id){
      var x=id%width,y=Math.floor(id/width);
      if(seed&8)x=width-1-x;
      if(seed&16)y=height-1-y;
      return y*width+x;
    });
    var c={width:width,height:height,start:course[0],goal:course[course.length-1],checkpoints:[course[Math.floor(course.length/3)],course[Math.floor(course.length*2/3)]],budget:0,cells:[]};
    for(var id=0;id<width*height;id++)c.cells.push({id:id,x:id%width,y:Math.floor(id/width),kind:'water',direction:null});
    var placed=0;
    for(var i=0;placed<6&&i<width*height;i++){
      var storm=(seed+i*11)%(width*height);
      if(course.indexOf(storm)<0){c.cells[storm].kind='storm';placed++;}
    }
    for(var step=3;step<course.length-1;step+=3){
      var at=c.cells[course[step]],flowIndex=(seed+Math.floor(step/3))%2;
      var direction=flowIndex===1?'east':'north';
      if(seed&8&&direction==='east')direction='west';
      if(seed&16&&direction==='north')direction='south';
      at.kind='current';at.direction=direction;
    }
    var cost=0;
    for(var j=1;j<course.length;j++)cost+=travelCost(c,course[j-1],course[j]);
    c.budget=cost+2;
    return c;
  }
  function createChallenge(profession,seed){
    assertInputs(profession,seed);
    var c={version:1,profession:profession,seed:seed};
    if(profession==='doctor'){
      var kits=[
        {title:'Kit de primeiros cuidados',needs:['bandage','vial','manual']},
        {title:'Kit de apoio no convés',needs:['herbs','bandage','splint']},
        {title:'Kit para a próxima viagem',needs:['vial','herbs','manual']}
      ];
      c.items=copy(medicalItems);c.rounds=[];
      for(var k=0;k<3;k++){
        var kit=copy(kits[(k+seed%3)%3]),offset=Math.floor(seed/3)%3;
        kit.needs=kit.needs.slice(offset).concat(kit.needs.slice(0,offset));c.rounds.push(kit);
      }
    }else if(profession==='command'){
      c.orders=[{id:'advance',label:'Avançar'},{id:'protect',label:'Proteger'},{id:'retreat',label:'Recuar'}];c.rounds=[];
      var threats=['open','incoming','overrun'];
      var descriptions={
        open:{label:'Passagem livre',hint:'Sem inimigos à frente. Avance e conquiste a posição.',allies:2,enemies:0},
        incoming:{label:'Carga exposta',hint:'Uma ameaça se aproxima da carga. Proteja esta posição.',allies:2,enemies:2},
        overrun:{label:'Tripulação cercada',hint:'Os inimigos têm vantagem numérica. Recue para reagrupar.',allies:2,enemies:4}
      };
      var laneNames=['Bombordo','Centro','Estibordo'],roundNames=['Abrir passagem','Proteger a travessia','Reagrupar a frota'];
      for(var r=0;r<3;r++){
        var lanes=[];
        for(var lane=0;lane<3;lane++){
          var threat=threats[(seed+r+lane)%3],details=descriptions[threat];
          lanes.push({id:lane,name:laneNames[lane],threat:threat,label:details.label,hint:details.hint,allies:details.allies,enemies:details.enemies});
        }
        c.rounds.push({title:roundNames[r],lanes:lanes});
      }
    }else if(profession==='cook'){
      var recipes=[
        {id:'grilled-fish',title:'Peixe grelhado',ingredients:['fish','vegetables','spice'],heat:{min:42,max:62}},
        {id:'sea-stew',title:'Ensopado do mar',ingredients:['fish','broth','vegetables'],heat:{min:55,max:75}},
        {id:'captain-plate',title:'Prato do capitão',ingredients:['meat','rice','spice'],heat:{min:35,max:55}}
      ];
      c.items=copy(kitchenItems);c.rounds=[];
      for(var dish=0;dish<3;dish++){
        var recipe=copy(recipes[(dish+seed%3)%3]),heatOffset=(seed%5)*2;
        recipe.heat.min+=heatOffset;recipe.heat.max+=heatOffset;c.rounds.push(recipe);
      }
    }else if(profession==='carpenter'){
      c.pieces=copy(hullPieces);c.slots=[];
      var hullNames=['Proa','Bordo','Popa'];
      for(var slot=0;slot<3;slot++)c.slots.push({id:slot,label:hullNames[slot],cells:rotateCells(hullPieces[(slot+seed%3)%3].cells,(seed+slot)%4)});
    }else{
      Object.assign(c,navigationChallenge(seed));
    }
    return c;
  }
  function createState(challenge){
    assertChallenge(challenge);
    var s={version:1,profession:challenge.profession,seed:challenge.seed,phase:'playing',round:0,progress:0,total:3,mistakes:0,actions:0,feedback:{kind:'info',text:metadata[challenge.profession].objective},validAction:true};
    switch(challenge.profession){
      case 'doctor':case 'carpenter':s.placements=[null,null,null];break;
      case 'command':s.orders=[null,null,null];s.report=[null,null,null];break;
      case 'cook':s.ingredients=[];s.cooked=false;s.heat=null;break;
      case 'navigator':s.route=[challenge.start];s.position=challenge.start;s.energyUsed=0;s.visitedCheckpoints=[];break;
    }
    return s;
  }
  function exactKeys(action,keys){
    if(!action||typeof action!=='object'||Array.isArray(action))return false;
    var prototype=Object.getPrototypeOf(action);
    if(prototype!==Object.prototype&&prototype!==null)return false;
    var actual=Object.keys(action);
    return actual.length===keys.length&&keys.every(function(key){return Object.prototype.hasOwnProperty.call(action,key);});
  }
  function hasItem(items,id){return items.some(function(item){return item.id===id;});}
  function actionAllowed(c,a){
    if(!a||typeof a.type!=='string')return false;
    switch(c.profession){
      case 'doctor':
        return a.type==='seal'?exactKeys(a,['type']):a.type==='place'&&exactKeys(a,['type','slot','item'])&&integer(a.slot,0,2)&&hasItem(c.items,a.item);
      case 'command':
        return a.type==='execute'?exactKeys(a,['type']):a.type==='order'&&exactKeys(a,['type','unit','order'])&&integer(a.unit,0,2)&&hasItem(c.orders,a.order);
      case 'cook':
        if(a.type==='serve')return exactKeys(a,['type']);
        if(a.type==='cook')return exactKeys(a,['type','heat'])&&integer(a.heat,0,100);
        return (a.type==='ingredient'||a.type==='remove')&&exactKeys(a,['type','item'])&&hasItem(c.items,a.item);
      case 'carpenter':return a.type==='fit'&&exactKeys(a,['type','slot','piece','rotation'])&&integer(a.slot,0,2)&&hasItem(c.pieces,a.piece)&&integer(a.rotation,0,3);
      case 'navigator':
        if(a.type==='undo'||a.type==='confirm')return exactKeys(a,['type']);
        return a.type==='sail'&&exactKeys(a,['type','cell'])&&integer(a.cell,0,c.cells.length-1);
    }
    return false;
  }
  function feedback(s,kind,text){s.feedback={kind:kind,text:text};return s;}
  function mistake(s,text){s.mistakes++;return feedback(s,'error',text);}
  function advance(s,text){
    s.progress++;s.round++;
    if(s.progress===s.total){s.phase='complete';return feedback(s,'success','Tarefa concluída! A tripulação agradece.');}
    return feedback(s,'success',text);
  }
  function doctorAction(c,s,a){
    var needs=c.rounds[s.round].needs;
    if(a.type==='place'){
      if(needs[a.slot]!==a.item)return mistake(s,'Este compartimento pede outro material. Confira a lista do kit.');
      s.placements[a.slot]=a.item;return feedback(s,'success','Material organizado no compartimento certo.');
    }
    if(!needs.every(function(item,slot){return s.placements[slot]===item;}))return mistake(s,'Complete os três compartimentos antes de selar o kit.');
    advance(s,'Kit selado! Prepare os materiais do próximo atendimento.');
    if(s.phase==='playing')s.placements=[null,null,null];
    return s;
  }
  function commandAction(c,s,a){
    if(a.type==='order'){
      s.orders[a.unit]=a.order;s.report[a.unit]=null;return feedback(s,'info','Ordem definida. Execute quando as três posições estiverem prontas.');
    }
    s.report=c.rounds[s.round].lanes.map(function(lane){return s.orders[lane.id]===responseOrders[lane.threat];});
    if(!s.report.every(Boolean))return mistake(s,'Ajuste as posições destacadas: avance na passagem livre, proteja a carga e recue em desvantagem.');
    advance(s,'Manobra bem executada! Avalie as novas posições.');
    if(s.phase==='playing'){s.orders=[null,null,null];s.report=[null,null,null];}
    return s;
  }
  function cookAction(c,s,a){
    var recipe=c.rounds[s.round];
    if(a.type==='ingredient'){
      if(s.ingredients.indexOf(a.item)>=0)return mistake(s,'Este ingrediente já está na bancada.');
      if(s.ingredients.length>=recipe.ingredients.length)return mistake(s,'A bancada está cheia. Retire um ingrediente para trocar.');
      s.ingredients.push(a.item);s.cooked=false;s.heat=null;return feedback(s,'info','Ingrediente adicionado. Confira o pedido e o ponto de preparo.');
    }
    if(a.type==='remove'){
      var index=s.ingredients.indexOf(a.item);
      if(index<0)return feedback(s,'info','Este ingrediente não está na bancada.');
      s.ingredients.splice(index,1);s.cooked=false;s.heat=null;return feedback(s,'info','Ingrediente retirado. Você pode ajustar a receita.');
    }
    if(a.type==='cook'){
      s.heat=a.heat;s.cooked=false;
      if(s.ingredients.length!==recipe.ingredients.length||!recipe.ingredients.every(function(item){return s.ingredients.indexOf(item)>=0;}))return mistake(s,'Confira os três ingredientes do pedido antes de preparar.');
      if(a.heat<recipe.heat.min||a.heat>recipe.heat.max)return mistake(s,'Ajuste o fogo para a faixa indicada. Os ingredientes continuam disponíveis.');
      s.cooked=true;return feedback(s,'success','Ponto perfeito! O pedido está pronto para servir.');
    }
    if(!s.cooked)return mistake(s,'Prepare a receita no ponto indicado antes de servir.');
    advance(s,'Pedido servido! O próximo já chegou à cozinha.');
    if(s.phase==='playing'){s.ingredients=[];s.cooked=false;s.heat=null;}
    return s;
  }
  function carpenterAction(c,s,a){
    if(s.placements[a.slot])return mistake(s,'Esta abertura já foi reparada. Escolha uma das restantes.');
    if(s.placements.some(function(p){return p&&p.piece===a.piece;}))return mistake(s,'Esta peça já está fixada no casco. Escolha outra peça.');
    var piece=c.pieces.find(function(p){return p.id===a.piece;});
    if(JSON.stringify(rotateCells(piece.cells,a.rotation))!==JSON.stringify(c.slots[a.slot].cells))return mistake(s,'Os contornos ainda não coincidem. Gire a peça ou escolha outra abertura.');
    s.placements[a.slot]={piece:a.piece,rotation:a.rotation};
    return advance(s,'Peça fixada! Continue o reparo nas aberturas restantes.');
  }
  function updateNavigation(c,s){
    s.position=s.route[s.route.length-1];s.energyUsed=0;
    for(var i=1;i<s.route.length;i++)s.energyUsed+=travelCost(c,s.route[i-1],s.route[i]);
    s.visitedCheckpoints=c.checkpoints.filter(function(cell){return s.route.indexOf(cell)>=0;});
    s.progress=s.visitedCheckpoints.length+(s.position===c.goal?1:0);
  }
  function navigatorAction(c,s,a){
    if(a.type==='undo'){
      if(s.route.length===1)return feedback(s,'info','Você está no ponto de partida. Escolha uma casa vizinha.');
      s.route.pop();updateNavigation(c,s);return feedback(s,'info','Último passo desfeito. A energia foi recuperada.');
    }
    if(a.type==='confirm'){
      if(s.position!==c.goal)return mistake(s,'Chegue ao destino para confirmar a rota.');
      if(s.visitedCheckpoints.length!==c.checkpoints.length)return mistake(s,'A rota precisa passar pelos dois marcos. Desfaça passos e ajuste o caminho.');
      if(s.energyUsed>c.budget)return mistake(s,'A rota excedeu a energia disponível. Desfaça passos para ajustar.');
      s.phase='complete';s.progress=s.total;s.round=s.total;return feedback(s,'success','Rota confirmada! A tripulação chegou ao destino.');
    }
    var from=c.cells[s.position],to=c.cells[a.cell];
    if(Math.abs(from.x-to.x)+Math.abs(from.y-to.y)!==1)return mistake(s,'Escolha uma casa vizinha na horizontal ou na vertical.');
    if(to.kind==='storm')return mistake(s,'Tempestade à frente! Procure uma passagem segura.');
    if(s.energyUsed+travelCost(c,s.position,a.cell)>c.budget)return mistake(s,'Energia insuficiente. Desfaça passos e procure uma rota mais curta.');
    s.route.push(a.cell);updateNavigation(c,s);
    if(s.position===c.goal)return feedback(s,'info',s.visitedCheckpoints.length===2?'Destino alcançado! Confirme a rota para concluir.':'Destino alcançado, mas ainda faltam marcos na rota.');
    return feedback(s,'success',c.checkpoints.indexOf(a.cell)>=0?'Marco visitado! Continue em direção ao destino.':'Rota atualizada. Observe os marcos, as correntes e a energia.');
  }
  function applyAction(challenge,state,action){
    assertChallenge(challenge);
    var stateMatches=state&&state.version===1&&state.profession===challenge.profession&&state.seed===challenge.seed;
    var s=stateMatches?copy(state):createState(challenge);
    s.validAction=true;
    if(!stateMatches||!integer(s.actions,0,maxActions)||s.phase!=='playing'||s.actions>=maxActions||!actionAllowed(challenge,action)){
      s.validAction=false;return feedback(s,'error','Ação inválida para esta partida.');
    }
    s.actions++;
    switch(challenge.profession){
      case 'doctor':return doctorAction(challenge,s,action);
      case 'command':return commandAction(challenge,s,action);
      case 'cook':return cookAction(challenge,s,action);
      case 'carpenter':return carpenterAction(challenge,s,action);
      case 'navigator':return navigatorAction(challenge,s,action);
    }
    return s;
  }
  function verifySolution(profession,seed,actions){
    var state=null;
    function invalid(reason){return {valid:false,completed:false,score:0,actions:state?state.actions:0,state:state,reason:reason};}
    try{
      assertInputs(profession,seed);
      if(!Array.isArray(actions)||actions.length>maxActions)return invalid('invalid-actions');
      var challenge=createChallenge(profession,seed);state=createState(challenge);
      for(var i=0;i<actions.length;i++){
        state=applyAction(challenge,state,actions[i]);
        if(!state.validAction)return invalid('invalid-action');
      }
      return {valid:true,completed:state.phase==='complete',score:Math.max(0,100-state.mistakes*5),actions:state.actions,state:state,reason:null};
    }catch(error){return invalid('invalid-challenge');}
  }

  return Object.freeze({rewardXP:rewardXP,maxActions:maxActions,professions:professions,metadata:metadata,createChallenge:createChallenge,createState:createState,applyAction:applyAction,verifySolution:verifySolution,rotateCells:rotateCells});
});
