'use strict';
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),{once}=require('node:events');
const {createCanvas,Image}=require('@napi-rs/canvas');const root=path.resolve(__dirname,'..');process.chdir(root);
global.document={createElement:()=>createCanvas(1,1),hidden:false};global.Image=Image;
const map=require('../map-data.js');require('../../dawn/assets/luffy/metadata.js');require('../terrain.js');const world=require('../world.js');
const out=path.resolve(process.argv[2]||path.join(root,'verification'));
(async()=>{
 await world.init();fs.mkdirSync(out,{recursive:true});const file=path.join(out,'Ilha_Animais_Raros_Mundo_Vivo.mp4');
 const width=1280,height=960,fps=24,seconds=12,canvas=createCanvas(width,height),ctx=canvas.getContext('2d');
 const encoder=spawn('ffmpeg',['-y','-loglevel','error','-f','rawvideo','-pixel_format','rgba','-video_size',`${width}x${height}`,'-framerate',String(fps),'-i','pipe:0','-an','-c:v','libx264','-preset','fast','-threads','2','-filter_threads','1','-crf','19','-pix_fmt','yuv420p','-movflags','+faststart',file],{stdio:['pipe','ignore','inherit']});
 encoder.on('error',error=>{throw error;});
 for(let i=0;i<fps*seconds;i++){
   const t=i/fps,u=Math.max(0,Math.min(1,(t-2)/6)),ease=u*u*(3-2*u),zoom=width/map.width+(.82-width/map.width)*ease;
   const cx=1536+30*ease,cy=1152+545*ease,w=width/zoom,h=height/zoom;
   const camera={x:Math.max(0,Math.min(map.width-w,cx-w/2)),y:Math.max(0,Math.min(map.height-h,cy-h/2)),width:w,height:h,zoom};
   world.draw(ctx,camera,4200+i*1000/fps,{x:1510,y:1340,dir:'south',walking:false},{snapshot:true});
   const pixels=ctx.getImageData(0,0,width,height).data;
   if(!encoder.stdin.write(Buffer.from(pixels.buffer,pixels.byteOffset,pixels.byteLength)))await once(encoder.stdin,'drain');
   if(i%48===0){console.log('Quadros:',i,'/',fps*seconds);if(global.gc)global.gc();}
 }
 encoder.stdin.end();const [code]=await once(encoder,'close');if(code!==0)throw new Error('ffmpeg terminou com código '+code);
 const report={file:path.basename(file),width,height,fps,seconds,frames:fps*seconds,bytes:fs.statSync(file).size,source:'Actual RareWorld Canvas renderer, no browser or multiplayer session'};
 fs.mkdirSync(path.join(root,'verification'),{recursive:true});fs.writeFileSync(path.join(root,'verification/video-results.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
})().catch(error=>{console.error(error);process.exitCode=1;});
