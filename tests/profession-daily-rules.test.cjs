'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=path.resolve(__dirname,'../profession-daily-rules.js');
const loaded=fs.existsSync(source)?require(source):null;
// Persisted v1 attempts must continue to replay the rules under which they began.
function rules(){assert.ok(loaded,'O núcleo dos minigames precisa existir para reproduzir as partidas.');return {...loaded,createChallenge:(p,s)=>loaded.createChallenge(p,s,1),verifySolution:(p,s,a)=>loaded.verifySolution(p,s,a,1)};}

const golden={
 doctor:[
  {type:'place',slot:0,item:'bandage'},{type:'place',slot:1,item:'vial'},{type:'place',slot:2,item:'manual'},{type:'seal'},
  {type:'place',slot:0,item:'herbs'},{type:'place',slot:1,item:'bandage'},{type:'place',slot:2,item:'splint'},{type:'seal'},
  {type:'place',slot:0,item:'vial'},{type:'place',slot:1,item:'herbs'},{type:'place',slot:2,item:'manual'},{type:'seal'}
 ],
 command:[
  {type:'order',unit:0,order:'advance'},{type:'order',unit:1,order:'protect'},{type:'order',unit:2,order:'retreat'},{type:'execute'},
  {type:'order',unit:0,order:'protect'},{type:'order',unit:1,order:'retreat'},{type:'order',unit:2,order:'advance'},{type:'execute'},
  {type:'order',unit:0,order:'retreat'},{type:'order',unit:1,order:'advance'},{type:'order',unit:2,order:'protect'},{type:'execute'}
 ],
 cook:[
  {type:'ingredient',item:'fish'},{type:'ingredient',item:'vegetables'},{type:'ingredient',item:'spice'},{type:'cook',heat:50},{type:'serve'},
  {type:'ingredient',item:'fish'},{type:'ingredient',item:'broth'},{type:'ingredient',item:'vegetables'},{type:'cook',heat:65},{type:'serve'},
  {type:'ingredient',item:'meat'},{type:'ingredient',item:'rice'},{type:'ingredient',item:'spice'},{type:'cook',heat:45},{type:'serve'}
 ],
 carpenter:[{type:'fit',slot:0,piece:'elbow',rotation:0},{type:'fit',slot:1,piece:'tee',rotation:1},{type:'fit',slot:2,piece:'zigzag',rotation:0}],
 navigator:[29,22,15,16,17,10,11,12,5,6].map(cell=>({type:'sail',cell})).concat({type:'confirm'})
};

for(const profession of Object.keys(golden)){
 test(profession+': o replay conclui somente depois de resolver a tarefa inteira',()=>{
  const R=rules(),full=R.verifySolution(profession,0,golden[profession]);
  assert.equal(full.valid,true);assert.equal(full.completed,true);assert.equal(full.state.phase,'complete');
  assert.equal(full.state.progress,3);assert.equal(full.score,100);
  const partial=R.verifySolution(profession,0,golden[profession].slice(0,-1));
  assert.equal(partial.valid,true);assert.equal(partial.completed,false);
 });
}

test('o servidor não aceita conclusão declarada, outros jogos, campos extras nem valores inválidos',()=>{
 const R=rules();
 for(const [profession,seed,actions] of [
  ['fishing',0,[]],['doctor',-1,[]],['doctor',2**32,[]],['doctor',1.5,[]],
  ['doctor',0,[{type:'complete',completed:true}]],['doctor',0,[{type:'place',slot:0,item:'bandage',completed:true}]],
  ['doctor',0,[{type:'place',slot:-1,item:'bandage'}]],['doctor',0,[{type:'place',slot:0,item:'unknown'}]],
  ['doctor',0,[{type:'serve'}]],['cook',0,[{type:'cook',heat:Infinity}]],['cook',0,[{type:'cook',heat:50.1}]],
  ['carpenter',0,[{type:'fit',slot:0,piece:'elbow',rotation:4}]],['navigator',0,[{type:'sail',cell:35}]],
  ['navigator',0,[null]],['navigator',0,'complete']
 ]){
  const result=R.verifySolution(profession,seed,actions);
  assert.equal(result.valid,false,JSON.stringify([profession,seed,actions]));assert.equal(result.completed,false);
 }
 assert.equal(R.verifySolution('doctor',0,golden.doctor.concat({type:'seal'})).valid,false);
});

test('o limite de replay permite 256 ações reais e recusa a ação excedente',()=>{
 const R=rules();
 const wrong={type:'place',slot:0,item:'herbs'};
 const accepted=Array.from({length:244},()=>wrong).concat(golden.doctor);
 assert.equal(R.verifySolution('doctor',0,accepted).completed,true);
 assert.equal(R.verifySolution('doctor',0,[wrong,...accepted]).valid,false);
});

test('Médico mantém o kit diante de erro e só avança ao selar todos os materiais',()=>{
 const R=rules(),c=R.createChallenge('doctor',0),initial=R.createState(c),snapshot=JSON.stringify(initial);
 let s=R.applyAction(c,initial,{type:'place',slot:0,item:'herbs'});
 assert.equal(s.validAction,true);assert.equal(s.progress,0);assert.equal(s.mistakes,1);assert.deepEqual(s.placements,[null,null,null]);
 assert.equal(JSON.stringify(initial),snapshot);
 s=R.applyAction(c,s,{type:'place',slot:0,item:'bandage'});
 s=R.applyAction(c,s,{type:'seal'});
 assert.equal(s.progress,0);assert.equal(s.placements[0],'bandage');
 const proof=[{type:'place',slot:0,item:'herbs'},...golden.doctor];
 const result=R.verifySolution('doctor',0,proof);assert.equal(result.completed,true);assert.equal(result.score,95);
});

test('Comando conserva as ordens e identifica a posição que precisa de correção',()=>{
 const R=rules(),c=R.createChallenge('command',0);let s=R.createState(c);
 for(const action of [{type:'order',unit:0,order:'protect'},...golden.command.slice(1,4)])s=R.applyAction(c,s,action);
 assert.equal(s.progress,0);assert.deepEqual(s.report,[false,true,true]);assert.equal(s.orders[0],'protect');
 s=R.applyAction(c,s,{type:'order',unit:0,order:'advance'});s=R.applyAction(c,s,{type:'execute'});
 assert.equal(s.progress,1);assert.equal(s.round,1);assert.deepEqual(s.orders,[null,null,null]);
});

test('Cozinheiro exige a receita e o ponto de preparo antes de servir, com erros recuperáveis',()=>{
 const R=rules(),c=R.createChallenge('cook',0);let s=R.createState(c);
 for(const action of [{type:'ingredient',item:'meat'},{type:'ingredient',item:'rice'},{type:'ingredient',item:'spice'},{type:'cook',heat:50},{type:'serve'}])s=R.applyAction(c,s,action);
 assert.equal(s.progress,0);assert.equal(s.cooked,false);
 for(const action of [{type:'remove',item:'meat'},{type:'remove',item:'rice'},{type:'ingredient',item:'fish'},{type:'ingredient',item:'vegetables'},{type:'cook',heat:99}])s=R.applyAction(c,s,action);
 assert.equal(s.cooked,false);assert.equal(s.heat,99);assert.equal(s.ingredients.length,3);
 s=R.applyAction(c,s,{type:'cook',heat:50});assert.equal(s.cooked,true);
 s=R.applyAction(c,s,{type:'serve'});assert.equal(s.progress,1);assert.deepEqual(s.ingredients,[]);assert.equal(s.cooked,false);
});

test('Carpinteiro valida a geometria da peça e aceita orientações equivalentes',()=>{
 const R=rules(),c=R.createChallenge('carpenter',0);let s=R.createState(c);
 s=R.applyAction(c,s,{type:'fit',slot:0,piece:'tee',rotation:0});assert.equal(s.progress,0);
 s=R.applyAction(c,s,{type:'fit',slot:1,piece:'tee',rotation:0});assert.equal(s.progress,0);
 for(const action of golden.carpenter)s=R.applyAction(c,s,action);
 assert.equal(s.phase,'complete');assert.equal(s.mistakes,2);
 const other=golden.carpenter.map(a=>({...a}));other[2].rotation=2;
 assert.equal(R.verifySolution('carpenter',0,other).completed,true);
 const cells=[[0,0],[0,1],[1,1]],before=JSON.stringify(cells);
 assert.deepEqual(R.rotateCells(cells,1),[[0,0],[1,0],[0,1]]);assert.equal(JSON.stringify(cells),before);
});

test('Navegador bloqueia saltos, tempestades e orçamento excedido sem prender a partida',()=>{
 const R=rules(),c=R.createChallenge('navigator',0);let s=R.createState(c);
 s=R.applyAction(c,s,{type:'sail',cell:6});assert.deepEqual(s.route,[28]);
 for(let i=0;i<6;i++){s=R.applyAction(c,s,{type:'sail',cell:29});s=R.applyAction(c,s,{type:'sail',cell:28});}
 assert.equal(s.energyUsed,12);assert.equal(s.position,28);
 s=R.applyAction(c,s,{type:'sail',cell:29});assert.equal(s.energyUsed,12);assert.equal(s.position,28);
 s=R.applyAction(c,s,{type:'undo'});assert.equal(s.energyUsed,11);assert.equal(s.position,29);
 let stormState=R.createState(c);
 for(const cell of [21,14])stormState=R.applyAction(c,stormState,{type:'sail',cell});
 stormState=R.applyAction(c,stormState,{type:'sail',cell:7});assert.equal(stormState.position,14);
});

test('Navegador exige os dois marcos e desfazer remove um marco da rota',()=>{
 const R=rules(),c=R.createChallenge('navigator',0);let s=R.createState(c);
 for(const cell of [29,22,15])s=R.applyAction(c,s,{type:'sail',cell});
 assert.deepEqual(s.visitedCheckpoints,[15]);
 s=R.applyAction(c,s,{type:'undo'});assert.deepEqual(s.visitedCheckpoints,[]);assert.equal(s.progress,0);
 const missing=[29,30,23,24,25,18,11,12,13,6].map(cell=>({type:'sail',cell})).concat({type:'confirm'});
 const result=R.verifySolution('navigator',0,missing);assert.equal(result.valid,true);assert.equal(result.completed,false);
 assert.equal(result.state.position,6);assert.deepEqual(result.state.visitedCheckpoints,[11]);
});

function independentRotate(cells,turns){
 let result=cells.map(p=>p.slice());
 for(let i=0;i<turns;i++)result=result.map(([x,y])=>[-y,x]);
 const minX=Math.min(...result.map(p=>p[0])),minY=Math.min(...result.map(p=>p[1]));
 return result.map(([x,y])=>[x-minX,y-minY]).sort((a,b)=>a[1]-b[1]||a[0]-b[0]);
}
function solutionFromVisiblePuzzle(c){
 if(c.profession==='doctor')return c.rounds.flatMap(r=>r.needs.map((item,slot)=>({type:'place',slot,item})).concat({type:'seal'}));
 if(c.profession==='command')return c.rounds.flatMap(r=>r.lanes.map(l=>({type:'order',unit:l.id,order:{open:'advance',incoming:'protect',overrun:'retreat'}[l.threat]})).concat({type:'execute'}));
 if(c.profession==='cook')return c.rounds.flatMap(r=>r.ingredients.map(item=>({type:'ingredient',item})).concat({type:'cook',heat:Math.floor((r.heat.min+r.heat.max)/2)},{type:'serve'}));
 if(c.profession==='carpenter')return c.slots.map(slot=>{
  for(const piece of c.pieces)for(let rotation=0;rotation<4;rotation++)if(JSON.stringify(independentRotate(piece.cells,rotation))===JSON.stringify(slot.cells))return {type:'fit',slot:slot.id,piece:piece.id,rotation};
  assert.fail('Uma abertura do casco ficou sem peça compatível.');
 });
 const queue=[{at:c.start,mask:0,cost:0,path:[]}],seen=new Map();
 const directions={north:[0,-1],east:[1,0],south:[0,1],west:[-1,0]};
 while(queue.length){
  queue.sort((a,b)=>a.cost-b.cost);const item=queue.shift(),key=item.at+':'+item.mask;
  if(seen.has(key)&&seen.get(key)<=item.cost)continue;seen.set(key,item.cost);
  if(item.at===c.goal&&item.mask===3)return item.path.map(cell=>({type:'sail',cell})).concat({type:'confirm'});
  const from=c.cells[item.at];
  for(const [dx,dy] of Object.values(directions)){
   const x=from.x+dx,y=from.y+dy;if(x<0||x>=c.width||y<0||y>=c.height)continue;
   const next=c.cells[y*c.width+x];if(next.kind==='storm')continue;
   const flow=directions[next.direction],step=flow&&flow[0]===-dx&&flow[1]===-dy?2:1,cost=item.cost+step;
   if(cost>c.budget)continue;
   const index=c.checkpoints.indexOf(next.id),mask=index<0?item.mask:item.mask|(1<<index);
   queue.push({at:next.id,mask,cost,path:item.path.concat(next.id)});
  }
 }
 assert.fail('A carta náutica não permite visitar os marcos e o destino dentro do orçamento.');
}

test('as variações diárias continuam solucionáveis pelos elementos visíveis dos cinco jogos',()=>{
 const R=rules();
 for(const seed of [0,1,2,3,4,5,6,7,8,9,15,16,17,23,24,31,32,100,65535,0xffffffff]){
  for(const profession of Object.keys(golden)){
   const c=R.createChallenge(profession,seed),before=JSON.stringify(c),actions=solutionFromVisiblePuzzle(c),result=R.verifySolution(profession,seed,actions);
   assert.equal(result.valid,true,profession+' '+seed);assert.equal(result.completed,true,profession+' '+seed);
   assert.equal(JSON.stringify(c),before,'O desafio é imutável.');
   assert.deepEqual(R.createChallenge(profession,seed),c,'Mesma semente reproduz o mesmo desafio.');
  }
 }
});

function v2(profession){return loaded.createChallenge(profession,0,2);}
function act(c,s,...actions){for(const action of actions){s=loaded.applyAction(c,s,action);assert.equal(s.validAction,true,JSON.stringify(action));}return s;}
function medicalFixture(){
 const c=v2('doctor');
 c.rounds=[{title:'A',needs:['bandage','vial','manual']},{title:'B',needs:['herbs','bandage','splint']},{title:'C',needs:['vial','herbs','manual']}];
 c.stock={bandage:2,vial:2,manual:2,herbs:2,splint:1};return c;
}
function chartFixture(budget=20){
 const c=v2('navigator');
 Object.assign(c,{width:7,height:5,start:28,goal:6,checkpoints:[22,24],budget,minimumCost:10,cells:Array.from({length:35},(_,id)=>({id,x:id%7,y:Math.floor(id/7),kind:'water',direction:null}))});
 return c;
}

test('v2: entrar e editar um plano não concede desempenho nem XP',()=>{
 const c=medicalFixture(),initial=loaded.createState(c);
 assert.equal(initial.version,2);assert.equal(initial.score,0);assert.equal(initial.awardedXp,0);
 const s=act(c,initial,{type:'place',slot:0,item:'herbs'},{type:'place',slot:0,item:'bandage'});
 assert.equal(s.score,0);assert.equal(s.mistakes,0);assert.equal(s.stock.bandage,2);
 assert.equal(initial.placements[0],null,'Preparar não modifica o estado anterior.');
});

test('v2: selar um kit errado fecha o atendimento e paga somente a parte correta',()=>{
 const c=medicalFixture();let s=loaded.createState(c);
 s=act(c,s,{type:'place',slot:0,item:'herbs'},{type:'place',slot:1,item:'vial'},{type:'place',slot:2,item:'manual'},{type:'seal'});
 assert.equal(s.round,1);assert.equal(s.progress,0);assert.equal(s.points,200);assert.equal(s.score,22);assert.equal(s.awardedXp,11);
 assert.equal(s.stock.herbs,1);assert.equal(s.stock.vial,1);assert.equal(s.stock.manual,1);
 assert.deepEqual(s.placements,[null,null,null]);assert.equal(s.results.length,1);
 s=act(c,s,{type:'seal'});
 assert.equal(s.round,2,'Outro selo é o próximo atendimento, nunca uma correção do anterior.');assert.equal(s.points,200);
});

test('v2: a escassez de materiais preserva o consumo definitivo de um kit',()=>{
 const c=medicalFixture();let s=loaded.createState(c);
 s=act(c,s,{type:'place',slot:0,item:'splint'},{type:'seal'});
 assert.equal(s.stock.splint,0);
 s=act(c,s,{type:'place',slot:2,item:'splint'});
 assert.equal(s.placements[2],null,'Material já consumido não reaparece no próximo kit.');
 assert.equal(s.stock.splint,0);assert.equal(s.score,0);
});

test('v2: comando considera reforços, cobertura e carga, consumindo proteções apenas ao executar',()=>{
 const c=v2('command');c.protectionStock=2;
 c.rounds=[{title:'Flanco',protectionCost:1,lanes:[
  {id:0,allies:4,cover:0,enemies:3,reinforcements:2,cargo:false},
  {id:1,allies:2,cover:2,enemies:3,reinforcements:0,cargo:true},
  {id:2,allies:4,cover:1,enemies:4,reinforcements:0,cargo:false}
 ]},{title:'Seguinte',protectionCost:1,lanes:[{id:0,allies:3,cover:0,enemies:0,reinforcements:0,cargo:false},{id:1,allies:3,cover:0,enemies:0,reinforcements:0,cargo:false},{id:2,allies:3,cover:0,enemies:0,reinforcements:0,cargo:false}]},{}];
 let s=loaded.createState(c);
 s=act(c,s,{type:'order',unit:0,order:'retreat'},{type:'order',unit:1,order:'protect'},{type:'order',unit:2,order:'advance'});
 assert.equal(s.protectionLeft,2);assert.equal(s.score,0);
 s=act(c,s,{type:'execute'});
 assert.equal(s.round,1);assert.equal(s.progress,1);assert.equal(s.points,300);assert.equal(s.protectionLeft,1);assert.equal(s.integrity,6);
 s=act(c,s,{type:'order',unit:0,order:'protect'},{type:'execute'});
 assert.equal(s.round,2);assert.equal(s.protectionLeft,0);assert.equal(s.points,300);assert.equal(s.integrity,3);
});

test('v2: preparar fixa a qualidade do prato e não permite refazer o fogo ou os ingredientes',()=>{
 const c=v2('cook');c.rounds=[{title:'Peixe',ingredients:['fish','vegetables','spice'],perfectHeat:50,heat:{min:46,max:54}},...c.rounds.slice(1)];
 c.stock={fish:3,vegetables:3,spice:3,broth:3,meat:3,rice:3};
 let s=loaded.createState(c);
 s=act(c,s,{type:'ingredient',item:'fish'},{type:'ingredient',item:'vegetables'},{type:'ingredient',item:'spice'},{type:'cook',heat:100});
 assert.equal(s.cooked,true);assert.equal(s.dishQuality.points,200);assert.equal(s.points,180);assert.equal(s.stock.fish,2);
 assert.equal(loaded.applyAction(c,s,{type:'cook',heat:50}).validAction,false);
 assert.equal(loaded.applyAction(c,s,{type:'remove',item:'fish'}).validAction,false);
 s=act(c,s,{type:'serve'});
 assert.equal(s.round,1);assert.equal(s.points,200);assert.equal(s.progress,0);assert.equal(s.cooked,false);
 assert.equal(loaded.applyAction(c,s,{type:'serve'}).validAction,false,'Servir de novo não duplica a qualidade do prato anterior.');
});

test('v2: ordem de ingredientes altera qualidade mesmo com receita e fogo corretos',()=>{
 const c=v2('cook');c.rounds[0]={title:'Peixe',ingredients:['fish','vegetables','spice'],perfectHeat:50,heat:{min:46,max:54}};
 c.stock={fish:3,vegetables:3,spice:3,broth:3,meat:3,rice:3};
 let s=act(c,loaded.createState(c),{type:'ingredient',item:'spice'},{type:'ingredient',item:'vegetables'},{type:'ingredient',item:'fish'},{type:'cook',heat:50},{type:'serve'});
 assert.equal(s.points,220);assert.equal(s.mistakes,1);assert.equal(s.score,24);
});

test('v2: fixar uma peça errada consome material e fecha a abertura sem apagar o trabalho útil',()=>{
 const c=v2('carpenter');
 c.pieces=[{id:'elbow',label:'L',cells:[[0,0],[0,1],[0,2],[1,2]]},{id:'tee',label:'T',cells:[[0,0],[1,0],[2,0],[1,1]]},{id:'zigzag',label:'Z',cells:[[1,0],[2,0],[0,1],[1,1]]}];
 c.slots=[{id:0,label:'Proa',cells:[[0,0],[0,1],[0,2],[1,2]]},{id:1,label:'Bordo',cells:[[0,0],[1,0],[2,0],[1,1]]},{id:2,label:'Popa',cells:[[1,0],[2,0],[0,1],[1,1]]}];
 let s=act(c,loaded.createState(c),{type:'fit',slot:0,piece:'tee',rotation:0});
 assert.equal(s.round,1);assert.equal(s.materialsLeft,2);assert.equal(s.placements[0].correct,false);assert.equal(s.points,42);
 assert.equal(loaded.applyAction(c,s,{type:'fit',slot:0,piece:'elbow',rotation:0}).validAction,false);
 assert.equal(loaded.applyAction(c,s,{type:'fit',slot:1,piece:'tee',rotation:0}).validAction,false);
 assert.equal(s.points,42);
});

test('v2: voltar no mapa gasta combustível e não apaga nem duplica marcos',()=>{
 const c=chartFixture();let s=act(c,loaded.createState(c),{type:'sail',cell:29},{type:'sail',cell:22});
 assert.equal(s.score,33);assert.equal(s.energyUsed,2);assert.equal(s.nextCheckpoint,1);
 assert.equal(loaded.applyAction(c,s,{type:'undo'}).validAction,false);
 s=act(c,s,{type:'sail',cell:29},{type:'sail',cell:22});
 assert.equal(s.energyUsed,4);assert.equal(s.score,33);assert.deepEqual(s.visitedCheckpoints,[22]);
});

test('v2: combustível esgotado encerra com a XP parcial e impede qualquer nova jogada',()=>{
 const c=chartFixture(3);c.checkpoints=[29,24];
 const s=act(c,loaded.createState(c),{type:'sail',cell:29},{type:'sail',cell:28},{type:'sail',cell:29});
 assert.equal(s.phase,'failed');assert.equal(s.score,33);assert.equal(s.awardedXp,16);
 assert.equal(loaded.applyAction(c,s,{type:'sail',cell:30}).validAction,false);
});

test('v2: passar pelo segundo marco antes do primeiro não concede pontos',()=>{
 const c=chartFixture();c.checkpoints=[24,29];
 const s=act(c,loaded.createState(c),{type:'sail',cell:29});
 assert.equal(s.score,0);assert.equal(s.nextCheckpoint,0);assert.deepEqual(s.visitedCheckpoints,[]);
});

test('v2: abandonar ou expirar conserva o resultado útil e nunca reabre um resultado terminal',()=>{
 const c=medicalFixture(),s=act(c,loaded.createState(c),...golden.doctor.slice(0,4));
 for(const reason of ['abandoned','expired']){
  const ended=loaded.finalizeState(c,s,reason);
  assert.equal(ended.phase,reason);assert.equal(ended.score,33);assert.equal(ended.awardedXp,16);
  assert.equal(loaded.applyAction(c,ended,{type:'seal'}).validAction,false);
  assert.deepEqual(loaded.finalizeState(c,ended,reason),ended);
 }
 assert.equal(s.phase,'playing');
});

test('v2: atingir o limite de ações encerra a tentativa, sem reinício e sem pontos por cliques',()=>{
 const c=v2('doctor'),actions=Array.from({length:256},()=>({type:'place',slot:0,item:c.items[0].id}));
 const result=loaded.verifySolution('doctor',0,actions,2);
 assert.equal(result.valid,true);assert.equal(result.finished,true);assert.equal(result.completed,false);assert.equal(result.state.phase,'failed');assert.equal(result.score,0);assert.equal(result.awardedXp,0);
 assert.equal(loaded.verifySolution('doctor',0,actions.concat(actions[0]),2).valid,false);
});

function v2Solution(c){
 if(c.profession==='doctor')return c.rounds.flatMap(r=>r.needs.map((item,slot)=>({type:'place',slot,item})).concat({type:'seal'}));
 if(c.profession==='command')return c.rounds.flatMap(r=>r.lanes.map(l=>({type:'order',unit:l.id,order:l.enemies+l.reinforcements>l.allies+l.cover?'retreat':l.cargo&&l.enemies+l.reinforcements>0?'protect':'advance'})).concat({type:'execute'}));
 if(c.profession==='cook')return c.rounds.flatMap(r=>r.ingredients.map(item=>({type:'ingredient',item})).concat({type:'cook',heat:Math.floor((r.heat.min+r.heat.max)/2)},{type:'serve'}));
 if(c.profession==='carpenter')return c.slots.map(slot=>{
  for(const piece of c.pieces)for(let rotation=0;rotation<4;rotation++)if(JSON.stringify(independentRotate(piece.cells,rotation))===JSON.stringify(slot.cells))return {type:'fit',slot:slot.id,piece:piece.id,rotation};
  assert.fail('Uma abertura do casco ficou sem peça compatível.');
 });
 const queue=[{at:c.start,mark:0,cost:0,path:[]}],seen=new Map(),directions={north:[0,-1],east:[1,0],south:[0,1],west:[-1,0]};
 while(queue.length){
  queue.sort((a,b)=>a.cost-b.cost);const item=queue.shift(),key=item.at+':'+item.mark;
  if(seen.has(key)&&seen.get(key)<=item.cost)continue;seen.set(key,item.cost);
  if(item.at===c.goal&&item.mark===2)return item.path.map(cell=>({type:'sail',cell})).concat({type:'confirm'});
  const from=c.cells[item.at];
  for(const [dx,dy] of Object.values(directions)){
   const x=from.x+dx,y=from.y+dy;if(x<0||x>=7||y<0||y>=5)continue;
   const cell=c.cells[y*7+x];if(cell.kind==='storm')continue;
   const flow=directions[cell.direction],step=cell.kind==='current'&&flow&&flow[0]===-dx&&flow[1]===-dy?2:1,cost=item.cost+step;
   if(cost>c.budget)continue;
   queue.push({at:cell.id,mark:item.mark+(c.checkpoints[item.mark]===cell.id?1:0),cost,path:item.path.concat(cell.id)});
  }
 }
 assert.fail('Nenhuma rota cabe no combustível disponível respeitando a ordem dos marcos.');
}

test('v2: soluções visíveis dos cinco jogos chegam a 50 XP sem falta de recursos em sementes variadas',()=>{
 const seeds=[...Array.from({length:128},(_,i)=>i),65535,0x7fffffff,0xfffffffe,0xffffffff];
 for(const seed of seeds)for(const profession of loaded.professions){
  const c=loaded.createChallenge(profession,seed),original=JSON.stringify(c),actions=v2Solution(c),proof=loaded.verifySolution(profession,seed,actions);
  assert.equal(c.version,2);assert.equal(proof.valid,true,profession+' '+seed);assert.equal(proof.completed,true,profession+' '+seed);assert.equal(proof.finished,true);
  assert.equal(proof.score,100);assert.equal(proof.awardedXp,50);assert.equal(proof.state.progress,3);
  assert.equal(JSON.stringify(c),original,'Resolver não altera a definição da tarefa.');
  assert.deepEqual(loaded.createChallenge(profession,seed),c,'Reabrir a mesma semente não muda o desafio.');
  assert.equal(loaded.verifySolution(profession,seed,actions.concat(actions[actions.length-1])).valid,false,'Ações depois do resultado devem ser recusadas.');
 }
});

test('v2: validação recusa campos de recompensa enviados pelo cliente e ações de outra profissão',()=>{
 for(const [profession,actions] of [
  ['doctor',[{type:'place',slot:0,item:'bandage',score:100}]],
  ['doctor',[{type:'seal',awardedXp:50}]],['cook',[{type:'order',unit:0,order:'advance'}]],
  ['cook',[{type:'cook',heat:50.5}]],['carpenter',[{type:'fit',slot:0,piece:'elbow',rotation:-1}]],
  ['navigator',[{type:'sail',cell:35}]],['navigator',[{type:'undo'}]]
 ]){
  const proof=loaded.verifySolution(profession,0,actions,2);assert.equal(proof.valid,false);assert.equal(proof.awardedXp,0);
 }
 assert.equal(loaded.verifySolution('doctor',0,[],3).valid,false);
});

test('v1: expiração de uma tentativa legada vazia não concede a antiga pontuação inicial',()=>{
 const c=loaded.createChallenge('doctor',0,1),s=loaded.createState(c),expired=loaded.finalizeState(c,s,'expired');
 assert.equal(expired.score,0);assert.equal(expired.awardedXp,0);assert.equal(loaded.scoreOf(expired),0);
 const old=loaded.verifySolution('doctor',0,golden.doctor,1);
 assert.equal(old.completed,true);assert.equal(old.awardedXp,50);
});

test('v2: chegar com o último combustível ainda permite confirmar a rota uma única vez',()=>{
 const c=chartFixture(3);c.checkpoints=[29,30];c.goal=31;
 let s=act(c,loaded.createState(c),{type:'sail',cell:29},{type:'sail',cell:30},{type:'sail',cell:31});
 assert.equal(s.energyUsed,3);assert.equal(s.phase,'playing');assert.equal(s.score,66);
 s=act(c,s,{type:'confirm'});
 assert.equal(s.phase,'complete');assert.equal(s.score,100);assert.equal(s.awardedXp,50);
 assert.equal(loaded.applyAction(c,s,{type:'confirm'}).validAction,false);
});

test('v2: tempestade gasta combustível sem dar progresso e corrente contrária custa dois',()=>{
 const storm=chartFixture(2);storm.cells[29].kind='storm';
 const blocked=act(storm,loaded.createState(storm),{type:'sail',cell:29});
 assert.equal(blocked.position,28);assert.equal(blocked.energyUsed,2);assert.equal(blocked.phase,'failed');assert.equal(blocked.score,0);
 const current=chartFixture();current.cells[29].kind='current';current.cells[29].direction='west';
 const sailed=act(current,loaded.createState(current),{type:'sail',cell:29});
 assert.equal(sailed.position,29);assert.equal(sailed.energyUsed,2);assert.equal(sailed.score,0);
});
