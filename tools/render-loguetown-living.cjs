#!/usr/bin/env node
/* Canvas exports of the actual Loguetown runtime. No HUD is invented here.
 * node tools/render-loguetown-living.cjs [--output relative-or-absolute-folder] [--stills-only]
 */
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const repo=path.resolve(__dirname,'..'),args=process.argv.slice(2);
let output='docs/review/loguetown-living',stillsOnly=false;
for(let i=0;i<args.length;i++){
  if(args[i]==='--output'&&args[i+1])output=args[++i];
  else if(args[i]==='--stills-only')stillsOnly=true;
  else throw new Error('Unknown or incomplete option: '+args[i]);
}
const out=path.resolve(repo,output);
const layout=require('../loguetown-map-data.js');
const data=require('../loguetown-living-data.js');
const objectData=require('../loguetown-living-objects.js');
const terrainFactory=require('../loguetown-living-terrain.js');
const ambient=require('../world-ambient-motion.js');
const runtime=require('../loguetown-living-world.js');
require('../prototypes/maps/dawn/assets/luffy/metadata.js');
const metadata=globalThis.DawnLuffyMetadata;
const sha=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const relative=file=>path.relative(repo,file).split(path.sep).join('/');
const goal=id=>layout.source.goals.find(p=>p.id===id);
const harbor={name:'porto',x:1365,y:2070,width:1366,height:768,actor:{...layout.source.spawn,dir:'south'}};
const plaza={name:'praca',x:1330,y:200,width:1366,height:768,actor:{...goal('plataforma'),dir:'south'}};
const market={name:'mercado',x:360,y:1500,width:1366,height:768,actor:{...goal('mercado'),dir:'south'}};
const mobile={name:'mobile',x:1853,y:2228,width:390,height:844,actor:{...layout.source.spawn,dir:'south'}};
const overview={name:'visao-geral',x:0,y:0,width:4096,height:3072,actor:null};

async function main(){
  fs.mkdirSync(out,{recursive:true});
  const started=performance.now();
  const sheets={...data.sheets,...objectData.sheets};
  const images=Object.fromEntries(await Promise.all(Object.entries(sheets).map(async([key,file])=>[key,await loadImage(path.resolve(repo,file))])));
  const actorFile=path.resolve(repo,'prototypes/maps/dawn/assets/luffy/luffy-idle-south.png');
  const actorImage=await loadImage(actorFile);
  const make=()=>runtime.create({data,objectData,images,ambient,terrainFactory,createCanvas});
  const renderer=make();
  if(renderer.state()!=='ready')throw new Error('Loguetown runtime failed to load every exclusive atlas');
  const objects=renderer.props();
  function actor(ctx,p,seconds){
    const clip=metadata.clips.idle_brawler_bare,dir='south';
    const frame=clip.frames[dir][Math.floor(seconds*clip.fps)%clip.framesPerDirection];
    const scale=metadata.runtimeWorldHeight/clip.directions[dir].bodyHeight;
    ctx.save();ctx.translate(p.x,p.y);ctx.imageSmoothingEnabled=false;
    ctx.fillStyle='#12343b50';ctx.beginPath();ctx.ellipse(0,1,15,5,0,0,Math.PI*2);ctx.fill();
    ctx.drawImage(actorImage,...frame.rect,-frame.anchor[0]*scale,-frame.anchor[1]*scale,512*scale,512*scale);
    ctx.restore();
  }
  function draw(target,view,seconds,{scene=true,actorVisible=true,active=renderer}={}){
    const ctx=target.getContext('2d');ctx.resetTransform();ctx.clearRect(0,0,target.width,target.height);
    ctx.save();ctx.scale(target.width/view.width,target.height/view.height);ctx.translate(-view.x,-view.y);
    if(!active.ground(ctx,view,view.width,view.height,seconds))throw new Error('Loguetown ground is not ready');
    if(scene){
      const p=actorVisible?view.actor:null;let actorDrawn=false;
      for(const prop of active.props()){
        if(p&&!actorDrawn&&p.y<prop.base){actor(ctx,p,seconds);actorDrawn=true;}
        active.drawProp(ctx,prop);
      }
      if(p&&!actorDrawn)actor(ctx,p,seconds);
      active.foreground(ctx,view,view.width,view.height,seconds);
    }
    ctx.restore();return target;
  }
  const captures=[];
  for(const [file,view,w,h,type]of [
    ['Loguetown_Visao_Geral.jpg',overview,2048,1536,'image/jpeg'],
    ['Loguetown_Porto.png',harbor,1366,768,'image/png'],
    ['Loguetown_Praca.png',plaza,1366,768,'image/png'],
    ['Loguetown_Mobile.png',mobile,390,844,'image/png']
  ]){
    const canvas=draw(createCanvas(w,h),view,3.5);
    const target=path.join(out,file);fs.writeFileSync(target,canvas.toBuffer(type,type==='image/jpeg'?94:undefined));
    captures.push({file:relative(target),width:w,height:h,worldCamera:view,scale:w/view.width,seconds:renderer.time,bytes:fs.statSync(target).size,sha256:sha(target)});
  }
  // Evidence is measured on the real ground renderer with the real atlas. Safe
  // interiors exclude antialiased coastline boundary pixels from dry comparisons.
  const evidenceRenderer=make(),evidenceCanvas=createCanvas(harbor.width,harbor.height);
  const bytes=()=>Buffer.from(evidenceCanvas.getContext('2d').getImageData(0,0,harbor.width,harbor.height).data);
  draw(evidenceCanvas,harbor,0,{active:evidenceRenderer,scene:false});const ground0=bytes();
  draw(evidenceCanvas,harbor,2,{active:evidenceRenderer,scene:false});const ground2=bytes();
  let waterChanged=0,dryInteriorChanged=0,waterPixels=0,dryInteriorPixels=0,boundaryPixels=0;
  for(let y=0;y<harbor.height;y++)for(let x=0;x<harbor.width;x++){
    const wx=harbor.x+x+.5,wy=harbor.y+y+.5,index=(y*harbor.width+x)*4;
    const changed=[0,1,2,3].some(k=>ground0[index+k]!==ground2[index+k]);
    if(evidenceRenderer.terrain.isWater(wx,wy)){waterPixels++;if(changed)waterChanged++;}
    else if([[-2,0],[2,0],[0,-2],[0,2]].every(([dx,dy])=>!evidenceRenderer.terrain.isWater(wx+dx,wy+dy))){dryInteriorPixels++;if(changed)dryInteriorChanged++;}
    else boundaryPixels++;
  }
  draw(evidenceCanvas,harbor,2,{active:evidenceRenderer,actorVisible:false});const active2=bytes();
  evidenceRenderer.setPaused(true);
  draw(evidenceCanvas,harbor,60,{active:evidenceRenderer,actorVisible:false});const paused60=bytes();
  const pauseChangedPixels=active2.reduce((count,value,i)=>i%4===0&&[0,1,2,3].some(k=>active2[i+k]!==paused60[i+k])?count+1:count,0);
  const motionEvidence={timesCompared:[0,2],waterPixels,waterChanged,dryInteriorPixels,dryInteriorChanged,boundaryPixels,
    pause:{sourceTimes:[2,60],ambientTime:evidenceRenderer.time,changedPixels:pauseChangedPixels,actorExcluded:true},
    passed:waterChanged>0&&dryInteriorChanged===0&&pauseChangedPixels===0};
  if(!motionEvidence.passed)throw new Error('Canvas motion isolation failed: '+JSON.stringify(motionEvidence));
  let video=null;
  if(!stillsOnly){
    const fps=24,seconds=9,frames=fps*seconds,w=1366,h=768,target=path.join(out,'Loguetown_Movimento.mp4');
    // Reuse one renderer and one output canvas for all frames. Each camera stays
    // fixed for three seconds; terrain is cached rather than rebuilt per frame.
    const active=make(),canvas=createCanvas(w,h),segments=[harbor,plaza,market],durations=[];
    const ffmpeg=spawn('ffmpeg',['-y','-loglevel','error','-f','rawvideo','-pixel_format','rgba','-video_size',`${w}x${h}`,'-framerate',String(fps),'-i','pipe:0','-an','-c:v','libx264','-preset','fast','-threads','2','-filter_threads','1','-crf','19','-pix_fmt','yuv420p','-movflags','+faststart',target],{stdio:['pipe','ignore','pipe']});
    let encodingError='';ffmpeg.stderr.on('data',chunk=>{encodingError+=chunk;});
    const completed=once(ffmpeg,'close');
    ffmpeg.stdin.on('error',()=>{});
    for(let i=0;i<frames;i++){
      const view=segments[Math.min(2,Math.floor(i/(fps*3)))],before=performance.now();
      draw(canvas,view,i/fps,{active});durations.push(performance.now()-before);
      const pixels=canvas.getContext('2d').getImageData(0,0,w,h).data;
      if(!ffmpeg.stdin.write(Buffer.from(pixels.buffer,pixels.byteOffset,pixels.byteLength)))await once(ffmpeg.stdin,'drain');
      if(i%72===0)process.stdout.write(`Canvas video: ${view.name}, frame ${i}/${frames}\n`);
    }
    ffmpeg.stdin.end();const [code]=await completed;
    if(code!==0)throw new Error('ffmpeg exited '+code+': '+encodingError);
    durations.sort((a,b)=>a-b);
    video={file:relative(target),width:w,height:h,fps,seconds,frames,segments:segments.map((view,i)=>({from:i*3,to:(i+1)*3,camera:view})),
      terrainCache:{...active.terrain.stats,chunkSize:active.terrain.chunkSize,maxChunks:active.terrain.maxChunks},
      canvasRenderMs:{median:Number(durations[Math.floor(durations.length*.5)].toFixed(2)),p95:Number(durations[Math.floor(durations.length*.95)].toFixed(2))},
      bytes:fs.statSync(target).size,sha256:sha(target)};
  }
  const verification={
    formatVersion:1,kind:'Canvas exports of the actual runtime',renderer:'@napi-rs/canvas',runtime:'loguetown-living-world.js',
    includesInventedHud:false,claimsBrowserPlaytest:false,generatedAt:new Date().toISOString(),
    objectCount:objects.length,animatedObjects:objects.filter(p=>p.animation||p.smoke).length,
    sourceMap:{width:layout.width,height:layout.height,spawn:layout.source.spawn,returnPoint:layout.source.returnPoint},
    assets:Object.entries(sheets).map(([key,file])=>({key,file,width:images[key].width,height:images[key].height,sha256:sha(path.resolve(repo,file))})),
    actor:{file:relative(actorFile),source:'existing approved Luffy character; no existing scenery',worldHeight:metadata.runtimeWorldHeight,anchors:'unchanged source metadata',sha256:sha(actorFile)},
    captures,motionEvidence,video,elapsedMs:Math.round(performance.now()-started),
    limits:['Canvas captures do not validate the browser HUD, network requests, multiplayer, or production deployment.','The viewport crops and character use the actual world coordinates; overview is a 50% export.']
  };
  fs.writeFileSync(path.join(out,'render-verification.json'),JSON.stringify(verification,null,2)+'\n');
  process.stdout.write(JSON.stringify({output:relative(out),captures:captures.map(c=>c.file),objectCount:objects.length,motionEvidence,video,elapsedMs:verification.elapsedMs},null,2)+'\n');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
