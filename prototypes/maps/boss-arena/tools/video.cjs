'use strict';
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),{once}=require('node:events');
const {root,preview,createCanvas,world,map}=require('./bootstrap.cjs')();
(async()=>{
  await world.init();world.setWaterMotion(true);
  const out=path.resolve(root,'../deliverables');fs.mkdirSync(out,{recursive:true});
  const file=path.join(out,'Masmorra_dos_Chefes_Mundo_Vivo.mp4'),width=1280,height=800,fps=24,seconds=12;
  const cameras=[{x:636,y:600,width:1800,height:1125,zoom:width/1800},{x:736,y:0,width:1600,height:1000,zoom:width/1600},{x:0,y:1180,width:1800,height:1125,zoom:width/1800}];
  const ff=spawn('ffmpeg',['-y','-loglevel','error','-f','rawvideo','-pixel_format','rgba','-video_size',`${width}x${height}`,'-framerate',String(fps),'-i','pipe:0','-an','-c:v','libx264','-preset','fast','-threads','2','-filter_threads','1','-crf','19','-pix_fmt','yuv420p','-movflags','+faststart',file],{stdio:['pipe','ignore','inherit']});
  ff.on('error',error=>{throw error;});
  for(let i=0;i<fps*seconds;i++){
    if(i%4===0&&global.gc)global.gc();
    const shot=Math.floor(i/(fps*4)),canvas=createCanvas(width,height),ctx=canvas.getContext('2d');
    world.draw(ctx,cameras[shot],4000+i*1000/fps,shot===0?{...map.overviewPoint}:null);
    if(i%(fps*4)===0){fs.writeFileSync(path.join(out,`boss-animation-review-${shot}.png`),canvas.toBuffer('image/png'));console.log('scene',shot+1);}
    const pixels=ctx.getImageData(0,0,width,height).data;
    if(!ff.stdin.write(Buffer.from(pixels.buffer,pixels.byteOffset,pixels.byteLength)))await once(ff.stdin,'drain');
    canvas.width=1;canvas.height=1;
  }
  ff.stdin.end();const [code]=await once(ff,'close');if(code!==0)throw Error('ffmpeg exit '+code);
  const report={file:path.basename(file),width,height,fps,seconds,frames:fps*seconds,cameras,bytes:fs.statSync(file).size,scope:'Exportação do renderer integrado; sem sessão de combate ou captura de navegador.'};
  fs.writeFileSync(path.join(preview,'verification/video.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
})().catch(error=>{console.error(error);process.exitCode=1;});
