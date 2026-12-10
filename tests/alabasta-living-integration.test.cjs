'use strict';
const installGameRender=require('./helpers/game-render-context.cjs');
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createCanvas}=require('@napi-rs/canvas');
const ROOT=path.resolve(__dirname,'..');
const gameSource=fs.readFileSync(path.join(ROOT,'game.js'),'utf8');
const depthSource=fs.readFileSync(path.join(ROOT,'world-depth.js'),'utf8');
function gameFunction(name,scope){
  installGameRender(scope);
  const start=gameSource.indexOf('  function '+name+'('),end=gameSource.indexOf('\n  }',start)+4;
  assert(start>=0,'real game function '+name);
  return vm.runInNewContext('('+gameSource.slice(start,end)+')',scope);
}
// A missing early dispatch would request the retired painting or skip the atlas gate.
test('Alabasta loading follows all modular layers and keeps failures observable',()=>{
  let state='loading',prepared=0;
  const read=gameFunction('mapImageState',{
    mapKey:()=> 'alabasta',MareAlabastaLiving:{prepare(){prepared++;return Promise.resolve();},state:()=>state},
    MareMapExports:{get:()=>({}),prepare(){return {complete:true,naturalWidth:1};}},
    MareWorldDepth:{state:()=> 'ready'},MareAlabastaDesert:{state:()=> 'ready'}
  });
  assert.equal(read(),'loading');state='failed';assert.equal(read(),'failed');state='ready';assert.equal(read(),'ready');
  assert.equal(prepared,3);
});
test('region loading prepares Alabasta visuals while keeping level guards and monster art',()=>{
  let loaded=0,legacy=0;const monsters=[],scope={
    zones:{alabasta:{min:40}},game:{level:39},
    MareAlabastaLiving:{prepare(){loaded++;return Promise.resolve();}},
    MareLateArchipelago:{has:()=>false},MareEniesLobby:{has:()=>false},MareSkypiea:{has:()=>false},
    MareMapExports:{get:()=>({}),prepare(){legacy++;}},MareNewIslandArt:{prepare:x=>monsters.push(x)},MareWorldDepth:{regions(){}}
  };
  const prepare=gameFunction('prepareRegion',scope);prepare('alabasta');assert.equal(loaded,0);
  scope.game.level=40;prepare('alabasta');assert.equal(loaded,1);assert.equal(legacy,0);assert.deepEqual(monsters,['bananawani']);
});
function depthContext(){
  const physics={spriteMode:'painted',props:[{id:'legacy-rock',x:0,y:0,w:20,h:30,base:30}]};
  const props=[{id:'living-rock',type:'alabasta-living',mapId:'alabasta',x:20,y:20,w:20,h:30,base:50,tall:true}];
  const context=vm.createContext({
    MareMapExports:{get:()=>physics},MareWorld:{occluded:(actor,items)=>items[0].base>actor.y},
    MareAlabastaLiving:{props:()=>props,state:()=> 'loading',drawProp(ctx,p){ctx.fillStyle='#a8622f';ctx.fillRect(p.x,p.y,p.w,p.h);return true;}},
    MareAlabastaDesert:{drawProp(){return false;}},MareNewIslands:{images:{}},document:{createElement:()=>createCanvas(1,1)}
  });
  vm.runInContext(depthSource,context);return {depth:context.MareWorldDepth,physics};
}
// Objects cannot depend on a nearby actor as they did in flattened painting overlays.
test('Alabasta independent sprites render without nearby actors and never mutate physics props',()=>{
  const {depth,physics}=depthContext(),before=JSON.stringify(physics),props=depth.regions('alabasta');
  assert.equal(props[0].id,'living-rock');const ctx=createCanvas(80,80).getContext('2d');
  assert.equal(depth.draw(ctx,props[0],[]),true);assert.equal(ctx.getImageData(30,30,1,1).data[3],255);
  assert.equal(JSON.stringify(physics),before);assert.equal(depth.state('alabasta'),'loading');
});
test('silhouettes cover only Alabasta objects in front of the player',()=>{
  const {depth}=depthContext(),ctx=createCanvas(100,100).getContext('2d');
  const occluders=[{id:'back',type:'alabasta-living',x:35,y:30,w:10,h:35,base:20},
    {id:'front',type:'alabasta-living',x:55,y:30,w:10,h:35,base:80}];
  depth.silhouette(ctx,{x:50,y:65},c=>{c.fillStyle='#cd3333';c.fillRect(32,30,36,35);},{height:40,width:60,alpha:1,occluders});
  assert.equal(ctx.getImageData(38,40,1,1).data[3],0);
  assert.equal(ctx.getImageData(58,40,1,1).data[3],255);
});
test('game dispatch passes its frame time and pause state to Alabasta ground',()=>{
  const ctx=createCanvas(60,60).getContext('2d'),camera={x:0,y:0};
  let called=false;
  const draw=gameFunction('drawBackground',{
    ctx,camera,W:60,H:60,world:{time:12},activeMap:()=>({id:'alabasta'}),ambientReduced:()=>true,
    MareAlabastaLiving:{ground(c,cam,w,h,time,paused){called=true;assert.equal(cam,camera);assert.equal(time,12);assert.equal(paused,true);c.fillStyle='#d7b478';c.fillRect(0,0,w,h);}},
    MareMapExports:{get:()=>({}),ground(){}}
  });
  draw();assert.equal(called,true);assert.equal(ctx.getImageData(30,30,1,1).data[3],255);
});
test('Alabasta foreground hook follows world actors using the same paused frame',()=>{
  const ctx=createCanvas(80,80).getContext('2d');let called=false;
  const scope={ctx,W:80,H:80,game:{},scene:'preview',session:{},world:{time:27,hero:{},mobs:[],food:[],projectiles:[],fx:[]},
    camera:{x:0,y:0,begin:c=>c.save()},activeMap:()=>({id:'alabasta'}),sharedLobbyPlayers:()=>[],
    MareSkypiea:{has:()=>false},ambientReduced:()=>true,ambientWeather:{draw(){}},
    drawEntityLayer(){ctx.fillStyle='#cc2233';ctx.fillRect(20,20,10,10);},
    MareAlabastaLiving:{foreground(c,cam,w,h,time,paused){called=true;assert.equal(time,27);assert.equal(paused,true);c.fillStyle='#339966';c.fillRect(20,20,10,10);}}
  };
  for(const name of ['drawBackground','drawMapTravelMarkers','drawHuntWarnings','drawTalentFields','drawCombatVfx','drawDungeonChestLabel','drawRankB','drawExpansion','drawJiki','drawForegroundLayer'])scope[name]=()=>{};
  scope.drawSharedFruitEffects=gameFunction('drawSharedFruitEffects',scope);
  gameFunction('drawWorld',scope)();assert.equal(called,true);assert.deepEqual([...ctx.getImageData(25,25,1,1).data],[51,153,102,255]);
});
