'use strict';
// Reproducible review export of the production map. This is a Canvas render,
// not a browser screenshot or a multiplayer session.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pathToFileURL, fileURLToPath } = require('node:url');
const root = path.resolve(__dirname,'..');
const dependency = name => {
  try { return require(name); }
  catch (error) {
    if (!process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES) throw error;
    return require(require.resolve(name,{paths:[process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES]}));
  }
};
const { createCanvas, loadImage, Image } = dependency('@napi-rs/canvas');

async function configure() {
  const document = { hidden:false };
  const reducedMotion = { matches:false };
  const context = vm.createContext({console,URL,Image,document,matchMedia:()=>reducedMotion});
  for (const file of ['world-system.js','world-ambient-motion.js','dressrosa-colosseum-map-data.js',
    'dressrosa-colosseum-data.js','dressrosa-colosseum-terrain.js','dressrosa-colosseum-world.js',
    'prototypes/maps/boss-arena/assets/luffy/metadata.js','tests/fixtures/dressrosa-colosseum.js']) {
    vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
  }
  const bundle = { layout:context.MareDressrosaColosseumLayout, data:context.MareDressrosaColosseumData,
    createRenderer:context.MareDressrosaColosseumWorld.createRenderer };
  const baseUrl = pathToFileURL(root + path.sep).href;
  const imageLoader = source => loadImage(typeof source === 'string' && source.startsWith('file:') ? fileURLToPath(source) : source);
  const review = await context.DressrosaColosseumReview.createReview(bundle,
    {createCanvas,loadImage:imageLoader,baseUrl,document,metadata:context.DawnLuffyMetadata,Navigation:context.MareWorld.Navigation});
  return { review, context, document, reducedMotion };
}

function frame(review,width,height,seconds,options={}) {
  const canvas = createCanvas(width,height);
  review.draw(canvas,seconds,options);
  return canvas;
}

function differences(a,b,region) {
  const x = Math.floor(region?.x || 0), y = Math.floor(region?.y || 0);
  const w = Math.floor(region?.w || a.width), h = Math.floor(region?.h || a.height);
  const aa = a.getContext('2d').getImageData(x,y,w,h).data;
  const bb = b.getContext('2d').getImageData(x,y,w,h).data;
  let pixels = 0;
  for (let i=0;i<aa.length;i+=4) if (aa[i]!==bb[i]||aa[i+1]!==bb[i+1]||aa[i+2]!==bb[i+2]||aa[i+3]!==bb[i+3]) pixels++;
  return pixels;
}

function verifyNavigation(review) {
  const nav = review.navigation, layout = review.layout, routes = [];
  for (const destination of [layout.combatCenter,...layout.entries]) {
    const actor = {...layout.spawn};
    assert(nav.walkable(actor.x,actor.y),'spawn must be walkable');
    assert(nav.walkable(destination.x,destination.y),'entry must be walkable: '+destination.id);
    const route = nav.path(actor,destination);
    assert(route.length,'connected route to '+(destination.id||'center'));
    for (const waypoint of route) {
      assert(nav.clear(actor,waypoint),'route may not cross water');
      nav.move(actor,waypoint.x-actor.x,waypoint.y-actor.y);
      assert(Math.hypot(actor.x-waypoint.x,actor.y-waypoint.y)<.1,'actual movement reaches waypoint');
    }
    assert(Math.hypot(actor.x-destination.x,actor.y-destination.y)<.1,'actual movement reaches destination');
    routes.push({destination:destination.id||'combat-center',waypoints:route.length,reached:{x:actor.x,y:actor.y}});
  }
  for (const [x,y] of [[700,740],[900,1780],[2172,1780],[300,800]]) {
    assert.equal(nav.walkable(x,y),false,'water is blocked at '+x+','+y);
  }
  const actor = {x:1536,y:1180};
  nav.move(actor,0,-1500);
  assert(nav.walkable(actor.x,actor.y),'movement remains on connected surfaces');
  return routes;
}

async function video(review,out) {
  const width=1280,height=960,fps=20,seconds=8;
  const file=path.join(out,'motion.mp4');
  const encoder=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','rawvideo',
    '-pixel_format','rgba','-video_size',width+'x'+height,'-framerate',String(fps),'-i','pipe:0',
    '-c:v','libx264','-preset','fast','-crf','22','-pix_fmt','yuv420p','-movflags','+faststart','-an',file],
    {stdio:['pipe','ignore','pipe']});
  let errorText='';
  encoder.stderr.on('data',data=>{errorText=(errorText+data.toString()).slice(-8000);});
  encoder.stdin.on('error',error=>{errorText=(errorText+'\n'+error.message).slice(-8000);});
  const ended=new Promise((resolve,reject)=>{
    encoder.on('error',reject);
    encoder.on('close',code=>code===0?resolve():reject(new Error('ffmpeg: '+code+' '+errorText)));
  });
  // Attach the rejection handler immediately; a failed encoder must not hang a
  // pending stdin drain or turn into an unhandled Promise rejection.
  ended.catch(()=>{});
  const canvas=createCanvas(width,height);
  Object.assign(review.player,review.layout.spawn,{dir:'north',walking:false});
  review.goTo(review.layout.combatCenter);
  try {
    for(let i=0;i<fps*seconds;i++){
      if(i===fps*4)review.goTo(review.layout.entries.find(entry=>entry.id==='east'));
      review.step(1/fps);
      review.draw(canvas,10+i/fps,{overview:i<fps*3});
      const bytes=Buffer.from(canvas.getContext('2d').getImageData(0,0,width,height).data.buffer);
      if(!encoder.stdin.write(bytes))await Promise.race([once(encoder.stdin,'drain'),ended]);
    }
    encoder.stdin.end();await ended;
  }catch(error){encoder.stdin.destroy();encoder.kill();throw error;}
  return{file:'motion.mp4',width,height,fps,seconds,frames:fps*seconds,bytes:fs.statSync(file).size,
    origin:'Production renderer and current Luffy sprites; Canvas export, no audio.'};
}

async function main() {
  const outAt=process.argv.indexOf('--out');
  const out=path.resolve(outAt<0?path.join(root,'docs/review/dressrosa-colosseum'):process.argv[outAt+1]);
  fs.mkdirSync(out,{recursive:true});
  const {review,document,reducedMotion}=await configure();
  const routes=verifyNavigation(review);
  const a=frame(review,1536,1152,0,{actor:null,overview:true});
  const b=frame(review,1536,1152,2.4,{actor:null,overview:true});
  const waterChanges=differences(a,b,{x:450,y:890,w:80,h:40});
  const floorChanges=differences(a,b,{x:700,y:500,w:130,h:80});
  assert(waterChanges>0,'water must move outside the floor');
  assert.equal(floorChanges,0,'combat floor must remain completely stable');
  const frozen=frame(review,1536,1152,2.4,{actor:null,overview:true,paused:true});
  const lateFrozen=frame(review,1536,1152,90,{actor:null,overview:true,paused:true});
  const pausedChanges=differences(frozen,lateFrozen);
  assert.equal(pausedChanges,0,'paused environment must preserve every pixel');
  document.hidden=true;
  const hiddenA=frame(review,1536,1152,91,{actor:null,overview:true});
  const hiddenB=frame(review,1536,1152,101,{actor:null,overview:true});
  assert.equal(differences(hiddenA,hiddenB),0,'hidden document freezes the environment');
  document.hidden=false;
  const beforeResume=review.renderer.snapshot();
  frame(review,1536,1152,101.016,{actor:null,overview:true});
  const afterResume=review.renderer.snapshot();
  if(Number.isFinite(beforeResume.ambientTime)&&Number.isFinite(afterResume.ambientTime)) {
    assert(afterResume.ambientTime-beforeResume.ambientTime<.1,'resume must not accumulate hidden time');
  }
  reducedMotion.matches=true;
  const reducedA=frame(review,1536,1152,101.1,{actor:null,overview:true});
  const reducedB=frame(review,1536,1152,101.8,{actor:null,overview:true});
  const reducedChanges=differences(reducedA,reducedB);
  assert.equal(reducedChanges,0,'reduced motion pauses the fixture environment');
  reducedMotion.matches=false;
  const overview=frame(review,1536,1152,102,{overview:true,actor:{x:1536,y:1320,dir:'north',walking:false}});
  fs.writeFileSync(path.join(out,'overview.jpg'),overview.toBuffer('image/jpeg',93));
  const detail=frame(review,1366,900,102,{actor:{x:1536,y:850,dir:'south',walking:false}});
  fs.writeFileSync(path.join(out,'detail.png'),detail.toBuffer('image/png'));
  const mobile=frame(review,390,844,102,{actor:{x:1536,y:1840,dir:'north',walking:false}});
  fs.writeFileSync(path.join(out,'mobile.png'),mobile.toBuffer('image/png'));
  const report={renderer:'MareDressrosaColosseumWorld / @napi-rs/canvas',
    world:{width:review.layout.width,height:review.layout.height},actorHeight:105,
    captures:[{file:'overview.jpg',width:1536,height:1152},{file:'detail.png',width:1366,height:900},{file:'mobile.png',width:390,height:844}],
    navigation:{engine:'MareWorld.Navigation',cell:16,radius:14,routes,waterProbes:4},
    pixels:{waterChanges,floorChanges,pausedChanges,hiddenChanges:differences(hiddenA,hiddenB),reducedChanges},
    rendererSnapshot:review.renderer.snapshot(),
    browser:{executed:false,reason:'Canvas export only; run tests/dressrosa-colosseum-browser.cjs for the separate browser gate.'},
    scope:'Actual local Canvas renderer and navigation. No browser interaction, live combat or multiplayer is claimed.'};
  if(process.argv.includes('--video')) {
    const videoReview=(await configure()).review;
    report.video=await video(videoReview,out);videoReview.renderer.dispose();
  }
  fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify(report,null,2)+'\n');
  review.renderer.dispose();console.log(JSON.stringify(report,null,2));
}

module.exports={configure,frame,differences,verifyNavigation,video};
if(require.main===module)main().catch(error=>{console.error(error);process.exitCode=1;});
