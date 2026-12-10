'use strict';
const installGameRender=require('./helpers/game-render-context.cjs');
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createCanvas}=require('@napi-rs/canvas');

// Run the real game render entry points. The fixture replaces unrelated auth,
// equipment and combat art; canvas pixels expose which scene and depth won.
const source=fs.readFileSync(path.join(__dirname,'../game.js'),'utf8');
const worldSource=fs.readFileSync(path.join(__dirname,'../world-system.js'),'utf8');
function entry(name){
  const match=source.match(new RegExp('^  function '+name+'\\([^]*?^  \\}', 'm'));
  assert.ok(match,'render entry exists: '+name);
  return match[0];
}
function fixture({modular=true,mapId='arena-espadachins'}={}){
  const canvas=createCanvas(64,64),ctx=canvas.getContext('2d');
  let artState='loading',rejectPreparation=false;
  const props=[
    {id:'behind',x:10,y:6,w:12,h:18,base:10,color:'#006600'},
    {id:'ahead',x:18,y:6,w:12,h:22,base:26,color:'#0033cc'}
  ];
  const drawActor=(c,a,color)=>{c.fillStyle=color;c.fillRect(a.x-6,a.y-12,12,12);};
  const renderer={
    prepare:()=>rejectPreparation?Promise.reject(new Error('atlas unavailable')):Promise.resolve(),
    state:()=>artState,
    ground(c,camera,w,h,time,reduced){c.fillStyle=time===3.25&&reduced?'#126d75':'#000000';c.fillRect(camera.x,camera.y,w,h);},
    props:()=>props,
    prop(c,p,time,reduced){
      c.fillStyle=time===3.25&&reduced?p.color:'#000000';
      if(p.id==='ahead'){
        // A transparent opening must not turn into an opaque silhouette mask.
        c.fillRect(p.x,p.y,2,p.h);c.fillRect(p.x+4,p.y,p.w-4,p.h);
      }else c.fillRect(p.x,p.y,p.w,p.h);
    },
    foreground(c,camera,w,h,time,reduced){c.fillStyle=time===3.25&&reduced&&w===64&&h===64?'#112233':'#000000';c.fillRect(1,1,2,1);}
  };
  const loading={dataset:{},hidden:false,label:{textContent:''},querySelector(){return this.label;}};
  loading.classList={toggle(name,hidden){loading.hidden=hidden;}};
  const box={console,Promise,ctx,W:64,H:64,scene:'hunt',reducedFX:false,
    camera:{x:0,y:0,begin(c){c.save();}},
    activeMap:()=>({id:mapId}),mapKey:()=>mapId,ambientReduced:()=>true,
    world:{hero:{x:16,y:20,visible:true},mobs:[],food:[],projectiles:[],fx:[],time:3.25},
    game:{name:'Espadachim',hp:100,energy:50},session:{respawn:0},npcs:[],
    dungeonRun:null,factionShowcase:false,ONLINE_GAME:null,hoyaActive:()=>false,
    combatVisualHeight:()=>12,combatActorHeight:()=>12,
    drawHeroLayer(){if(box.world.hero.visible)drawActor(ctx,box.world.hero,'#ff6600');},
    drawSharedLobbyPlayer:p=>drawActor(ctx,p,'#bb1100'),
    drawMonster:p=>drawActor(ctx,p,'#f0d000'),
    drawPlayerSprite:(c,x,y)=>drawActor(c,{x,y},'#ff6600'),
    playerMapHudBox:()=>({nameY:0}),getDerived:()=>({maxHP:100,maxEnergy:50}),
    mapPlayerIdentity:()=>({}),crewIdentity:null,
    MareMapPlayerHud:{draw(c){c.fillStyle='#00ffff';c.fillRect(0,0,1,1);}},
    MareMapExports:{install(){},get:()=>({}),prepare:()=>({complete:true,naturalWidth:1}),ground(c){c.fillStyle='#aa0000';c.fillRect(0,0,64,64);}},
    MareWorldDepth:{state:()=> 'ready',regions:()=>[{id:'legacy',x:0,y:0,w:64,h:64,base:40}],
      draw(c){c.fillStyle='#ff00ff';c.fillRect(0,0,64,64);},
      silhouette(c){c.fillStyle='#ff00ff';c.fillRect(10,8,12,12);}},
    document:{createElement:()=>createCanvas(1,1)},
    lobbySilhouetteMask:null,lobbySilhouetteCover:null,
    navigator:()=>({ready:true}),$ :()=>loading,updateRecoveryNotice(){},drawPaperDollDiagnostics(){},
    sharedLobbyPlayers:()=>[],MareHakiArt:{drawKing(){}},presentHaki:()=>({}),combatLine(){},
    MareRankC:{marked:()=>false},MareSkypiea:{worlds:{},has:()=>false},ambientWeather:{draw(){}}
  };
  for(const name of ['drawMapTravelMarkers','drawHuntWarnings','drawTalentFields','drawCombatVfx','drawDungeonChestLabel','drawRankB','drawExpansion','drawJiki'])box[name]=()=>{};
  if(modular)box.MareSevenBlades=renderer;
  installGameRender(box);
  vm.runInContext(worldSource,box,{filename:'world-system.js'});
  vm.runInContext(['drawBackground','drawEntityLayer','drawForegroundLayer','mapImageState','mapArtState','presentWorld','drawSharedFruitEffects','drawWorld','drawLobbyHarborSilhouette'].map(entry).join('\n'),box,{filename:'game-render-entrypoints.js'});
  return {box,ctx,renderer,loading,pixel:(x,y)=>Array.from(ctx.getImageData(x,y,1,1).data),
    state(value,reject=false){artState=value;rejectPreparation=reject;},setMap(value){mapId=value;}};
}

test('the real arena loading gate waits for modular art and exposes failure without using the legacy export',async()=>{
  const f=fixture();
  f.box.drawWorld=()=>{f.ctx.fillStyle='#126d75';f.ctx.fillRect(0,0,64,64);};
  f.box.presentWorld();
  assert.equal(f.loading.dataset.state,'loading');assert.equal(f.loading.hidden,false);
  assert.deepEqual(f.pixel(4,4),[21,18,23,255]);
  // Old flattened art is not a dependency once the modular map is installed.
  f.box.MareMapExports.prepare=()=>{throw new Error('legacy arena asset requested');};
  f.box.MareWorldDepth.state=()=>{throw new Error('legacy arena masks requested');};
  f.state('ready');f.box.presentWorld();
  assert.equal(f.loading.hidden,true);assert.deepEqual(f.pixel(4,4),[18,109,117,255]);
  f.state('failed',true);f.box.presentWorld();
  assert.equal(f.loading.dataset.state,'failed');assert.equal(f.loading.hidden,false);
  assert.match(f.loading.label.textContent,/Recarregue/);
  assert.deepEqual(f.pixel(4,4),[21,18,23,255]);
  await new Promise(resolve=>setImmediate(resolve));
});

test('arena ground receives world seconds and the ambient pause preference, while other maps retain their renderer',()=>{
  const f=fixture();f.box.drawBackground();
  assert.deepEqual(f.pixel(4,4),[18,109,117,255]);
  f.setMap('orange');f.box.drawBackground();
  assert.deepEqual(f.pixel(4,4),[170,0,0,255]);
});

test('arena props share foot-depth order with the hero, online peers and the daily boss, even when actors are absent',()=>{
  const f=fixture();f.box.world.mobs=[{x:42,y:22,alive:true,source:'weekly-boss',type:'daily-mihawk'}];
  f.box.drawEntityLayer([{x:42,y:16}]);
  assert.deepEqual(f.pixel(14,12),[255,102,0,255],'hero stands in front of the low-base object');
  assert.deepEqual(f.pixel(18,12),[0,51,204,255],'high-base object covers the hero');
  assert.deepEqual(f.pixel(42,12),[240,208,0,255],'daily boss stands in front of the remote player');
  f.ctx.clearRect(0,0,64,64);f.box.world.hero.visible=false;f.box.world.mobs=[];
  f.box.drawEntityLayer([]);
  assert.deepEqual(f.pixel(14,12),[0,102,0,255],'standalone props are always drawn');
});

test('the arena silhouette follows actual object alpha and preserves its transparent openings',()=>{
  const f=fixture();f.box.drawEntityLayer([]);f.box.drawForegroundLayer([]);
  assert.deepEqual(f.pixel(14,12),[255,102,0,255],'objects behind the hero do not mask it');
  const covered=f.pixel(18,12);
  assert.ok(covered[0]>100&&covered[1]>120&&covered[2]>200,'covered pixels receive the pale silhouette');
  assert.deepEqual(f.pixel(20,12),[255,102,0,255],'transparent prop opening remains unmasked');
  assert.deepEqual(f.pixel(26,12),[0,51,204,255],'silhouette does not extend beyond the player');
  assert.deepEqual(f.pixel(0,0),[0,255,255,255],'identity HUD remains on top');
});

test('arena ambience stays between back and front combat layers before travel markers in world coordinates',()=>{
  const f=fixture(),b=f.box;
  for(const name of ['drawBackground','drawEntityLayer','drawForegroundLayer'])b[name]=()=>{};
  b.camera.begin=c=>{c.save();c.translate(3,4);};
  b.drawCombatVfx=phase=>{if(phase==='back'){f.ctx.fillStyle='#ff0000';f.ctx.fillRect(1,1,2,1);}
    else{f.ctx.fillStyle='#8800ff';f.ctx.fillRect(0,1,1,1);}};
  b.drawMapTravelMarkers=phase=>{if(phase==='front'){f.ctx.fillStyle='#00aa00';f.ctx.fillRect(2,1,1,1);}};
  b.drawWorld();
  assert.deepEqual(f.pixel(4,5),[17,34,51,255],'ambient particles draw after the back combat pass');
  assert.deepEqual(f.pixel(3,5),[136,0,255,255],'front combat effects remain readable above ambience');
  assert.deepEqual(f.pixel(5,5),[0,170,0,255],'return marker remains in front');
  f.ctx.fillStyle='#aabbcc';f.ctx.fillRect(0,0,1,1);
  assert.deepEqual(f.pixel(0,0),[170,187,204,255],'camera transform is restored');
  f.ctx.clearRect(0,0,64,64);f.setMap('orange');b.drawWorld();
  assert.deepEqual(f.pixel(4,5),[255,0,0,255],'arena particles do not leak to another map');
});

test('a page without the optional Seven Blades module keeps the established arena fallback',()=>{
  const f=fixture({modular:false});
  assert.equal(f.box.mapImageState(),'ready');f.box.drawBackground();
  assert.deepEqual(f.pixel(4,4),[170,0,0,255]);
});
