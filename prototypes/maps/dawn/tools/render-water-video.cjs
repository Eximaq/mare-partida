'use strict';
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),{once}=require('node:events');
const {createCanvas,Image}=require('@napi-rs/canvas');
const root=path.resolve(__dirname,'..');process.chdir(root);
global.document={createElement:()=>createCanvas(1,1)};global.Image=Image;
require('../map-data.js');require('../assets/luffy/metadata.js');require('../terrain.js');require('../wind.js');require('../shore-motion.js');require('../../../../world-ambient-motion.js');require('../world.js');
(async()=>{
 await DawnWorld.init();
 DawnWorld.setWaterMotion(true);
 const out=path.resolve(root,'../dawn-output');fs.mkdirSync(out,{recursive:true});
 const target=path.join(out,'Vila_Dawn_Mar_Animado.mp4'),w=1280,h=800,fps=24,seconds=6;
 const zoom=w/1440,camera={x:1560,y:750,width:1440,height:900,zoom};
 const player={x:1940,y:1100,dir:'south',walking:false,t:4000};
 const ff=spawn('ffmpeg',['-y','-loglevel','error','-f','rawvideo','-pixel_format','rgba','-video_size',`${w}x${h}`,'-framerate',String(fps),'-i','pipe:0','-an','-c:v','libx264','-preset','fast','-threads','2','-filter_threads','1','-crf','19','-pix_fmt','yuv420p','-movflags','+faststart',target],{stdio:['pipe','ignore','inherit']});
 ff.on('error',e=>{throw e;});
 for(let i=0;i<fps*seconds;i++){
  if(i%2===0&&global.gc)global.gc();
  if(i%24===0)console.log('render',i,'rssMB',Math.round(process.memoryUsage().rss/1048576));
  const c=createCanvas(w,h),ctx=c.getContext('2d');
  DawnWorld.draw(ctx,camera,4000+i*1000/fps,player,{});
  if(i===0)fs.writeFileSync(path.join(out,'mar-frame-review.png'),c.toBuffer('image/png'));
  const pixels=ctx.getImageData(0,0,w,h).data;
  if(!ff.stdin.write(Buffer.from(pixels.buffer,pixels.byteOffset,pixels.byteLength)))await once(ff.stdin,'drain');
  c.width=1;c.height=1;
 }
 ff.stdin.end();const [code]=await once(ff,'close');if(code!==0)throw new Error('ffmpeg exit '+code);
 const verification={file:target,width:w,height:h,fps,seconds,frames:fps*seconds,camera,player,bytes:fs.statSync(target).size};
 fs.writeFileSync(path.join(out,'video-verification.json'),JSON.stringify(verification,null,2));console.log(JSON.stringify(verification,null,2));
})().catch(error=>{console.error(error);process.exitCode=1;});
