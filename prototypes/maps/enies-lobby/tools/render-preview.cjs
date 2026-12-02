'use strict';
/* Export the actual Enies Lobby renderer through Canvas. These are scene captures,
 * not browser screenshots: they do not validate DOM controls or multiplayer. */
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {fileURLToPath,pathToFileURL}=require('node:url');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const repo=path.resolve(__dirname,'../../../..');
let runtime;
for(const candidate of [process.env.CANVAS_MODULE,'@napi-rs/canvas',process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES&&path.join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES,'@napi-rs/canvas')].filter(Boolean)){
  try{runtime=require(candidate);break;}catch{}
}
if(!runtime)throw new Error('Defina CANVAS_MODULE para uma instalação de @napi-rs/canvas.');
const {createCanvas,Image}=runtime;
function localPath(value){
  const name=String(value);
  if(name.startsWith('file:'))return fileURLToPath(name);
  if(/^https?:/i.test(name))throw new Error('A exportação local não baixa recursos externos.');
  return path.resolve(repo,name.split(/[?#]/)[0]);
}
class LocalImage extends Image{
  set src(value){super.src=typeof value==='string'&&!value.startsWith('data:')?localPath(value):value;}
  get src(){return super.src;}
}
async function loadScene(){
  const document={hidden:false,currentScript:null,createElement(tag){if(tag!=='canvas')throw new Error('Elemento DOM não suportado: '+tag);return createCanvas(1,1);}};
  const context=vm.createContext({console,URL,document,Image:LocalImage,performance,setTimeout,clearTimeout,Uint8Array,Uint8ClampedArray,Float32Array,Float64Array,Int32Array,Map,Set,Math,
    matchMedia:()=>({matches:false,addEventListener(){}}),
    async fetch(value){const file=localPath(value),bytes=await fs.promises.readFile(file);return{ok:true,status:200,json:async()=>JSON.parse(bytes.toString('utf8')),text:async()=>bytes.toString('utf8'),arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)};}
  });
  context.window=context;
  for(const file of ['world-map-exports-data.js','world-map-exports.js','enies-lobby-map-data.js','enies-lobby-world.js','world-system.js','world-ambient-motion.js','enies-living-data.js','enies-living.js','prototypes/maps/enies-lobby/controller.js']){
    document.currentScript={src:pathToFileURL(path.join(repo,file)).href};
    vm.runInContext(fs.readFileSync(path.join(repo,file),'utf8'),context,{filename:file});
  }
  const renderer=context.MareEniesLiving;
  if(!renderer)throw new Error('MareEniesLiving indisponível.');
  const map=context.MareEniesLobby.worlds['enies-lobby-01'].map;
  await renderer.prepare();
  return{context,renderer,map,source:context.MareEniesLobby.data};
}
function drawNavigator(ctx,hero){
  if(!hero)return;
  ctx.save();ctx.translate(hero.x,hero.y);ctx.fillStyle='#123c4c50';ctx.beginPath();ctx.ellipse(0,2,13,5,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#fff2c9';ctx.strokeStyle='#215457';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,-20);ctx.lineTo(11,10);ctx.lineTo(0,5);ctx.lineTo(-11,10);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
}
function renderFrame(scene,width,height,camera,seconds,hero=null,reduced=false){
  const canvas=createCanvas(width,height),ctx=canvas.getContext('2d'),R=scene.renderer;
  ctx.fillStyle='#1e7180';ctx.fillRect(0,0,width,height);ctx.save();ctx.scale(camera.zoom,camera.zoom);ctx.translate(-camera.x,-camera.y);
  R.ground(ctx,camera,camera.width,camera.height,seconds,reduced);
  const queue=R.props().map(prop=>({depth:prop.base??prop.y+prop.h,prop}));if(hero)queue.push({depth:hero.y,hero});
  queue.sort((a,b)=>a.depth-b.depth);for(const entry of queue){if(entry.hero)drawNavigator(ctx,entry.hero);else R.prop(ctx,entry.prop,seconds,reduced);}
  R.foreground(ctx,camera,camera.width,camera.height,seconds,reduced);ctx.restore();return canvas;
}
function cameraFor(scene,width,height,point){
  const controller=scene.context.EniesPreviewController.create(scene.context.MareEniesLobby.worlds,scene.context.MareWorld.Navigation);
  Object.assign(controller.hero,point);controller.resize(width,height);return{...controller.camera};
}
async function renderVideo(scene,file){
  const width=1280,height=720,fps=20,duration=8;
  const overviewZoom=Math.min(width/scene.map.width,height/scene.map.height);
  const overview={x:(scene.map.width-width/overviewZoom)/2,y:0,width:width/overviewZoom,height:height/overviewZoom,zoom:overviewZoom};
  const sections=[
    {start:0,end:2,name:'Ilha e abismo',camera:overview},
    {start:2,end:4,name:'Ponte levadiça',camera:{x:680,y:1810,width:width/.75,height:height/.75,zoom:.75}},
    {start:4,end:6,name:'Torre da Justiça',camera:{x:680,y:1180,width:width/.75,height:height/.75,zoom:.75}},
    {start:6,end:8,name:'Portões da Justiça',camera:{x:680,y:300,width:width/.75,height:height/.75,zoom:.75}}
  ];
  const ffmpeg=spawn(process.env.FFMPEG_PATH||'ffmpeg',['-hide_banner','-loglevel','error','-y','-f','rawvideo','-pixel_format','rgba','-video_size',width+'x'+height,'-framerate',String(fps),'-i','pipe:0','-an','-c:v','libx264','-preset','fast','-crf','23','-pix_fmt','yuv420p','-movflags','+faststart',file],{stdio:['pipe','ignore','pipe']});
  let errorText='';ffmpeg.stderr.on('data',chunk=>{errorText+=chunk.toString();});
  const completion=new Promise((resolve,reject)=>{ffmpeg.once('error',reject);ffmpeg.once('close',code=>code===0?resolve():reject(new Error('ffmpeg terminou com '+code+': '+errorText)));});
  for(let frame=0;frame<fps*duration;frame++){
    const camera=sections[Math.min(sections.length-1,Math.floor(frame/fps/2))].camera;
    const canvas=renderFrame(scene,width,height,camera,20+frame/fps,null,false);
    const pixels=canvas.getContext('2d').getImageData(0,0,width,height).data;
    if(!ffmpeg.stdin.write(Buffer.from(pixels.buffer,pixels.byteOffset,pixels.byteLength)))await once(ffmpeg.stdin,'drain');
  }
  ffmpeg.stdin.end();await completion;return{file:path.basename(file),width,height,fps,duration,sections};
}
async function main(){
  const args=process.argv.slice(2),flag=args.indexOf('--out');
  const directory=flag>=0?args[flag+1]:args.find(arg=>!arg.startsWith('--'));
  const output=path.resolve(directory||path.join(repo,'artifacts/enies-lobby'));
  fs.mkdirSync(output,{recursive:true});const started=performance.now(),scene=await loadScene();
  const map=scene.map,nav=new scene.context.MareWorld.Navigation(map,16);
  const overview={x:0,y:0,width:map.width,height:map.height,zoom:.5};
  const captures=[
    {file:'Enies_Lobby_Visao_Geral.jpg',width:1536,height:2368,camera:overview,point:null},
    {file:'Enies_Lobby_Entrada.png',width:1366,height:768,camera:cameraFor(scene,1366,768,{x:1533,y:4590}),point:{x:1533,y:4590}},
    {file:'Enies_Lobby_Tribunal.png',width:1366,height:900,camera:{x:850,y:2290,width:1366,height:900,zoom:1},point:{x:1533,y:2888}},
    {file:'Enies_Lobby_Torre.png',width:1366,height:900,camera:{x:850,y:1180,width:1366,height:900,zoom:1},point:{x:1925,y:1702}},
    {file:'Enies_Lobby_Portoes.png',width:1366,height:900,camera:{x:850,y:330,width:1366,height:900,zoom:1},point:null},
    {file:'Enies_Lobby_Camera_Mobile.png',width:390,height:844,camera:cameraFor(scene,390,844,{x:1533,y:2301}),point:{x:1533,y:2301}}
  ];
  for(const capture of captures){
    const image=renderFrame(scene,capture.width,capture.height,capture.camera,4.2,capture.point,false);
    fs.writeFileSync(path.join(output,capture.file),image.toBuffer(capture.file.endsWith('.jpg')?'image/jpeg':'image/png',93));
  }
  const report={renderer:'MareEniesLiving through @napi-rs/canvas',browserPlaytest:false,scope:'Cenário real; não valida HUD DOM nem sessão multiplayer.',encounters:scene.context.MareEniesLobby.specs.map(s=>({id:s.id,monster:s.monster,level:s.level})),world:{width:map.width,height:map.height},spawnWalkable:nav.walkable(map.spawn.x,map.spawn.y),objects:scene.renderer.props().length,captures,snapshot:scene.renderer.snapshot(),renderMs:Math.round(performance.now()-started)};
  if(args.includes('--video'))report.video=await renderVideo(scene,path.join(output,'Enies_Lobby_Movimento.mp4'));
  fs.writeFileSync(path.join(output,'render-verification.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}
module.exports={loadScene,renderFrame,cameraFor,renderVideo};
if(require.main===module)main().catch(error=>{console.error(error);process.exitCode=1;});
