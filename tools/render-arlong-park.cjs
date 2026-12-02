'use strict';
/* Exports the real Arlong presentation through Canvas. This is not a browser
 * playtest. Usage: node tools/render-arlong-park.cjs --out <directory> [--video] */
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createRequire}=require('node:module');
const {fileURLToPath,pathToFileURL}=require('node:url');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const repo=path.resolve(__dirname,'..');
const args=process.argv.slice(2),outputIndex=args.indexOf('--out');
const output=path.resolve(outputIndex>=0?args[outputIndex+1]:path.join(repo,'../arlong-canvas-review'));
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
  location:{href:pathToFileURL(path.join(repo,'prototypes/maps/arlong/index.html')).href},
  async fetch(value){const file=localPath(value),bytes=await fs.promises.readFile(file);return {ok:true,status:200,url:pathToFileURL(file).href,json:async()=>JSON.parse(bytes.toString('utf8')),text:async()=>bytes.toString('utf8'),arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)};}
});
context.window=context;
function load(file){document.currentScript={src:pathToFileURL(path.join(repo,file)).href};vm.runInContext(fs.readFileSync(path.join(repo,file),'utf8'),context,{filename:file});}
for(const file of ['world-map-exports-data.js','arlong-map-data.js','world-map-exports.js','world-system.js','world-ambient-motion.js','arlong-park-data.js','arlong-park-terrain.js','arlong-park.js','prototypes/maps/dawn/assets/luffy/metadata.js'])load(file);
const renderer=context.MareArlongPark,meta=context.DawnLuffyMetadata;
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
function draw(width,height,camera,hero,seconds,images,target){
  const canvas=target||createCanvas(width,height);
  if(target){canvas.width=width;canvas.height=height;}
  const ctx=canvas.getContext('2d');ctx.fillStyle='#176e87';ctx.fillRect(0,0,width,height);
  ctx.save();ctx.scale(camera.zoom,camera.zoom);ctx.translate(-camera.x,-camera.y);
  renderer.ground(ctx,camera,camera.width,camera.height,seconds,false);
  const queue=renderer.props().map(object=>({base:object.base??object.pivotY??object.y+object.h,object}));
  if(hero)queue.push({base:hero.y,hero:true});queue.sort((a,b)=>a.base-b.base);
  for(const item of queue)if(item.hero)drawAvatar(ctx,hero,seconds,images);else renderer.prop(ctx,item.object,seconds,false);
  renderer.foreground(ctx,camera,camera.width,camera.height,seconds,false);ctx.restore();return canvas;
}
function cameraAt(map,hero,width,height,zoom=1){const camera=new context.MareWorld.Camera();camera.width=width/zoom;camera.height=height/zoom;camera.zoom=zoom;camera.update(hero,map,0,true);return camera;}
async function video(camera,hero,images){
  const width=1280,height=720,fps=20,frames=160,file=path.join(output,'Arlong_Movimento.mp4');
  const child=spawn('ffmpeg',['-y','-loglevel','error','-f','rawvideo','-pixel_format','rgba','-video_size',`${width}x${height}`,'-framerate',String(fps),'-i','pipe:0','-an','-c:v','libx264','-preset','fast','-threads','2','-filter_threads','1','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart',file],{stdio:['pipe','ignore','pipe']});
  let errorText='';child.stderr.on('data',chunk=>{errorText+=chunk;});
  const finished=new Promise((resolve,reject)=>{child.on('error',reject);child.on('close',code=>code===0?resolve():reject(new Error('ffmpeg failed: '+errorText)));});
  let changedPixels=0,changedEnvironmentPixels=0,first=null;const canvas=createCanvas(width,height);
  const avatarBox=hero?{x:(hero.x-camera.x-80)*camera.zoom,y:(hero.y-camera.y-150)*camera.zoom,w:160*camera.zoom,h:175*camera.zoom}:null;
  for(let frame=0;frame<frames;frame++){
    if(frame%4===0&&global.gc)global.gc();
    if(frame%40===0)console.log(JSON.stringify({videoFrame:frame,totalFrames:frames,rssMB:Math.round(process.memoryUsage().rss/1048576)}));
    draw(width,height,camera,hero,frame/fps,images,canvas);const rgba=canvas.getContext('2d').getImageData(0,0,width,height).data;
    if(frame===0)first=new Uint8Array(rgba);
    if(frame===60)for(let i=0;i<rgba.length;i+=4)if(Math.abs(rgba[i]-first[i])+Math.abs(rgba[i+1]-first[i+1])+Math.abs(rgba[i+2]-first[i+2])>14){
      changedPixels++;const x=(i/4)%width,y=Math.floor(i/4/width);
      if(!avatarBox||x<avatarBox.x||x>avatarBox.x+avatarBox.w||y<avatarBox.y||y>avatarBox.y+avatarBox.h)changedEnvironmentPixels++;
    }
    if(!child.stdin.write(Buffer.from(rgba.buffer,rgba.byteOffset,rgba.byteLength)))await once(child.stdin,'drain');
    // Release native Skia draw resources; GC alone does not release a live surface.
    canvas.width=1;canvas.height=1;
  }
  child.stdin.end();await finished;
  return {file,width,height,fps,frames,durationSeconds:frames/fps,changedPixelsAt3Seconds:changedPixels,changedEnvironmentPixelsAt3Seconds:changedEnvironmentPixels,bytes:fs.statSync(file).size};
}
(async()=>{
  if(!renderer)throw new Error('arlong-park.js did not install MareArlongPark.');
  const start=performance.now();const [,images]=await Promise.all([renderer.prepare(),loadAvatar()]);
  if(renderer.state()!=='ready')throw new Error('Arlong renderer is not ready: '+JSON.stringify(renderer.snapshot?.()));
  const map=context.MareMapExports.build('arlong'),navigation=new context.MareWorld.Navigation(map,16);
  const arrival={...map.spawn,dir:'south',walking:false},courtyard={x:1536,y:1030,dir:'south',walking:false};
  if(!navigation.walkable(arrival.x,arrival.y)||!navigation.walkable(courtyard.x,courtyard.y))throw new Error('A review viewpoint is not walkable.');
  fs.mkdirSync(output,{recursive:true});
  const views=[
    {name:'Arlong_Visao_Geral',width:1536,height:1152,camera:{x:0,y:0,width:3072,height:2304,zoom:.5},hero:arrival,format:'jpeg'},
    {name:'Arlong_Patio_Desktop',width:1366,height:768,camera:cameraAt(map,courtyard,1366,768),hero:courtyard,format:'png'},
    {name:'Arlong_Porto_Desktop',width:1366,height:768,camera:cameraAt(map,arrival,1366,768),hero:arrival,format:'png'},
    {name:'Arlong_Patio_Mobile',width:390,height:844,camera:cameraAt(map,courtyard,390,844),hero:courtyard,format:'png'}
  ];
  const files=[];
  for(const view of views){
    const canvas=draw(view.width,view.height,view.camera,view.hero,3.7,images),file=path.join(output,view.name+(view.format==='jpeg'?'.jpg':'.png'));
    fs.writeFileSync(file,canvas.toBuffer('image/'+view.format,view.format==='jpeg'?94:undefined));
    files.push({file,width:view.width,height:view.height,camera:{x:view.camera.x,y:view.camera.y,zoom:view.camera.zoom}});
    canvas.width=1;canvas.height=1;
  }
  const routes=context.MareMapExportData.arlong.districts.map(p=>({id:p.id,steps:navigation.path(arrival,p).length}));
  if(routes.some(route=>route.steps===0))throw new Error('A district is not reachable from arrival.');
  const report={renderer:'@napi-rs/canvas with actual MareArlongPark',browserPlaytest:false,world:{width:map.width,height:map.height},spawnWalkable:true,courtyardWalkable:true,objects:renderer.props().length,snapshot:renderer.snapshot(),routes,files,renderMs:Math.round(performance.now()-start)};
  if(args.includes('--video')){
    // Western court includes a palm, pennant, brazier and pool in one shot.
    const motionFocus={x:1070,y:1160};
    const camera=cameraAt(map,motionFocus,1280,720,.7);
    report.video=await video(camera,courtyard,images);
    if(report.video.changedEnvironmentPixelsAt3Seconds<100)throw new Error('The video does not show enough environment motion outside the avatar.');
  }
  fs.writeFileSync(path.join(output,'canvas-verification.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
})().catch(error=>{console.error(error);process.exitCode=1;});
