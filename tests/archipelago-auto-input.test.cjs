const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const acorn=require('acorn');

// Exercise the actual input functions without booting unrelated sprite loaders.
const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
const tree=acorn.parse(source,{ecmaVersion:'latest'}),declarations=new Map();let keydownSource;
function visit(node){
 if(!node||typeof node!=='object')return;
 if(node.type==='FunctionDeclaration'&&node.id)declarations.set(node.id.name,source.slice(node.start,node.end));
 if(node.type==='CallExpression'&&node.callee?.object?.name==='window'&&node.callee?.property?.name==='addEventListener'&&node.arguments[0]?.value==='keydown')keydownSource=source.slice(node.arguments[1].start,node.arguments[1].end);
 for(const value of Object.values(node))if(Array.isArray(value))value.forEach(visit);else if(value&&typeof value==='object')visit(value);
}
visit(tree);
function fixture({auto=true,scene='hunt',online=false,prison=false}={}){
 const hero={x:10,y:20,direction:'front'},target={id:'enemy',alive:true};
 const sent=[],notices=[];
 const nav={path:(_,point)=>[{...point}],move:(actor,dx,dy)=>{actor.x+=dx;actor.y+=dy;},follow:()=>{}};
 const context=vm.createContext({
  scene,autoPlay:auto,game:{area:'beach'},world:{hero,target},impelRun:prison?{}:null,dungeonRun:null,
  ONLINE_GAME:online?{controlled:true,busy:false,pending:false,data:{online:{world:{area:'beach'},battle:{auto}}}}:null,
  MareHunt:{get:area=>area==='beach'?{}:null},
  navigator:()=>nav,toast:text=>notices.push(text),updateUI:()=>{},onlineWorldCommand:(action,payload)=>sent.push({action,payload}),
  travelPath:[],lobbyAction:null,lobbyDestination:null,conchasRouteReplans:0,keys:new Set(['arrowright']),
  session:{},cobyDialog:{open:false},cobyTrigger:null,guide:{minimized:()=>false},document:{querySelector:()=>null,activeElement:{tagName:'DIV',closest:()=>null}},
  currentPanel:null,hoyaActive:()=>false,ryuSkillActive:()=>false,wolfSkillActive:()=>false,bisonSkillActive:()=>false,
  nekoSkillActive:()=>false,ushiSkillActive:()=>false,actionLocked:()=>false,betaEquipped:()=>false,getDerived:()=>({moveSpeed:100}),
  $:()=>({classList:{contains:()=>true}}),returnLobby:()=>sent.push({action:'world.return'})
 });
 for(const name of ['isArchipelagoHunt','walkTo','moveManually'])if(declarations.has(name))vm.runInContext(declarations.get(name),context);
 context.keydown=vm.runInContext('('+keydownSource+')',context);
 return {context,hero,target,sent,notices};
}
test('a ground click does not stop or replace an enabled archipelago hunt',()=>{
 for(const online of [false,true]){
  const f=fixture({online});
  assert.equal(f.context.walkTo({x:60,y:80}),false);
  assert.equal(f.context.autoPlay,true);
  assert.equal(f.context.world.target,f.target);
  assert.equal(f.context.travelPath.length,0);
  assert.equal(f.sent.length,0);
 }
});
test('arrow input cannot compete with automatic pursuit in the archipelago',()=>{
 const f=fixture();
 assert.equal(f.context.moveManually(.2),false);
 assert.deepEqual(f.hero,{x:10,y:20,direction:'front'});
 assert.equal(f.context.autoPlay,true);
});
test('the keyboard event itself keeps automatic mode enabled and does not queue walking',()=>{
 const f=fixture();f.context.keys.clear();
 f.context.keydown({key:'ArrowRight',target:{closest:()=>null},preventDefault:()=>{}});
 assert.equal(f.context.autoPlay,true);
 assert.equal(f.context.keys.size,0);
});
test('manual walking returns after disabling auto and remains available in the port',()=>{
 for(const options of [{auto:false},{scene:'lobby'}]){
  const f=fixture(options);
  assert.equal(f.context.walkTo({x:60,y:80}),true);
  assert.equal(f.context.travelPath.length,1);
  assert.equal(f.context.moveManually(.2),true);
  assert.equal(f.hero.x,30);
 }
});
test('the explicit port exit remains usable during an automatic hunt',()=>{
 const f=fixture({online:true});
 assert.equal(f.context.walkTo({x:60,y:80},{kind:'return',x:60,y:80}),true);
 assert.deepEqual(f.sent,[{action:'world.return'}]);
 assert.equal(f.context.autoPlay,true);
});
