'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createCanvas}=require('@napi-rs/canvas');

// Exercise the shipped game entry points. The renderer double supplies fixed
// pixels at its public boundary, so a wrong branch, clock or draw order is visible.
const source=fs.readFileSync(path.join(__dirname,'../game.js'),'utf8');
const worldSource=fs.readFileSync(path.join(__dirname,'../world-system.js'),'utf8');
function entry(name){
  const match=source.match(new RegExp('^  function '+name+'\\([^]*?^  \\}', 'm'));
  assert.ok(match,'render entry exists: '+name);
  return match[0];
}
function fixture({enabled=true}={}){
  const canvas=createCanvas(64,64),ctx=canvas.getContext('2d');
  let mapId='syrup',artState='loading',rejectPreparation=false;
  const props=[
    {id:'tree-behind',x:10,y:6,w:12,h:18,base:10,color:'#006600'},
    {id:'roof-ahead',x:18,y:6,w:12,h:22,base:26,color:'#0033cc'}
  ];
  const actor=(c,a,color)=>{c.fillStyle=color;c.fillRect(a.x-6,a.y-12,12,12);};
  const correct=(t,reduced)=>t===3.25&&reduced;
  const renderer={
    prepare:()=>rejectPreparation?Promise.reject(new Error('missing Syrup atlas')):Promise.resolve(),
    state:()=>artState,
    props:()=>props,
    ground(c,cam,w,h,t,reduced){c.fillStyle=correct(t,reduced)?'#126d75':'#000000';c.fillRect(cam.x,cam.y,w,h);},
    prop(c,p,t,reduced){c.fillStyle=correct(t,reduced)?p.color:'#000000';c.fillRect(p.x,p.y,p.w,p.h);},
    foreground(c,cam,w,h,t,reduced){c.fillStyle=correct(t,reduced)&&w===64&&h===64?'#112233':'#000000';c.fillRect(1,1,1,1);}
  };
  const box={console,Promise,ctx,W:64,H:64,scene:'hunt',reducedFX:false,
    camera:{x:0,y:0,begin(c){c.save();}},
    activeMap:()=>({id:mapId}),mapKey:()=>mapId,ambientReduced:()=>true,
    world:{hero:{x:16,y:20,visible:true},mobs:[],food:[],projectiles:[],fx:[],time:3.25},
    game:{name:'Navegante',hp:100,energy:50},session:{respawn:0},npcs:[],
    dungeonRun:null,factionShowcase:false,ONLINE_GAME:null,hoyaActive:()=>false,
    combatVisualHeight:()=>12,combatActorHeight:()=>12,
    drawHeroLayer(){if(box.world.hero.visible)actor(ctx,box.world.hero,'#ff6600');},
    drawSharedLobbyPlayer:p=>actor(ctx,p,'#bb1100'),
    drawMonster:p=>actor(ctx,p,'#f0d000'),
    drawPlayerSprite:(c,x,y)=>actor(c,{x,y},'#ff6600'),
    playerMapHudBox:()=>({nameY:0}),getDerived:()=>({maxHP:100,maxEnergy:50}),
    mapPlayerIdentity:()=>({}),crewIdentity:null,
    MareMapPlayerHud:{draw(c){c.fillStyle='#00ffff';c.fillRect(0,0,1,1);}},
    MareMapExports:{install(){},get:()=>({}),prepare:()=>({complete:true,naturalWidth:1}),ground(c){c.fillStyle='#aa0000';c.fillRect(0,0,64,64);}},
    MareSyrup:{state:()=> 'ready'},MareOrangeTown:{state:()=> 'ready'},
    MareWorldDepth:{state:()=> 'ready',regions:()=>[{id:'legacy',x:0,y:0,w:64,h:64,base:40}],
      draw(c){c.fillStyle='#ff00ff';c.fillRect(0,0,64,64);},
      silhouette(c){c.fillStyle='#ff00ff';c.fillRect(10,8,12,12);}},
    document:{createElement:()=>createCanvas(1,1)},
    lobbySilhouetteMask:null,lobbySilhouetteCover:null
  };
  if(enabled)box.MareSyrupModular=renderer;
  require('./helpers/game-render-context.cjs')(box);vm.runInContext(worldSource,box,{filename:'world-system.js'});
  vm.runInContext(['drawBackground','drawEntityLayer','drawForegroundLayer','mapImageState','drawSharedFruitEffects','drawWorld','drawLobbyHarborSilhouette'].map(entry).join('\n'),box,{filename:'game-render-entrypoints.js'});
  return {box,ctx,renderer,pixel:(x,y)=>Array.from(ctx.getImageData(x,y,1,1).data),
    state(value,reject=false){artState=value;rejectPreparation=reject;},setMap(value){mapId=value;}};
}

test('Syrup waits for its modular assets and exposes failure instead of accepting the old painting',async()=>{
  const f=fixture();
  assert.equal(f.box.mapImageState(),'loading');
  f.state('ready');assert.equal(f.box.mapImageState(),'ready');
  f.state('failed',true);assert.equal(f.box.mapImageState(),'failed');
  await new Promise(resolve=>setImmediate(resolve));
});

test('Syrup ground receives world time and ambient pause while other maps retain their renderer',()=>{
  const f=fixture();f.box.drawBackground();
  assert.deepEqual(f.pixel(4,4),[18,109,117,255]);
  f.setMap('orange');f.box.drawBackground();
  assert.deepEqual(f.pixel(4,4),[170,0,0,255]);
});

test('Syrup objects share foot-depth ordering with the player, remote players and enemies',()=>{
  const f=fixture();f.box.world.mobs=[{x:42,y:22,alive:true}];
  f.box.drawEntityLayer([{x:42,y:16}]);
  assert.deepEqual(f.pixel(14,12),[255,102,0,255],'player covers the object behind its feet');
  assert.deepEqual(f.pixel(20,12),[0,51,204,255],'foreground object covers the player');
  assert.deepEqual(f.pixel(42,12),[240,208,0,255],'enemy and remote player keep their depth ordering');
  f.ctx.clearRect(0,0,64,64);f.box.world.hero.visible=false;f.box.world.mobs=[];
  f.box.drawEntityLayer([]);
  assert.deepEqual(f.pixel(14,12),[0,102,0,255],'independent objects draw without a nearby actor');
});

test('Syrup player silhouette follows new opaque objects and never repaints old scenery',()=>{
  const f=fixture();f.box.drawEntityLayer([]);f.box.drawForegroundLayer([]);
  assert.deepEqual(f.pixel(14,12),[255,102,0,255]);
  const covered=f.pixel(20,12);
  assert.ok(covered[0]>100&&covered[1]>120&&covered[2]>200,'covered player receives a pale silhouette');
  assert.deepEqual(f.pixel(26,12),[0,51,204,255],'mask stays inside the player');
  assert.deepEqual(f.pixel(0,0),[0,255,255,255],'identity HUD remains visible');
});

test('Syrup foreground stays in world coordinates and never leaks to another island',()=>{
  const f=fixture(),b=f.box;
  for(const name of ['drawBackground','drawMapTravelMarkers','drawHuntWarnings','drawTalentFields','drawTownActors','drawCombatVfx','drawEntityLayer','drawDungeonChestLabel','drawRankB','drawExpansion','drawJiki','drawForegroundLayer'])b[name]=()=>{};
  b.scene='lobby';b.sharedLobbyPlayers=()=>[];b.MareSkypiea={has:()=>false};b.ambientWeather={draw(){}};
  b.camera.begin=c=>{c.save();c.translate(3,4);};
  b.drawWorld();assert.deepEqual(f.pixel(4,5),[17,34,51,255]);
  f.ctx.fillStyle='#aabbcc';f.ctx.fillRect(0,0,1,1);
  assert.deepEqual(f.pixel(0,0),[170,187,204,255],'camera transform is restored');
  f.ctx.clearRect(0,0,64,64);f.setMap('orange');b.drawWorld();
  assert.deepEqual(f.pixel(4,5),[0,0,0,0]);
});

test('a page without the optional Syrup module keeps the legacy renderer available',()=>{
  const f=fixture({enabled:false});
  assert.equal(f.box.mapImageState(),'ready');f.box.drawBackground();
  assert.deepEqual(f.pixel(4,4),[170,0,0,255]);
});

test('selecting Syrup warms its modular renderer and existing enemies without fetching the retired painting',async()=>{
  const f=fixture(),b=f.box,requests=[];
  b.game.level=21;b.zones={syrup:{min:21},orange:{min:11}};
  b.MareLateArchipelago={has:()=>false};b.MareEniesLobby={has:()=>false};b.MareSkypiea={has:()=>false};
  b.MareNewIslandArt={prepare:type=>requests.push('enemy:'+type)};
  b.MareMapExports.prepare=id=>requests.push('legacy:'+id);
  b.MareWorldDepth.regions=id=>requests.push('legacy-depth:'+id);
  f.renderer.prepare=()=>{requests.push('syrup-modular');return Promise.resolve();};
  vm.runInContext(entry('prepareRegion'),b);
  b.prepareRegion('syrup');await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(requests,['syrup-modular','enemy:sham','enemy:buchi']);
  requests.length=0;b.prepareRegion('orange');
  assert.deepEqual(requests,['legacy:orange','enemy:mr3','enemy:cabaji','legacy-depth:orange']);
});
