'use strict';
const installGameRender=require('./helpers/game-render-context.cjs');
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createCanvas}=require('@napi-rs/canvas');

// Run the real game render entrypoints. Small colored presentation adapters make
// wrong renderer selection, depth order and lost clock arguments visible in pixels.
const source=fs.readFileSync(path.join(__dirname,'../game.js'),'utf8');
function entry(name){
  const match=source.match(new RegExp('^  function '+name+'\\([^]*?^  \\}', 'm'));
  assert.ok(match,'render entry exists: '+name);return match[0];
}
function fixture({living=true}={}){
  const canvas=createCanvas(64,64),ctx=canvas.getContext('2d');
  let mapId='impel-down',artState='loading',rejectPreparation=false;
  const props=[
    {id:'behind',x:10,y:6,w:12,h:18,base:10,color:'#006600'},
    {id:'ahead',x:18,y:6,w:12,h:22,base:26,color:'#0033cc'}
  ];
  const actor=(c,a,color)=>{c.fillStyle=color;c.fillRect(a.x-6,a.y-12,12,12);};
  const renderer={
    prepare:()=>rejectPreparation?Promise.reject(new Error('atlas unavailable')):Promise.resolve(),
    state:()=>artState,
    ground(c,camera,w,h,time,paused){c.fillStyle=time===3.25&&paused?'#126d75':'#000000';c.fillRect(camera.x,camera.y,w,h);},
    props:()=>props,
    prop(c,p,time,paused){c.fillStyle=time===3.25&&paused?p.color:'#000000';c.fillRect(p.x,p.y,p.w,p.h);},
    foreground(c,camera,w,h,time,paused){c.fillStyle=time===3.25&&paused&&w===64&&h===64?'#112233':'#000000';c.fillRect(1,1,1,1);}
  };
  const box={console,Promise,ctx,W:64,H:64,scene:'lobby',reducedFX:false,
    camera:{x:0,y:0,begin(c){c.save();}},
    activeMap:()=>({id:mapId}),mapKey:()=>mapId,ambientReduced:()=>true,
    world:{hero:{x:16,y:20,visible:true},mobs:[],food:[],projectiles:[],fx:[],time:3.25},
    game:{name:'Navegante',level:26,hp:100,energy:50},session:{respawn:0},npcs:[],
    dungeonRun:null,factionShowcase:false,ONLINE_GAME:null,hoyaActive:()=>false,
    combatVisualHeight:()=>12,combatActorHeight:()=>12,
    drawHeroLayer(){if(box.world.hero.visible)actor(ctx,box.world.hero,'#ff6600');},
    drawSharedLobbyPlayer:p=>actor(ctx,p,'#bb1100'),
    drawNPC:p=>actor(ctx,p,'#f0d000'),drawMonster:p=>actor(ctx,p,'#f0d000'),
    drawPlayerSprite:(c,x,y)=>actor(c,{x,y},'#ff6600'),
    playerMapHudBox:()=>({nameY:0}),getDerived:()=>({maxHP:100,maxEnergy:50}),
    mapPlayerIdentity:()=>({}),crewIdentity:null,
    MareMapPlayerHud:{draw(c){c.fillStyle='#00ffff';c.fillRect(0,0,1,1);}},
    MareImpel:{image:{complete:true,naturalWidth:1595},ground(c){c.fillStyle='#aa0000';c.fillRect(0,0,64,64);}},
    MareMapExports:{install(){},get:id=>id==='orange'?{}:null,prepare:()=>({complete:true,naturalWidth:1}),ground(c){c.fillStyle='#bb7700';c.fillRect(0,0,64,64);}},
    MareWorldDepth:{state:()=> 'ready',regions:()=>[{id:'legacy',x:0,y:0,w:64,h:64,base:40}],
      draw(c){c.fillStyle='#ff00ff';c.fillRect(0,0,64,64);},
      silhouette(c){c.fillStyle='#ff00ff';c.fillRect(10,8,12,12);}},
    document:{createElement:()=>createCanvas(1,1)},
    lobbySilhouetteMask:null,lobbySilhouetteCover:null
  };
  if(living)box.MareImpelLiving=renderer;
  installGameRender(box);
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../world-system.js'),'utf8'),box,{filename:'world-system.js'});
  Object.assign(box,{MareSkypiea:{has:()=>false},MareAlubarna:{worlds:{}},MareNewIslands:{},MarePixelWorldMaps:{}});
  vm.runInContext(['drawBackground','drawEntityLayer','drawForegroundLayer','mapImageState','drawSharedFruitEffects','drawWorld','drawLobbyHarborSilhouette'].map(entry).join('\n'),box,{filename:'game-render-entrypoints.js'});
  return {box,ctx,pixel:(x,y)=>Array.from(ctx.getImageData(x,y,1,1).data),
    state(value,reject=false){artState=value;rejectPreparation=reject;},setMap(value){mapId=value;}};
}

test('Impel switches all visual layers only after its modular assets are ready',async()=>{
  const f=fixture();
  for(const state of ['loading','failed']){
    f.state(state,state==='failed');
    assert.equal(f.box.mapImageState(),'ready','available legacy scene keeps play usable');
    f.box.drawBackground();assert.deepEqual(f.pixel(4,4),[170,0,0,255]);
    f.box.drawEntityLayer([]);assert.deepEqual(f.pixel(20,12),[255,0,255,255]);
  }
  f.state('ready');assert.equal(f.box.mapImageState(),'ready');
  f.box.drawBackground();assert.deepEqual(f.pixel(4,4),[18,109,117,255]);
  f.box.drawEntityLayer([]);assert.deepEqual(f.pixel(20,12),[0,51,204,255]);
  await new Promise(resolve=>setImmediate(resolve));
});

test('Impel can finish loading its modular scene even when the legacy image failed',async()=>{
  const f=fixture();f.box.MareImpel.image={complete:true,naturalWidth:0};
  assert.equal(f.box.mapImageState(),'loading');
  f.state('ready');assert.equal(f.box.mapImageState(),'ready');
  f.state('failed',true);assert.equal(f.box.mapImageState(),'failed');
  await new Promise(resolve=>setImmediate(resolve));
});

test('independent prison props share foot-depth order with the hero and real combat actors',()=>{
  const f=fixture();f.state('ready');f.box.scene='hunt';f.box.world.mobs=[{x:42,y:22,alive:true}];
  f.box.drawEntityLayer([{x:42,y:16}]);
  assert.deepEqual(f.pixel(14,12),[255,102,0,255]);
  assert.deepEqual(f.pixel(20,12),[0,51,204,255]);
  assert.deepEqual(f.pixel(42,12),[240,208,0,255]);
  f.ctx.clearRect(0,0,64,64);f.box.world.hero.visible=false;f.box.world.mobs=[];
  f.box.drawEntityLayer([]);assert.deepEqual(f.pixel(14,12),[0,102,0,255]);
});

test('prison silhouettes cover only the occluded part and preserve the player HUD',()=>{
  const f=fixture();f.state('ready');f.box.drawEntityLayer([]);f.box.drawForegroundLayer([]);
  assert.deepEqual(f.pixel(14,12),[255,102,0,255]);
  const covered=f.pixel(20,12);assert.ok(covered[0]>100&&covered[1]>120&&covered[2]>200);
  assert.deepEqual(f.pixel(26,12),[0,51,204,255]);
  assert.deepEqual(f.pixel(0,0),[0,255,255,255]);
});

test('Impel particles use the world camera and never leak into a fallback scene or another map',()=>{
  const f=fixture(),b=f.box;
  for(const name of ['drawBackground','drawMapTravelMarkers','drawHuntWarnings','drawTalentFields','drawTownActors','drawCombatVfx','drawEntityLayer','drawDungeonChestLabel','drawRankB','drawExpansion','drawJiki','drawForegroundLayer'])b[name]=()=>{};
  b.sharedLobbyPlayers=()=>[];b.ambientWeather={draw(){}};b.camera.begin=c=>{c.save();c.translate(3,4);};
  b.drawWorld();assert.deepEqual(f.pixel(4,5),[0,0,0,0]);
  f.state('ready');b.drawWorld();assert.deepEqual(f.pixel(4,5),[17,34,51,255]);
  f.ctx.fillStyle='#aabbcc';f.ctx.fillRect(0,0,1,1);assert.deepEqual(f.pixel(0,0),[170,187,204,255]);
  f.ctx.clearRect(0,0,64,64);f.setMap('orange');b.drawWorld();assert.deepEqual(f.pixel(4,5),[0,0,0,0]);
});

test('Impel keeps its existing renderer when the optional living module is absent',()=>{
  const f=fixture({living:false});assert.equal(f.box.mapImageState(),'ready');
  f.box.drawBackground();assert.deepEqual(f.pixel(4,4),[170,0,0,255]);
  f.setMap('orange');f.box.drawBackground();assert.deepEqual(f.pixel(4,4),[187,119,0,255]);
});
