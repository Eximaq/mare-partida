'use strict';
const installGameRender=require('./helpers/game-render-context.cjs');
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createCanvas}=require('@napi-rs/canvas');

// Execute the actual render entry points without booting auth, saves or unrelated
// equipment archives. Canvas pixels are the observation boundary, not call counts.
const source=fs.readFileSync(path.join(__dirname,'../game.js'),'utf8');
const worldSource=fs.readFileSync(path.join(__dirname,'../world-system.js'),'utf8');
function entry(name,optional=false){
  const match=source.match(new RegExp('^  function '+name+'\\([^]*?^  \\}', 'm'));
  if(!match&&optional)return '';
  assert.ok(match,'render entry exists: '+name);
  return match[0];
}
function fixture({harbor=true,mapId='baratie'}={}){
  const canvas=createCanvas(64,64),ctx=canvas.getContext('2d');
  const requested=[];
  let artState='loading',rejectPreparation=false;
  const props=[
    {id:'behind',x:10,y:6,w:12,h:18,base:10,color:'#006600'},
    {id:'ahead',x:18,y:6,w:12,h:22,base:26,color:'#0033cc'}
  ];
  const drawActor=(c,a,color)=>{c.fillStyle=color;c.fillRect(a.x-6,a.y-12,12,12);};
  const renderer={
    prepare:()=>{requested.push('living');return rejectPreparation?Promise.reject(new Error('atlas unavailable')):Promise.resolve();},
    state:()=>artState,
    ground(c,camera,w,h,time,reduced){c.fillStyle=time===3.25&&reduced?'#126d75':'#000000';c.fillRect(camera.x,camera.y,w,h);},
    props:()=>props,
    prop(c,p,time,reduced){c.fillStyle=time===3.25&&reduced?p.color:'#000000';c.fillRect(p.x,p.y,p.w,p.h);},
    foreground(c,camera,w,h,time,reduced){c.fillStyle=time===3.25&&reduced&&w===64&&h===64?'#112233':'#000000';c.fillRect(1,1,1,1);}
  };
  const box={console,Promise,ctx,W:64,H:64,scene:'lobby',reducedFX:false,
    camera:{x:0,y:0,begin(c){c.save();}},
    activeMap:()=>({id:mapId}),mapKey:()=>mapId,ambientReduced:()=>true,
    world:{hero:{x:16,y:20,visible:true},mobs:[],food:[],projectiles:[],fx:[],time:3.25},
    game:{name:'Navegante',level:26,hp:100,energy:50},session:{respawn:0},npcs:[],
    zones:{baratie:{min:26}},
    MareNewIslandArt:{prepare:type=>requested.push('monster:'+type)},
    dungeonRun:null,factionShowcase:false,ONLINE_GAME:null,hoyaActive:()=>false,
    combatVisualHeight:()=>12,combatActorHeight:()=>12,
    drawHeroLayer(){if(box.world.hero.visible)drawActor(ctx,box.world.hero,'#ff6600');},
    drawSharedLobbyPlayer:p=>drawActor(ctx,p,'#bb1100'),
    drawNPC:p=>drawActor(ctx,p,'#f0d000'),
    drawMonster:p=>drawActor(ctx,p,'#f0d000'),
    drawPlayerSprite:(c,x,y)=>drawActor(c,{x,y},'#ff6600'),
    playerMapHudBox:()=>({nameY:0}),getDerived:()=>({maxHP:100,maxEnergy:50}),
    mapPlayerIdentity:()=>({}),crewIdentity:null,
    livingWorld:{conditions:()=>({density:1}),actors:()=>[],ground(){},lighting(){},foreground(){},presented(){},drawActor(){},drawNPC(){return false;},drawMonster(c,m,time,draw){return draw(m);}},
    MareMapPlayerHud:{beginFrame(){},flush(){},draw(c){c.fillStyle='#00ffff';c.fillRect(0,0,1,1);}},
    MareBaratie:{state:()=> 'ready'},
    MareMapExports:{install(){},get:()=>({}),prepare:()=>{requested.push('legacy');return {complete:true,naturalWidth:1};},ground(c){c.fillStyle='#aa0000';c.fillRect(0,0,64,64);}},
    MareWorldDepth:{state:()=> 'ready',regions:()=>[{id:'legacy',x:0,y:0,w:64,h:64,base:40}],
      draw(c){c.fillStyle='#ff00ff';c.fillRect(0,0,64,64);},
      silhouette(c){c.fillStyle='#ff00ff';c.fillRect(10,8,12,12);}},
    document:{createElement:()=>createCanvas(1,1)},
    lobbySilhouetteMask:null,lobbySilhouetteCover:null
  };
  if(harbor)box.MareBaratieLiving=renderer;
  installGameRender(box);
  vm.runInContext(worldSource,box,{filename:'world-system.js'});
  Object.assign(box,{MareLateArchipelago:{has:()=>false},MareEniesLobby:{has:()=>false},MareSkypiea:{has:()=>false}});
  vm.runInContext(['drawBackground','drawEntityLayer','drawForegroundLayer','mapImageState','drawSharedFruitEffects','drawWorld','prepareRegion'].map(name=>entry(name)).join('\n')+'\n'+entry('drawLobbyHarborSilhouette',true),box,{filename:'game-render-entrypoints.js'});
  return {box,ctx,renderer,props,requested,pixel:(x,y)=>Array.from(ctx.getImageData(x,y,1,1).data),
    state(value,reject=false){artState=value;rejectPreparation=reject;},setMap(value){mapId=value;}};
}

test('the active Baratie waits for its modular atlases and surfaces a failed load',async()=>{
  const f=fixture();
  assert.equal(f.box.mapImageState(),'loading');
  f.state('ready');assert.equal(f.box.mapImageState(),'ready');
  f.state('failed',true);assert.equal(f.box.mapImageState(),'failed');
  await new Promise(resolve=>setImmediate(resolve));
});

test('selecting Baratie preloads its original atlases and opponents without downloading the retired painting',()=>{
  const f=fixture();f.box.prepareRegion('baratie');
  assert.deepEqual(f.requested,['living','monster:pearl','monster:gin']);
});

test('the Baratie terrain uses the ambient clock and reduced-motion preference instead of the flattened export',()=>{
  const f=fixture();f.box.drawBackground();
  assert.deepEqual(f.pixel(4,4),[18,109,117,255]);
  f.setMap('orange');f.box.drawBackground();
  assert.deepEqual(f.pixel(4,4),[170,0,0,255],'other maps keep their existing renderer');
});

test('independent Baratie props surround characters in foot-depth order and render even with no visible actor',()=>{
  const f=fixture();f.box.scene='hunt';f.box.world.mobs=[{x:42,y:22,alive:true}];
  f.box.drawEntityLayer([{x:42,y:16}]);
  assert.deepEqual(f.pixel(14,12),[255,102,0,255],'hero is in front of the low-base object');
  assert.deepEqual(f.pixel(20,12),[0,51,204,255],'high-base object covers the hero');
  assert.deepEqual(f.pixel(42,12),[240,208,0,255],'monster and remote player remain in the same depth queue');
  f.ctx.clearRect(0,0,64,64);f.box.world.hero.visible=false;f.box.world.mobs=[];
  f.box.drawEntityLayer([]);
  assert.deepEqual(f.pixel(14,12),[0,102,0,255],'props are not conditional on actor occlusion');
});

test('the local silhouette is clipped to actual modular objects behind which the hero is standing',()=>{
  const f=fixture();f.box.drawEntityLayer([]);f.box.drawForegroundLayer([]);
  assert.deepEqual(f.pixel(14,12),[255,102,0,255],'objects behind the hero do not enter its mask');
  const covered=f.pixel(20,12);
  assert.ok(covered[0]>100&&covered[1]>120&&covered[2]>200,'the covered part receives the pale silhouette');
  assert.deepEqual(f.pixel(26,12),[0,51,204,255],'silhouette does not extend beyond the player');
  assert.deepEqual(f.pixel(0,0),[0,255,255,255],'player identity HUD remains drawn');
});

test('an invisible or respawning local hero does not acquire a scenery silhouette',()=>{
  for(const state of ['invisible','respawning']){
    const f=fixture();f.box.drawEntityLayer([]);
    if(state==='invisible')f.box.world.hero.visible=false;else f.box.session.respawn=1;
    f.box.drawForegroundLayer([]);
    assert.deepEqual(f.pixel(20,12),[0,51,204,255],state);
  }
});

test('Baratie foreground uses world coordinates before camera restore and stays scoped to its map',()=>{
  const f=fixture(),b=f.box;
  for(const name of ['drawBackground','drawMapTravelMarkers','drawHuntWarnings','drawTalentFields','drawTownActors','drawCombatVfx','drawEntityLayer','drawDungeonChestLabel','drawRankB','drawExpansion','drawJiki','drawForegroundLayer'])b[name]=()=>{};
  b.sharedLobbyPlayers=()=>[];b.MareSkypiea={has:()=>false};b.ambientWeather={draw(){}};
  b.camera.begin=c=>{c.save();c.translate(3,4);};
  b.drawWorld();assert.deepEqual(f.pixel(4,5),[17,34,51,255]);
  f.ctx.fillStyle='#aabbcc';f.ctx.fillRect(0,0,1,1);
  assert.deepEqual(f.pixel(0,0),[170,187,204,255],'camera transform is restored');
  f.ctx.clearRect(0,0,64,64);f.setMap('orange');b.drawWorld();
  assert.deepEqual(f.pixel(4,5),[0,0,0,0],'harbor particles never leak to another map');
});

test('a page without the optional living module retains the existing Baratie presentation',()=>{
  const f=fixture({harbor:false});
  assert.equal(f.box.mapImageState(),'ready');f.box.drawBackground();
  assert.deepEqual(f.pixel(4,4),[170,0,0,255]);
});
