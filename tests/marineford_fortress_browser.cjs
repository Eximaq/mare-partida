'use strict';
// Focused browser smoke for six Marineford hunts, the shared living scenery,
// real navigation and isolated combat/save fixtures. The official weekly event
// has a separate service-backed browser test.
// MARE_QA_DEPTH_ONLY=1 reruns scenery masks/solids after a focused art adjustment.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const out=process.env.MARE_QA_DIR||path.join(root,'.maintenance-local/browser/marineford-fortress');
const depthOnly=process.env.MARE_QA_DEPTH_ONLY==='1';
const originalArt=[
 {file:'assets/exported-maps/marineford/map.png',width:7168,height:5248,sha:'9d39a63faed3ec3c1c1b6fa5e65762496ab4011e5b013e61767339dc883351b2'},
 {file:'assets/ui/voyage-hd/marineford-hd.webp',width:1672,height:941,sha:'ad223f841d4b9b158af002d4dd8bc1283c9a485bf7aad7a6c555bff53a4183d5'},
 {file:'assets/marineford/naval-headquarters/scene-hd.png',width:1448,height:1086,sha:'3dc00b8722c5327d23680753a3292e6294b611929788ff48941051334a598f87'}
];
const districtIds=['west-courtyard','north-courtyard','east-courtyard'];
const destinations=[
 ['marineford-01',151,'squard',151],['marineford-02',156,'onigumo',156],
 ['marineford-03',161,'little-oars-jr',161],['marineford-04',166,'izo',166],
 ['marineford-05',171,'vista',171],['marineford-06',176,'jozu',176]
];
// Literal expectations from the independently reviewed original painting,
// not from the navigation mask under test.
const reviewedScene={
 ready:true,
 paintedArt:{file:'assets/marineford/naval-headquarters/scene-hd.png',width:1448,height:1086,sha:'3dc00b8722c5327d23680753a3292e6294b611929788ff48941051334a598f87'},
 worldSize:{width:3072,height:2304},spawn:{x:1536,y:1824},returnPoint:{x:1536,y:2112,radius:40},
 landmarkProbes:[['platform-stair',724,402],['platform-deck',724,356],['headquarters-stair',724,284],['southern-quay',724,1015]],
 solidProbes:[['west-sea',80,700],['east-sea',1380,700],['west-wall',135,548],
  ['northwest-supplies',225,360],['northeast-supplies',1227,360],
  ['southwest-cannon-tower',320,860],['southeast-cannon-tower',1130,860],
  ['platform-supports',640,400],['headquarters-door',724,238],['quay-west-parapet',566,984]],
 cameraCrops:[[1088,448],[1024,1408],[2304,384]],
 depthSpec:{id:'marineford-platform-left',behind:{x:640,y:356},front:{x:640,y:440},opening:{x:724,y:402}},
 returnApproach:{desktop:{x:0,y:-100},mobile:{x:0,y:-100}}
};
const {paintedArt,worldSize,spawn,returnPoint,landmarkProbes,solidProbes,cameraCrops,depthSpec,returnApproach}=reviewedScene;
const checksum=bytes=>createHash('sha256').update(bytes).digest('hex');
const livingRoot='assets/marineford/living-headquarters/';

function instrument(source){
 const marker='  window.__mareDiagnostics=',tick='function tickSimulation(dt){',hero='function drawHeroLayer(){';
 assert(source.includes(marker)&&source.includes(tick)&&source.includes(hero),'the served game must expose the established QA insertion points');
 source=source.replace(tick,tick+'if(window.__marinefordQA?.paused&&!window.__marinefordQA.stepping)return;');
 source=source.replace(hero,hero+"if(window.__marinefordQA?.tracking)window.__marinefordQA.events.push({kind:'hero'});");
 return source.replace(marker,`  window.__marinefordQA={paused:true,stepping:false,tracking:false,events:[],groundCalls:{},
 sourcePoint(x,y){return {x:Math.round(x*${worldSize.width}/${paintedArt.width}*100)/100,y:Math.round(y*${worldSize.height}/${paintedArt.height}*100)/100};},
 get game(){return game},get world(){return world},get writer(){return saveWriter},
 get context(){return ctx},map:activeMap,nav:navigator,state:mapArtState,open:openPanel,save:saveGame,
 stop(){autoPlay=false;autoSkills=false;travelPath=[];world.target=null;},
 fixture(level){game.level=level;Object.assign(game.attributes,{strength:50000,vitality:1000000});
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
 district(id){const p=MareMapExports.get(__marinefordQA.game.area).districts.find(d=>d.id===id);if(!p)throw Error('Missing district '+id);return this.walk({x:p.x,y:p.y});},
 approachReturn(){const r=activeMap().returnPoint,n=navigator();
  const offsets=${JSON.stringify(returnApproach)},offset=offsets[W<768?'mobile':'desktop'];
  const p={x:r.x+offset.x,y:r.y+offset.y};
  if(!n.walkable(p.x,p.y)||!n.clear(p,r)||!n.path(world.hero,p).length)throw Error('No natural central walkway approach to the return marker');return this.walk(p);},
 returnScreen(){this.snap();const p=activeMap().returnPoint,r=canvas.getBoundingClientRect(),s=camera.worldToScreen(p.x,p.y);
  const x=r.left+s.x*r.width/W,y=r.top+s.y*r.height/H,hit=document.elementFromPoint(x,y),bounds=hit?.getBoundingClientRect();
  return {x,y,hitId:hit?.id,hitTag:hit?.tagName,hitClass:hit?.getAttribute('class'),hitText:hit?.textContent?.trim().slice(0,120),hitBounds:bounds&&{x:bounds.x,y:bounds.y,width:bounds.width,height:bounds.height}};},
 stageCombat(){this.stop();const m=world.mobs.find(m=>m.alive&&m.hp>0);if(!m)throw Error('No live Marineford opponent');
  const n=navigator(),p=[[-48,0],[48,0],[0,48],[0,-48]].map(([dx,dy])=>({x:m.x+dx,y:m.y+dy})).find(p=>n.walkable(p.x,p.y)&&n.clear(p,m));
  if(!p)throw Error('No walkable combat fixture');this.walk(p);m.attackClock=10;this.snap();return m.spawnId;},
 progress(){const hunt=game.hunts.areas[game.area];return {area:game.area,level:game.level,kills:game.stats.kills,huntKills:hunt.kills,
  xp:game.xp,gold:game.gold,xpEarned:game.stats.xpEarned,goldEarned:game.stats.goldEarned,potions:game.potions,materials:game.materials,
  inventoryIds:game.inventory.map(item=>item.id).sort(),bosses:hunt.bosses,firstRewardClaimed:hunt.firstRewardClaimed,respawns:{...hunt.respawns}};},
 fight(){const kills=game.stats.kills,hunts=game.hunts.areas[game.area].kills,xp=game.stats.xpEarned,gold=game.stats.goldEarned;autoPlay=true;autoSkills=false;
  let steps=0;for(;steps<600&&game.stats.kills===kills;steps++)this.step(.05);
  this.stop();saveGame();return {steps,kills:game.stats.kills-kills,hunts:game.hunts.areas[game.area].kills-hunts,
   xp:game.stats.xpEarned-xp,gold:game.stats.goldEarned-gold,bosses:game.hunts.areas[game.area].bosses,firstRewardClaimed:game.hunts.areas[game.area].firstRewardClaimed,
   respawns:{...game.hunts.areas[game.area].respawns}};},
 depthFixture(){const n=navigator(),spec=${JSON.stringify(depthSpec)},regions=MareMarinefordLiving.props(),r=regions.find(r=>r.sourceId===spec.id);
  if(!r?.tall)throw Error('The independent platform must provide a depth object');
  const behind=this.sourcePoint(spec.behind.x,spec.behind.y),front=this.sourcePoint(spec.front.x,spec.front.y),opening=this.sourcePoint(spec.opening.x,spec.opening.y);
  for(const p of [behind,front,opening])if(!n.walkable(p.x,p.y)||!n.path(world.hero,p).length)throw Error('All independently reviewed depth positions must be reachable');
  if(!MareWorld.occluded(behind,[r],74,74)||MareWorld.occluded(front,[r],74,74))throw Error('The platform must distinguish behind and front positions');
  const probe=document.createElement('canvas');probe.width=96;probe.height=128;const c=probe.getContext('2d');let paintCalls=[];
  MareMarinefordLiving.ground(c,{x:0,y:0,width:activeMap().width,height:activeMap().height},activeMap().width,activeMap().height,world.time,ambientReduced());c.clearRect(0,0,96,128);
  const originalDraw=c.drawImage.bind(c);c.drawImage=function(image,...args){paintCalls.push({objectSprite:image===r.sprite,size:[image.width,image.height],smooth:this.imageSmoothingEnabled});return originalDraw(image,...args);};
  const count=()=>{const data=c.getImageData(24,46,48,74).data;let pixels=0;for(let i=3;i<data.length;i+=4)if(data[i]>0)pixels++;return pixels;};
  c.save();c.translate(48-behind.x,120-behind.y);MareMarinefordLiving.prop(c,r,world.time,ambientReduced());c.restore();
  const pixels=count(),behindCalls=paintCalls.slice();paintCalls=[];MareMarinefordLiving.prop(c,r,world.time,ambientReduced());const emptyDraws=paintCalls.length;
  paintCalls=[];MareMarinefordLiving.prop(c,r,world.time,ambientReduced());const frontDraws=paintCalls.length;
  const platform=regions.filter(p=>p.sourceId?.startsWith('marineford-platform-'));
  c.clearRect(0,0,96,128);c.save();c.translate(48-opening.x,120-opening.y);
  for(const p of platform)MareMarinefordLiving.prop(c,p,world.time,ambientReduced());c.restore();
  return {id:r.id,kind:r.kind,sourceId:r.sourceId,platformIds:platform.map(p=>p.id),source:spec,behind,front,opening,pixels,openingPixels:count(),paintCalls:behindCalls,emptyDraws,frontDraws};},
 depthOrder(ids){this.events=[];this.depthTargets=ids;this.tracking=true;try{this.snap()}finally{this.tracking=false;this.depthTargets=[]}return this.events;},
 overview(){this.stop();const previous={W,H,width:canvas.width,height:canvas.height,camera:{...camera}};
  try{canvas.width=W=activeMap().width;canvas.height=H=activeMap().height;ctx.imageSmoothingEnabled=false;
   camera.width=W;camera.height=H;camera.x=0;camera.y=0;drawWorld();return canvas.toDataURL('image/png');
  }finally{canvas.width=previous.width;canvas.height=previous.height;W=previous.W;H=previous.H;Object.assign(camera,previous.camera);ctx.imageSmoothingEnabled=false;this.snap();}}
 };
 const marinefordGround=MareMarinefordLiving.ground;
 MareMarinefordLiving.ground=function(c,...args){const drawn=marinefordGround.call(this,c,...args),q=window.__marinefordQA;
  if(drawn&&c===q.context)q.groundCalls[activeMap().id]=(q.groundCalls[activeMap().id]||0)+1;return drawn;};
 const marinefordDepthDraw=MareMarinefordLiving.prop;
 MareMarinefordLiving.prop=function(c,p,...rest){const q=window.__marinefordQA;
  const event=q.tracking&&c===q.context?{kind:'scenery',id:p.id,drawn:false,changedHeroPixels:0}:null;if(event)q.events.push(event);
  let sample=null;
  if(event&&q.depthTargets.includes(p.id)&&q.events.some(e=>e.kind==='hero')){const s=camera.worldToScreen(world.hero.x,world.hero.y),size=Math.ceil(combatVisualHeight(world.hero));
   const x=Math.max(0,Math.floor(s.x-size/2)),y=Math.max(0,Math.floor(s.y-size)),w=Math.min(size,W-x),h=Math.min(size,H-y);
   if(w>0&&h>0)sample={x,y,w,h,before:c.getImageData(x,y,w,h).data};}
  const drawn=marinefordDepthDraw.call(this,c,p,...rest);if(event)event.drawn=!!drawn;
  if(sample){const after=c.getImageData(sample.x,sample.y,sample.w,sample.h).data;let changed=0;
   for(let i=0;i<after.length;i+=4)if([0,1,2].some(channel=>Math.abs(after[i+channel]-sample.before[i+channel])>3))changed++;
   event.changedHeroPixels=changed;}
  return drawn;
 };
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
 assert(reviewedScene.ready,'The Marineford scenery and retained navigation probes must be reviewed before browser QA');
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 let page,phase='boot';const errors=[],missing=[],results={viewports:[],destinations:[],journeys:[],playerFrames:[]};
 try{
  const preparePage=async context=>{
   const next=await context.newPage();
   await next.addLocatorHandler(next.locator('[data-kaizoku-guide=skip]'),button=>button.click());
   next.setDefaultTimeout(30000);next.on('pageerror',e=>errors.push(e.message));
   next.on('response',r=>{if(r.status()>=400&&/marineford|map-depth\/objects|squard|onigumo|little-oars-jr|izo|vista|jozu/.test(r.url()))missing.push({status:r.status(),url:r.url()});});
   // Read the actual served build; a stale dist must fail without borrowing checkout code.
   await next.route('**/game.js*',async route=>{const response=await route.fetch();await route.fulfill({response,body:instrument(await response.text())});});
   return next;
  };
  let context=await browser.newContext({viewport:{width:1366,height:768},deviceScaleFactor:1});page=await preparePage(context);
  const ready=()=>page.waitForFunction(()=>window.__marinefordQA?.game&&__marinefordQA.writer.owner&&__marinefordQA.state()==='ready',null,{timeout:60000});
  const readyHero=async label=>{
   const before=await page.evaluate(()=>{const v=__mareDiagnostics().lobby96.worldVisual;return {state:v?.state,displayed:v?.displayed||null,preparation:v?.preparation};});
   // The portrait's visualState can be ready before the world's required clips.
   // Let the real RAF and asset queue finish, and require an actual exact draw.
   await page.waitForFunction(()=>{__marinefordQA.snap();const v=__mareDiagnostics().lobby96.worldVisual;return v?.state==='ready'&&v.displayed?.exact===true&&v.preparation?.essentialReady===true;},null,{timeout:90000,polling:'raf'});
   const after=await page.evaluate(()=>{const v=__mareDiagnostics().lobby96.worldVisual;return {state:v.state,displayed:v.displayed,preparation:v.preparation,firstDrawAt:v.firstDrawAt};});
   results.playerFrames.push({label,before,after});
  };
  const shot=async name=>{await readyHero(name);await page.mouse.move(page.viewportSize().width-1,1);await page.screenshot({path:path.join(out,name+'.png')});};
  const openMap=async(id='marineford-01')=>{
   await page.evaluate(()=>__marinefordQA.open('map'));await page.locator('[data-voyage-region=marineford]').click();
   await page.waitForFunction(id=>{const im=document.querySelector('[data-island="'+id+'"] [data-location-art]');return im?.complete&&im.naturalWidth>0;},id);
   const cover=await page.locator('[data-island="'+id+'"] [data-location-art]').getAttribute('src');
   assert(new URL(cover,page.url()).pathname.endsWith('/assets/ui/voyage-hd/marineford-hd.webp'),'the existing Marineford cover must remain selected: '+id);
  };
  const travel=async(id='marineford-01')=>{
   await openMap(id);await page.locator('[data-island="'+id+'"]').click();await page.locator('[data-travel-area="'+id+'"]').click();
   await page.waitForFunction(id=>__mareDiagnostics().map.id===id&&__marinefordQA.state()==='ready',id,{timeout:60000});
   const selected=await page.evaluate(()=>{const q=__marinefordQA;q.snap();return {has:MareMarinefordLiving.has(q.game.area),state:MareMarinefordLiving.state(),groundCalls:q.groundCalls[q.game.area]||0};});
   assert(selected.has&&selected.state==='ready'&&selected.groundCalls>0,'catalog travel must draw the living Marineford ground');
   const actual=await page.evaluate(()=>{const q=__marinefordQA;q.stop();q.snap();return {x:q.world.hero.x,y:q.world.hero.y};});
   assert.deepEqual(actual,spawn,'catalog travel must arrive at the authored city entrance');
   await readyHero(id+' arrival');
  };
  const tour=async label=>{
   const routes=[];for(const id of districtIds){phase=label+' sector '+id;const route=await page.evaluate(id=>__marinefordQA.district(id),id);assertWalk(route,label+' '+id);routes.push({id,...route});}
   results.journeys.push({viewport:label,routes});
  };
  const returnByClick=async label=>{
   phase=label+' return';const approach=await page.evaluate(()=>__marinefordQA.approachReturn());assertWalk(approach,label+' return approach');
   const point=await page.evaluate(()=>__marinefordQA.returnScreen()),viewport=page.viewportSize();
   (results.returnProbes||=[]).push({label,point,approach});
   assert(point.x>=0&&point.x<viewport.width&&point.y>=0&&point.y<viewport.height,'the real return marker must be visible for clicking');
   assert.equal(point.hitId,'worldCanvas',label+' return marker must be exposed on the canvas when approaching along the authored return path');
   await page.mouse.click(point.x,point.y);
   const returned=await page.evaluate(()=>{const q=__marinefordQA;let steps=0;for(;steps<400&&__mareDiagnostics().map.id!=='lobby';steps++)q.step(.05,false);q.snap();return {map:__mareDiagnostics().map.id,steps};});
   assert.equal(returned.map,'lobby',label+' marker click must walk to the exit and return to the port');await ready();return {...returned,approach:{goal:approach.goal,hero:approach.hero},marker:point};
  };
  const checkDepth=async()=>{
   phase='scenery depth';await readyHero('before platform depth');
   const depth=await page.evaluate(()=>__marinefordQA.depthFixture());results.depth=depth;depth.frames=[];
   assert.equal(depth.kind,'scaffold-left');assert.equal(depth.sourceId,depthSpec.id);
   assert(depth.pixels>10,'the independent platform must cover the behind fixture');
   assert(depth.paintCalls.length&&depth.paintCalls.every(call=>call.objectSprite&&call.size.every(n=>n>0)&&call.smooth===true),'depth must draw the cropped original object sprite');
   assert(depth.emptyDraws>0,'independent scenery must render without a nearby actor');
   assert(depth.frontDraws>0,'objects remain drawn when the player stands in front');
   assert.equal(depth.openingPixels,0,'all platform masks must preserve the open central stair');
   for(const side of ['behind','front','opening']){
    const route=await page.evaluate(point=>__marinefordQA.walk(point,.1),depth[side]);assertWalk(route,'platform depth '+side);
    await readyHero('platform '+side);
    const events=await page.evaluate(ids=>__marinefordQA.depthOrder(ids),depth.platformIds);
    const hero=events.findIndex(e=>e.kind==='hero'),index=events.findIndex(e=>e.kind==='scenery'&&e.id===depth.id),scenery=events[index];
    assert(hero>=0&&index>=0,'the real frame must process both player and platform');
    if(side==='behind'){
     assert(hero<index&&scenery.drawn,'the real platform pass must paint after the player behind it');
     assert(scenery.changedHeroPixels>10,'the actual platform must replace visible player-body pixels: '+JSON.stringify(scenery));
     depth.changedHeroPixels=scenery.changedHeroPixels;await shot('marineford-platform-depth');
    }else if(side==='front'){
     assert(index<hero,'the real queue must paint the front player after the platform');
     assert.equal(scenery.changedHeroPixels,0,'the front-player frame must not be covered by the platform pass');
    }else{
     for(const id of depth.platformIds){const event=events.find(e=>e.kind==='scenery'&&e.id===id);assert(event,'the real frame must process platform mask '+id);assert.equal(event.changedHeroPixels,0,'the central stair must keep the real player body clear: '+id);}
    }
    depth.frames.push({side,route,heroIndex:hero,sceneryIndex:index,scenery,platform:events.filter(e=>depth.platformIds.includes(e.id))});
   }
   return depth;
  };
  const checkSolids=async()=>{
   results.solidProbes=await page.evaluate(probes=>probes.map(([id,x,y])=>{const point=__marinefordQA.sourcePoint(x,y);return {id,source:{x,y},point,walkable:__marinefordQA.nav().walkable(point.x,point.y)};}),solidProbes);
   for(const probe of results.solidProbes)assert.equal(probe.walkable,false,'painted terrain and scenery must block walking: '+probe.id);
  };

  const runtimeUrl=process.env.MARE_TEST_URL||'http://127.0.0.1:8185/';
  await page.goto(runtimeUrl,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>!!window.__marinefordQA);
  await page.locator('#characterName').fill('Marine QA');await page.locator('#nextToClass').click();await page.locator('#nextToAppearance').click();await page.locator('#createCharacter').click();await page.locator('[data-confirm-accept]').click();await ready();
  if(depthOnly){
   await page.evaluate(()=>__marinefordQA.fixture(180));await travel();await checkSolids();await checkDepth();
   assert.deepEqual(errors,[]);assert.deepEqual(missing,[]);
   fs.writeFileSync(path.join(out,'marineford-depth-results.json'),JSON.stringify({...results,errors,missing},null,2)+'\n');
   console.log(JSON.stringify({depthPixels:results.depth.changedHeroPixels,openingPixels:results.depth.openingPixels,frames:results.depth.frames.map(f=>({side:f.side,pixels:f.scenery.changedHeroPixels})),errors,missing}));return;
  }
  phase='preserved artwork';results.originalArt=[];
  for(const asset of originalArt){
   assert.equal(checksum(fs.readFileSync(path.join(root,asset.file))),asset.sha,'original checkout art: '+asset.file);
   const response=await page.request.get(new URL(asset.file,page.url()).href);assert.equal(response.status(),200,asset.file+' must ship in the served build');
   assert.equal(checksum(await response.body()),asset.sha,'served image bytes: '+asset.file);
   const decoded=await page.evaluate(async file=>{const im=new Image();im.src=new URL(file,location.href).href;await im.decode();return {width:im.naturalWidth,height:im.naturalHeight};},asset.file);
   assert.deepEqual(decoded,{width:asset.width,height:asset.height},asset.file+' must decode at its original resolution');results.originalArt.push({...asset,...decoded});
  }
  for(const [id,min,type,level]of destinations){
   phase=id+' level gate';await page.evaluate(min=>{__marinefordQA.stop();__marinefordQA.fixture(min-1);},min);
   await openMap(id);await page.locator('[data-island="'+id+'"]').click();
   assert(await page.locator('[data-travel-area="'+id+'"]').isDisabled(),'level '+(min-1)+' must not enter '+id);
   await page.locator('#closePanel').click();await page.evaluate(min=>__marinefordQA.fixture(min),min);
   await travel(id);await page.waitForFunction(type=>MareSpriteCombatV2.status(type,'idle','south')==='ready',type,{timeout:60000});
   const actual=await page.evaluate(()=>{const q=__marinefordQA,m=q.map(),d=MareMapExports.get(q.game.area);return {id:m.id,width:m.width,height:m.height,returnPoint:m.returnPoint,districts:d.districts.map(d=>d.id),mobs:q.world.mobs.map(m=>({id:m.spawnId,type:m.type,level:m.level,reachable:q.nav().path(q.world.hero,m).length>0}))};});
   assert.equal(actual.id,id);assert.deepEqual([actual.width,actual.height],[worldSize.width,worldSize.height]);
   assert.deepEqual({x:actual.returnPoint.x,y:actual.returnPoint.y,radius:actual.returnPoint.radius},returnPoint);
   assert.deepEqual(actual.districts.slice().sort(),districtIds.slice().sort());assert.equal(actual.mobs.length,6);
   assert.deepEqual(actual.mobs.map(m=>m.id).sort(),Array.from({length:6},(_,i)=>id+'-'+i).sort());
   assert(actual.mobs.every(m=>m.type===type&&m.level===level&&m.reachable),'all six encounters must retain their type, level and reachable independent IDs: '+id);
   results.destinations.push({min,type,level,...actual});
  }
  await page.evaluate(()=>__marinefordQA.fixture(180));await travel();
  phase='original living assets';
  const atlas=JSON.parse(fs.readFileSync(path.join(root,livingRoot,'atlas.json'),'utf8'));
  results.livingAssets=[];
  for(const file of ['atlas.json',...Object.values(atlas.sheets)]){
   const asset=livingRoot+file,bytes=fs.readFileSync(path.join(root,asset)),response=await page.request.get(new URL(asset,page.url()).href);
   assert.equal(response.status(),200,asset+' must ship in dist');
   assert.equal(checksum(await response.body()),checksum(bytes),'served original asset bytes: '+asset);
   results.livingAssets.push({file:asset,sha256:checksum(bytes)});
  }
  const living=await page.evaluate(()=>({selected:MareMarinefordLiving.has(__marinefordQA.game.area),snapshot:MareMarinefordLiving.snapshot(),
   sourceObjects:MareMarinefordLayout.source.props.length,
   regions:MareMarinefordLiving.props().map(p=>({id:p.id,kind:p.kind,sourceId:p.sourceId||null,spriteReady:p.sprite instanceof HTMLCanvasElement&&p.sprite.width>0&&p.sprite.height>0}))}));
  assert(living.selected);assert.equal(living.snapshot.state,'ready');assert.deepEqual(living.snapshot.world,worldSize);
  assert.equal(living.snapshot.sourceSheets,Object.keys(atlas.sheets).length);assert.equal(living.snapshot.physicalObjects,living.sourceObjects);
  assert(living.regions.length&&living.regions.every(p=>p.kind&&p.spriteReady),'every living object must have its own decoded sprite');results.living=living;
  phase='living camera crops';
  const crops=await page.evaluate(({worldSize,cameraCrops})=>{
   const full=document.createElement('canvas'),checks=[];full.width=worldSize.width;full.height=worldSize.height;
   const seconds=__marinefordQA.world.time;
   MareMarinefordLiving.ground(full.getContext('2d'),{x:0,y:0,width:full.width,height:full.height},full.width,full.height,seconds,true);
   for(const [x,y]of cameraCrops){
    const actual=document.createElement('canvas'),expected=document.createElement('canvas');
    actual.width=expected.width=192;actual.height=expected.height=128;
    const a=actual.getContext('2d'),b=expected.getContext('2d'),draw=a.drawImage.bind(a),calls=[];
    a.drawImage=function(im,...args){calls.push({materialSurface:im instanceof HTMLCanvasElement&&im.width===worldSize.width&&im.height===worldSize.height,smooth:this.imageSmoothingEnabled});return draw(im,...args);};
    a.translate(-x,-y);MareMarinefordLiving.ground(a,{x,y,width:192,height:128},192,128,seconds,true);
    // The same frozen environment drawn as a complete world is the reference
    // for camera clipping; it does not reuse the small camera's crop rectangle.
    b.drawImage(full,x,y,192,128,0,0,192,128);
    const have=a.getImageData(4,4,184,120).data,want=b.getImageData(4,4,184,120).data;
    let difference=0,badChannels=0,maxDifference=0,opaque=0;
    for(let i=0;i<have.length;i++){
     if(i%4===3){opaque+=Number(have[i]===255);continue;}
     const delta=Math.abs(have[i]-want[i]);difference+=delta;badChannels+=Number(delta>3);maxDifference=Math.max(maxDifference,delta);
    }
    checks.push({x,y,calls,opaque,pixels:have.length/4,meanDifference:difference/(have.length*.75),badFraction:badChannels/(have.length*.75),maxDifference});
   }
   return checks;
  },{worldSize,cameraCrops});
  for(const crop of crops){
   assert(crop.calls.length&&crop.calls.every(call=>call.materialSurface&&call.smooth===true),'camera crops must use the full-resolution material surface');
   assert.equal(crop.opaque,crop.pixels,'camera crop must completely paint the viewport');
   assert(crop.meanDifference<.25&&crop.badFraction<.01,'camera crop must match the complete living world: '+JSON.stringify(crop));
  }results.livingCrops=crops;
  await checkSolids();
  await shot('marineford-entrada-desktop');
  const overview=await page.evaluate(()=>__marinefordQA.overview());assert(overview.startsWith('data:image/png;base64,'));
  const overviewBytes=Buffer.from(overview.split(',')[1],'base64');assert.deepEqual([overviewBytes.readUInt32BE(16),overviewBytes.readUInt32BE(20)],[worldSize.width,worldSize.height]);
  fs.writeFileSync(path.join(out,'marineford-overview.png'),overviewBytes);
  await tour('desktop');

  // Independently reviewed painted landmarks exercise city routes and
  // boundaries without changing navigation or moving the hero by assignment.
  results.exactRoutes=[];
  assert(landmarkProbes.length>=2,'painted city landmarks must be reviewed before accepting this scene');
  for(const [id,x,y]of landmarkProbes){
   phase='exact route '+id;
   const goal={x:Math.round(x*worldSize.width/paintedArt.width*100)/100,y:Math.round(y*worldSize.height/paintedArt.height*100)/100};
   const route=await page.evaluate(point=>__marinefordQA.walk(point,.1),goal);assertWalk(route,phase);
   assert(Math.hypot(route.hero.x-goal.x,route.hero.y-goal.y)<=.1,phase+' reaches the exact painted point');
   if(results.exactRoutes.length)assert.deepEqual(route.before,results.exactRoutes.at(-1).hero,'the probe continues from the preceding walked position');
   results.exactRoutes.push({id,source:{x,y},...route});
  }
  await checkDepth();results.desktopReturn=await returnByClick('desktop');

  phase='normal combat';await travel();const opponent=await page.evaluate(()=>__marinefordQA.stageCombat());
  await page.waitForFunction(()=>{const v=__mareDiagnostics().lobby96.worldVisual;return v?.state==='ready'&&v.displayed?.exact===true&&v.preparation?.essentialReady===true;});
  const combat=await page.evaluate(()=>__marinefordQA.fight());assert(combat.kills>0&&combat.hunts===combat.kills,'combat must update both the general and Marineford hunt ledgers');assert(Object.entries(combat.respawns).some(([id,deadline])=>id.startsWith('marineford-01-')&&deadline>0),'the defeated stable slot must retain its respawn deadline');assert(combat.xp>0&&combat.gold>0,'a real Squard defeat must award XP and Berry');assert.equal(combat.bosses,0);assert.equal(combat.firstRewardClaimed,false,'a common city encounter must not grant a boss first-victory reward');results.combat={opponent,...combat};
  phase='save reload';const saved=await page.evaluate(()=>{const q=__marinefordQA;q.save();return q.progress();});
  await page.reload({waitUntil:'domcontentloaded'});await ready();
  const reloaded=await page.evaluate(()=>{const q=__marinefordQA;q.stop();return q.progress();});
  assert.deepEqual(reloaded,saved,'reload must retain the area, XP, Berry, loot, kills and original slot deadlines');results.reload=true;

  phase='mobile DPR 2';const storageState=await context.storageState();await context.close();
  context=await browser.newContext({viewport:{width:393,height:852},deviceScaleFactor:2,isMobile:true,hasTouch:true,storageState});page=await preparePage(context);
  await page.goto(runtimeUrl,{waitUntil:'domcontentloaded'});await ready();
  assert.equal(await page.evaluate(()=>devicePixelRatio),2,'mobile must run at actual DPR 2, not only a smaller desktop viewport');
  const mobileSave=await page.evaluate(()=>{const q=__marinefordQA;q.stop();return q.progress();});
  assert.deepEqual(mobileSave,reloaded,'the mobile context must receive the same area, progress and encounter deadlines before travelling');results.mobileSave=true;
  phase='mobile catalog';await openMap();
  const bounds=await page.locator('#panelOverlay .dialog').boundingBox();assert(bounds&&bounds.x>=-1&&bounds.y>=-1&&bounds.x+bounds.width<=394&&bounds.y+bounds.height<=853,'the mobile catalog must fit inside the viewport');
  assert(await page.locator('#dialogBody').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'the mobile catalog must not overflow horizontally');
  await page.locator('#closePanel').click();await page.evaluate(()=>__marinefordQA.fixture(180));await travel();
  results.mobile=await page.evaluate(()=>{const canvas=document.getElementById('worldCanvas'),r=canvas.getBoundingClientRect();return {dpr:devicePixelRatio,backing:[canvas.width,canvas.height],css:[r.width,r.height],renderer:MareMarinefordLiving.snapshot(),groundCalls:__marinefordQA.groundCalls[__marinefordQA.game.area]||0,zoom:__mareDiagnostics().camera.zoom};});
  assert.equal(results.mobile.renderer.state,'ready');assert.deepEqual(results.mobile.renderer.world,worldSize);assert(results.mobile.groundCalls>0,'mobile must draw the same living world');
  assert.equal(results.mobile.zoom,1,'the living scenery must not force a new global zoom');
  assert(results.mobile.backing.every((v,i)=>Math.abs(v-results.mobile.css[i])<=1),'the established logical canvas scale stays unchanged at DPR 2');
  await shot('marineford-entrada-mobile');
  const mobileShot=fs.readFileSync(path.join(out,'marineford-entrada-mobile.png'));
  results.mobile.screenshot=[mobileShot.readUInt32BE(16),mobileShot.readUInt32BE(20)];
  assert.deepEqual(results.mobile.screenshot,[786,1704],'the mobile evidence must contain the actual DPR 2 screenshot');
  await tour('mobile');results.mobileLandmarks=[];
  for(const [id,x,y]of [['platform-stair',724,402],['platform-deck',724,356],['southern-quay',724,1015]]){
   const route=await page.evaluate(([x,y])=>__marinefordQA.walk(__marinefordQA.sourcePoint(x,y)),[x,y]);
   assertWalk(route,'mobile '+id);results.mobileLandmarks.push({id,...route});
  }
  results.mobileReturn=await returnByClick('mobile');
  assert.deepEqual(errors,[]);assert.deepEqual(missing,[]);results.viewports=['1366x768 @ DPR1','393x852 @ DPR2'];results.returnByClick=true;
  fs.writeFileSync(path.join(out,'marineford-browser-results.json'),JSON.stringify({...results,errors,missing},null,2)+'\n');
  console.log(JSON.stringify({viewports:results.viewports,journeys:results.journeys.map(j=>({viewport:j.viewport,routes:j.routes.length})),living:results.living.snapshot,combat:results.combat,reload:results.reload,returnByClick:results.returnByClick,errors,missing}));
 }catch(error){
  const player=page?await page.evaluate(()=>({hero:window.__marinefordQA?.world.hero,renderer:window.__mareDiagnostics?.().lobby96})).catch(()=>null):null;
  fs.writeFileSync(path.join(out,'failure-results.json'),JSON.stringify({...results,phase,message:error.message,player,errors,missing},null,2)+'\n');
  if(page)await page.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});console.error({phase,errors,missing});throw error;
 }
 finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
