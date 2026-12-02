/* Render the real Syrup presentation and the project's Luffy without running
 * game.js. Usage: node tools/render-syrup-modular.cjs [--out] <output-directory> */
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {fileURLToPath,pathToFileURL}=require('node:url');
const repo=path.resolve(__dirname,'..');
let canvasRuntime;
try{canvasRuntime=require('@napi-rs/canvas');}
catch{canvasRuntime=require(path.join(repo,'prototypes/maps/dawn/node_modules/@napi-rs/canvas'));}
const {createCanvas,Image}=canvasRuntime;
const args=process.argv.slice(2),directory=args[0]==='--out'?args[1]:args[0];
const output=path.resolve(directory||path.join(repo,'artifacts/syrup-modular'));
const document={currentScript:null,createElement(tag){if(tag!=='canvas')throw new Error('Unexpected DOM element: '+tag);return createCanvas(1,1);}};
function localPath(value){
  const raw=String(value);
  if(raw.startsWith('file:'))return fileURLToPath(new URL(raw));
  if(/^https?:/.test(raw))throw new Error('External resource is not allowed in the local renderer: '+raw);
  return path.resolve(repo,raw.split(/[?#]/)[0]);
}
class LocalImage extends Image{
  set src(value){super.src=typeof value==='string'&&!value.startsWith('data:')?localPath(value):value;}
  get src(){return super.src;}
}
const context=vm.createContext({console,URL,document,Image:LocalImage,performance,setTimeout,clearTimeout,Uint8Array,Uint8ClampedArray,Float32Array,Float64Array,Int32Array,Map,Set,Math,
  matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}}),
  location:{href:pathToFileURL(path.join(repo,'prototypes/maps/syrup/index.html')).href},
  async fetch(value){const file=localPath(value);const bytes=await fs.promises.readFile(file);return {ok:true,status:200,url:pathToFileURL(file).href,json:async()=>JSON.parse(bytes.toString('utf8')),text:async()=>bytes.toString('utf8'),arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)};}
});
context.window=context;
function load(file){document.currentScript={src:pathToFileURL(path.join(repo,file)).href};vm.runInContext(fs.readFileSync(path.join(repo,file),'utf8'),context,{filename:file});}
for(const file of ['world-map-exports-data.js','syrup-map-data.js','world-map-exports.js','world-system.js','world-ambient-motion.js','syrup-modular-data.js','syrup-modular-terrain.js','syrup-modular.js','prototypes/maps/dawn/assets/luffy/metadata.js'])load(file);
const renderer=context.MareSyrupModular,meta=context.DawnLuffyMetadata;
function loadAvatar(){return Promise.all(['idle','walk'].flatMap(kind=>['north','south','east'].map(dir=>new Promise((resolve,reject)=>{
  const image=new LocalImage();image.onload=()=>resolve([kind+'-'+dir,image]);image.onerror=reject;image.src=path.join(repo,'prototypes/maps/dawn/assets/luffy/luffy-'+kind+'-'+dir+'.png');
})))).then(entries=>Object.fromEntries(entries));}
function drawAvatar(ctx,hero,seconds,images){
  const kind=hero.walking?'walk':'idle',dir=hero.dir==='west'?'east':hero.dir,clip=meta.clips[kind+'_brawler_bare'];
  const index=Math.floor(seconds*clip.fps)%8,frame=clip.frames[dir][index],scale=105/clip.directions[dir].bodyHeight;
  const offset=hero.walking?(meta.worldPresentation?.walkOffsets?.walk_brawler_bare?.[hero.dir]?.[index]||0):0;
  ctx.save();ctx.translate(hero.x+offset*scale,hero.y);ctx.fillStyle='#15383845';ctx.beginPath();ctx.ellipse(0,1,15,5,0,0,Math.PI*2);ctx.fill();
  if(hero.dir==='west')ctx.scale(-1,1);
  ctx.drawImage(images[kind+'-'+dir],...frame.rect,-frame.anchor[0]*scale,-frame.anchor[1]*scale,512*scale,512*scale);ctx.restore();
}
function draw(width,height,camera,hero,seconds,images,target){
  const canvas=target||createCanvas(width,height),ctx=canvas.getContext('2d');ctx.fillStyle='#348e9e';ctx.fillRect(0,0,width,height);
  ctx.save();ctx.scale(camera.zoom,camera.zoom);ctx.translate(-camera.x,-camera.y);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  renderer.ground(ctx,camera,camera.width,camera.height,seconds,false);
  const queue=renderer.props().map(object=>({base:object.base??object.pivotY??object.y+object.h,object}));
  queue.push({base:hero.y,hero:true});queue.sort((a,b)=>a.base-b.base);
  for(const item of queue)if(item.hero)drawAvatar(ctx,hero,seconds,images);else renderer.prop(ctx,item.object,seconds,false);
  renderer.foreground(ctx,camera,camera.width,camera.height,seconds,false);ctx.restore();return canvas;
}
async function video(images,map){
  const {spawn}=require('node:child_process'),{once}=require('node:events');
  const file=path.join(output,'Syrup_Mundo_Vivo.mp4'),fps=24,seconds=10,width=1366,height=768;
  const ff=spawn('ffmpeg',['-y','-hide_banner','-loglevel','error','-f','image2pipe','-vcodec','png','-framerate',String(fps),'-i','pipe:0','-an','-c:v','libx264','-preset','fast','-crf','22','-pix_fmt','yuv420p','-movflags','+faststart',file]);
  let errors='';ff.stderr.on('data',data=>{errors+=data;});const finished=once(ff,'close');
  const target=createCanvas(width,height),camera=new context.MareWorld.Camera();camera.width=width;camera.height=height;camera.zoom=1;
  for(let i=0;i<fps*seconds;i++){
    const t=i/fps,hero={...(t<3.5?map.spawn:{x:1560,y:994}),dir:'south',walking:false};
    if(t<7){camera.width=width;camera.height=height;camera.zoom=1;camera.update(hero,map,0,true);}
    else{camera.x=0;camera.y=0;camera.width=map.width;camera.height=map.height;camera.zoom=height/map.height;camera.x=-(width/camera.zoom-map.width)/2;camera.width=width/camera.zoom;}
    draw(width,height,camera,hero,4+t,images,target);
    if(!ff.stdin.write(target.toBuffer('image/png')))await once(ff.stdin,'drain');
    if(i%24===0&&global.gc)global.gc();
  }
  ff.stdin.end();const [code]=await finished;if(code!==0)throw new Error('Video export failed: '+errors);
  return{file:path.relative(repo,file),fps,seconds,width,height,frames:fps*seconds,renderer:'same MareSyrupModular Canvas renderer; not a browser recording'};
}
(async()=>{
  if(!renderer)throw new Error('MareSyrupModular was not installed by syrup-modular.js');
  const started=performance.now();const [,images]=await Promise.all([renderer.prepare(),loadAvatar()]);
  const map=context.MareMapExports.build('syrup'),hero={...map.spawn,dir:'south',walking:false};
  const navigation=new context.MareWorld.Navigation(map,16);if(!navigation.walkable(hero.x,hero.y))throw new Error('The actual Syrup spawn is blocked.');
  fs.mkdirSync(output,{recursive:true});
  const overviewWidth=1536,overviewHeight=Math.round(map.height*overviewWidth/map.width);
  const overviewCamera={x:0,y:0,width:map.width,height:map.height,zoom:overviewWidth/map.width};
  const overview=draw(overviewWidth,overviewHeight,overviewCamera,hero,3.7,images);
  const overviewFile=path.join(output,'Syrup_Visao_Geral.jpg');fs.writeFileSync(overviewFile,overview.toBuffer('image/jpeg',94));
  const camera=new context.MareWorld.Camera();camera.width=1366;camera.height=768;camera.zoom=1;camera.update(hero,map,0,true);
  const detailCamera={x:camera.x,y:camera.y,width:camera.width,height:camera.height,zoom:1};
  const detail=draw(1366,768,camera,hero,3.7,images);const detailFile=path.join(output,'Syrup_Detalhe.png');fs.writeFileSync(detailFile,detail.toBuffer('image/png'));
  const villageHero={x:1560,y:994,dir:'south',walking:false};
  camera.update(villageHero,map,0,true);
  const village=draw(1366,768,camera,villageHero,3.7,images);fs.writeFileSync(path.join(output,'Syrup_Vila_Camera.png'),village.toBuffer('image/png'));
  const mobileCamera=new context.MareWorld.Camera();mobileCamera.width=393;mobileCamera.height=852;mobileCamera.zoom=1;mobileCamera.update(hero,map,0,true);
  fs.writeFileSync(path.join(output,'Syrup_Canvas_Mobile.png'),draw(393,852,mobileCamera,hero,3.7,images).toBuffer('image/png'));
  const report={renderer:'@napi-rs/canvas with actual MareSyrupModular',browserPlaytest:false,world:{width:map.width,height:map.height},hero,avatarWorldHeight:105,spawnWalkable:true,objects:renderer.props().length,snapshot:renderer.snapshot(),overview:{file:overviewFile,width:overviewWidth,height:overviewHeight,camera:overviewCamera},detail:{file:detailFile,width:1366,height:768,camera:detailCamera},renderMs:Math.round(performance.now()-started)};
  if(args.includes('--video'))report.video=await video(images,map);
  fs.writeFileSync(path.join(output,'render-verification.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
})().catch(error=>{console.error(error);process.exitCode=1;});
