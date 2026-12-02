'use strict';
/* Captures the real integrated renderer through Canvas; this is not a browser
 * or multiplayer test. No external artwork or network access is needed. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {fileURLToPath,pathToFileURL}=require('node:url');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const repo=path.resolve(__dirname,'../..');
let runtime;
for(const candidate of ['@napi-rs/canvas',process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES&&path.join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES,'@napi-rs/canvas')].filter(Boolean)){
 try{runtime=require(candidate);break;}catch{}
}
if(!runtime)throw new Error('Instale @napi-rs/canvas para exportar a cena.');
const {createCanvas,Image}=runtime;
function local(value){const s=String(value);if(s.startsWith('file:'))return fileURLToPath(s);if(/^https?:/i.test(s))throw new Error('Recurso externo inesperado: '+s);return path.resolve(repo,s.split(/[?#]/)[0]);}
class LocalImage extends Image{
 set src(value){super.src=typeof value==='string'&&!value.startsWith('data:')?local(value):value;}
 get src(){return super.src;}
}
const scripts=['world-map-exports-data.js','alubarna-map-data.js','alubarna-world.js','alubarna-city-map-data.js','world-map-exports.js','world-system.js','world-ambient-motion.js','alubarna-living-data.js','alubarna-living-terrain.js','alubarna-living-world.js','prototypes/maps/dawn/camera-profile.js','prototypes/maps/dawn/assets/luffy/metadata.js'];
async function loadScene(){
 const document={hidden:false,currentScript:null,createElement(tag){if(tag!=='canvas')throw new Error('Elemento não Canvas: '+tag);return createCanvas(1,1);}};
 const context=vm.createContext({console,URL,document,Image:LocalImage,performance,setTimeout,clearTimeout,Uint8Array,Uint8ClampedArray,Float32Array,Float64Array,Int32Array,Map,Set,Math,
  matchMedia:()=>({matches:false,addEventListener(){}}),
  async fetch(value){const bytes=await fs.promises.readFile(local(value));return{ok:true,status:200,json:async()=>JSON.parse(bytes.toString('utf8')),text:async()=>bytes.toString('utf8')};}
 });context.window=context;
 for(const file of scripts){document.currentScript={src:pathToFileURL(path.join(repo,file)).href};vm.runInContext(fs.readFileSync(path.join(repo,file),'utf8'),context,{filename:file});}
 const renderer=context.MareAlubarnaLiving,map=context.MareMapExports.build('alubarna-01');
 await renderer.prepare();
 const images=Object.fromEntries(await Promise.all(['idle','walk'].flatMap(kind=>['north','south','east'].map(dir=>new Promise((resolve,reject)=>{
  const im=new LocalImage();im.onload=()=>resolve([kind+'-'+dir,im]);im.onerror=reject;im.src='prototypes/maps/dawn/assets/luffy/luffy-'+kind+'-'+dir+'.png';
 })))));
 return{context,renderer,map,images,source:context.MareAlubarnaCityLayout.source};
}
function avatar(scene,c,hero,t){
 const meta=scene.context.DawnLuffyMetadata,kind=hero.walking?'walk':'idle',dir=hero.dir==='west'?'east':hero.dir||'south',clip=meta.clips[kind+'_brawler_bare'];
 const n=Math.floor(t*clip.fps)%8,f=clip.frames[dir][n],scale=meta.runtimeWorldHeight/clip.directions[dir].bodyHeight;
 c.save();c.translate(hero.x,hero.y);c.fillStyle='#53472b44';c.beginPath();c.ellipse(0,1,15,5,0,0,Math.PI*2);c.fill();if(hero.dir==='west')c.scale(-1,1);
 c.imageSmoothingEnabled=false;c.drawImage(scene.images[kind+'-'+dir],...f.rect,-f.anchor[0]*scale,-f.anchor[1]*scale,512*scale,512*scale);c.restore();
}
function renderFrame(scene,width,height,camera,seconds,hero=null,reduced=false,target=null){
 const canvas=target||createCanvas(width,height),c=canvas.getContext('2d'),R=scene.renderer;
 c.setTransform(1,0,0,1,0,0);c.fillStyle='#d4af78';c.fillRect(0,0,width,height);c.save();c.scale(camera.zoom,camera.zoom);c.translate(-camera.x,-camera.y);
 R.ground(c,camera,camera.width,camera.height,seconds,reduced);
 const q=R.props().map(p=>({depth:p.base,p}));if(hero)q.push({depth:hero.y,hero});q.sort((a,b)=>a.depth-b.depth);
 for(const e of q)if(e.hero)avatar(scene,c,e.hero,seconds);else R.prop(c,e.p,seconds,reduced);
 R.foreground(c,camera,camera.width,camera.height,seconds,reduced);c.restore();return canvas;
}
function cameraFor(scene,width,height,focus,zoom=1){return scene.context.DawnCameraProfile.update(null,focus,scene.map,{width,height},{zoom,snap:true});}
async function video(scene,file){
 const width=1280,height=960,fps=24,seconds=12,canvas=createCanvas(width,height);
 const ffmpeg=spawn('ffmpeg',['-y','-loglevel','error','-f','rawvideo','-pixel_format','rgba','-video_size',width+'x'+height,'-framerate',String(fps),'-i','pipe:0','-an','-c:v','libx264','-preset','fast','-threads','2','-filter_threads','1','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart',file],{stdio:['pipe','ignore','pipe']});
 let errors='';ffmpeg.stderr.on('data',b=>errors+=b.toString());
 const done=new Promise((resolve,reject)=>{ffmpeg.once('error',reject);ffmpeg.once('close',code=>code===0?resolve():reject(new Error('ffmpeg: '+code+' '+errors)));});
 const overview={x:0,y:0,width:3072,height:2304,zoom:width/3072},plaza=cameraFor(scene,width,height,{x:1536,y:1020}),market=cameraFor(scene,width,height,{x:700,y:1050});
 for(let i=0;i<fps*seconds;i++){
  const t=i/fps,camera=t<4?overview:t<8?plaza:market;
  renderFrame(scene,width,height,camera,20+t,{x:1536,y:1536,dir:'south'},false,canvas);
  const pixels=canvas.getContext('2d').getImageData(0,0,width,height).data;
  if(!ffmpeg.stdin.write(Buffer.from(pixels.buffer,pixels.byteOffset,pixels.byteLength)))await once(ffmpeg.stdin,'drain');
  if(i%72===0){console.log('Quadros:',i,'/',fps*seconds);if(global.gc)global.gc();}
 }
 ffmpeg.stdin.end();await done;return{file:path.basename(file),width,height,fps,seconds,frames:fps*seconds,bytes:fs.statSync(file).size};
}
async function main(){
 const args=process.argv.slice(2),out=path.resolve(args.find(a=>!a.startsWith('--'))||path.join(repo,'artifacts/alubarna'));
 fs.mkdirSync(out,{recursive:true});const started=performance.now(),scene=await loadScene(),hero={...scene.map.spawn,dir:'south'};
 const views=[
  {file:'Alubarna_HD.png',width:3072,height:2304,camera:{x:0,y:0,width:3072,height:2304,zoom:1},hero},
  {file:'Alubarna_Visao_Geral.jpg',width:1536,height:1152,camera:{x:0,y:0,width:3072,height:2304,zoom:.5},hero},
  {file:'Alubarna_Praca.png',width:1366,height:768,focus:{x:1536,y:1000},hero:{x:1536,y:1135,dir:'north'}},
  {file:'Alubarna_Portal.png',width:1366,height:768,focus:{x:1536,y:1770},hero:{x:1536,y:1856,dir:'north'}},
  {file:'Alubarna_Mobile.png',width:393,height:852,focus:hero,hero}
 ];
 for(const v of views){v.camera||=cameraFor(scene,v.width,v.height,v.focus);const c=renderFrame(scene,v.width,v.height,v.camera,4.2,v.hero);fs.writeFileSync(path.join(out,v.file),c.toBuffer(v.file.endsWith('.jpg')?'image/jpeg':'image/png',94));}
 const report={renderer:'MareAlubarnaLiving / @napi-rs/canvas',browserPlaytest:false,world:{width:scene.map.width,height:scene.map.height},captures:views,snapshot:scene.renderer.snapshot(),renderMs:Math.round(performance.now()-started)};
 if(args.includes('--video'))report.video=await video(scene,path.join(out,'Alubarna_Mundo_Vivo.mp4'));
 fs.writeFileSync(path.join(out,'render-verification.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}
module.exports={loadScene,renderFrame,cameraFor,video,createCanvas,scripts};
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
