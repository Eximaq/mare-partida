'use strict';
const installGameRender=require('./helpers/game-render-context.cjs');
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createCanvas}=require('@napi-rs/canvas');

// Exercise the real game render/entry functions without starting auth or saves.
// Distinct Canvas colors expose a missing branch, wrong clock or depth ordering.
const source=fs.readFileSync(path.join(__dirname,'../game.js'),'utf8');
const worldSource=fs.readFileSync(path.join(__dirname,'../world-system.js'),'utf8');
function entry(name){
  const match=source.match(new RegExp('^  (?:async )?function '+name+'\\([^]*?^  \\}', 'm'));
  assert.ok(match,'game entry exists: '+name);
  return match[0];
}
function fixture({living=true,mapId='quest-dungeons'}={}){
  const canvas=createCanvas(64,64),ctx=canvas.getContext('2d');
  const requested=[];
  let artState='loading',rejectPreparation=false;
  const props=[
    {id:'behind',x:10,y:6,w:12,h:18,base:10,color:'#006600'},
    {id:'ahead',x:18,y:6,w:12,h:22,base:26,color:'#0033cc'}
  ];
  const drawActor=(c,a,color)=>{c.fillStyle=color;c.fillRect(a.x-6,a.y-12,12,12);};
  const renderer={
    prepare(){requested.push('living');return rejectPreparation?Promise.reject(new Error('atlas unavailable')):Promise.resolve();},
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
    game:{name:'Navegante',characterId:'character',level:26,hp:100,energy:50},session:{respawn:0},npcs:[],
    dungeonRun:null,factionShowcase:false,ONLINE_GAME:null,hoyaActive:()=>false,
    combatVisualHeight:()=>12,combatActorHeight:()=>12,
    drawHeroLayer(){if(box.world.hero.visible)drawActor(ctx,box.world.hero,'#ff6600');},
    drawSharedLobbyPlayer:p=>drawActor(ctx,p,'#bb1100'),
    drawNPC:p=>drawActor(ctx,p,'#f0d000'),
    drawMonster:p=>drawActor(ctx,p,'#f0d000'),
    drawPlayerSprite:(c,x,y)=>drawActor(c,{x,y},'#ff6600'),
    playerMapHudBox:()=>({nameY:0}),getDerived:()=>({maxHP:100,maxEnergy:50}),
    mapPlayerIdentity:()=>({}),crewIdentity:null,
    MareMapPlayerHud:{draw(c){c.fillStyle='#00ffff';c.fillRect(0,0,1,1);}},
    MareBossArena:{state:()=> 'ready'},
    MareMarineford:{state:()=> 'ready'},
    MareMapExports:{install(){},get:()=>({}),prepare:()=>{requested.push('legacy');return {complete:true,naturalWidth:1};},ground(c){c.fillStyle='#aa0000';c.fillRect(0,0,64,64);}},
    MareWorldDepth:{state:()=> 'ready',regions:()=>[{id:'legacy',x:0,y:0,w:64,h:64,base:40}],
      draw(c){c.fillStyle='#ff00ff';c.fillRect(0,0,64,64);},
      silhouette(c){c.fillStyle='#ff00ff';c.fillRect(10,8,12,12);}},
    document:{createElement:()=>createCanvas(1,1)},
    lobbySilhouetteMask:null,lobbySilhouetteCover:null
  };
  if(living)box.MareBossArenaLiving=renderer;
  installGameRender(box);
  vm.runInContext(worldSource,box,{filename:'world-system.js'});
  vm.runInContext(['drawBackground','drawEntityLayer','drawForegroundLayer','mapImageState','drawSharedFruitEffects','drawWorld','drawLobbyHarborSilhouette','enterBossDungeon'].map(entry).join('\n'),box,{filename:'game-boss-arena-entrypoints.js'});
  return {box,ctx,renderer,props,requested,pixel:(x,y)=>Array.from(ctx.getImageData(x,y,1,1).data),
    state(value,reject=false){artState=value;rejectPreparation=reject;},setMap(value){mapId=value;}};
}

test('the boss arena waits for its modular art and reports a failed load',async()=>{
  const f=fixture();
  assert.equal(f.box.mapImageState(),'loading');
  f.state('ready');assert.equal(f.box.mapImageState(),'ready');
  f.state('failed',true);assert.equal(f.box.mapImageState(),'failed');
  await new Promise(resolve=>setImmediate(resolve));
});

test('the arena terrain receives the ambient clock and reduced-motion preference',()=>{
  const f=fixture();f.box.drawBackground();
  assert.deepEqual(f.pixel(4,4),[18,109,117,255]);
  f.setMap('marineford');f.box.drawBackground();
  assert.deepEqual(f.pixel(4,4),[170,0,0,255],'the weekly Marineford arena keeps its renderer');
});

test('the private Akainu rehearsal uses the same living dungeon floor',()=>{
  const f=fixture();
  f.box.ONLINE_GAME={data:{online:{battle:{weeklyBossInstanceId:'private-test',weeklyBossTest:true}}}};
  f.box.drawBackground();
  assert.deepEqual(f.pixel(4,4),[18,109,117,255]);
});

test('arena objects join the actor depth queue and remain visible in an empty victory room',()=>{
  const f=fixture();f.box.scene='hunt';f.box.world.mobs=[{x:42,y:22,alive:true}];
  f.box.drawEntityLayer([{x:42,y:16}]);
  assert.deepEqual(f.pixel(14,12),[255,102,0,255],'hero stands in front of the lower object');
  assert.deepEqual(f.pixel(20,12),[0,51,204,255],'higher object covers the hero');
  assert.deepEqual(f.pixel(42,12),[240,208,0,255],'enemy sorts in front of its remote peer');
  f.ctx.clearRect(0,0,64,64);f.box.world.hero.visible=false;f.box.world.mobs=[];
  f.box.drawEntityLayer([]);
  assert.deepEqual(f.pixel(14,12),[0,102,0,255],'objects remain without an occluded actor');
});

test('the player silhouette is clipped to the independent arena objects',()=>{
  const f=fixture();f.box.drawEntityLayer([]);f.box.drawForegroundLayer([]);
  assert.deepEqual(f.pixel(14,12),[255,102,0,255],'objects behind the hero do not enter its mask');
  const covered=f.pixel(20,12);
  assert.ok(covered[0]>100&&covered[1]>120&&covered[2]>200,'covered pixels receive the pale silhouette');
  assert.deepEqual(f.pixel(26,12),[0,51,204,255],'silhouette does not extend beyond the player');
  assert.deepEqual(f.pixel(0,0),[0,255,255,255],'player identity HUD is retained');
});

test('an invisible or respawning hero does not acquire an arena silhouette',()=>{
  for(const state of ['invisible','respawning']){
    const f=fixture();f.box.drawEntityLayer([]);
    if(state==='invisible')f.box.world.hero.visible=false;else f.box.session.respawn=1;
    f.box.drawForegroundLayer([]);
    assert.deepEqual(f.pixel(20,12),[0,51,204,255],state);
  }
});

test('arena foreground stays in world coordinates and never leaks into Marineford',()=>{
  const f=fixture(),b=f.box;
  for(const name of ['drawBackground','drawMapTravelMarkers','drawHuntWarnings','drawTalentFields','drawTownActors','drawCombatVfx','drawEntityLayer','drawDungeonChestLabel','drawRankB','drawExpansion','drawJiki','drawForegroundLayer'])b[name]=()=>{};
  b.sharedLobbyPlayers=()=>[];b.MareSkypiea={has:()=>false};b.ambientWeather={draw(){}};
  b.camera.begin=c=>{c.save();c.translate(3,4);};
  b.drawWorld();assert.deepEqual(f.pixel(4,5),[17,34,51,255]);
  f.ctx.fillStyle='#aabbcc';f.ctx.fillRect(0,0,1,1);
  assert.deepEqual(f.pixel(0,0),[170,187,204,255],'camera transform is restored');
  f.ctx.clearRect(0,0,64,64);f.setMap('marineford');b.drawWorld();
  assert.deepEqual(f.pixel(4,5),[0,0,0,0],'dungeon particles stay out of the weekly map');
});

test('a page without the optional module retains the established arena presentation',()=>{
  const f=fixture({living:false});
  assert.equal(f.box.mapImageState(),'ready');f.box.drawBackground();
  assert.deepEqual(f.pixel(4,4),[170,0,0,255]);
});

test('offline victory reentry preloads the living arena without changing its pending run',async()=>{
  for(const living of [true,false]){
    const f=fixture({living}),b=f.box;
    Object.assign(b,{dungeonPreparing:false,saveWriter:{owner:true},impelRun:null,
      crypto:{randomUUID:()=> 'unused-new-run'},
      MareBossDungeons:{byId:{alvida:{name:'Alvida',monster:'dungeon-alvida'}},status:()=> 'pending',
        begin:()=>({ok:true,state:b.game,resume:true,record:{runId:'preserved-run',encounterId:'preserved-enemy'}})},
      persistDungeonState(){},initializeSession(){},resizeViewport(){},setAreaLabels(){},applySceneHudLayout(){},closePanel(){},updateUI(){},toast(){}});
    await b.enterBossDungeon('alvida');
    assert.deepEqual(f.requested,[living?'living':'legacy'],'preload selects the available presentation');
    assert.equal(b.dungeonRun.id,'alvida');
    assert.equal(b.dungeonRun.runId,'preserved-run');
    assert.equal(b.dungeonRun.encounterId,'preserved-enemy');
    assert.equal(b.autoPlay,false,'a pending victory does not restart combat');
    assert.equal(b.world.mobs.length,0,'a pending victory does not respawn a boss');
  }
});
