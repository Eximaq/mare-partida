'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createCanvas}=require('@napi-rs/canvas');

// Execute the production entry points. Fixed pixels at the scenery boundary
// expose the wrong renderer, actor ordering, clock or camera coordinates.
const source=fs.readFileSync(path.join(__dirname,'../game.js'),'utf8');
const worldSource=fs.readFileSync(path.join(__dirname,'../world-system.js'),'utf8');
const destinations=[
  ['sabaody-01','pacifista',131],['sabaody-02','urouge',136],
  ['sabaody-03','hawkins',141],['sabaody-04','x-drake',146]
];
const ids=destinations.map(([id])=>id);
function entry(name){
  const match=source.match(new RegExp('^  function '+name+'\\([^]*?^  \\}', 'm'));
  assert.ok(match,'render entry exists: '+name);
  return match[0];
}
function fixture({present=true,state='ready',mapId='sabaody-01'}={}){
  const canvas=createCanvas(64,64),ctx=canvas.getContext('2d'),requests=[];
  let status=state,legacyStatus='ready',reduced=true;
  const props=[
    {id:'tree-behind',x:10,y:6,w:12,h:18,base:10,color:'#006600'},
    {id:'roof-ahead',x:18,y:6,w:12,h:22,base:26,color:'#0033cc'}
  ];
  const actor=(c,a,color)=>{c.fillStyle=color;c.fillRect(a.x-6,a.y-12,12,12);};
  const timing=(time,paused)=>time===3.25&&paused===(reduced||box.document.hidden);
  const renderer={
    has:id=>ids.includes(id),
    prepare(){requests.push('living');return status==='failed'?Promise.reject(new Error('missing Sabaody atlas')):Promise.resolve();},
    state:()=>status,
    props:()=>props,
    ground(c,camera,w,h,time,paused){c.fillStyle=timing(time,paused)?'#126d75':'#000000';c.fillRect(camera.x,camera.y,w,h);},
    prop(c,p,time,paused){c.fillStyle=timing(time,paused)?p.color:'#000000';c.fillRect(p.x,p.y,p.w,p.h);},
    foreground(c,camera,w,h,time,paused){c.fillStyle=timing(time,paused)&&w===64&&h===64?'#112233':'#000000';c.fillRect(1,1,1,1);}
  };
  const late=Object.fromEntries([...destinations,['thriller-bark-01','absalom',114]].map(([id,type,min])=>[id,{spec:{type,min}}]));
  const box={console,Promise,ctx,W:64,H:64,scene:'hunt',
    camera:{x:0,y:0,begin(c){c.save();}},
    activeMap:()=>({id:mapId}),mapKey:()=>mapId,ambientReduced:()=>reduced,
    world:{hero:{x:16,y:20,visible:true},mobs:[],food:[],projectiles:[],fx:[],time:3.25},
    game:{name:'Navegante',level:180,hp:100,energy:50},session:{respawn:0},npcs:[],
    zones:Object.fromEntries(Object.entries(late).map(([id,w])=>[id,{min:w.spec.min}])),
    dungeonRun:null,factionShowcase:false,ONLINE_GAME:null,hoyaActive:()=>false,
    combatVisualHeight:()=>12,combatActorHeight:()=>12,
    drawHeroLayer(){if(box.world.hero.visible)actor(ctx,box.world.hero,'#ff6600');},
    drawSharedLobbyPlayer:p=>actor(ctx,p,'#bb1100'),
    drawMonster:p=>actor(ctx,p,'#f0d000'),
    drawPlayerSprite:(c,x,y)=>actor(c,{x,y},'#ff6600'),
    playerMapHudBox:()=>({nameY:0}),getDerived:()=>({maxHP:100,maxEnergy:50}),
    mapPlayerIdentity:()=>({}),crewIdentity:null,
    livingWorld:{conditions:()=>({density:1}),actors:()=>[],ground(){},lighting(){},foreground(){},presented(){},drawActor(){},drawNPC(){return false;},drawMonster(c,m,time,draw){return draw(m);}},
    MareMapPlayerHud:{beginFrame(){},flush(){},draw(c){c.fillStyle='#00ffff';c.fillRect(0,0,1,1);}},
    MareMapExports:{install(){},get:()=>({}),
      prepare(id){requests.push('legacy-map:'+id);return {complete:legacyStatus!=='loading',naturalWidth:legacyStatus==='failed'?0:1};},
      ground(c){c.fillStyle='#aa0000';c.fillRect(0,0,64,64);}},
    MareWorldDepth:{state:()=>legacyStatus,
      regions(id){requests.push('legacy-depth:'+id);return [{id:'legacy',x:0,y:0,w:64,h:64,base:40}];},
      draw(c){c.fillStyle='#ff00ff';c.fillRect(0,0,64,64);},
      silhouette(c){c.fillStyle='#ff00ff';c.fillRect(10,8,12,12);}},
    document:{hidden:false,createElement:()=>createCanvas(1,1)},
    lobbySilhouetteMask:null,lobbySilhouetteCover:null
  };
  if(present)box.MareSabaodyLiving=renderer;
  require('./helpers/game-render-context.cjs')(box);vm.runInContext(worldSource,box,{filename:'world-system.js'});
  Object.assign(box,{
    MareLateArchipelago:{worlds:late,has:id=>Object.hasOwn(late,id),prepare:id=>requests.push('late-map:'+id)},
    MareSpriteCombatV2:{preload:type=>requests.push('monster:'+type)},
    MareNewIslandArt:{prepare:type=>requests.push('island-monster:'+type)},
    MareSkypiea:{has:()=>false},MareEniesLobby:{has:()=>false}
  });
  vm.runInContext(['drawBackground','drawEntityLayer','drawForegroundLayer','mapImageState','drawSharedFruitEffects','drawWorld','drawLobbyHarborSilhouette','prepareRegion'].map(entry).join('\n'),box,{filename:'game-render-entrypoints.js'});
  return {box,ctx,renderer,requests,pixel:(x,y)=>Array.from(ctx.getImageData(x,y,1,1).data),
    state(value){status=value;},legacy(value){legacyStatus=value;},setMap(value){mapId=value;},
    motion(value,hidden=false){reduced=value;box.document.hidden=hidden;}};
}
function foregroundFixture(f){
  const b=f.box;b.scene='lobby';
  for(const name of ['drawBackground','drawMapTravelMarkers','drawHuntWarnings','drawTalentFields','drawTownActors','drawCombatVfx','drawEntityLayer','drawDungeonChestLabel','drawRankB','drawExpansion','drawJiki','drawForegroundLayer'])b[name]=()=>{};
  b.sharedLobbyPlayers=()=>[];b.ambientWeather={draw(){}};
  b.camera.begin=c=>{c.save();c.translate(3,4);};
}

test('all four Sabaody destinations select ready living scenery independently of the legacy image',()=>{
  for(const mapId of ids){
    const f=fixture({mapId});f.legacy('failed');
    assert.equal(f.box.mapImageState(),'ready',mapId);
    f.box.drawBackground();assert.deepEqual(f.pixel(4,4),[18,109,117,255],mapId);
    assert.deepEqual(f.requests,['living'],'a ready renderer does not request the old painting');
  }
});

test('loading, failed and absent Sabaody modules preserve usable legacy ground and depth',async()=>{
  for(const mapId of ids)for(const options of [{state:'loading'},{state:'failed'},{present:false}]){
    const f=fixture({mapId,...options});
    assert.equal(f.box.mapImageState(),'ready','legacy scene is available');
    f.box.drawBackground();assert.deepEqual(f.pixel(4,4),[170,0,0,255]);
    f.box.drawEntityLayer([]);assert.deepEqual(f.pixel(20,12),[255,0,255,255]);
    f.legacy('loading');assert.equal(f.box.mapImageState(),'loading');
    f.legacy('failed');assert.equal(f.box.mapImageState(),'failed');
  }
  await new Promise(resolve=>setImmediate(resolve));
});

test('Sabaody selection warms only its living atlas and correct opponent after the existing level gate',async()=>{
  for(const [mapId,type,min] of destinations){
    const f=fixture({mapId});f.box.game.level=min-1;f.box.prepareRegion(mapId);
    assert.deepEqual(f.requests,[],'the level gate remains in force');
    f.box.game.level=min;f.box.prepareRegion(mapId);
    assert.deepEqual(f.requests.slice().sort(),['living','monster:'+type].sort(),mapId);
    f.requests.length=0;f.state('failed');f.box.prepareRegion(mapId);
    assert.deepEqual(f.requests.slice().sort(),['living','monster:'+type].sort(),'preload rejection remains contained');
  }
  await new Promise(resolve=>setImmediate(resolve));
});

test('region IDs, unknown Sabaody destinations and other later maps keep their existing renderer and preload',()=>{
  for(const mapId of ['sabaody','sabaody-00','sabaody-05','sabaody-01-extra','thriller-bark-01']){
    const f=fixture({mapId});assert.equal(f.box.mapImageState(),'ready');
    f.box.drawBackground();assert.deepEqual(f.pixel(4,4),[170,0,0,255],mapId);
    assert.ok(!f.requests.includes('living'));
  }
  const f=fixture({mapId:'thriller-bark-01'});f.box.prepareRegion('thriller-bark-01');
  assert.deepEqual(f.requests,['late-map:thriller-bark-01','monster:absalom','legacy-map:thriller-bark-01','legacy-depth:thriller-bark-01']);
  const absent=fixture({present:false});absent.box.prepareRegion('sabaody-01');
  assert.deepEqual(absent.requests,['late-map:sabaody-01','monster:pacifista','legacy-map:sabaody-01','legacy-depth:sabaody-01']);
});

test('independent Sabaody props share foot-depth ordering with local and remote actors in every destination',()=>{
  for(const mapId of ids){
    const f=fixture({mapId});f.box.world.mobs=[{x:42,y:22,alive:true}];
    f.box.drawEntityLayer([{x:42,y:16}]);
    assert.deepEqual(f.pixel(14,12),[255,102,0,255],'player covers the object behind its feet');
    assert.deepEqual(f.pixel(20,12),[0,51,204,255],'higher object covers the player');
    assert.deepEqual(f.pixel(42,12),[240,208,0,255],'enemy and remote player keep their order');
    f.ctx.clearRect(0,0,64,64);f.box.world.hero.visible=false;f.box.world.mobs=[];f.box.drawEntityLayer([]);
    assert.deepEqual(f.pixel(14,12),[0,102,0,255],'objects exist without overlapping actors');
  }
});

test('Sabaody silhouettes use actual modular object pixels and retain the existing identity HUD',()=>{
  for(const mapId of ids){
    const f=fixture({mapId});f.box.drawEntityLayer([]);f.box.drawForegroundLayer([]);
    assert.deepEqual(f.pixel(14,12),[255,102,0,255],'uncovered player remains unchanged');
    const covered=f.pixel(20,12);assert.ok(covered[0]>100&&covered[1]>120&&covered[2]>200,'covered player receives the silhouette');
    assert.deepEqual(f.pixel(26,12),[0,51,204,255],'mask stays inside the player');
    assert.deepEqual(f.pixel(0,0),[0,255,255,255]);
  }
});

test('Sabaody foreground uses world coordinates, restores the camera and stays out of fallback and unrelated maps',()=>{
  for(const mapId of ids){
    const f=fixture({mapId});foregroundFixture(f);f.box.drawWorld();
    assert.deepEqual(f.pixel(4,5),[17,34,51,255],mapId);
    f.ctx.fillStyle='#aabbcc';f.ctx.fillRect(0,0,1,1);assert.deepEqual(f.pixel(0,0),[170,187,204,255]);
    for(const state of ['loading','failed']){
      f.ctx.clearRect(0,0,64,64);f.state(state);f.box.drawWorld();assert.deepEqual(f.pixel(4,5),[0,0,0,0]);
    }
    f.state('ready');f.setMap('thriller-bark-01');f.ctx.clearRect(0,0,64,64);f.box.drawWorld();
    assert.deepEqual(f.pixel(4,5),[0,0,0,0]);
  }
});

test('Sabaody receives the same world clock and pause preference in ground, props, silhouette and foreground',()=>{
  for(const [reduced,hidden] of [[false,false],[true,false],[false,true]]){
    const f=fixture();f.motion(reduced,hidden);f.box.drawBackground();
    assert.deepEqual(f.pixel(4,4),[18,109,117,255]);
    f.box.drawEntityLayer([]);assert.deepEqual(f.pixel(20,12),[0,51,204,255]);
    f.box.drawForegroundLayer([]);const covered=f.pixel(20,12);
    assert.ok(covered[0]>100&&covered[1]>120&&covered[2]>200,'silhouette shares the paused pose');
    foregroundFixture(f);f.box.drawWorld();assert.deepEqual(f.pixel(4,5),[17,34,51,255]);
  }
});
