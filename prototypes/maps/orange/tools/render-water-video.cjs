'use strict';
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),{once}=require('node:events');
const {createCanvas,Image}=require('@napi-rs/canvas');
const root=path.resolve(__dirname,'..');process.chdir(root);
global.document={createElement:()=>createCanvas(1,1)};global.Image=Image;
require('../map-data.js');require('../assets/luffy/metadata.js');require('../terrain.js');require('../wind.js');require('../shore-motion.js');require('../ambient.js');require('../world.js');
(async()=>{
 await OrangeWorld.init();
 OrangeWorld.setWaterMotion(true);
 const out=path.resolve(root,'../../../../deliverables');fs.mkdirSync(out,{recursive:true});
 const target=path.join(out,'Orange_Town_Mapa_Vivo.mp4'),w=1280,h=800,fps=24,seconds=12;
 const center=(kind)=>{const p=OrangeMap.objects.find(o=>o.kind===kind);return p?{x:p.x+p.w/2,y:p.base-60}:OrangeMap.overviewPoint;};
 const cameraAt=(point,width)=>{const height=width*h/w;return{x:Math.max(0,Math.min(OrangeMap.width-width,point.x-width/2)),y:Math.max(0,Math.min(OrangeMap.height-height,point.y-height/2)),width,height,zoom:w/width};};
 const cameras=[cameraAt(center('fountain'),1600),cameraAt(center('piratePavilion'),1600),cameraAt({x:2050,y:1830},1750)];
 const player={...OrangeMap.overviewPoint,dir:'south',walking:false,t:4000};
 const ff=spawn('ffmpeg',['-y','-loglevel','error','-f','rawvideo','-pixel_format','rgba','-video_size',`${w}x${h}`,'-framerate',String(fps),'-i','pipe:0','-an','-c:v','libx264','-preset','fast','-threads','2','-filter_threads','1','-crf','19','-pix_fmt','yuv420p','-movflags','+faststart',target],{stdio:['pipe','ignore','inherit']});
 ff.on('error',e=>{throw e;});
 for(let i=0;i<fps*seconds;i++){
  if(i%2===0&&global.gc)global.gc();
  if(i%24===0)console.log('render',i,'rssMB',Math.round(process.memoryUsage().rss/1048576));
  const c=createCanvas(w,h),ctx=c.getContext('2d');
  const shot=Math.min(2,Math.floor(i/(fps*4))),camera=cameras[shot];
  OrangeWorld.draw(ctx,camera,4000+i*1000/fps,shot===0?player:null,{});
  if(i%(fps*4)===0)fs.writeFileSync(path.join(out,'orange-animation-review-'+shot+'.png'),c.toBuffer('image/png'));
  const pixels=ctx.getImageData(0,0,w,h).data;
  if(!ff.stdin.write(Buffer.from(pixels.buffer,pixels.byteOffset,pixels.byteLength)))await once(ff.stdin,'drain');
  c.width=1;c.height=1;
 }
 ff.stdin.end();const [code]=await once(ff,'close');if(code!==0)throw new Error('ffmpeg exit '+code);
 const verification={file:path.basename(target),width:w,height:h,fps,seconds,frames:fps*seconds,cameras,player,bytes:fs.statSync(target).size,scope:'Exportação do renderizador Canvas; não é captura de navegador.'};
 fs.writeFileSync(path.join(root,'verification/video.json'),JSON.stringify(verification,null,2)+'\n');console.log(JSON.stringify(verification,null,2));
})().catch(error=>{console.error(error);process.exitCode=1;});
