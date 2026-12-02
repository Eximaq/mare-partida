#!/usr/bin/env node
/* Clean exports of the actual Thriller Bark runtime, without an invented HUD.
 * node tools/render-thriller-living.cjs [--output folder] [--stills-only]
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawn, execFileSync} = require('node:child_process');
const {once} = require('node:events');
const {createCanvas, loadImage} = require('@napi-rs/canvas');
const repo = path.resolve(__dirname, '..'), args = process.argv.slice(2);
let output = 'docs/review/thriller-living', stillsOnly = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--output' && args[i+1]) output = args[++i];
  else if (args[i] === '--stills-only') stillsOnly = true;
  else throw new Error('Unknown or incomplete option: '+args[i]);
}
const out = path.resolve(repo, output);
const source = require('../late-archipelago-map-data.js')['thriller-bark'];
const data = require('../thriller-living-data.js');
const objectData = require('../thriller-living-objects.js');
const terrainFactory = require('../thriller-living-terrain.js');
const ambient = require('../world-ambient-motion.js');
const runtime = require('../thriller-living-world.js');
require('../prototypes/maps/dawn/assets/luffy/metadata.js');
const metadata = globalThis.DawnLuffyMetadata;
const sha = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const relative = file => path.relative(repo, file).split(path.sep).join('/');
const goal = id => source.goals.find(point => point.id === id);
const entry = {name:'entrada',x:1213,y:4092,width:1366,height:900,actor:{...source.spawn,dir:'south'}};
const cemetery = {name:'cemiterio',x:300,y:2510,width:1366,height:900,actor:{...goal('graveyard'),dir:'south'}};
const mansion = {name:'mansao',x:1206,y:1692,width:1366,height:1200,actor:{...goal('hogback'),dir:'south'}};
const mansionVideo = {...mansion,x:1130,y:1900,width:1366/.9,height:1000};
const mobile = {name:'mobile',x:1701,y:4148,width:390,height:844,actor:{...source.spawn,dir:'south'}};
const overview = {name:'visao-geral',x:0,y:0,width:3840,height:4992,actor:null};
const changedPixels = (a, b) => {
  let changed = 0;
  for (let i = 0; i < a.length; i += 4) if (a[i]!==b[i] || a[i+1]!==b[i+1] || a[i+2]!==b[i+2] || a[i+3]!==b[i+3]) changed++;
  return changed;
};

async function main() {
  fs.mkdirSync(out, {recursive:true}); const started = performance.now();
  const sheets = {...data.sheets,...objectData.sheets};
  const images = Object.fromEntries(await Promise.all(Object.entries(sheets).map(async ([key,file]) => [key,await loadImage(path.resolve(repo,file))])));
  const actorFile = path.resolve(repo,'prototypes/maps/dawn/assets/luffy/luffy-idle-south.png');
  const actorImage = await loadImage(actorFile);
  const make = () => runtime.create({data,objectData,images,ambient,terrainFactory,createCanvas});
  const renderer = make();
  if (renderer.state() !== 'ready') throw new Error('Thriller Bark requires every exclusive atlas before export.');
  function actor(ctx, point, seconds) {
    const clip = metadata.clips.idle_brawler_bare, direction = 'south';
    const frame = clip.frames[direction][Math.floor(seconds*clip.fps)%clip.framesPerDirection];
    const scale = metadata.runtimeWorldHeight/clip.directions[direction].bodyHeight;
    ctx.save(); ctx.translate(point.x,point.y); ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#12102066'; ctx.beginPath(); ctx.ellipse(0,1,15,5,0,0,Math.PI*2); ctx.fill();
    ctx.drawImage(actorImage,...frame.rect,-frame.anchor[0]*scale,-frame.anchor[1]*scale,512*scale,512*scale); ctx.restore();
  }
  function draw(canvas, view, seconds, {scene=true,actorVisible=true,active=renderer}={}) {
    const ctx = canvas.getContext('2d'); ctx.resetTransform(); ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.save(); ctx.scale(canvas.width/view.width,canvas.height/view.height); ctx.translate(-view.x,-view.y);
    if (!active.ground(ctx,view,view.width,view.height,seconds)) throw new Error('Thriller Bark ground is not ready.');
    if (scene) {
      const point = actorVisible ? view.actor : null; let drawn = false;
      for (const prop of active.props()) {
        if (point && !drawn && point.y < prop.base) {actor(ctx,point,seconds);drawn=true;}
        active.drawProp(ctx,prop,seconds);
      }
      if (point && !drawn) actor(ctx,point,seconds);
      active.foreground(ctx,view,view.width,view.height,seconds);
    }
    ctx.restore(); return canvas;
  }
  const captures = [];
  for (const [filename,view,width,height,mime] of [
    ['Thriller_Visao_Geral.jpg',overview,1920,2496,'image/jpeg'],
    ['Thriller_Entrada.png',entry,1366,900,'image/png'],
    ['Thriller_Cemiterio.png',cemetery,1366,900,'image/png'],
    ['Thriller_Mansao.png',mansion,1366,1200,'image/png'],
    ['Thriller_Mobile.png',mobile,390,844,'image/png']
  ]) {
    const canvas = draw(createCanvas(width,height),view,3.5), file = path.join(out,filename);
    fs.writeFileSync(file,canvas.toBuffer(mime,mime==='image/jpeg'?94:undefined));
    captures.push({file:relative(file),width,height,worldCamera:view,worldScale:width/view.width,ambientTime:renderer.time,bytes:fs.statSync(file).size,sha256:sha(file)});
  }

  // Compare the ground alone to separate moving moat water from stable paths.
  // Exclude a two-unit antialiased edge; actors never enter the pause comparison.
  const evidence = make(), evidenceCanvas = createCanvas(entry.width,entry.height);
  const pixels = () => Buffer.from(evidenceCanvas.getContext('2d').getImageData(0,0,entry.width,entry.height).data);
  draw(evidenceCanvas,entry,0,{active:evidence,scene:false}); const ground0 = pixels();
  draw(evidenceCanvas,entry,2,{active:evidence,scene:false}); const ground2 = pixels();
  const isWater = (x,y) => evidence.terrain?.isWater ? evidence.terrain.isWater(x,y) : terrainFactory.isWater(x,y);
  let waterPixels=0, waterChanged=0, dryInteriorPixels=0, dryInteriorChanged=0, boundaryPixels=0;
  for (let y=0;y<entry.height;y++) for (let x=0;x<entry.width;x++) {
    const wx=entry.x+x+.5, wy=entry.y+y+.5, i=(y*entry.width+x)*4;
    const changed=ground0[i]!==ground2[i] || ground0[i+1]!==ground2[i+1] || ground0[i+2]!==ground2[i+2] || ground0[i+3]!==ground2[i+3];
    if (isWater(wx,wy)) {waterPixels++;if(changed)waterChanged++;}
    else if ([[-2,0],[2,0],[0,-2],[0,2]].every(([dx,dy])=>!isWater(wx+dx,wy+dy))) {dryInteriorPixels++;if(changed)dryInteriorChanged++;}
    else boundaryPixels++;
  }
  draw(evidenceCanvas,entry,2,{active:evidence,actorVisible:false}); const active2=pixels();
  evidence.setPaused(true);
  draw(evidenceCanvas,entry,60,{active:evidence,actorVisible:false}); const paused60=pixels();
  const pauseChangedPixels=changedPixels(active2,paused60);
  const motionEvidence={timesCompared:[0,2],waterPixels,waterChanged,dryInteriorPixels,dryInteriorChanged,boundaryPixels,
    pause:{sourceTimes:[2,60],ambientTime:evidence.time,changedPixels:pauseChangedPixels,actorExcluded:true},
    passed:waterChanged>0&&dryInteriorChanged===0&&pauseChangedPixels===0};
  if (!motionEvidence.passed) throw new Error('Canvas motion isolation failed: '+JSON.stringify(motionEvidence));

  let video=null;
  if (!stillsOnly) {
    const fps=24, seconds=9, frames=fps*seconds, width=1366, height=900, file=path.join(out,'Thriller_Movimento.mp4');
    const active=make(), canvas=createCanvas(width,height), segments=[entry,cemetery,mansionVideo], durations=[];
    const ffmpeg=spawn('ffmpeg',['-y','-loglevel','error','-f','rawvideo','-pixel_format','rgba','-video_size',width+'x'+height,'-framerate',String(fps),'-i','pipe:0','-an','-c:v','libx264','-preset','fast','-threads','2','-filter_threads','1','-crf','19','-pix_fmt','yuv420p','-movflags','+faststart',file],{stdio:['pipe','ignore','pipe']});
    let encodingError='';ffmpeg.stderr.on('data',chunk=>{encodingError+=chunk;});ffmpeg.stdin.on('error',()=>{});
    const complete=once(ffmpeg,'close');
    for (let frame=0;frame<frames;frame++) {
      const view=segments[Math.min(2,Math.floor(frame/(fps*3)))], before=performance.now();
      draw(canvas,view,frame/fps,{active});durations.push(performance.now()-before);
      const rgba=canvas.getContext('2d').getImageData(0,0,width,height).data;
      if (!ffmpeg.stdin.write(Buffer.from(rgba.buffer,rgba.byteOffset,rgba.byteLength))) await once(ffmpeg.stdin,'drain');
      if (frame%72===0) process.stdout.write('Canvas video: '+view.name+', frame '+frame+'/'+frames+'\n');
    }
    ffmpeg.stdin.end();const [code]=await complete;
    if (code!==0) throw new Error('ffmpeg exited '+code+': '+encodingError);
    const measured=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height,r_frame_rate,nb_frames,duration','-of','json',file],{encoding:'utf8'})).streams[0];
    if (Number(measured.nb_frames)!==216 || Number(measured.duration)!==9 || measured.r_frame_rate!=='24/1') throw new Error('Encoded video does not match 9 seconds at 24fps: '+JSON.stringify(measured));
    durations.sort((a,b)=>a-b);
    const terrainCache=typeof active.terrain?.stats==='function'?active.terrain.stats():active.terrain?.stats;
    video={file:relative(file),width,height,fps,seconds,frames,ffprobe:measured,
      segments:segments.map((view,index)=>({from:index*3,to:(index+1)*3,camera:view})),terrainCache,
      canvasRenderMs:{median:Number(durations[Math.floor(durations.length*.5)].toFixed(2)),p95:Number(durations[Math.floor(durations.length*.95)].toFixed(2))},
      bytes:fs.statSync(file).size,sha256:sha(file)};
  }
  const files=['thriller-living-data.js','thriller-living-objects.js','thriller-living-terrain.js','thriller-living-world.js','world-ambient-motion.js','late-archipelago-map-data.js'];
  const report={formatVersion:1,kind:'Canvas exports of the actual runtime',renderer:'@napi-rs/canvas',runtime:'thriller-living-world.js',
    includesInventedHud:false,claimsBrowserPlaytest:false,generatedAt:new Date().toISOString(),
    objectCount:renderer.props().length,animatedObjects:renderer.props().filter(p=>p.animation||p.smoke).length,
    sourceMap:{width:source.width,height:source.height,spawn:source.spawn,returnPoint:source.returnPoint},
    code:files.map(file=>({file,sha256:sha(path.join(repo,file))})),
    assets:Object.entries(sheets).map(([key,file])=>({key,file,width:images[key].width,height:images[key].height,sha256:sha(path.resolve(repo,file))})),
    actor:{file:relative(actorFile),source:'existing Luffy character from Dawn; no existing scenery',worldHeight:metadata.runtimeWorldHeight,anchors:'unchanged source metadata',sha256:sha(actorFile)},
    captures,motionEvidence,video,elapsedMs:Math.round(performance.now()-started),
    limits:['Canvas captures do not validate browser CSS, actual touch gestures, networking, multiplayer or deployment.','The overview is a 50% world export; the mansion still is taller to include the complete facade. The video mansion camera is at 90% scale.']};
  fs.writeFileSync(path.join(out,'render-verification.json'),JSON.stringify(report,null,2)+'\n');
  process.stdout.write(JSON.stringify({output:relative(out),captures:captures.map(c=>c.file),objectCount:report.objectCount,motionEvidence,video,elapsedMs:report.elapsedMs},null,2)+'\n');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
