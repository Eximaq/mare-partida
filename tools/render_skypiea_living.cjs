'use strict';
// Captures of the production Canvas renderer. This utility does not simulate
// the game's DOM, authentication, save flow or multiplayer session.
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {fileURLToPath,pathToFileURL}=require('node:url');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const ROOT=path.resolve(__dirname,'..');
let canvasRuntime;
for(const candidate of [process.env.CANVAS_MODULE,'@napi-rs/canvas',process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES&&path.join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES,'@napi-rs/canvas')].filter(Boolean)){
  try{canvasRuntime=require(candidate);break;}catch{}
}
if(!canvasRuntime)throw new Error('Install @napi-rs/canvas or set CANVAS_MODULE.');
const {createCanvas,Image,Path2D,DOMMatrix}=canvasRuntime;
function localPath(value){
  const name=String(value);
  if(name.startsWith('file:'))return fileURLToPath(name);
  if(/^https?:/i.test(name))throw new Error('The local scene harness cannot fetch external images.');
  return path.resolve(ROOT,name.split(/[?#]/)[0]);
}
class LocalImage extends Image{
  set src(value){super.src=typeof value==='string'&&!value.startsWith('data:')?localPath(value):value;}
  get src(){return super.src;}
}
async function loadScene({prepare=true,failFetch=false}={}){
  const document={hidden:false,currentScript:null,baseURI:pathToFileURL(ROOT+'/').href,
    createElement(tag){if(tag!=='canvas')throw new Error('Unsupported DOM element: '+tag);return createCanvas(1,1);}};
  const requests=[];
  const context=vm.createContext({console,URL,document,Image:LocalImage,Path2D,DOMMatrix,performance,setTimeout,clearTimeout,
    Uint8Array,Uint8ClampedArray,Float32Array,Float64Array,Int32Array,Map,Set,Math,
    matchMedia:()=>({matches:false,addEventListener(){}}),
    async fetch(value){
      requests.push(String(value));
      if(failFetch)return {ok:false,status:503,json:async()=>{throw new Error('503 asset unavailable');}};
      const bytes=await fs.promises.readFile(localPath(value));
      return {ok:true,status:200,json:async()=>JSON.parse(bytes.toString('utf8')),text:async()=>bytes.toString('utf8'),arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)};
    }
  });
  context.window=context;
  const files=['skypiea-map-data.js','skypiea-world.js','world-system.js','world-ambient-motion.js','skypiea-living-data.js','skypiea-living.js'];
  let sourceBefore;
  for(const file of files){
    document.currentScript={src:pathToFileURL(path.join(ROOT,file)).href};
    vm.runInContext(fs.readFileSync(path.join(ROOT,file),'utf8'),context,{filename:file});
    if(file==='skypiea-map-data.js')sourceBefore=JSON.stringify(context.MareSkypieaData);
  }
  const renderer=context.MareSkypieaLiving;
  if(!renderer)throw new Error('MareSkypieaLiving is unavailable.');
  if(prepare)await renderer.prepare();
  return {context,renderer,map:context.MareSkypiea.map,source:context.MareSkypieaData,sourceBefore,requests};
}
function cameraFor(scene,width,height,point,zoom=1){
  const w=width/zoom,h=height/zoom;
  return {x:Math.max(0,Math.min(scene.map.width-w,point.x-w/2)),y:Math.max(0,Math.min(scene.map.height-h,point.y-h/2)),width:w,height:h,zoom};
}
function renderFrame(scene,width,height,camera,seconds,reduced=false){
  const canvas=createCanvas(width,height),ctx=canvas.getContext('2d'),R=scene.renderer;
  ctx.save();ctx.scale(camera.zoom??1,camera.zoom??1);ctx.translate(-camera.x,-camera.y);
  R.ground(ctx,camera,camera.width,camera.height,seconds,reduced);
  const queue=R.props().slice().sort((a,b)=>(a.base??a.y+a.h)-(b.base??b.y+b.h));
  for(const p of queue)R.prop(ctx,p,seconds,reduced);
  R.foreground(ctx,camera,camera.width,camera.height,seconds,reduced);ctx.restore();
  return canvas;
}
async function renderVideo(scene,file){
  const width=1280,height=720,fps=20,duration=8;
  const overviewZoom=Math.min(width/scene.map.width,height/scene.map.height);
  const sections=[
    {name:'Chegada',camera:cameraFor(scene,width,height,{x:950,y:2300},.8)},
    {name:'Upper Yard',camera:cameraFor(scene,width,height,{x:2304,y:1550},.8)},
    {name:'Shandora',camera:cameraFor(scene,width,height,{x:3000,y:1050},.8)},
    {name:'Ilha completa',camera:{x:(scene.map.width-width/overviewZoom)/2,y:0,width:width/overviewZoom,height:height/overviewZoom,zoom:overviewZoom}}
  ];
  const ffmpeg=spawn(process.env.FFMPEG_PATH||'ffmpeg',['-hide_banner','-loglevel','error','-y','-f','rawvideo','-pixel_format','rgba','-video_size',width+'x'+height,'-framerate',String(fps),'-i','pipe:0','-an','-c:v','libx264','-preset','fast','-crf','23','-pix_fmt','yuv420p','-movflags','+faststart',file],{stdio:['pipe','ignore','pipe']});
  let errorText='';ffmpeg.stderr.on('data',chunk=>{errorText+=chunk.toString();});
  const completion=new Promise((resolve,reject)=>{ffmpeg.once('error',reject);ffmpeg.once('close',code=>code===0?resolve():reject(new Error('ffmpeg exited '+code+': '+errorText)));});
  for(let frame=0;frame<fps*duration;frame++){
    const camera=sections[Math.min(sections.length-1,Math.floor(frame/fps/2))].camera;
    const canvas=renderFrame(scene,width,height,camera,20+frame/fps,false);
    const pixels=canvas.getContext('2d').getImageData(0,0,width,height).data;
    if(!ffmpeg.stdin.write(Buffer.from(pixels.buffer,pixels.byteOffset,pixels.byteLength)))await once(ffmpeg.stdin,'drain');
  }
  ffmpeg.stdin.end();await completion;
  return {file:path.basename(file),width,height,fps,duration,sections};
}
async function main(){
  const args=process.argv.slice(2),index=args.indexOf('--out');
  const output=path.resolve(index>=0?args[index+1]:path.join(ROOT,'.maintenance-local/skypiea-living'));
  fs.mkdirSync(output,{recursive:true});const started=performance.now(),scene=await loadScene();
  const captures=[
    {file:'Skypiea_Visao_Geral.jpg',width:1536,height:1024,camera:{x:0,y:0,width:4608,height:3072,zoom:1/3}},
    {file:'Skypiea_Chegada.png',width:1366,height:768,camera:cameraFor(scene,1366,768,{x:1068,y:2190})},
    {file:'Skypiea_Shandora.png',width:1366,height:900,camera:cameraFor(scene,1366,900,{x:2690,y:450})},
    {file:'Skypiea_Camera_Mobile.png',width:393,height:852,camera:cameraFor(scene,393,852,scene.map.spawn)}
  ];
  for(const capture of captures){
    const canvas=renderFrame(scene,capture.width,capture.height,capture.camera,8,false);
    fs.writeFileSync(path.join(output,capture.file),canvas.toBuffer(capture.file.endsWith('.jpg')?'image/jpeg':'image/png',93));
  }
  const nav=new scene.context.MareWorld.Navigation(scene.map,16);
  const report={renderer:'MareSkypieaLiving through @napi-rs/canvas',browserPlaytest:false,
    scope:'Production scene captures; no DOM HUD or multiplayer validation.',world:{width:scene.map.width,height:scene.map.height},
    spawnWalkable:nav.walkable(scene.map.spawn.x,scene.map.spawn.y),returnReachable:nav.path(scene.map.spawn,scene.map.returnPoint).length>0,
    objects:scene.renderer.props().length,captures,snapshot:scene.renderer.snapshot(),renderMs:Math.round(performance.now()-started)};
  if(args.includes('--video'))report.video=await renderVideo(scene,path.join(output,'Skypiea_Movimento.mp4'));
  fs.writeFileSync(path.join(output,'render-verification.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report,null,2));
}
module.exports={ROOT,loadScene,renderFrame,cameraFor,renderVideo,createCanvas};
if(require.main===module)main().catch(error=>{console.error(error);process.exitCode=1;});
