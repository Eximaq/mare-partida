'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=path.resolve(__dirname,'../profession-daily-rules.js');
const loaded=fs.existsSync(source)?require(source):null;
function rules(){assert.ok(loaded,'O núcleo dos minigames precisa existir para reproduzir as partidas.');return loaded;}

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
