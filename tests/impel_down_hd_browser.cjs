'use strict';
// QA hooks only instrument the served response; production files stay untouched.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),out=process.env.MARE_QA_DIR||path.join(root,'tmp/impel-hd');
const sourceFile='assets/impel-down/infinite-prison/scene-hd.png';
const livingDir='assets/impel-down/living-prison/';
const livingProvenance=JSON.parse(fs.readFileSync(path.join(root,livingDir,'provenance.json'),'utf8'));
const sourceSha='a4052b7eaee62b7eb2026117f22fd08ca19a88d43071841796188ec3b2c1cb93';
const originalSha='132655de14a544a2df56c8e9bf8b20bc60179a243a9a974abfa62e7dae438602';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

function instrument(source){
 const marker='  window.__mareDiagnostics=',tick='function tickSimulation(dt){';
 assert(source.includes(marker)&&source.includes(tick),'served game has the established QA hooks');
 source=source.replace(tick,tick+'if(window.__impelHDQA?.paused&&!window.__impelHDQA.stepping)return;');
 return source.replace(marker,`  window.__impelHDQA={paused:true,stepping:false,
 get game(){return game},get world(){return world},get run(){return impelRun},get writer(){return saveWriter},depthEvents:[],tracking:false,
 nav:navigator,state:mapArtState,open:openPanel,save:saveGame,
 stop(){autoPlay=false;autoSkills=false;travelPath=[];world.target=null;},
 fixture(){this.stop();game.level=99;game.attributes.vitality=1000000;game.hp=getDerived().maxHP;saveGame();updateUI();},
 step(dt){this.stepping=true;try{tickSimulation(dt)}finally{this.stepping=false}},
 snap(){camera.update(nameplateCameraFocus(),activeMap(),0,true,world.hero);presentWorld();},
 walk(goal){this.stop();const before={x:world.hero.x,y:world.hero.y};if(!walkTo(goal))throw Error('No path to '+JSON.stringify(goal));
  let steps=0,walkable=true,distance=0,maxStep=0,last={...before};const speed=getDerived().moveSpeed;
  for(;steps<2200&&Math.hypot(world.hero.x-goal.x,world.hero.y-goal.y)>2;steps++){
   this.step(.05);walkable&&=navigator().walkable(world.hero.x,world.hero.y);
   const d=Math.hypot(world.hero.x-last.x,world.hero.y-last.y);distance+=d;maxStep=Math.max(maxStep,d);last={x:world.hero.x,y:world.hero.y};
  }this.snap();return {before,goal,steps,walkable,distance,maxStep,speed,hero:{x:world.hero.x,y:world.hero.y}};},
 progress(){return JSON.parse(JSON.stringify({prison:game.impelDown,inventory:game.inventory,gold:game.gold,xp:game.xp,level:game.level}));},
 depthFrame(){this.depthEvents=[];this.tracking=true;try{this.snap()}finally{this.tracking=false}return this.depthEvents;},
 overview(){const previous={W,H,width:canvas.width,height:canvas.height,camera:{...camera}};
  try{canvas.width=W=2176;canvas.height=H=1344;camera.width=W;camera.height=H;camera.x=0;camera.y=0;drawWorld();return canvas.toDataURL('image/png');}
  finally{canvas.width=previous.width;canvas.height=previous.height;W=previous.W;H=previous.H;Object.assign(camera,previous.camera);this.snap();}}
 };
 const impelRecordDepth=(c,p,draw,source)=>{
  const q=window.__impelHDQA;if(!q.tracking||c!==ctx)return draw();
  const s=camera.worldToScreen(world.hero.x,world.hero.y),size=Math.ceil(combatVisualHeight(world.hero));
  const x=Math.max(0,Math.floor(s.x-size/2)),y=Math.max(0,Math.floor(s.y-size)),w=Math.min(size,W-x),h=Math.min(size+8,H-y);
  const before=w>0&&h>0?c.getImageData(x,y,w,h).data:null;
  let body=null;if(before){
   const mask=document.createElement('canvas');mask.width=w;mask.height=h;const m=mask.getContext('2d');
   drawPlayerSprite(m,s.x-x,s.y-y,true);body=m.getImageData(0,0,w,h).data;
  }
  const drawn=draw();let changed=0,bodyPixels=0;
  if(before){const after=c.getImageData(x,y,w,h).data;for(let i=0;i<after.length;i+=4){
   if(body[i+3]<128)continue;bodyPixels++;
   if([0,1,2].some(ch=>Math.abs(after[i+ch]-before[i+ch])>3))changed++;
  }}
  q.depthEvents.push({id:p.id,type:p.type||p.kind,source,drawn:!!drawn,bodyPixels,changedBodyPixels:changed});return drawn;
 };
 const impelDepthDraw=MareWorldDepth.draw;MareWorldDepth.draw=function(c,p,actors,...rest){
  return impelRecordDepth(c,p,()=>impelDepthDraw.call(this,c,p,actors,...rest),'legacy');
 };
 if(globalThis.MareImpelLiving){const impelLivingDraw=MareImpelLiving.prop;MareImpelLiving.prop=function(c,p,...rest){
  return impelRecordDepth(c,p,()=>impelLivingDraw.call(this,c,p,...rest),'modular');
 };}
`+marker);
}

async function checkPainting(page){
 const actual=await page.evaluate(async()=>{const image=MareImpel.image;await image.decode();return {src:new URL(image.src).pathname,natural:[image.naturalWidth,image.naturalHeight],size:[MareImpel.map.width,MareImpel.map.height]};});
 assert(actual.src.endsWith('/'+sourceFile),'fallback retains the native HD painting');
 assert.deepEqual(actual.natural,[1595,986],'the native painting is not a reduced intermediate');
 assert.deepEqual(actual.size,[2176,1344],'world proportions stay compact');
 return actual;
}

async function checkLivingScene(page){
 await page.waitForFunction(()=>window.MareImpelLiving?.state()==='ready',null,{timeout:60000});
 const scene=await page.evaluate(()=>({diagnostics:MareImpelLiving.diagnostics(),props:MareImpelLiving.props().map(p=>p.id),size:[MareImpel.map.width,MareImpel.map.height]}));
 assert.equal(scene.diagnostics.state,'ready');assert.equal(scene.diagnostics.source,'living-prison-1');
 assert(scene.diagnostics.objectCount>0&&scene.diagnostics.depthObjects>0,'independent prison layers loaded');
 assert(scene.props.includes('impel-living-south-pier-1'),'modular foreground is available for the depth gate');
 assert.deepEqual(scene.size,[2176,1344]);
 const atlasResponse=await page.request.get(new URL(livingDir+'atlas.json',page.url()).href);
 assert.equal(atlasResponse.status(),200,'modular atlas is served');
 const atlasBytes=await atlasResponse.body();
 assert.equal(sha(atlasBytes),sha(fs.readFileSync(path.join(root,livingDir,'atlas.json'))),'served atlas matches the reviewed source');
 const atlas=JSON.parse(atlasBytes.toString('utf8'));
 assert.deepEqual(Object.values(atlas.sheets).sort(),livingProvenance.assets.map(a=>a.file).sort());
 assert.equal(livingProvenance.assets.length,3,'all three native atlas sheets are required');
 scene.assets=[];
 for(const asset of livingProvenance.assets){
  const file=livingDir+asset.file,local=fs.readFileSync(path.join(root,file));
  assert.equal(local.length,asset.sizeBytes);assert.equal(sha(local),asset.sha256,'checkout source hash: '+file);
  const response=await page.request.get(new URL(file,page.url()).href);assert.equal(response.status(),200,file);
  const bytes=await response.body();assert.equal(bytes.length,asset.sizeBytes);assert.equal(sha(bytes),asset.sha256,'served source hash: '+file);
  const natural=await page.evaluate(async file=>{const im=new Image();im.src=file;await im.decode();return [im.naturalWidth,im.naturalHeight];},new URL(file,page.url()).href);
  assert.deepEqual(natural,asset.nativeSize,'native source dimensions: '+file);
  scene.assets.push({file,sha256:sha(bytes),natural});
 }
 return scene;
}
function checkModularDepth(events){
 assert(events.some(p=>p.id==='impel-living-south-pier-1'&&p.source==='modular'&&p.drawn&&p.bodyPixels>0&&p.changedBodyPixels>0),
  'the actual modular south pier must cover opaque player-sprite pixels');
}

(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 const results={viewports:[],routes:[],frames:[],modular:{}},errors=[],missing=[];let page,phase='boot';
 const url=process.env.MARE_TEST_URL||'http://127.0.0.1:8152/';
 try{
  if(process.argv.includes('--art-only')){
   page=await browser.newPage();await page.setContent('<base href="'+url+'">');
   await page.addScriptTag({url:new URL('impel-down-world.js',url).href});
   results.painting=await checkPainting(page);console.log(JSON.stringify(results));return;
  }
  const preparePage=async context=>{const p=await context.newPage();p.setDefaultTimeout(30000);p.on('pageerror',e=>errors.push(e.message));
   p.on('response',r=>{if(r.status()>=400&&/impel-down|sprites-combat-v2|player.*native/.test(r.url()))missing.push({status:r.status(),url:r.url()});});
   await p.route('**/game.js*',async route=>{const response=await route.fetch();await route.fulfill({response,body:instrument(await response.text())});});return p;};
  let context=await browser.newContext({viewport:{width:1366,height:768},deviceScaleFactor:1});page=await preparePage(context);
  const ready=()=>page.waitForFunction(()=>window.__impelHDQA?.game&&__impelHDQA.writer.owner&&__impelHDQA.state()==='ready',null,{timeout:60000});
  const shot=async name=>{await page.waitForFunction(()=>{__impelHDQA.snap();const v=__mareDiagnostics().lobby96.worldVisual;return v?.state==='ready'&&v.displayed?.exact&&v.preparation?.essentialReady;},null,{timeout:90000,polling:'raf'});
   results.frames.push({name,...await page.evaluate(()=>{const v=__mareDiagnostics().lobby96.worldVisual;return {state:v.state,displayed:v.displayed,essentialReady:v.preparation.essentialReady};})});
   await page.mouse.move(1,1);await page.screenshot({path:path.join(out,name+'.png')});};
  const enter=async()=>{await page.evaluate(()=>{__impelHDQA.stop();__impelHDQA.open('prison');});await page.locator('[data-prison-enter]').click();
   await page.waitForFunction(()=>__mareDiagnostics().map.id==='impel-down'&&__impelHDQA.state()==='ready'&&window.MareImpelLiving?.state()==='ready',null,{timeout:60000});
   const entry=await page.evaluate(()=>{const q=__impelHDQA;q.stop();q.snap();const m=q.world.mobs[0];return {floor:q.run.currentFloor,count:q.world.mobs.filter(m=>m.alive).length,hero:{x:q.world.hero.x,y:q.world.hero.y},enemy:{x:m.x,y:m.y},type:m.type,expectedType:q.run.enemy.type,token:m.prisonToken,expectedToken:q.run.enemy.token};});
   assert.deepEqual(entry.hero,{x:480,y:736});assert.deepEqual(entry.enemy,{x:1744,y:736});assert.equal(entry.count,1);assert.equal(entry.type,entry.expectedType);assert.equal(entry.token,entry.expectedToken);return entry;};
  const walk=async(label,goal)=>{phase=label;const route=await page.evaluate(goal=>__impelHDQA.walk(goal),goal);
   assert(route.steps<2200,label+' finishes through real movement');assert(route.walkable,label+' always retains a valid footprint');
   assert(Math.hypot(route.hero.x-goal.x,route.hero.y-goal.y)<=2,label+' reaches its target');
   assert(route.maxStep<=route.speed*.05+1,label+' does not teleport');
   assert(route.distance+2>=Math.hypot(route.before.x-goal.x,route.before.y-goal.y));results.routes.push({label,...route});};
  await page.goto(url,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>!!window.__impelHDQA);
  await page.locator('#characterName').fill('Impel HD QA');await page.locator('#nextToClass').click();await page.locator('#nextToAppearance').click();await page.locator('#createCharacter').click();await page.locator('[data-confirm-accept]').click();await ready();
  await page.locator('[data-kaizoku-guide=skip]').click();
  await page.evaluate(()=>__impelHDQA.fixture());results.desktopEntry=await enter();
  phase='modular desktop';results.modular.desktop=await checkLivingScene(page);
  phase='fallback native painting';results.painting=await checkPainting(page);
  for(const [file,expected]of [[sourceFile,sourceSha],['assets/impel-down/map.png',originalSha]]){
   assert.equal(sha(fs.readFileSync(path.join(root,file))),expected,'checkout asset stays byte-identical: '+file);
   const response=await page.request.get(new URL(file,page.url()).href);assert.equal(response.status(),200);assert.equal(sha(await response.body()),expected,'served bytes match original: '+file);
  }
  results.crops=await page.evaluate(()=>{
   const image=MareImpel.image,checks=[];
   for(const [x,y]of [[240,400],[640,680],[1440,1000]]){
    const a=document.createElement('canvas'),b=document.createElement('canvas');a.width=b.width=192;a.height=b.height=128;
    const ac=a.getContext('2d'),bc=b.getContext('2d'),calls=[],draw=ac.drawImage.bind(ac);
    ac.imageSmoothingEnabled=false;ac.imageSmoothingQuality='low';
    ac.drawImage=function(im,...args){calls.push({original:im===image,smooth:this.imageSmoothingEnabled,quality:this.imageSmoothingQuality});return draw(im,...args);};
    ac.translate(-x,-y);MareImpel.ground(ac,{x,y},192,128);bc.imageSmoothingEnabled=true;bc.imageSmoothingQuality='high';
    bc.drawImage(image,0,0,image.naturalWidth,image.naturalHeight,-x,-y,2176,1344);
    const have=ac.getImageData(4,4,184,120).data,want=bc.getImageData(4,4,184,120).data;let difference=0,opaque=0;
    for(let i=0;i<have.length;i++)if(i%4===3)opaque+=Number(have[i]===255);else difference+=Math.abs(have[i]-want[i]);
    checks.push({x,y,calls,difference,opaque,pixels:have.length/4,smoothingRestored:!ac.imageSmoothingEnabled&&ac.imageSmoothingQuality==='low'});
   }return checks;
  });
  for(const crop of results.crops){assert(crop.calls.length&&crop.calls.every(c=>c.original&&c.smooth&&c.quality==='high'));assert(crop.smoothingRestored,'background smoothing cannot alter sprite drawing');assert.equal(crop.opaque,crop.pixels);assert.equal(crop.difference,0,'camera crop must use full native source without a reduced cache');}
  await shot('impel-hd-desktop');
  fs.writeFileSync(path.join(out,'impel-hd-overview.png'),Buffer.from((await page.evaluate(()=>__impelHDQA.overview())).split(',')[1],'base64'));
  for(const [name,x,y]of [['west-floor',320,736],['old-lava',800,544],['south-floor',1088,1088],['east-floor',1856,736]])await walk('desktop '+name,{x,y});
  await walk('desktop modular pier depth',{x:672,y:1120});await shot('impel-hd-depth');
  results.depth=await page.evaluate(()=>__impelHDQA.depthFrame());
  checkModularDepth(results.depth);
  results.blocked=await page.evaluate(()=>[[200,736],[2000,736],[1100,420],[1100,1200]].map(([x,y])=>({x,y,walkable:__impelHDQA.nav().walkable(x,y)})));
  assert(results.blocked.every(p=>!p.walkable),'cells, walls and exterior stay solid');
  phase='saved encounter';const saved=await page.evaluate(()=>{__impelHDQA.save();return __impelHDQA.progress();});
  await page.locator('#returnLobby').click();await ready();await page.reload({waitUntil:'domcontentloaded'});await ready();
  assert.deepEqual(await page.evaluate(()=>__impelHDQA.progress()),saved,'reopening keeps the same encounter, progress and inventory');
  const storageState=await context.storageState();await context.close();
  phase='mobile DPR2';context=await browser.newContext({viewport:{width:393,height:852},deviceScaleFactor:2,isMobile:true,hasTouch:true,storageState});page=await preparePage(context);
  await page.goto(url,{waitUntil:'domcontentloaded'});await ready();assert.equal(await page.evaluate(()=>devicePixelRatio),2);
  results.mobileEntry=await enter();assert.equal(results.mobileEntry.token,results.desktopEntry.token,'mobile reentry reuses the persisted adversary');
  results.modular.mobile=await checkLivingScene(page);await checkPainting(page);await shot('impel-hd-mobile');
  const mobileShot=fs.readFileSync(path.join(out,'impel-hd-mobile.png'));assert.deepEqual([mobileShot.readUInt32BE(16),mobileShot.readUInt32BE(20)],[786,1704]);
  await walk('mobile upper lane',{x:1088,y:512});await walk('mobile lower lane',{x:1088,y:1088});await shot('impel-hd-mobile-south');
  await walk('mobile modular pier depth',{x:672,y:1120});await shot('impel-hd-mobile-depth');
  results.mobileDepth=await page.evaluate(()=>__impelHDQA.depthFrame());checkModularDepth(results.mobileDepth);
  await page.locator('#returnLobby').click();await ready();assert.equal(await page.evaluate(()=>__mareDiagnostics().map.id),'lobby');
  assert.deepEqual(await page.evaluate(()=>__impelHDQA.progress()),saved,'walking and return do not grant rewards or reroll the encounter');
  results.viewports=['1366x768 DPR1','393x852 DPR2'];assert.deepEqual(errors,[]);assert.deepEqual(missing,[]);results.errors=errors;results.missing=missing;
  fs.writeFileSync(path.join(out,'impel-hd-browser-results.json'),JSON.stringify(results,null,2)+'\n');
  console.log(JSON.stringify({viewports:results.viewports,source:results.painting.natural,crops:results.crops.map(c=>c.difference),routes:results.routes.length,encounterPreserved:true,modularAssets:results.modular.desktop.assets.length,modularDepth:true,errors,missing}));
 }catch(error){
  if(page){await page.screenshot({path:path.join(out,'impel-hd-failure.png')}).catch(()=>{});results.failure={phase,message:error.message,state:await page.evaluate(()=>({map:window.__mareDiagnostics?.().map,hero:window.__impelHDQA?.world.hero,run:window.__impelHDQA?.run,art:window.MareImpel?.image?.src})).catch(()=>null)};}
  fs.writeFileSync(path.join(out,'impel-hd-browser-results.json'),JSON.stringify(results,null,2)+'\n');throw error;
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
