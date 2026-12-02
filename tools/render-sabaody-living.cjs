'use strict';
/* Real Canvas export, not a browser playtest.
 * node tools/render-sabaody-living.cjs [--out <dir>] [--focus park] [--instance sabaody-01]
 * Add --video only after visual review. No package installation is performed. */
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createRequire}=require('node:module');
const {fileURLToPath,pathToFileURL}=require('node:url');
const {spawn,spawnSync}=require('node:child_process');
const {once}=require('node:events');
const repo=path.resolve(__dirname,'..'),args=process.argv.slice(2);
function option(name,fallback){const index=args.indexOf(name);if(index<0)return fallback;if(!args[index+1]||args[index+1].startsWith('--'))throw new Error('Missing value for '+name);return args[index+1];}
const output=path.resolve(option('--out',path.join(repo,'docs/review/sabaody-living')));
const instance=option('--instance','sabaody-01'),focusId=option('--focus','park');
if(!['sabaody-01','sabaody-02','sabaody-03','sabaody-04'].includes(instance))throw new Error('Unknown Sabaody inspection instance: '+instance);
if(!['arrival','bar','park','workshop','grove41','south_plaza','pier'].includes(focusId))throw new Error('Unknown observation point: '+focusId);
let canvasRuntime;
try{canvasRuntime=require('@napi-rs/canvas');}
catch{
  if(!process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES)throw new Error('@napi-rs/canvas is required for this optional exporter.');
  canvasRuntime=createRequire(path.join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES,'runtime.cjs'))('@napi-rs/canvas');
}
const {createCanvas,Image,Path2D}=canvasRuntime;
function localPath(value){
  const raw=String(value);
  if(raw.startsWith('file:'))return fileURLToPath(new URL(raw));
  if(/^https?:/.test(raw))throw new Error('This exporter only reads local project files: '+raw);
  return path.resolve(repo,raw.split(/[?#]/)[0]);
}
class LocalImage extends Image{
  set src(value){super.src=typeof value==='string'&&!value.startsWith('data:')?localPath(value):value;}
  get src(){return super.src;}
}
const document={hidden:false,currentScript:null,createElement(tag){if(tag!=='canvas')throw new Error('Unexpected element: '+tag);return createCanvas(1,1);}};
const context=vm.createContext({console,URL,document,Image:LocalImage,Path2D,performance,setTimeout,clearTimeout,Uint8Array,Uint8ClampedArray,Float32Array,Float64Array,Int32Array,Map,Set,Math,
  matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}}),
  location:{href:pathToFileURL(path.join(repo,'prototypes/maps/sabaody/index.html')).href},
  async fetch(value){const file=localPath(value),bytes=await fs.promises.readFile(file);return {ok:true,status:200,url:pathToFileURL(file).href,json:async()=>JSON.parse(bytes.toString('utf8')),text:async()=>bytes.toString('utf8'),arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)};}
});
context.window=context;
function load(file){document.currentScript={src:pathToFileURL(path.join(repo,file)).href};vm.runInContext(fs.readFileSync(path.join(repo,file),'utf8'),context,{filename:file});}
for(const file of ['world-map-exports-data.js','marineford-map-data.js','world-map-exports.js','late-archipelago-map-data.js','late-archipelago-world.js','world-system.js','world-ambient-motion.js','sabaody-living-data.js','sabaody-living-terrain.js','sabaody-living.js','prototypes/maps/dawn/assets/luffy/metadata.js','prototypes/maps/sabaody/preview-state.js'])load(file);
const renderer=context.MareSabaodyLiving,meta=context.DawnLuffyMetadata;
function loadAvatar(){return Promise.all(['idle','walk'].flatMap(kind=>['north','south','east'].map(dir=>new Promise((resolve,reject)=>{
  const image=new LocalImage();image.onload=()=>resolve([kind+'-'+dir,image]);image.onerror=reject;
  image.src=path.join(repo,'prototypes/maps/dawn/assets/luffy/luffy-'+kind+'-'+dir+'.png');
})))).then(entries=>Object.fromEntries(entries));}
function drawAvatar(ctx,hero,seconds,images){
  const kind=hero.walking?'walk':'idle',dir=hero.dir==='west'?'east':hero.dir,clip=meta.clips[kind+'_brawler_bare'];
  const frameIndex=Math.floor(seconds*clip.fps)%8,frame=clip.frames[dir][frameIndex],scale=105/clip.directions[dir].bodyHeight;
  const offset=hero.walking?(meta.worldPresentation?.walkOffsets?.walk_brawler_bare?.[hero.dir]?.[frameIndex]||0):0;
  ctx.save();ctx.translate(hero.x+offset*scale,hero.y);ctx.fillStyle='#12363e45';ctx.beginPath();ctx.ellipse(0,1,15,5,0,0,Math.PI*2);ctx.fill();
  if(hero.dir==='west')ctx.scale(-1,1);
  ctx.drawImage(images[kind+'-'+dir],...frame.rect,-frame.anchor[0]*scale,-frame.anchor[1]*scale,512*scale,512*scale);ctx.restore();
}
function draw(width,height,camera,hero,seconds,images,target,paused=false){
  const canvas=target||createCanvas(width,height);
  if(target){canvas.width=width;canvas.height=height;}
  const ctx=canvas.getContext('2d');ctx.fillStyle='#16333b';ctx.fillRect(0,0,width,height);
  ctx.save();ctx.scale(camera.zoom,camera.zoom);ctx.translate(-camera.x,-camera.y);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  renderer.ground(ctx,camera,camera.width,camera.height,seconds,paused);
  const queue=renderer.props().filter(object=>object.x+object.w+70>camera.x&&object.x-70<camera.x+camera.width&&object.y+object.h+100>camera.y&&object.y-70<camera.y+camera.height).map(object=>({base:object.base??object.pivotY??object.y+object.h,object}));
  if(hero)queue.push({base:hero.y,hero:true});queue.sort((a,b)=>a.base-b.base);
  for(const item of queue)if(item.hero)drawAvatar(ctx,hero,seconds,images);else renderer.prop(ctx,item.object,seconds,paused);
  renderer.foreground(ctx,camera,camera.width,camera.height,seconds,paused);ctx.restore();return canvas;
}
function cameraAt(map,hero,width,height,zoom=1){const camera=new context.MareWorld.Camera();camera.width=width/zoom;camera.height=height/zoom;camera.zoom=zoom;camera.update(hero,map,0,true);return camera;}
function inspectionCamera(map,hero,width,height,kind){
  // Review framing only: preserve the real avatar position and gameplay camera.
  if(focusId==='park')return cameraAt(map,{x:2242,y:590},width,height,kind==='video'?.7:.75);
  return cameraAt(map,hero,width,height,kind==='video'?.85:1);
}
function cameraRecord(camera){return {x:camera.x,y:camera.y,width:camera.width,height:camera.height,zoom:camera.zoom,masked:camera.masked||false};}
async function video(camera,hero,images){
  const width=1280,height=720,fps=20,frames=160,file=path.join(output,'motion.mp4');
  const child=spawn('ffmpeg',['-y','-loglevel','error','-f','rawvideo','-pixel_format','rgba','-video_size',`${width}x${height}`,'-framerate',String(fps),'-i','pipe:0','-an','-c:v','libx264','-preset','fast','-threads','2','-filter_threads','1','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart',file],{stdio:['pipe','ignore','pipe']});
  let errorText='';child.stderr.on('data',chunk=>{errorText+=chunk;});
  const finished=new Promise((resolve,reject)=>{child.on('error',reject);child.on('close',code=>code===0?resolve():reject(new Error('ffmpeg failed: '+errorText)));});
  // Mark rejections handled while frames are produced; await the same result below.
  finished.catch(()=>{});
  let changedPixels=0,changedEnvironmentPixels=0,first=null;const canvas=createCanvas(width,height),memory=[];
  const avatarBox=hero?{x:(hero.x-camera.x-80)*camera.zoom,y:(hero.y-camera.y-150)*camera.zoom,w:160*camera.zoom,h:175*camera.zoom}:null;
  try{
    for(let frame=0;frame<frames;frame++){
      if(frame%4===0&&global.gc)global.gc();
      if(frame%40===0){const sample={frame,rssMB:Math.round(process.memoryUsage().rss/1048576)};memory.push(sample);console.log(JSON.stringify({video:sample,totalFrames:frames}));}
      draw(width,height,camera,hero,4+frame/fps,images,canvas);const rgba=canvas.getContext('2d').getImageData(0,0,width,height).data;
      if(frame===0)first=new Uint8Array(rgba);
      if(frame===60)for(let i=0;i<rgba.length;i+=4)if(Math.abs(rgba[i]-first[i])+Math.abs(rgba[i+1]-first[i+1])+Math.abs(rgba[i+2]-first[i+2])>14){
        changedPixels++;const x=(i/4)%width,y=Math.floor(i/4/width);
        if(!avatarBox||x<avatarBox.x||x>avatarBox.x+avatarBox.w||y<avatarBox.y||y>avatarBox.y+avatarBox.h)changedEnvironmentPixels++;
      }
      if(!child.stdin.write(Buffer.from(rgba.buffer,rgba.byteOffset,rgba.byteLength)))await once(child.stdin,'drain');
      // Native Skia resources otherwise accumulate on a repeatedly painted surface.
      canvas.width=1;canvas.height=1;
    }
    child.stdin.end();await finished;
  }catch(error){child.stdin.destroy();child.kill();throw error;}
  if(changedEnvironmentPixels<100)throw new Error('The video does not show enough environment motion outside the avatar.');
  const probe=spawnSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=codec_name,width,height,r_frame_rate,nb_frames,duration','-of','json',file],{encoding:'utf8'});
  if(probe.status!==0)throw new Error('ffprobe could not verify the video: '+(probe.stderr||probe.error));
  const stream=JSON.parse(probe.stdout).streams?.[0];
  if(!stream||stream.width!==width||stream.height!==height||Number(stream.nb_frames)!==frames||Math.abs(Number(stream.duration)-8)>.01)throw new Error('The encoded video differs from the expected dimensions or duration.');
  const decode=spawnSync('ffmpeg',['-v','error','-i',file,'-f','null','-'],{encoding:'utf8'});
  if(decode.status!==0)throw new Error('The encoded video did not pass a full decode: '+decode.stderr);
  return {file,width,height,fps,frames,durationSeconds:frames/fps,changedPixelsAt3Seconds:changedPixels,changedEnvironmentPixelsAt3Seconds:changedEnvironmentPixels,bytes:fs.statSync(file).size,memory,stream,fullDecode:true};
}
(async()=>{
  if(!renderer)throw new Error('sabaody-living.js did not install MareSabaodyLiving.');
  const started=performance.now(),preview=context.MareSabaodyPreviewState(context.MareWorld,context.MareLateArchipelago,instance);
  if(preview.ids.some(id=>!renderer.has(id))||renderer.has('sabaody')||renderer.has('sabaody-05'))throw new Error('The renderer does not honor the four-instance contract.');
  const [,images]=await Promise.all([renderer.prepare(),loadAvatar()]);
  if(renderer.state()!=='ready')throw new Error('Sabaody renderer is not ready: '+JSON.stringify(renderer.snapshot?.()));
  const instances=[];
  for(const id of preview.ids){
    preview.select(id);const {map,spec,navigation}=preview;
    const routes=map.navigationGoals.map(point=>({id:point.id,steps:navigation.path(map.spawn,point).length}));
    if(routes.some(route=>route.steps===0))throw new Error('An observation point is not reachable in '+id+'.');
    instances.push({id,type:spec.type,monster:spec.monster,levels:[spec.min,spec.max],slots:spec.slots.length,spawn:{...map.spawn},routes});
  }
  preview.select(instance);if(!preview.visit(focusId))throw new Error('The requested observation point is not accessible.');
  const {map}=preview,hero={...preview.hero},overviewZoom=1536/map.width;
  const views=[
    {name:'overview',width:1536,height:Math.round(map.height*overviewZoom),camera:{x:0,y:0,width:map.width,height:map.height,zoom:overviewZoom},hero:null,format:'jpeg'},
    {name:'detail',width:1366,height:768,camera:inspectionCamera(map,hero,1366,768,'detail'),hero,format:'png'},
    {name:'mobile',width:390,height:844,camera:cameraAt(map,hero,390,844),hero,format:'png'}
  ];
  fs.mkdirSync(output,{recursive:true});const files=[];
  for(const view of views){
    const canvas=draw(view.width,view.height,view.camera,view.hero,3.7,images),file=path.join(output,view.name+(view.format==='jpeg'?'.jpg':'.png'));
    fs.writeFileSync(file,canvas.toBuffer('image/'+view.format,view.format==='jpeg'?94:undefined));
    files.push({file,width:view.width,height:view.height,camera:cameraRecord(view.camera),bytes:fs.statSync(file).size});canvas.width=1;canvas.height=1;
  }
  const report={renderer:'@napi-rs/canvas with actual MareSabaodyLiving',browserPlaytest:false,browserLimitation:'Chromium executable unavailable; the known installation attempt returned CDN HTTP 403. These are Canvas renders, not browser or CSS-layout screenshots.',instance,focus:focusId,world:{width:map.width,height:map.height},objects:renderer.props().length,snapshot:renderer.snapshot(),instances,files,renderMs:Math.round(performance.now()-started)};
  if(args.includes('--video'))report.video=await video(inspectionCamera(map,hero,1280,720,'video'),hero,images);
  fs.writeFileSync(path.join(output,'verification.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
})().catch(error=>{console.error(error);process.exitCode=1;});
