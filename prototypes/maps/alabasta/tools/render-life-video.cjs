'use strict';
const fs=require('node:fs'),path=require('node:path');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {createCanvas,Image}=require('@napi-rs/canvas');
const root=path.resolve(__dirname,'..'),out=path.resolve(root,'../alabasta-output');
process.chdir(root);fs.mkdirSync(out,{recursive:true});
global.document={createElement:()=>createCanvas(1,1),hidden:false};global.Image=Image;
const M=require('../map-data.js');require('../../dawn/assets/luffy/metadata.js');require('../terrain.js');require('../ambient.js');
const W=require('../world.js'),C=require('../camera-profile.js');
async function main(){
 await W.init();
 const width=1280,height=720,fps=24,seconds=8,total=fps*seconds,c=createCanvas(width,height),ctx=c.getContext('2d');
 const file=path.join(out,'Deserto_Alabasta_Ambiente_Vivo.mp4');
 const encoder=spawn('ffmpeg',['-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgba','-s',`${width}x${height}`,'-r',String(fps),'-i','pipe:0','-an','-c:v','libx264','-preset','fast','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart',file],{stdio:['pipe','ignore','pipe']});
 let error='';encoder.stderr.on('data',b=>error+=b.toString());const finished=once(encoder,'close');
 const started=performance.now();
 for(let i=0;i<total;i++){
  const shot=i<total/2?'Caravana':'Oásis',focus=i<total/2?M.spawn:{x:1050,y:1125};
  const player={...focus,dir:'south',walking:false},camera=C.update({},player,M,{width,height},{zoom:1,snap:true});
  W.draw(ctx,camera,i*1000/fps,player);
  ctx.save();ctx.fillStyle='rgba(37,43,37,.83)';ctx.fillRect(22,20,220,48);ctx.fillStyle='#f2deb4';ctx.font='19px Georgia';ctx.fillText('Deserto de Alabasta',35,42);ctx.font='11px sans-serif';ctx.fillStyle='#ded1b5';ctx.fillText(shot+' · ambiente vivo',35,58);ctx.restore();
  if(i===fps*2||i===fps*6)fs.writeFileSync(path.join(out,i===fps*2?'video-caravana-review.png':'video-oasis-review.png'),c.toBuffer('image/png'));
  const data=ctx.getImageData(0,0,width,height).data;
  if(!encoder.stdin.write(Buffer.from(data.buffer,data.byteOffset,data.byteLength)))await once(encoder.stdin,'drain');
 }
 encoder.stdin.end();const [code]=await finished;if(code!==0)throw Error('ffmpeg: '+error);
 const report={file:path.basename(file),renderer:'@napi-rs/canvas using actual AlabastaWorld and AlabastaAmbient',width,height,fps,seconds,frames:total,bytes:fs.statSync(file).size,renderMs:Math.round(performance.now()-started),shots:['Caravana','Oásis'],audio:false};
 fs.writeFileSync(path.join(out,'video-verification.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
