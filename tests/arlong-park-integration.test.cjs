'use strict';
const installGameRender=require('./helpers/game-render-context.cjs');
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createCanvas}=require('@napi-rs/canvas');

// Exercise the production draw entry points with pixel fixtures at their renderer
// boundary. Authentication, saves and equipment downloads are not needed here.
const source=fs.readFileSync(path.join(__dirname,'../game.js'),'utf8');
const worldSource=fs.readFileSync(path.join(__dirname,'../world-system.js'),'utf8');
function entry(name){
  const match=source.match(new RegExp('^  function '+name+'\\([^]*?^  \\}', 'm'));
  assert.ok(match,'render entry exists: '+name);
  return match[0];
}
function fixture({present=true,state='ready',mapId='arlong'}={}){
  const canvas=createCanvas(64,64),ctx=canvas.getContext('2d');
  let status=state,legacyStatus='ready';
  const props=[
    {id:'low-base',x:10,y:6,w:12,h:18,base:10,color:'#006600'},
    {id:'high-base',x:18,y:6,w:12,h:22,base:26,color:'#0033cc'}
  ];
  const actor=(c,a,color)=>{c.fillStyle=color;c.fillRect(a.x-6,a.y-12,12,12);};
  const renderer={
    prepare:()=>status==='failed'?Promise.reject(new Error('missing Arlong atlas')):Promise.resolve(),
    state:()=>status,
    ground(c,camera,w,h,time,paused){c.fillStyle=time===3.25&&paused?'#126d75':'#000000';c.fillRect(camera.x,camera.y,w,h);},
    props:()=>props,
    prop(c,p,time,paused){c.fillStyle=time===3.25&&paused?p.color:'#000000';c.fillRect(p.x,p.y,p.w,p.h);},
    foreground(c,camera,w,h,time,paused){c.fillStyle=time===3.25&&paused&&w===64&&h===64?'#112233':'#000000';c.fillRect(1,1,1,1);}
  };
  const box={console,Promise,ctx,W:64,H:64,scene:'hunt',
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
    MareArlong:{state:()=>legacyStatus},MareOrangeTown:{state:()=>legacyStatus},
    MareWorldDepth:{state:()=>legacyStatus,regions:()=>[{id:'legacy',x:0,y:0,w:64,h:64,base:40}],
      draw(c){c.fillStyle='#ff00ff';c.fillRect(0,0,64,64);},
      silhouette(c){c.fillStyle='#ff00ff';c.fillRect(10,8,12,12);}},
    document:{createElement:()=>createCanvas(1,1)},
    lobbySilhouetteMask:null,lobbySilhouetteCover:null
  };
  if(present)box.MareArlongPark=renderer;
  installGameRender(box);
  vm.runInContext(worldSource,box,{filename:'world-system.js'});
  vm.runInContext(['drawBackground','drawEntityLayer','drawForegroundLayer','mapImageState','drawSharedFruitEffects','drawWorld','drawLobbyHarborSilhouette'].map(entry).join('\n'),box,{filename:'game-render-entrypoints.js'});
  return {box,ctx,renderer,pixel:(x,y)=>Array.from(ctx.getImageData(x,y,1,1).data),
    state(value){status=value;},legacy(value){legacyStatus=value;},setMap(value){mapId=value;}};
}

test('ready Arlong atlases replace the flattened scene without waiting for its legacy image',()=>{
  const f=fixture();f.legacy('failed');
  assert.equal(f.box.mapImageState(),'ready');
  f.box.drawBackground();assert.deepEqual(f.pixel(4,4),[18,109,117,255]);
  f.setMap('orange');f.legacy('ready');f.box.drawBackground();
  assert.deepEqual(f.pixel(4,4),[170,0,0,255],'other islands retain their renderer');
});

test('pending, failed and absent Arlong atlases keep the established scene usable',async()=>{
  for(const options of [{state:'loading'},{state:'failed'},{present:false}]){
    const f=fixture(options);
    assert.equal(f.box.mapImageState(),'ready','legacy scene remains available');
    f.box.drawBackground();assert.deepEqual(f.pixel(4,4),[170,0,0,255]);
    f.box.drawEntityLayer([]);assert.deepEqual(f.pixel(20,12),[255,0,255,255]);
  }
  await new Promise(resolve=>setImmediate(resolve));
});

test('independent Arlong objects share foot-depth order with the player, peers and enemies',()=>{
  const f=fixture();f.box.world.mobs=[{x:42,y:22,alive:true}];
  f.box.drawEntityLayer([{x:42,y:16}]);
  assert.deepEqual(f.pixel(14,12),[255,102,0,255],'player is ahead of lower-base scenery');
  assert.deepEqual(f.pixel(20,12),[0,51,204,255],'higher-base scenery covers the player');
  assert.deepEqual(f.pixel(42,12),[240,208,0,255],'enemy and remote player use the same queue');
  f.ctx.clearRect(0,0,64,64);f.box.world.hero.visible=false;f.box.world.mobs=[];
  f.box.drawEntityLayer([]);
  assert.deepEqual(f.pixel(14,12),[0,102,0,255],'objects draw even without overlapping actors');
});

test('Arlong player silhouette uses actual modular object pixels and preserves the identity HUD',()=>{
  const f=fixture();f.box.drawEntityLayer([]);f.box.drawForegroundLayer([]);
  assert.deepEqual(f.pixel(14,12),[255,102,0,255],'only the obscured part is highlighted');
  const covered=f.pixel(20,12);
  assert.ok(covered[0]>100&&covered[1]>120&&covered[2]>200,'covered player is visible through the object');
  assert.deepEqual(f.pixel(26,12),[0,51,204,255],'highlight does not extend outside the player');
  assert.deepEqual(f.pixel(0,0),[0,255,255,255]);
});

test('Arlong foreground remains in world coordinates and never leaks to another island or fallback',()=>{
  const f=fixture(),b=f.box;b.scene='lobby';
  for(const name of ['drawBackground','drawMapTravelMarkers','drawHuntWarnings','drawTalentFields','drawTownActors','drawCombatVfx','drawEntityLayer','drawDungeonChestLabel','drawRankB','drawExpansion','drawJiki','drawForegroundLayer'])b[name]=()=>{};
  b.sharedLobbyPlayers=()=>[];b.MareSkypiea={has:()=>false};b.ambientWeather={draw(){}};
  b.camera.begin=c=>{c.save();c.translate(3,4);};
  b.drawWorld();assert.deepEqual(f.pixel(4,5),[17,34,51,255]);
  f.ctx.fillStyle='#aabbcc';f.ctx.fillRect(0,0,1,1);
  assert.deepEqual(f.pixel(0,0),[170,187,204,255],'camera transform is restored');
  for(const options of [{map:'orange',state:'ready'},{map:'arlong',state:'loading'},{map:'arlong',state:'failed'}]){
    f.ctx.clearRect(0,0,64,64);f.setMap(options.map);f.state(options.state);b.drawWorld();
    assert.deepEqual(f.pixel(4,5),[0,0,0,0]);
  }
});
