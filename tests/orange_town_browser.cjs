'use strict';
// A real browser journey catches old layout packaging, replaced art, blocked
// city paths, incorrect scenery order and lost hunt progress. Fixtures are isolated.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const {chromium}=require('playwright');
const {depthFixtureSource,depthTrackingSource,returnScreenSource,inspectModularScene}=require('./helpers/modular-map-browser.cjs');
const {preparePostOnboarding}=require('./helpers/post-onboarding-browser.cjs');
const root=path.resolve(__dirname,'..');
const out=process.env.MARE_QA_DIR||path.join(root,'.maintenance-local/browser/orange-town');
const originalArt=[
 {file:'assets/exported-maps/orange/map.png',width:3904,height:2816,sha:'058af802e98d3dbbbec2b914fa463ac16609009330ada1584ee8b7b82c79dff5'},
 {file:'assets/world-maps/orange.png',width:3904,height:2816,sha:'35adf4c5a13d4eadc727f38437dbd3ca6b9fc3c9126219334373c5de777e4da0'},
 {file:'assets/ui/voyage-hd/orange-town.png',width:320,height:180,sha:'c2afdfc43229e6550baf72f3971cd09450f175b04e9c3c56c87b48bb9887b37a'},
 {file:'assets/orange-town/street.png',width:64,height:64,sha:'1e4f49109972b06550f8ed7603608a884176abda74c5b542a075de9bdd9b468a'},
 {file:'assets/orange-town/buildings.png',width:256,height:256,sha:'13d09c0f89ee48a2e812d702886fb9847873d5547274bbef6f0ac8098b73f01e'}
];
const districtIds=['cais','rua','praca','armazens','jardins'];
// Literal expectations from the approved modular scene,
// not from the navigation mask under test.
const reviewedScene={
 ready:true,
 paintedArt:{file:'assets/orange-town/port-town/scene-hd.png',width:1448,height:1086,sha:'7ad098491f8effe3190f6cdb7e9bc342891c5f4590dc9542b4c55d7674a52826'},
 worldSize:{width:3072,height:2304},spawn:{x:1536,y:1712},returnPoint:{x:1536,y:1984,radius:48},
 landmarkProbes:[['terrace-steps',1470,720],['upper-west-street',900,780],['upper-east-street',1910,950],['garden-path',265,1250],['warehouse-yard',2410,1350],['wooden-pier',1536,1984]],
 waterProbes:[['west-of-pier',1400,2070],['east-of-pier',1670,2070],['open-sea',3000,2200]],
 solidProbes:[['pet-food-store',710,1140]],
 surfaceProbes:[['wooden-pier',1536,1984,'madeira'],['stone-street',900,780,'cimento']],
 depthSpec:{id:'orange-town-fountain',behind:{x:1270,y:1060},front:{x:1270,y:1144}},
 returnApproach:{desktop:{x:0,y:-96},mobile:{x:-64,y:-80}}
};
const {paintedArt,worldSize,spawn,returnPoint,landmarkProbes,waterProbes,solidProbes,surfaceProbes,depthSpec,returnApproach}=reviewedScene;
const checksum=bytes=>createHash('sha256').update(bytes).digest('hex');

function instrument(source){
 const marker='  window.__mareDiagnostics=',tick='function tickSimulation(dt){',hero='function drawHeroLayer(){';
 assert(source.includes(marker)&&source.includes(tick)&&source.includes(hero),'the served game must expose the established QA insertion points');
 source=source.replace(tick,tick+'if(window.__orangeQA?.paused&&!window.__orangeQA.stepping)return;');
 source=source.replace(hero,hero+"if(window.__orangeQA?.tracking)window.__orangeQA.events.push({kind:'hero'});");
 return source.replace(marker,`  window.__orangeQA={paused:true,stepping:false,tracking:false,events:[],
 sourcePoint(x,y){return {x,y};},
 get game(){return game},get world(){return world},get writer(){return saveWriter},
 get context(){return ctx},map:activeMap,nav:navigator,state:mapArtState,open:openPanel,save:saveGame,
 stop(){autoPlay=false;autoSkills=false;travelPath=[];world.target=null;},
 fixture(level){game.level=level;Object.assign(game.attributes,{strength:50000,vitality:50000});
  game.equipment.weapon ||= newItem(itemDefs[starterWeapon(game.classId)]);
  game.equipment.weapon.baseStats={...game.equipment.weapon.baseStats,attack:10000000};
  game.hp=getDerived().maxHP;game.energy=getDerived().maxEnergy;saveGame();updateUI();},
 step(dt,render=true){this.stepping=true;try{tick(dt)}finally{this.stepping=false}if(render)presentWorld();},
 snap(){camera.update(nameplateCameraFocus(),activeMap(),0,true,world.hero);presentWorld();},
 walk(goal,tolerance=2){this.stop();const before={x:world.hero.x,y:world.hero.y};
  if(!walkTo(goal))throw Error('No real walking route to '+JSON.stringify(goal));
  let steps=0,walkable=true,travelled=0,maxStep=0,last={...before};const moveSpeed=getDerived().moveSpeed;
  for(;steps<2200&&Math.hypot(world.hero.x-goal.x,world.hero.y-goal.y)>tolerance;steps++){
   this.step(.05,false);walkable&&=navigator().walkable(world.hero.x,world.hero.y);
   const moved=Math.hypot(world.hero.x-last.x,world.hero.y-last.y);travelled+=moved;maxStep=Math.max(maxStep,moved);last={x:world.hero.x,y:world.hero.y};
  }this.snap();return {before,goal,steps,walkable,travelled,maxStep,moveSpeed,hero:{x:world.hero.x,y:world.hero.y}};},
 district(id){const p=MareMapExports.get('orange').districts.find(d=>d.id===id);if(!p)throw Error('Missing district '+id);return this.walk({x:p.x,y:p.y});},
 approachReturn(){const r=activeMap().returnPoint,n=navigator();
  const offsets=${JSON.stringify(returnApproach)},offset=offsets[W<768?'mobile':'desktop'];
  const p={x:r.x+offset.x,y:r.y+offset.y};
  if(!n.walkable(p.x,p.y)||!n.clear(p,r)||!n.path(world.hero,p).length)throw Error('No natural central walkway approach to the return marker');return this.walk(p);},
 ${returnScreenSource}
 stageCombat(){this.stop();const m=world.mobs.find(m=>m.alive&&m.hp>0);if(!m)throw Error('No live Orange Town opponent');
  const n=navigator(),p=[[-48,0],[48,0],[0,48],[0,-48]].map(([dx,dy])=>({x:m.x+dx,y:m.y+dy})).find(p=>n.walkable(p.x,p.y)&&n.clear(p,m));
  if(!p)throw Error('No walkable combat fixture');Object.assign(world.hero,p);m.attackClock=10;this.snap();return m.spawnId;},
 fight(){const kills=game.stats.kills,hunts=game.hunts.areas.orange.kills;autoPlay=true;autoSkills=false;
  let steps=0;for(;steps<600&&game.stats.kills===kills;steps++)this.step(.05);
  this.stop();saveGame();return {steps,kills:game.stats.kills-kills,hunts:game.hunts.areas.orange.kills-hunts,respawns:{...game.hunts.areas.orange.respawns}};},
 ${depthFixtureSource('orange',depthSpec)}
 depthOrder(id){this.events=[];this.depthTarget=id;this.tracking=true;try{this.snap()}finally{this.tracking=false;this.depthTarget=null}return this.events;},
 overview(){this.stop();const previous={W,H,width:canvas.width,height:canvas.height,camera:{...camera}};
  try{canvas.width=W=activeMap().width;canvas.height=H=activeMap().height;ctx.imageSmoothingEnabled=false;
   camera.width=W;camera.height=H;camera.x=0;camera.y=0;drawWorld();return canvas.toDataURL('image/png');
  }finally{canvas.width=previous.width;canvas.height=previous.height;W=previous.W;H=previous.H;Object.assign(camera,previous.camera);ctx.imageSmoothingEnabled=false;this.snap();}}
 };
 ${depthTrackingSource('orange','__orangeQA')}
`+marker);
}

function assertWalk(w,label){
 assert(w.steps<2200,label+' must finish through the real movement loop');
 assert(w.walkable,label+' must retain a walkable footprint at every step');
 assert(Math.hypot(w.hero.x-w.goal.x,w.hero.y-w.goal.y)<=2,label+' must reach the chosen destination');
 assert(w.maxStep<=w.moveSpeed*.05+1,label+' must walk at the character speed instead of teleporting');
 assert(w.travelled+2>=Math.hypot(w.before.x-w.goal.x,w.before.y-w.goal.y),label+' must traverse the actual route');
}

(async()=>{
 assert(reviewedScene.ready,'The approved Orange Town scene needs independent navigation probes before browser QA');
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 let page,phase='boot';const errors=[],missing=[],results={viewports:[],journeys:[],playerFrames:[]};
 try{
  const preparePage=async context=>{
   await preparePostOnboarding(context);
   const next=await context.newPage();next.setDefaultTimeout(30000);next.on('pageerror',e=>errors.push(e.message));
   next.on('response',r=>{if(r.status()>=400&&/prototypes\/maps|east-blue-modular|orange|map-depth\/objects|mr3|cabaji/.test(r.url()))missing.push({status:r.status(),url:r.url()});});
   await next.addInitScript(()=>{
    window.__orangeFootsteps=[];const nativePlay=HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play=function(...args){
     const url=new URL(this.src,location.href);
     if(url.pathname.includes('/assets/audio/orange-town/passo-'))__orangeFootsteps.push(url.pathname.split('/').at(-1));
     return nativePlay.apply(this,args);
    };
   });
   // Read the actual served build; a stale dist must fail without borrowing checkout code.
   await next.route('**/game.js*',async route=>{const response=await route.fetch();await route.fulfill({response,body:instrument(await response.text())});});
   return next;
  };
  let context=await browser.newContext({viewport:{width:1366,height:768},deviceScaleFactor:1});page=await preparePage(context);
  const ready=()=>page.waitForFunction(()=>window.__orangeQA?.game&&__orangeQA.writer.owner&&__orangeQA.state()==='ready',null,{timeout:60000});
  const readyHero=async label=>{
   const before=await page.evaluate(()=>{const v=__mareDiagnostics().lobby96.worldVisual;return {state:v?.state,displayed:v?.displayed||null,preparation:v?.preparation};});
   // The portrait's visualState can be ready before the world's required clips.
   // Let the real RAF and asset queue finish, and require an actual exact draw.
   await page.waitForFunction(()=>{__orangeQA.snap();const v=__mareDiagnostics().lobby96.worldVisual;return v?.state==='ready'&&v.displayed?.exact===true&&v.preparation?.essentialReady===true;},null,{timeout:90000,polling:'raf'});
   const after=await page.evaluate(()=>{const v=__mareDiagnostics().lobby96.worldVisual;return {state:v.state,displayed:v.displayed,preparation:v.preparation,firstDrawAt:v.firstDrawAt};});
   results.playerFrames.push({label,before,after});
  };
  const shot=async name=>{await readyHero(name);await page.mouse.move(page.viewportSize().width-1,1);await page.screenshot({path:path.join(out,name+'.png')});};
  const openMap=async()=>{
   await page.evaluate(()=>__orangeQA.open('map'));await page.locator('[data-voyage-region=east-blue]').click();
   await page.waitForFunction(()=>{const im=document.querySelector('[data-island=orange-town] [data-location-art]');return im?.complete&&im.naturalWidth>0;});
   const cover=await page.locator('[data-island=orange-town] [data-location-art]').getAttribute('src');
   assert(new URL(cover,page.url()).pathname.endsWith('/assets/ui/voyage-hd/orange-town.png'),'the existing Orange Town cover must remain selected');
  };
  const travel=async()=>{
   await openMap();await page.locator('[data-island=orange-town]').click();await page.locator('[data-travel-area=orange]').click();
   await page.waitForFunction(()=>__mareDiagnostics().map.id==='orange'&&__orangeQA.state()==='ready',null,{timeout:60000});
   const selected=await page.evaluate(()=>({state:MareEastBlueLiving.get('orange').state(),mode:MareMapExports.get('orange').spriteMode,objects:MareEastBlueLiving.get('orange').props().length}));
   assert.deepEqual(selected,{state:'ready',mode:'modular',objects:105},'catalog travel must select the complete modular environment');
   const actual=await page.evaluate(()=>{const q=__orangeQA;q.stop();q.snap();return {x:q.world.hero.x,y:q.world.hero.y};});
   assert.deepEqual(actual,spawn,'catalog travel must arrive at the new southern entrance');
   await readyHero('arrival');
  };
  const tour=async label=>{
   const routes=[];for(const id of districtIds){phase=label+' sector '+id;const route=await page.evaluate(id=>__orangeQA.district(id),id);assertWalk(route,label+' '+id);routes.push({id,...route});if(id==='praca')await shot('orange-praca-'+label);}
   results.journeys.push({viewport:label,routes});
  };
  const returnByClick=async label=>{
   phase=label+' return';const approach=await page.evaluate(()=>__orangeQA.approachReturn());assertWalk(approach,label+' return approach');
   const point=await page.evaluate(()=>__orangeQA.returnScreen()),viewport=page.viewportSize();
   (results.returnProbes||=[]).push({label,point,approach});
   assert(point.x>=0&&point.x<viewport.width&&point.y>=0&&point.y<viewport.height,'the real return marker must be visible for clicking');
   assert.equal(point.hitId,'worldCanvas',label+' return marker must be exposed on the canvas when approaching along the pier');
   await page.mouse.click(point.x,point.y);
   const returned=await page.evaluate(()=>{const q=__orangeQA;let steps=0;for(;steps<400&&__mareDiagnostics().map.id!=='lobby';steps++)q.step(.05,false);q.snap();return {map:__mareDiagnostics().map.id,steps};});
   assert.equal(returned.map,'lobby',label+' marker click must walk to the exit and return to the port');await ready();return {...returned,approach:{goal:approach.goal,hero:approach.hero},marker:point};
  };

  const runtimeUrl=process.env.MARE_TEST_URL||'http://127.0.0.1:8185/';
  await page.goto(runtimeUrl,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>!!window.__orangeQA);
  await page.locator('#characterName').fill('Orange QA');await page.locator('#nextToClass').click();await page.locator('#nextToAppearance').click();await page.locator('#createCharacter').click();await page.locator('[data-confirm-accept]').click();await ready();
  phase='preserved artwork';results.originalArt=[];
  for(const asset of [...originalArt,paintedArt]){
   assert.equal(checksum(fs.readFileSync(path.join(root,asset.file))),asset.sha,'original checkout art: '+asset.file);
   const response=await page.request.get(new URL(asset.file,page.url()).href);assert.equal(response.status(),200,asset.file+' must ship in the served build');
   assert.equal(checksum(await response.body()),asset.sha,'served image bytes: '+asset.file);
   const decoded=await page.evaluate(async file=>{const im=new Image();im.src=new URL(file,location.href).href;await im.decode();return {width:im.naturalWidth,height:im.naturalHeight};},asset.file);
   assert.deepEqual(decoded,{width:asset.width,height:asset.height},asset.file+' must decode at its original resolution');results.originalArt.push({...asset,...decoded});
  }
  phase='level gate';await page.evaluate(()=>{__orangeQA.stop();__orangeQA.fixture(10);});await openMap();await page.locator('[data-island=orange-town]').click();
  assert(await page.locator('[data-travel-area=orange]').isDisabled(),'level 10 must not enter Orange Town');await page.locator('#closePanel').click();
  await page.evaluate(()=>__orangeQA.fixture(11));
  phase='desktop arrival';await travel();
  await page.waitForFunction(()=>['mr3','cabaji'].every(type=>['idle','walk','attack'].every(action=>MareSpriteCombatV2.status(type,action,'south')==='ready')),null,{timeout:60000});
  phase='modular scene, motion and camera crops';
  results.modular=await inspectModularScene(page,{mapId:'orange',qaName:'__orangeQA',expectedObjects:105});
  const layout=await page.evaluate(()=>{const q=__orangeQA,m=q.map(),d=MareMapExports.get('orange');return {width:m.width,height:m.height,returnPoint:m.returnPoint,districts:d.districts.map(d=>d.id),mobs:q.world.mobs.map(m=>({id:m.spawnId,type:m.type,level:m.level,reachable:q.nav().path(q.world.hero,m).length>0})),outside:q.nav().walkable(8,8)};});
  assert.deepEqual([layout.width,layout.height],[worldSize.width,worldSize.height],'the active world retains the approved modular dimensions');
  assert.deepEqual({x:layout.returnPoint.x,y:layout.returnPoint.y,radius:layout.returnPoint.radius},returnPoint);
  assert.deepEqual(layout.districts,districtIds);assert.equal(layout.mobs.length,10);
  assert.deepEqual(layout.mobs.map(m=>m.id).sort(),districtIds.flatMap(id=>[0,1].map(n=>'orange-'+id+'-'+n)).sort());
  assert(layout.mobs.every(m=>m.type===(m.id.endsWith('-0')?'mr3':'cabaji')&&m.level===13&&m.reachable),'all ten stable encounters must keep alternating Mr. 3 and Cabaji, level 13 and reachable spawns');assert.equal(layout.outside,false);assert.equal(await page.evaluate(()=>MareHunt.get('orange').boss),null,'Orange Town must not gain a boss');
  assert.equal(await page.evaluate(()=>__mareDiagnostics().hunt.bossReady),false);results.layout=layout;
  results.waterProbes=await page.evaluate(probes=>probes.map(([id,x,y])=>{const point=__orangeQA.sourcePoint(x,y);return {id,source:{x,y},point,walkable:__orangeQA.nav().walkable(point.x,point.y)};}),waterProbes);
  assert(results.waterProbes.length>0,'water probes must be reviewed against the approved modular scene');
  for(const probe of results.waterProbes)assert.equal(probe.walkable,false,'authored water must reject a player footprint: '+probe.id);
  results.solidProbes=await page.evaluate(probes=>probes.map(([id,x,y])=>{const point=__orangeQA.sourcePoint(x,y);return {id,source:{x,y},point,walkable:__orangeQA.nav().walkable(point.x,point.y)};}),solidProbes);
  for(const probe of results.solidProbes)assert.equal(probe.walkable,false,'modular scenery feet must block walking: '+probe.id);
  results.surfaceProbes=await page.evaluate(probes=>probes.map(([id,x,y,expected])=>{const point=__orangeQA.sourcePoint(x,y);return {id,source:{x,y},point,expected,actual:MareOrangeTownLayout.surfaceAt(point.x,point.y)};}),surfaceProbes);
  assert(results.surfaceProbes.length>=2,'the authored pier and street must have independent footstep probes');
  for(const probe of results.surfaceProbes)assert.equal(probe.actual,probe.expected,'footstep material must follow the authored floor: '+probe.id);
  await shot('orange-entrada-desktop');
  const overview=await page.evaluate(()=>__orangeQA.overview());assert(overview.startsWith('data:image/png;base64,'));
  const overviewBytes=Buffer.from(overview.split(',')[1],'base64');assert.deepEqual([overviewBytes.readUInt32BE(16),overviewBytes.readUInt32BE(20)],[worldSize.width,worldSize.height]);
  fs.writeFileSync(path.join(out,'orange-overview.png'),overviewBytes);
  await tour('desktop');

  // Independently reviewed modular landmarks exercise streets and harbor
  // boundaries without changing navigation or moving the hero by assignment.
  results.exactRoutes=[];
  assert(landmarkProbes.length>=2,'modular town landmarks must be reviewed before accepting this scene');
  for(const [id,x,y]of landmarkProbes){
   phase='exact route '+id;
   const goal={x,y};
   const route=await page.evaluate(point=>__orangeQA.walk(point,.1),goal);assertWalk(route,phase);
   assert(Math.hypot(route.hero.x-goal.x,route.hero.y-goal.y)<=.1,phase+' reaches the exact authored world point');
   if(results.exactRoutes.length)assert.deepEqual(route.before,results.exactRoutes.at(-1).hero,'the probe continues from the preceding walked position');
   results.exactRoutes.push({id,source:{x,y},...route});await shot('orange-'+id);
  }
  results.footsteps=await page.evaluate(()=>[...new Set(__orangeFootsteps)]);
  for(const surface of new Set(surfaceProbes.map(p=>p[3])))assert(results.footsteps.some(cue=>cue.startsWith('passo-'+surface+'-')),'real walking must trigger the '+surface+' footstep assets');

  phase='scenery depth';await readyHero('before depth');
  const depth=await page.evaluate(()=>__orangeQA.depthFixture());assert(depth.pixels>40,'the independent scenery must visibly cover the behind fixture');
  results.depth=depth;depth.frames=[];
  assert.equal(depth.drawn,true,'the modular prop must render independently of actors');
  assert(depth.drawCalls>0,'the landmark must use its separate approved sprite');
  for(const side of ['behind','front']){
   const route=await page.evaluate(point=>__orangeQA.walk(point),depth[side]);assertWalk(route,'depth '+side);
   await readyHero('depth '+side);
   const events=await page.evaluate(id=>__orangeQA.depthOrder(id),depth.id),hero=events.findIndex(e=>e.kind==='hero'),scenery=events.findIndex(e=>e.kind==='scenery'&&e.id===depth.id);
   depth.frames.push({side,heroIndex:hero,sceneryIndex:scenery,scenery:events[scenery]});
   assert(hero>=0&&scenery>=0,'the real frame must process both the hero and scenery in depth order');
   assert(side==='behind'?hero<scenery:scenery<hero,'the real scenery queue must place the hero '+side+' the independent scenery');
   if(side==='behind'){
    assert.equal(events[scenery].drawn,true,'the actual world frame must paint the silhouette over the hero behind it');
    assert(events[scenery].changedHeroPixels>40,'the actual object pass must replace visible pixels in the hero body area: '+JSON.stringify(events[scenery]));depth.changedHeroPixels=events[scenery].changedHeroPixels;
   }
   await shot('orange-depth-'+side);
  }results.depth=depth;results.desktopReturn=await returnByClick('desktop');

  phase='normal combat';await travel();const opponent=await page.evaluate(()=>__orangeQA.stageCombat());
  await page.waitForFunction(()=>{const v=__mareDiagnostics().lobby96.worldVisual;return v?.state==='ready'&&v.displayed?.exact===true&&v.preparation?.essentialReady===true;});await shot('orange-combat');
  const combat=await page.evaluate(()=>__orangeQA.fight());assert(combat.kills>0&&combat.hunts===combat.kills,'combat must update both the general and Orange Town hunt ledgers');assert(combat.respawns[opponent]>0,'the defeated stable slot must retain its respawn deadline');results.combat={opponent,...combat};
  phase='save reload';const saved=await page.evaluate(()=>{const q=__orangeQA;q.save();return {area:q.game.area,kills:q.game.stats.kills,huntKills:q.game.hunts.areas.orange.kills,respawns:{...q.game.hunts.areas.orange.respawns}};});
  await page.reload({waitUntil:'domcontentloaded'});await ready();
  const reloaded=await page.evaluate(()=>{const q=__orangeQA;q.stop();return {area:q.game.area,kills:q.game.stats.kills,huntKills:q.game.hunts.areas.orange.kills,respawns:{...q.game.hunts.areas.orange.respawns}};});
  assert.deepEqual(reloaded,saved,'reload must retain the current area, kills and original slot deadlines');results.reload=true;

  phase='mobile DPR 2';const storageState=await context.storageState();await context.close();
  context=await browser.newContext({viewport:{width:393,height:852},deviceScaleFactor:2,isMobile:true,hasTouch:true,storageState});page=await preparePage(context);
  await page.goto(runtimeUrl,{waitUntil:'domcontentloaded'});await ready();
  assert.equal(await page.evaluate(()=>devicePixelRatio),2,'mobile must run at actual DPR 2, not only a smaller desktop viewport');
  const mobileSave=await page.evaluate(()=>{const q=__orangeQA;q.stop();return {area:q.game.area,kills:q.game.stats.kills,huntKills:q.game.hunts.areas.orange.kills,respawns:{...q.game.hunts.areas.orange.respawns}};});
  assert.deepEqual(mobileSave,reloaded,'the mobile context must receive the same area, progress and encounter deadlines before travelling');results.mobileSave=true;
  phase='mobile catalog';await openMap();
  const bounds=await page.locator('#panelOverlay .dialog').boundingBox();assert(bounds&&bounds.x>=-1&&bounds.y>=-1&&bounds.x+bounds.width<=394&&bounds.y+bounds.height<=853,'the mobile catalog must fit inside the viewport');
  assert(await page.locator('#dialogBody').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'the mobile catalog must not overflow horizontally');await shot('orange-catalog-mobile');
  await page.locator('#closePanel').click();await travel();
  results.mobile=await page.evaluate(()=>{const renderer=MareEastBlueLiving.get('orange'),canvas=document.getElementById('worldCanvas'),r=canvas.getBoundingClientRect();return {dpr:devicePixelRatio,backing:[canvas.width,canvas.height],css:[r.width,r.height],snapshot:renderer.snapshot(),mode:MareMapExports.get('orange').spriteMode,zoom:__mareDiagnostics().camera.zoom};});
  assert.equal(results.mobile.mode,'modular');assert.equal(results.mobile.snapshot.status,'ready');assert.equal(results.mobile.snapshot.objects,105,'mobile must load the complete modular environment');
  assert.equal(results.mobile.zoom,1,'integrating the modular scene must not force a new global zoom');
  assert(results.mobile.backing.every((v,i)=>Math.abs(v-results.mobile.css[i])<=1),'the established logical canvas scale stays unchanged at DPR 2');
  await shot('orange-entrada-mobile');
  const mobileShot=fs.readFileSync(path.join(out,'orange-entrada-mobile.png'));
  results.mobile.screenshot=[mobileShot.readUInt32BE(16),mobileShot.readUInt32BE(20)];
  assert.deepEqual(results.mobile.screenshot,[786,1704],'the mobile evidence must contain the actual DPR 2 screenshot');
  await tour('mobile');results.mobileReturn=await returnByClick('mobile');
  assert.deepEqual(errors,[]);assert.deepEqual(missing,[]);results.viewports=['1366x768 @ DPR1','393x852 @ DPR2'];results.returnByClick=true;
  fs.writeFileSync(path.join(out,'orange-browser-results.json'),JSON.stringify({...results,errors,missing},null,2)+'\n');
  console.log(JSON.stringify({viewports:results.viewports,journeys:results.journeys.map(j=>({viewport:j.viewport,routes:j.routes.length})),modular:results.modular.snapshot,depthPixels:results.depth.changedHeroPixels,combat:results.combat,reload:results.reload,returnByClick:results.returnByClick,errors,missing}));
 }catch(error){
  const player=page?await page.evaluate(()=>({hero:window.__orangeQA?.world.hero,renderer:window.__mareDiagnostics?.().lobby96})).catch(()=>null):null;
  fs.writeFileSync(path.join(out,'failure-results.json'),JSON.stringify({...results,phase,message:error.message,player,errors,missing},null,2)+'\n');
  if(page)await page.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});console.error({phase,errors,missing});throw error;
 }
 finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
