/* Deterministic profession challenges shared by the browser and server replay. */
(function(root,factory){
  'use strict';
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else root.MareProfessionDailyRules=factory();
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';

  // Version 1 stays unchanged for attempts issued before the new rules.
  var legacy=(function(){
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
  })();

  var rewardXP=50,maxActions=256,maxPoints=900;
  var professions=legacy.professions;
  var directionVectors={north:[0,-1],east:[1,0],south:[0,1],west:[-1,0]};
  var metadata={
    doctor:{name:'Médico',title:'Enfermaria da Tripulação',mentor:'Chopper',objective:'Atenda três solicitações com o estoque limitado da enfermaria.',instructions:['Leia a solicitação e respeite a sequência de cuidados.','Escolha os materiais para os três compartimentos; editar o kit ainda não consome estoque.','Selar avalia e consome o kit definitivamente, mesmo quando ele está incorreto.','Cada parte correta rende desempenho. Um atendimento encerrado não pode ser refeito.'],accent:'#38d6b4'},
    command:{name:'Oficial de Comando',title:'Manobra de Shanks',mentor:'Shanks',objective:'Coordene três manobras e preserve os recursos da tripulação.',instructions:['Compare inimigos + reforços com aliados + cobertura. Em desvantagem, recue.','Se a força permite resistir e há carga sob ameaça, proteja; nas demais situações, avance.','Proteções são limitadas e cada manobra informa seu custo. Uma proteção desperdiçada fará falta depois.','Revise as três ordens antes de executar. A manobra executada não pode ser refeita.'],accent:'#f06b6b'},
    cook:{name:'Cozinheiro',title:'Serviço do Baratie',mentor:'Sanji',objective:'Sirva três pedidos respeitando sequência, estoque e ponto de preparo.',instructions:['Adicione os três ingredientes na sequência do pedido. Você pode reorganizar antes de preparar.','O centro da faixa de fogo dá o melhor ponto. Os pedidos seguintes exigem mais precisão.','Preparar consome os ingredientes e fixa a qualidade do prato. Não é possível cozinhar de novo.','Sirva até os pratos imperfeitos: a recompensa considera o trabalho correto de cada pedido.'],accent:'#f7bc4b'},
    carpenter:{name:'Carpinteiro',title:'Reparos do Navio',mentor:'Franky',objective:'Escolha as peças corretas para três reparos de dificuldade crescente.',instructions:['Compare formato e orientação: peças espelhadas não são iguais.','Gire livremente antes de fixar. Há uma única aplicação de material por abertura.','Fixar consome a peça e encerra aquela abertura, mesmo se o encaixe estiver incorreto.','A parte do reparo que coincide com o casco rende desempenho parcial.'],accent:'#a58aff'},
    navigator:{name:'Navegador',title:'Rota da Nami',mentor:'Nami',objective:'Visite os marcos na ordem indicada e alcance o destino com combustível limitado.',instructions:['Planeje o trajeto pelos marcos 1 e 2 antes de sair.','Cada deslocamento consome 1 de combustível; entrar contra a corrente consome 2.','Voltar também gasta combustível. Não existe desfazer com devolução.','Tempestades consomem combustível sem deslocar o navio. Esgotar o tanque encerra a tentativa.'],accent:'#55baff'}
  };
  Object.keys(metadata).forEach(function(id){Object.freeze(metadata[id].instructions);Object.freeze(metadata[id]);});
  Object.freeze(metadata);
  var medicalItems=[
    {id:'bandage',label:'Bandagens',role:'Proteção',description:'Protege o atendimento e cobre escoriações.'},
    {id:'vial',label:'Frasco de tônico',role:'Reposição',description:'Recompõe as provisões de cuidados.'},
    {id:'manual',label:'Manual de cuidados',role:'Consulta',description:'Registra e orienta o procedimento.'},
    {id:'herbs',label:'Ervas medicinais',role:'Preparo',description:'Prepara o material de cuidados.'},
    {id:'splint',label:'Tala',role:'Estabilidade',description:'Dá estabilidade ao kit de apoio.'}
  ];
  var kitchenItems=[{id:'fish',label:'Peixe fresco'},{id:'vegetables',label:'Legumes'},{id:'spice',label:'Tempero'},{id:'broth',label:'Caldo'},{id:'meat',label:'Carne'},{id:'rice',label:'Arroz'}];
  var medicalRequests=[
    {title:'Apoio no convés',needs:['herbs','bandage','splint']},
    {title:'Plantão da enfermaria',needs:['manual','vial','bandage']},
    {title:'Preparação da viagem',needs:['vial','herbs','manual']},
    {title:'Cuidados de emergência',needs:['splint','bandage','manual']},
    {title:'Reposição do posto',needs:['herbs','manual','vial']},
    {title:'Organização do resgate',needs:['manual','splint','herbs']}
  ];
  var recipes=[
    {title:'Peixe grelhado',ingredients:['fish','vegetables','spice']},
    {title:'Ensopado do mar',ingredients:['broth','fish','vegetables']},
    {title:'Prato do capitão',ingredients:['rice','meat','spice']},
    {title:'Caldo da tripulação',ingredients:['broth','vegetables','spice']},
    {title:'Arroz do convés',ingredients:['rice','fish','vegetables']},
    {title:'Carne ao molho',ingredients:['meat','broth','spice']}
  ];
  var hullPatterns=[
    [[[0,0],[0,1],[0,2],[1,2]],[[1,0],[2,0],[0,1],[1,1]]],
    [[[0,0],[1,0],[0,1],[1,1],[0,2]],[[1,0],[0,1],[1,1],[1,2],[2,2]]],
    [[[0,0],[0,1],[1,1],[0,2],[0,3],[1,3]],[[0,0],[1,0],[1,1],[1,2],[2,2],[2,3]]]
  ];
  function copy(value){return JSON.parse(JSON.stringify(value));}
  function integer(value,min,max){return Number.isSafeInteger(value)&&value>=min&&value<=max;}
  function random(seed){var value=(seed^0x9e3779b9)>>>0;return function(limit){value=(Math.imul(value,1664525)+1013904223)>>>0;return Math.floor(value/4294967296*limit);};}
  function shuffled(items,rng){var list=items.slice();for(var i=list.length-1;i>0;i--){var j=rng(i+1),swap=list[i];list[i]=list[j];list[j]=swap;}return list;}
  function assertInputs(profession,seed,version){if(professions.indexOf(profession)<0||!integer(seed,0,0xffffffff)||!integer(version,1,2))throw new RangeError('Desafio profissional inválido.');}
  function assertChallenge(c){if(!c)throw new TypeError('Desafio profissional ausente.');assertInputs(c.profession,c.seed,c.version);}
  function exactKeys(action,keys){if(!action||typeof action!=='object'||Array.isArray(action))return false;var p=Object.getPrototypeOf(action);if(p!==Object.prototype&&p!==null)return false;var actual=Object.keys(action);return actual.length===keys.length&&keys.every(function(k){return Object.prototype.hasOwnProperty.call(action,k);});}
  function contains(items,id){return items.some(function(item){return item.id===id;});}
  function feedback(s,kind,text){s.feedback={kind:kind,text:text};return s;}
  function scoreState(s){s.points=Math.max(0,Math.min(maxPoints,s.points));s.score=Math.floor(s.points/9);s.awardedXp=Math.floor(s.score*rewardXP/100);return s;}
  function invalidAction(s,text){s.validAction=false;return feedback(s,'error',text||'Esta decisão não está disponível nesta tentativa.');}
  function stockFor(items,rounds,key){var stock={};items.forEach(function(item){stock[item.id]=0;});rounds.forEach(function(round){round[key].forEach(function(id){stock[id]++;});});return stock;}
  function reserveAvailable(s,selected,id,replaceSlot){var used=selected.filter(function(value,index){return index!==replaceSlot&&value===id;}).length;return (s.stock[id]||0)>used;}
  function consumeStock(s,items){return items.map(function(id){if(id&&(s.stock[id]||0)>0){s.stock[id]--;return true;}return false;});}
  function nextRound(s,points,details){
    s.points+=points;s.round++;if(points===300)s.progress++;
    s.results.push(Object.assign({round:s.round,points:points,quality:Math.floor(points/3),correct:points===300},details||{}));
    scoreState(s);
    if(s.round>=3){s.phase=s.score===100?'complete':'failed';return feedback(s,s.phase==='complete'?'success':'info',s.phase==='complete'?'Atividade concluída com execução perfeita.':'Tentativa encerrada. Seu desempenho foi preservado.');}
    return feedback(s,points===300?'success':'info',points===300?'Objetivo concluído. Prepare a próxima decisão.':'Decisão registrada. Continue com os recursos restantes.');
  }
  function travelCost(c,fromId,toId){var from=c.cells[fromId],to=c.cells[toId],flow=directionVectors[to.direction];return to.kind==='current'&&flow&&flow[0]===from.x-to.x&&flow[1]===from.y-to.y?2:1;}
  function neighbors(c,id){var from=c.cells[id];return Object.values(directionVectors).map(function(d){return [from.x+d[0],from.y+d[1]];}).filter(function(p){return p[0]>=0&&p[0]<c.width&&p[1]>=0&&p[1]<c.height;}).map(function(p){return p[1]*c.width+p[0];});}
  function minimumRouteCost(c){
    var queue=[{at:c.start,next:0,cost:0}],seen=new Map();
    while(queue.length){queue.sort(function(a,b){return a.cost-b.cost;});var item=queue.shift(),key=item.at+':'+item.next;
      if(seen.has(key)&&seen.get(key)<=item.cost)continue;seen.set(key,item.cost);
      if(item.at===c.goal&&item.next===c.checkpoints.length)return item.cost;
      neighbors(c,item.at).forEach(function(id){if(c.cells[id].kind==='storm')return;var next=item.next+(id===c.checkpoints[item.next]?1:0);queue.push({at:id,next:next,cost:item.cost+travelCost(c,item.at,id)});});
    }
    throw new Error('Carta náutica sem rota possível.');
  }
  function navigationChallenge(seed,rng){
    var c={width:7,height:5,start:28,goal:6,checkpoints:[],budget:0,cells:[]};
    for(var id=0;id<35;id++)c.cells.push({id:id,x:id%7,y:Math.floor(id/7),kind:'water',direction:null});
    if(seed&1){c.start=34;c.goal=0;}if(seed&2){var swap=c.start;c.start=c.goal;c.goal=swap;}
    var visited=new Set([c.start]),path=[c.start];
    function search(at){if(at===c.goal)return true;var candidates=shuffled(neighbors(c,at),rng);for(var i=0;i<candidates.length;i++){var next=candidates[i];if(visited.has(next))continue;visited.add(next);path.push(next);if(search(next))return true;path.pop();}return false;}
    search(c.start);c.checkpoints=[path[Math.floor(path.length/3)],path[Math.floor(path.length*2/3)]];
    var free=shuffled(c.cells.filter(function(cell){return path.indexOf(cell.id)<0;}).map(function(cell){return cell.id;}),rng);
    free.slice(0,Math.min(free.length,8+rng(4))).forEach(function(id){c.cells[id].kind='storm';});
    var flows=Object.keys(directionVectors);
    c.cells.forEach(function(cell){if(cell.kind!=='storm'&&cell.id!==c.start&&cell.id!==c.goal&&rng(3)===0){cell.kind='current';cell.direction=flows[rng(4)];}});
    c.minimumCost=minimumRouteCost(c);c.budget=c.minimumCost+1;return c;
  }
  function createChallenge(profession,seed,version){
    if(version===undefined)version=2;assertInputs(profession,seed,version);if(version===1)return legacy.createChallenge(profession,seed);
    var c={version:2,profession:profession,seed:seed},rng=random(seed);
    if(profession==='doctor'){
      c.items=shuffled(copy(medicalItems),rng);c.rounds=shuffled(copy(medicalRequests),rng).slice(0,3);
      c.rounds.forEach(function(round,index){if(index>0)round.needs=shuffled(round.needs,rng);round.steps=round.needs.map(function(id,i){var item=medicalItems.find(function(it){return it.id===id;});return (i+1)+'. '+item.role;});round.brief='Organize o kit nesta sequência: '+round.steps.join(' → ')+'.';});
      c.stock=stockFor(c.items,c.rounds,'needs');
    }else if(profession==='command'){
      c.orders=[{id:'advance',label:'Avançar'},{id:'protect',label:'Proteger'},{id:'retreat',label:'Recuar'}];c.rounds=[];c.protectionStock=4;
      for(var round=0;round<3;round++){
        var cases=shuffled(['advance','protect','retreat'],rng),lanes=[];
        for(var lane=0;lane<3;lane++){
          var allies=2+rng(4),cover=round===2?1+rng(2):0,reinforcements=round>0?rng(round+1):0,force=allies+cover;
          var need=cases[lane],enemies=need==='retreat'?force+1+rng(3)-reinforcements:Math.max(0,force-rng(3)-reinforcements);
          if(need==='protect'&&enemies+reinforcements===0)enemies=1;
          var cargo=need==='protect'||need==='retreat'&&rng(2)===0;
          lanes.push({id:lane,name:['Bombordo','Centro','Estibordo'][lane],allies:allies,enemies:enemies,cover:cover,reinforcements:reinforcements,cargo:cargo,threat:cargo?'incoming':enemies+reinforcements>force?'overrun':'open',label:cargo?'Carga a bordo':'Posição de combate',hint:'Aliados '+allies+' + cobertura '+cover+' · Inimigos '+enemies+' + reforços '+reinforcements+(cargo?' · Carga exposta.':'.')});
        }
        c.rounds.push({title:['Abrir passagem','Proteger a travessia','Manobra decisiva'][round],protectionCost:round===2?2:1,lanes:lanes});
      }
    }else if(profession==='cook'){
      c.items=shuffled(copy(kitchenItems),rng);c.rounds=shuffled(copy(recipes),rng).slice(0,3);
      c.rounds.forEach(function(recipe,index){recipe.ingredients=shuffled(recipe.ingredients,rng);recipe.perfectHeat=35+rng(41);var tolerance=4-index;recipe.heat={min:recipe.perfectHeat-tolerance,max:recipe.perfectHeat+tolerance};recipe.sequence=recipe.ingredients.map(function(id,i){return (i+1)+'. '+kitchenItems.find(function(item){return item.id===id;}).label;});});
      c.stock=stockFor(c.items,c.rounds,'ingredients');
    }else if(profession==='carpenter'){
      c.pieces=[];c.slots=[];
      for(var slot=0;slot<3;slot++){
        var cells=copy(hullPatterns[slot][rng(2)]),pieceId=['elbow','tee','zigzag'][slot],mirror=legacy.rotateCells(cells.map(function(p){return [-p[0],p[1]];}),0);
        c.pieces.push({id:pieceId,label:['Cantoneira','Travessa','Emenda'][slot],cells:cells},{id:pieceId+'-mirror',label:['Cantoneira inversa','Travessa inversa','Emenda inversa'][slot],cells:mirror});
        c.slots.push({id:slot,label:['Proa','Bordo','Popa'][slot],cells:legacy.rotateCells(cells,rng(4))});
      }
      c.pieces=shuffled(c.pieces,rng);c.materialBudget=3;
    }else Object.assign(c,navigationChallenge(seed,rng));
    return c;
  }
  function createState(c){
    assertChallenge(c);if(c.version===1)return legacy.createState(c);
    var s={version:2,profession:c.profession,seed:c.seed,phase:'playing',round:0,progress:0,total:3,mistakes:0,actions:0,points:0,score:0,awardedXp:0,results:[],feedback:{kind:'info',text:metadata[c.profession].objective},validAction:true};
    if(c.profession==='doctor'){s.placements=[null,null,null];s.stock=copy(c.stock);}
    else if(c.profession==='command'){s.orders=[null,null,null];s.report=[null,null,null];s.protectionLeft=c.protectionStock;s.integrity=6;}
    else if(c.profession==='cook'){s.ingredients=[];s.stock=copy(c.stock);s.cooked=false;s.heat=null;s.dishQuality=null;}
    else if(c.profession==='carpenter'){s.placements=[null,null,null];s.usedPieces=[];s.materialsLeft=3;s.integrity=3;}
    else{s.route=[c.start];s.position=c.start;s.energyUsed=0;s.visitedCheckpoints=[];s.nextCheckpoint=0;}
    return s;
  }
  function allowed(c,a){
    if(!a||typeof a.type!=='string')return false;
    if(c.profession==='doctor')return a.type==='seal'?exactKeys(a,['type']):a.type==='place'&&exactKeys(a,['type','slot','item'])&&integer(a.slot,0,2)&&contains(c.items,a.item);
    if(c.profession==='command')return a.type==='execute'?exactKeys(a,['type']):a.type==='order'&&exactKeys(a,['type','unit','order'])&&integer(a.unit,0,2)&&contains(c.orders,a.order);
    if(c.profession==='cook')return a.type==='serve'?exactKeys(a,['type']):a.type==='cook'?exactKeys(a,['type','heat'])&&integer(a.heat,0,100):(a.type==='ingredient'||a.type==='remove')&&exactKeys(a,['type','item'])&&contains(c.items,a.item);
    if(c.profession==='carpenter')return a.type==='fit'&&exactKeys(a,['type','slot','piece','rotation'])&&integer(a.slot,0,2)&&contains(c.pieces,a.piece)&&integer(a.rotation,0,3);
    return a.type==='confirm'?exactKeys(a,['type']):a.type==='sail'&&exactKeys(a,['type','cell'])&&integer(a.cell,0,c.cells.length-1);
  }
  function doctor(c,s,a){
    if(a.type==='place'){
      if(!reserveAvailable(s,s.placements,a.item,a.slot))return feedback(s,'info','Esse material já está reservado ou acabou. Revise o kit antes de selar.');
      s.placements[a.slot]=a.item;return feedback(s,'info','Material selecionado. A avaliação acontece ao selar o kit.');
    }
    var needs=c.rounds[s.round].needs,consumed=consumeStock(s,s.placements),report=needs.map(function(id,slot){return consumed[slot]&&s.placements[slot]===id;}),correct=report.filter(Boolean).length;
    s.mistakes+=3-correct;nextRound(s,correct*100,{report:report,materials:s.placements.slice()});s.placements=[null,null,null];return s;
  }
  function command(c,s,a){
    if(a.type==='order'){s.orders[a.unit]=a.order;return feedback(s,'info','Ordem selecionada. Revise os recursos antes de executar.');}
    var round=c.rounds[s.round],report=round.lanes.map(function(lane){
      var enemy=lane.enemies+lane.reinforcements,friendly=lane.allies+lane.cover,expected=enemy>friendly?'retreat':lane.cargo&&enemy>0?'protect':'advance',selected=s.orders[lane.id],funded=true;
      if(selected==='protect'){funded=s.protectionLeft>=round.protectionCost;if(funded)s.protectionLeft-=round.protectionCost;}
      return selected===expected&&funded;
    });
    var correct=report.filter(Boolean).length;s.mistakes+=3-correct;s.integrity=Math.max(0,s.integrity-(3-correct));s.report=report;
    nextRound(s,correct*100,{report:report,orders:s.orders.slice()});s.orders=[null,null,null];
    if(s.integrity===0&&s.phase==='playing'){s.phase='failed';feedback(s,'error','A formação perdeu a integridade. A tentativa terminou com o desempenho alcançado.');}
    return s;
  }
  function cook(c,s,a){
    var recipe=c.rounds[s.round];
    if(a.type==='ingredient'){
      if(s.cooked)return invalidAction(s,'O preparo já foi confirmado. Sirva o prato para continuar.');
      if(s.ingredients.indexOf(a.item)>=0||s.ingredients.length===3)return feedback(s,'info','Retire um ingrediente antes de reorganizar a receita.');
      if(!reserveAvailable(s,s.ingredients,a.item,-1))return feedback(s,'info','Esse ingrediente acabou. Use o estoque restante.');
      s.ingredients.push(a.item);return feedback(s,'info','Ingrediente adicionado à sequência de preparo.');
    }
    if(a.type==='remove'){
      if(s.cooked)return invalidAction(s,'Os ingredientes já foram consumidos nesse preparo.');
      var index=s.ingredients.indexOf(a.item);if(index>=0)s.ingredients.splice(index,1);return feedback(s,'info','Ingrediente retirado. O preparo ainda pode ser revisado.');
    }
    if(a.type==='cook'){
      if(s.cooked)return invalidAction(s,'Este pedido já foi preparado e não pode ser refeito.');
      var consumed=consumeStock(s,s.ingredients),correct=recipe.ingredients.filter(function(id){var index=s.ingredients.indexOf(id);return index>=0&&consumed[index];}).length;
      var sequence=correct===3&&recipe.ingredients.every(function(id,i){return s.ingredients[i]===id;}),distance=Math.abs(a.heat-recipe.perfectHeat),heatPoints=0;
      if(correct===3)heatPoints=distance<=1?100:a.heat>=recipe.heat.min&&a.heat<=recipe.heat.max?75:distance<=8?40:0;
      var quality={ingredients:correct*40,sequence:sequence?80:0,heat:heatPoints,points:correct*40+(sequence?80:0)+heatPoints};
      s.cooked=true;s.heat=a.heat;s.dishQuality=quality;s.points+=Math.floor(quality.points*.9);if(quality.points<300)s.mistakes++;
      scoreState(s);return feedback(s,quality.points===300?'success':'info','Preparo confirmado: '+Math.floor(quality.points/3)+'% de qualidade. Sirva para concluir o pedido.');
    }
    if(!s.cooked)return invalidAction(s,'Confirme o preparo antes de servir.');
    var quality=s.dishQuality,already=Math.floor(quality.points*.9);s.points-=already;
    nextRound(s,quality.points,{dishQuality:copy(quality)});s.ingredients=[];s.cooked=false;s.heat=null;s.dishQuality=null;return s;
  }
  function carpenter(c,s,a){
    if(s.placements[a.slot]||s.usedPieces.indexOf(a.piece)>=0||s.materialsLeft<=0)return invalidAction(s,'A abertura ou a peça já foi utilizada nesta tentativa.');
    var piece=c.pieces.find(function(p){return p.id===a.piece;}),cells=legacy.rotateCells(piece.cells,a.rotation),target=c.slots[a.slot].cells;
    var keys=target.map(function(p){return p.join(',');}),overlap=cells.filter(function(p){return keys.indexOf(p.join(','))>=0;}).length,union=target.length+cells.length-overlap,points=Math.floor(300*overlap/union),correct=points===300;
    s.placements[a.slot]={piece:a.piece,rotation:a.rotation,quality:Math.floor(points/3),correct:correct};s.usedPieces.push(a.piece);s.materialsLeft--;if(!correct){s.mistakes++;s.integrity--;}
    return nextRound(s,points,{slot:a.slot,piece:a.piece,rotation:a.rotation});
  }
  function navigator(c,s,a){
    if(a.type==='confirm'){
      if(s.position!==c.goal||s.nextCheckpoint!==c.checkpoints.length)return invalidAction(s,'Visite os marcos na ordem indicada e alcance o destino.');
      s.points+=300;s.progress=3;s.round=3;s.phase='complete';s.results.push({round:3,points:300,quality:100,correct:true});scoreState(s);return feedback(s,'success','Rota concluída. A tripulação alcançou os dois marcos e o destino.');
    }
    var from=c.cells[s.position],to=c.cells[a.cell];
    if(Math.abs(from.x-to.x)+Math.abs(from.y-to.y)!==1)return invalidAction(s,'Navegue apenas para uma casa vizinha.');
    var cost=to.kind==='storm'?2:travelCost(c,s.position,a.cell);
    if(s.energyUsed+cost>c.budget){s.energyUsed=c.budget;s.phase='failed';s.mistakes++;return feedback(s,'error','Combustível insuficiente. Tentativa encerrada com o desempenho alcançado.');}
    s.energyUsed+=cost;
    if(to.kind==='storm'){s.mistakes++;feedback(s,'error','A tempestade consumiu combustível e impediu o avanço.');}
    else{
      s.position=a.cell;s.route.push(a.cell);
      if(a.cell===c.checkpoints[s.nextCheckpoint]){s.visitedCheckpoints.push(a.cell);s.nextCheckpoint++;s.progress=s.nextCheckpoint;s.round=s.nextCheckpoint;s.points+=300;s.results.push({round:s.round,points:300,quality:100,correct:true});feedback(s,'success','Marco '+s.nextCheckpoint+' alcançado. Continue pela rota planejada.');}
      else feedback(s,'info',c.checkpoints.indexOf(a.cell)>s.nextCheckpoint?'Este marco ainda não conta. Visite primeiro o marco '+(s.nextCheckpoint+1)+'.':s.position===c.goal&&s.nextCheckpoint===2?'Destino alcançado. Confirme a chegada.':'Combustível consumido. Observe a próxima corrente.');
    }
    if(s.energyUsed===c.budget&&!(s.position===c.goal&&s.nextCheckpoint===2)){s.phase='failed';feedback(s,'error','O combustível acabou. Os marcos alcançados mantêm seu desempenho.');}
    return scoreState(s);
  }
  function applyAction(c,state,action){
    assertChallenge(c);if(c.version===1)return legacy.applyAction(c,state,action);
    var matches=state&&state.version===2&&state.profession===c.profession&&state.seed===c.seed,s=matches?copy(state):createState(c);s.validAction=true;
    if(!matches||!integer(s.actions,0,maxActions)||s.phase!=='playing'||s.actions>=maxActions||!allowed(c,action))return invalidAction(s);
    var handlers={doctor:doctor,command:command,cook:cook,carpenter:carpenter,navigator:navigator};
    s=handlers[c.profession](c,s,action);if(!s.validAction)return s;s.actions++;scoreState(s);
    if(s.actions===maxActions&&s.phase==='playing'){s.phase='failed';feedback(s,'info','Limite de decisões atingido. Tentativa encerrada com o desempenho alcançado.');}
    return s;
  }
  function scoreOf(s){if(!s)return 0;return s.version===1?s.phase==='complete'?Math.max(0,100-s.mistakes*5):0:integer(s.score,0,100)?s.score:0;}
  function finalizeState(c,state,reason){
    assertChallenge(c);if(reason!=='abandoned'&&reason!=='expired')throw new RangeError('Motivo de encerramento inválido.');
    if(!state||state.version!==c.version||state.seed!==c.seed||state.profession!==c.profession)throw new TypeError('A tentativa não corresponde ao desafio.');
    var s=copy(state);if(s.phase!=='playing')return s;
    s.phase=reason;if(c.version===1){s.score=0;s.awardedXp=0;}else scoreState(s);
    return feedback(s,'info',reason==='expired'?'O prazo da atividade terminou. Seu desempenho foi preservado.':'Atividade encerrada. Seu desempenho foi preservado.');
  }
  function verifySolution(profession,seed,actions,version){
    if(version===undefined)version=2;
    if(version===1){var old=legacy.verifySolution(profession,seed,actions);old.finished=old.completed;old.awardedXp=old.completed?50:0;return old;}
    var state=null;
    function invalid(reason){return {valid:false,completed:false,finished:false,score:0,awardedXp:0,actions:state?state.actions:0,state:state,reason:reason};}
    try{
      assertInputs(profession,seed,version);if(!Array.isArray(actions)||actions.length>maxActions)return invalid('invalid-actions');
      var c=createChallenge(profession,seed,version);state=createState(c);
      for(var i=0;i<actions.length;i++){state=applyAction(c,state,actions[i]);if(!state.validAction)return invalid('invalid-action');}
      return {valid:true,completed:state.phase==='complete',finished:state.phase!=='playing',score:state.score,awardedXp:state.awardedXp,actions:state.actions,state:state,reason:null};
    }catch(error){return invalid('invalid-challenge');}
  }
  return Object.freeze({rewardXP:rewardXP,maxActions:maxActions,currentVersion:2,professions:professions,metadata:metadata,getMetadata:function(p,v){return (v===1?legacy.metadata:metadata)[p];},createChallenge:createChallenge,createState:createState,applyAction:applyAction,verifySolution:verifySolution,finalizeState:finalizeState,scoreOf:scoreOf,rotateCells:legacy.rotateCells});
});
