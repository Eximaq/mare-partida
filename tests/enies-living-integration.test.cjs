'use strict';
const installGameRender=require('./helpers/game-render-context.cjs');
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createCanvas}=require('@napi-rs/canvas');

// Exercise the real presentation entry points. Auth, equipment and saves are
// outside this boundary; canvas pixels and requested assets are observable.
const root=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'game.js'),'utf8');
const worldSource=fs.readFileSync(path.join(root,'world-system.js'),'utf8');
const destinations=[
  ['enies-lobby-01','fukurou',95],['enies-lobby-02','kalifa',101],
  ['enies-lobby-03','jabra',104],['enies-lobby-04','blueno',107],
  ['enies-lobby-05','kaku',110]
];
const maps=[...destinations.map(([id])=>id),'enies-lobby'];
function entry(name){
  const match=source.match(new RegExp('^  function '+name+'\\([^]*?^  \\}', 'm'));
  assert.ok(match,'render entry exists: '+name);
  return match[0];
}
function fixture({living=true,mapId='enies-lobby-01'}={}){
  const canvas=createCanvas(64,64),ctx=canvas.getContext('2d'),requested=[];
  let artState='loading',rejectPreparation=false;
  const props=[
    {id:'behind',x:10,y:6,w:12,h:18,base:10,color:'#006600'},
    {id:'ahead',x:18,y:6,w:12,h:22,base:26,color:'#0033cc'}
  ];
  const drawActor=(c,a,color)=>{c.fillStyle=color;c.fillRect(a.x-6,a.y-12,12,12);};
  const renderer={
    prepare(){requested.push('living');return rejectPreparation?Promise.reject(new Error('atlas unavailable')):Promise.resolve();},
    state:()=>artState,props:()=>props,
    ground(c,camera,w,h,time,reduced){c.fillStyle=time===3.25&&reduced?'#126d75':'#000000';c.fillRect(camera.x,camera.y,w,h);},
    prop(c,p,time,reduced){c.fillStyle=time===3.25&&reduced?p.color:'#000000';c.fillRect(p.x,p.y,p.w,p.h);},
    foreground(c,camera,w,h,time,reduced){c.fillStyle=time===3.25&&reduced&&w===64&&h===64?'#112233':'#000000';c.fillRect(1,1,1,1);}
  };
  const box={console,Promise,ctx,W:64,H:64,scene:'lobby',reducedFX:false,
    camera:{x:0,y:0,begin(c){c.save();}},
    activeMap:()=>({id:mapId}),mapKey:()=>mapId,ambientReduced:()=>true,
    world:{hero:{x:16,y:20,visible:true},mobs:[],food:[],projectiles:[],fx:[],time:3.25},
    game:{name:'Navegante',level:110,hp:100,energy:50},session:{respawn:0},npcs:[],
    zones:Object.fromEntries(destinations.map(([id,,min])=>[id,{min}])),
    MareNewIslandArt:{prepare:type=>requested.push('monster:'+type)},
    MareSpriteCombatV2:{preload:type=>requested.push('monster:'+type)},
    dungeonRun:null,factionShowcase:false,ONLINE_GAME:null,hoyaActive:()=>false,
    combatVisualHeight:()=>12,combatActorHeight:()=>12,
    drawHeroLayer(){if(box.world.hero.visible)drawActor(ctx,box.world.hero,'#ff6600');},
    drawSharedLobbyPlayer:p=>drawActor(ctx,p,'#bb1100'),
    drawNPC:p=>drawActor(ctx,p,'#f0d000'),drawMonster:p=>drawActor(ctx,p,'#f0d000'),
    drawPlayerSprite:(c,x,y)=>drawActor(c,{x,y},'#ff6600'),
    playerMapHudBox:()=>({nameY:0}),getDerived:()=>({maxHP:100,maxEnergy:50}),
    mapPlayerIdentity:()=>({}),crewIdentity:null,
    livingWorld:{conditions:()=>({density:1}),actors:()=>[],ground(){},lighting(){},foreground(){},presented(){},drawActor(){},drawNPC(){return false;},drawMonster(c,m,time,draw){return draw(m);}},
    MareMapPlayerHud:{beginFrame(){},flush(){},draw(c){c.fillStyle='#00ffff';c.fillRect(0,0,1,1);}},
    MareMapExports:{install(){},get:()=>({}),
      prepare(){requested.push('legacy-painting');return {complete:true,naturalWidth:1};},
      ground(c){c.fillStyle='#aa0000';c.fillRect(0,0,64,64);}},
    MareWorldDepth:{state:()=> 'ready',
      regions(){requested.push('legacy-masks');return [{id:'legacy',x:0,y:0,w:64,h:64,base:40}];},
      draw(c){c.fillStyle='#ff00ff';c.fillRect(0,0,64,64);},
      silhouette(c){c.fillStyle='#ff00ff';c.fillRect(10,8,12,12);}},
    document:{createElement:()=>createCanvas(1,1)},
    lobbySilhouetteMask:null,lobbySilhouetteCover:null
  };
  if(living)box.MareEniesLiving=renderer;
  installGameRender(box);
  vm.runInContext(worldSource,box,{filename:'world-system.js'});
  Object.assign(box,{
    MareLateArchipelago:{has:()=>false},MareSkypiea:{has:()=>false},
    MareEniesLobby:{has:id=>destinations.some(([key])=>id===key),
      worlds:Object.fromEntries(destinations.map(([id,type])=>[id,{spec:{type}}])),
      prepare(){requested.push('legacy-enies');}}
  });
  vm.runInContext(['drawBackground','drawEntityLayer','drawForegroundLayer','mapImageState','drawSharedFruitEffects','drawWorld','prepareRegion','drawLobbyHarborSilhouette'].map(entry).join('\n'),box,{filename:'game-render-entrypoints.js'});
  return {box,ctx,requested,pixel:(x,y)=>Array.from(ctx.getImageData(x,y,1,1).data),
    state(value,reject=false){artState=value;rejectPreparation=reject;},setMap(value){mapId=value;}};
}

test('all five Enies destinations and the shared alias expose the modular loading state',async()=>{
  for(const id of maps){
    const f=fixture({mapId:id});
    assert.equal(f.box.mapImageState(),'loading',id);
    f.state('ready');assert.equal(f.box.mapImageState(),'ready',id);
    f.state('failed',true);assert.equal(f.box.mapImageState(),'failed',id);
    assert(f.requested.every(name=>name==='living'),'loading never requests the retired map: '+id);
  }
  await new Promise(resolve=>setImmediate(resolve));
});

test('destination selection loads its CP9 opponent and new atlases without the old painting or depth masks',()=>{
  for(const [id,type,min]of destinations){
    const f=fixture({mapId:id});f.box.game.level=min-1;f.box.prepareRegion(id);
    assert.deepEqual(f.requested,[],'the level gate remains active: '+id);
    f.box.game.level=min;f.box.prepareRegion(id);
    assert.deepEqual([...f.requested].sort(),['living','monster:'+type].sort(),id);
  }
});

test('Enies ground receives the world clock and motion preference for every destination',()=>{
  for(const id of maps){
    const f=fixture({mapId:id});f.box.drawBackground();
    assert.deepEqual(f.pixel(4,4),[18,109,117,255],id);
  }
  for(const id of ['orange','enies-lobby-06','enies-lobby-preview']){
    const f=fixture({mapId:id});f.box.drawBackground();
    assert.deepEqual(f.pixel(4,4),[170,0,0,255],'unrelated maps keep their renderer: '+id);
  }
});

test('Enies objects and all actors share foot depth without requesting legacy overlays',()=>{
  for(const id of maps){
    const f=fixture({mapId:id});f.box.scene='hunt';f.box.world.mobs=[{x:42,y:22,alive:true}];
    f.box.drawEntityLayer([{x:42,y:16}]);
    assert.deepEqual(f.pixel(14,12),[255,102,0,255],'hero is in front of the low-base object: '+id);
    assert.deepEqual(f.pixel(20,12),[0,51,204,255],'high-base object covers the hero: '+id);
    assert.deepEqual(f.pixel(42,12),[240,208,0,255],'opponent covers a peer with smaller depth: '+id);
    f.ctx.clearRect(0,0,64,64);f.box.world.hero.visible=false;f.box.world.mobs=[];
    f.box.drawEntityLayer([]);
    assert.deepEqual(f.pixel(14,12),[0,102,0,255],'objects remain without a visible actor: '+id);
    assert(!f.requested.includes('legacy-masks'),id);
  }
});

test('Enies silhouettes clip to the original modular props while keeping the identity HUD',()=>{
  for(const id of maps){
    const f=fixture({mapId:id});f.box.drawEntityLayer([]);f.box.drawForegroundLayer([]);
    assert.deepEqual(f.pixel(14,12),[255,102,0,255],'object behind the hero does not mask it: '+id);
    const covered=f.pixel(20,12);
    assert(covered[0]>100&&covered[1]>120&&covered[2]>200,'occluded actor receives the silhouette: '+id);
    assert.deepEqual(f.pixel(26,12),[0,51,204,255],'mask ends at the actor outline: '+id);
    assert.deepEqual(f.pixel(0,0),[0,255,255,255],'identity HUD remains drawn: '+id);
    assert(!f.requested.includes('legacy-masks'),id);
  }
});

test('Enies scenery does not add a silhouette to an invisible or respawning hero',()=>{
  for(const state of ['invisible','respawning']){
    const f=fixture();f.box.drawEntityLayer([]);
    if(state==='invisible')f.box.world.hero.visible=false;else f.box.session.respawn=1;
    f.box.drawForegroundLayer([]);
    assert.deepEqual(f.pixel(20,12),[0,51,204,255],state);
  }
});

test('Enies foreground uses world coordinates before camera restore on every destination',()=>{
  for(const id of maps){
    const f=fixture({mapId:id}),b=f.box;
    for(const name of ['drawBackground','drawMapTravelMarkers','drawHuntWarnings','drawTalentFields','drawTownActors','drawCombatVfx','drawEntityLayer','drawDungeonChestLabel','drawRankB','drawExpansion','drawJiki','drawForegroundLayer'])b[name]=()=>{};
    b.sharedLobbyPlayers=()=>[];b.ambientWeather={draw(){}};b.camera.begin=c=>{c.save();c.translate(3,4);};
    b.drawWorld();assert.deepEqual(f.pixel(4,5),[17,34,51,255],id);
    f.ctx.fillStyle='#aabbcc';f.ctx.fillRect(0,0,1,1);
    assert.deepEqual(f.pixel(0,0),[170,187,204,255],'camera transform restored: '+id);
    f.ctx.clearRect(0,0,64,64);f.setMap('orange');b.drawWorld();
    assert.deepEqual(f.pixel(4,5),[0,0,0,0],'particles remain scoped to Enies: '+id);
  }
});

test('pages without the optional Enies module retain the existing presentation',()=>{
  for(const [id,type]of destinations){
    const f=fixture({living:false,mapId:id});
    assert.equal(f.box.mapImageState(),'ready',id);f.box.drawBackground();
    assert.deepEqual(f.pixel(4,4),[170,0,0,255],id);
    f.requested.length=0;f.box.prepareRegion(id);
    assert(f.requested.includes('legacy-enies')&&f.requested.includes('legacy-painting')&&f.requested.includes('legacy-masks'),id);
    assert(f.requested.includes('monster:'+type),id);
  }
});

test('both browser entry pages and the static bundle include the Enies renderer after its dependencies',()=>{
  for(const file of ['index.html','ui-preview.html']){
    const html=fs.readFileSync(path.join(root,file),'utf8');
    const scripts=[...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map(m=>m[1]);
    for(const [dependency,consumer]of [['enies-lobby-map-data.js','enies-living-data.js'],['world-ambient-motion.js','enies-living.js'],['enies-living-data.js','enies-living.js'],['enies-living.js','game.js']]){
      assert(scripts.includes(dependency)&&scripts.includes(consumer)&&scripts.indexOf(dependency)<scripts.indexOf(consumer),file+': '+dependency+' before '+consumer);
    }
  }
  const build=fs.readFileSync(path.join(root,'tools/build_pages.py'),'utf8');
  for(const file of ['enies-living-data.js','enies-living.js'])assert(build.includes("'"+file+"'"),'static build ships '+file);
});
