'use strict';
const installGameRender=require('./helpers/game-render-context.cjs');
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createCanvas}=require('@napi-rs/canvas');

// Run the shipped game entry points against fixed pixels at the renderer
// boundary. This catches route, clock, ordering and silhouette regressions.
const source=fs.readFileSync(path.join(__dirname,'../game.js'),'utf8');
const worldSource=fs.readFileSync(path.join(__dirname,'../world-system.js'),'utf8');
const hunts=Array.from({length:6},(_,i)=>'marineford-0'+(i+1));
const destinations=['marineford',...hunts];
function entry(name){
  const match=source.match(new RegExp('^  function '+name+'\\([^]*?^  \\}', 'm'));
  assert.ok(match,'render entry exists: '+name);
  return match[0];
}
function fixture({enabled=true}={}){
  const canvas=createCanvas(64,64),ctx=canvas.getContext('2d');
  let mapId='marineford',artState='loading',rejectPreparation=false;
  const props=[
    {id:'wall-behind',x:10,y:6,w:12,h:18,base:10,color:'#006600'},
    {id:'platform-ahead',x:18,y:6,w:12,h:22,base:26,color:'#0033cc'}
  ];
  const actor=(c,a,color)=>{c.fillStyle=color;c.fillRect(a.x-6,a.y-12,12,12);};
  const correct=(t,reduced)=>t===3.25&&reduced;
  const frozen=[],effects=[];
  const renderer={
    has:id=>destinations.includes(id),
    prepare:()=>rejectPreparation?Promise.reject(new Error('missing Marineford atlas')):Promise.resolve(),
    state:()=>artState,props:()=>props,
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
    drawSharedLobbyPlayer:p=>actor(ctx,p,'#bb1100'),drawMonster:p=>actor(ctx,p,'#f0d000'),
    drawPlayerSprite:(c,x,y)=>actor(c,{x,y},'#ff6600'),
    playerMapHudBox:()=>({nameY:0}),getDerived:()=>({maxHP:100,maxEnergy:50}),
    mapPlayerIdentity:()=>({}),crewIdentity:null,
    MareMapPlayerHud:{draw(c){c.fillStyle='#00ffff';c.fillRect(0,0,1,1);}},
    MareMapExports:{install(){},get:()=>({}),prepare:()=>({complete:true,naturalWidth:1}),ground(c){c.fillStyle='#aa0000';c.fillRect(0,0,64,64);}},
    MareMarineford:{state:()=> 'ready'},MareOrangeTown:{state:()=> 'ready'},
    MareWorldDepth:{state:()=> 'ready',regions:()=>[{id:'legacy',x:0,y:0,w:64,h:64,base:40}],
      draw(c){c.fillStyle='#ff00ff';c.fillRect(0,0,64,64);},
      silhouette(c){c.fillStyle='#ff00ff';c.fillRect(10,8,12,12);}},
    MareWeeklyAdmiralArt:{frozen(c,hero,height,until){frozen.push({hero,height,until});},
      vfx(c,mob,layer){effects.push({mob,layer});c.fillStyle='#ee7700';c.fillRect(40,40,2,2);}},
    KaizokuAkainuArt:{now:()=>1500},
    document:{createElement:()=>createCanvas(1,1)},
    lobbySilhouetteMask:null,lobbySilhouetteCover:null
  };
  if(enabled)box.MareMarinefordLiving=renderer;
  installGameRender(box);vm.runInContext(worldSource,box,{filename:'world-system.js'});
  vm.runInContext(['drawBackground','drawEntityLayer','drawForegroundLayer','mapImageState','drawSharedFruitEffects','drawWorld','drawLobbyHarborSilhouette'].map(entry).join('\n'),box,{filename:'game-marineford-entrypoints.js'});
  return {box,ctx,renderer,frozen,effects,pixel:(x,y)=>Array.from(ctx.getImageData(x,y,1,1).data),
    state(value,reject=false){artState=value;rejectPreparation=reject;},
    setMap(value){mapId=value;box.ONLINE_GAME=value==='marineford'?{data:{online:{battle:{weeklyBossInstanceId:'weekly-fixture',weeklyFrozenUntil:9000}}}}:null;}};
}

test('six hunts and the weekly arena wait for living assets and expose failure without the old painting',async()=>{
  const f=fixture();
  for(const id of destinations){
    f.setMap(id);f.state('loading');assert.equal(f.box.mapImageState(),'loading',id);
    f.state('ready');assert.equal(f.box.mapImageState(),'ready',id);
    f.state('failed',true);assert.equal(f.box.mapImageState(),'failed',id);
  }
  await new Promise(resolve=>setImmediate(resolve));
});

test('Marineford ground shares world time and ambient pause, scoped to its seven destinations',()=>{
  const f=fixture();
  for(const id of destinations){f.setMap(id);f.box.drawBackground();assert.deepEqual(f.pixel(4,4),[18,109,117,255],id);}
  for(const id of ['orange','quest-dungeons','arena-espadachins','marineford-unknown']){
    f.setMap(id);f.box.drawBackground();assert.deepEqual(f.pixel(4,4),[170,0,0,255],id+' retains its own ground');
  }
});

test('Marineford objects interleave by feet with players and bosses in all six hunts and the weekly arena',()=>{
  const f=fixture();
  for(const id of destinations){
    f.setMap(id);f.ctx.clearRect(0,0,64,64);f.box.world.mobs=[{x:42,y:22,alive:true}];
    f.box.drawEntityLayer([{x:42,y:16}]);
    assert.deepEqual(f.pixel(14,12),[255,102,0,255],id+': player covers the object behind its feet');
    assert.deepEqual(f.pixel(20,12),[0,51,204,255],id+': foreground object covers the player');
    assert.deepEqual(f.pixel(42,12),[240,208,0,255],id+': boss covers the remote player behind it');
  }
  assert.equal(f.frozen.length,1,'weekly freeze presentation remains attached to the player');
  assert.equal(f.frozen[0].until,9000);
  f.ctx.clearRect(0,0,64,64);f.box.world.hero.visible=false;f.box.world.mobs=[];f.box.drawEntityLayer([]);
  assert.deepEqual(f.pixel(14,12),[0,102,0,255],'independent objects draw without a nearby actor');
});

test('Marineford silhouettes use the living object alpha and retain the identity HUD in both modes',()=>{
  const f=fixture();
  for(const id of destinations){
    f.setMap(id);f.ctx.clearRect(0,0,64,64);f.box.drawEntityLayer([]);f.box.drawForegroundLayer([]);
    assert.deepEqual(f.pixel(14,12),[255,102,0,255],id);
    const covered=f.pixel(20,12);
    assert.ok(covered[0]>100&&covered[1]>120&&covered[2]>200,id+': pale silhouette only where covered');
    assert.deepEqual(f.pixel(26,12),[0,51,204,255],id+': mask stays inside the player');
    assert.deepEqual(f.pixel(0,0),[0,255,255,255],id+': identity HUD remains visible');
  }
});

test('Marineford foreground follows the camera while the official weekly boss keeps its front VFX',()=>{
  const f=fixture(),b=f.box;
  for(const name of ['drawBackground','drawMapTravelMarkers','drawHuntWarnings','drawTalentFields','drawTownActors','drawCombatVfx','drawEntityLayer','drawDungeonChestLabel','drawRankB','drawExpansion','drawJiki','drawForegroundLayer'])b[name]=()=>{};
  b.sharedLobbyPlayers=()=>[];b.MareSkypiea={has:()=>false};b.ambientWeather={draw(){}};
  b.navigator=()=>({});b.MareHakiArt={drawKing(){}};b.presentHaki=()=>({});b.combatLine=()=>true;
  b.MareRankC={marked:()=>false};b.livingMobs=()=>b.world.mobs.filter(m=>m.alive);
  b.camera.begin=c=>{c.save();c.translate(3,4);};
  for(const id of destinations){
    f.setMap(id);f.ctx.clearRect(0,0,64,64);b.world.mobs=[{id:'admiral',x:42,y:22,alive:true}];b.drawWorld();
    assert.deepEqual(f.pixel(4,5),[17,34,51,255],id+': foreground uses world coordinates');
    assert.deepEqual(f.pixel(43,44),id==='marineford'?[238,119,0,255]:[0,0,0,0],id+': weekly VFX routing');
    f.ctx.fillStyle='#aabbcc';f.ctx.fillRect(0,0,1,1);assert.deepEqual(f.pixel(0,0),[170,187,204,255],'camera transform is restored');
  }
  assert.equal(f.effects.length,1);assert.equal(f.effects[0].layer,'front');
  for(const id of ['quest-dungeons','arena-espadachins','marineford-unknown']){
    f.ctx.clearRect(0,0,64,64);f.setMap(id);b.drawWorld();assert.deepEqual(f.pixel(4,5),[0,0,0,0],id);
  }
});

test('weekly defeat presentation survives the map replacement until its existing timeout',()=>{
  const f=fixture();f.setMap('marineford');f.box.world.mobs=[{x:42,y:22,alive:false,source:'weekly-boss',defeatedAt:1000}];
  f.box.drawEntityLayer([]);assert.deepEqual(f.pixel(42,12),[240,208,0,255]);
  f.ctx.clearRect(0,0,64,64);f.box.KaizokuAkainuArt.now=()=>2200;f.box.drawEntityLayer([]);
  assert.deepEqual(f.pixel(42,12),[0,0,0,0]);
});

test('pages without the optional Marineford module retain the legacy map renderer',()=>{
  const f=fixture({enabled:false});
  for(const id of destinations){f.setMap(id);assert.equal(f.box.mapImageState(),'ready',id);f.box.drawBackground();assert.deepEqual(f.pixel(4,4),[170,0,0,255],id);}
});

test('selecting each Marineford hunt warms living assets and its existing enemy without fetching the retired painting',async()=>{
  const f=fixture(),b=f.box,requests=[],enemies=['squard','onigumo','little-oars-jr','izo','vista','jozu'];
  b.game.level=180;b.zones=Object.fromEntries([...hunts,'sabaody-01'].map(id=>[id,{min:1}]));
  b.MareLateArchipelago={has:id=>!!b.zones[id],prepare:id=>requests.push('late-legacy:'+id),
    worlds:Object.fromEntries([...hunts,'sabaody-01'].map((id,i)=>[id,{spec:{type:enemies[i]||'pacifista'}}]))};
  b.MareSpriteCombatV2={preload:type=>requests.push('enemy:'+type)};
  b.MareEniesLobby={has:()=>false};b.MareSkypiea={has:()=>false};
  b.MareMapExports.prepare=id=>requests.push('legacy:'+id);b.MareWorldDepth.regions=id=>requests.push('legacy-depth:'+id);
  f.renderer.prepare=()=>{requests.push('marineford-living');return Promise.resolve();};
  vm.runInContext(entry('prepareRegion'),b);
  for(const [i,id]of hunts.entries()){
    requests.length=0;b.prepareRegion(id);await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(requests,['enemy:'+enemies[i],'marineford-living'],id);
  }
  requests.length=0;b.prepareRegion('sabaody-01');
  assert.deepEqual(requests,['late-legacy:sabaody-01','enemy:pacifista','legacy:sabaody-01','legacy-depth:sabaody-01']);
});
