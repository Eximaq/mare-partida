/* Render the actual animation module to a review video; this is not gameplay. */
const fs=require('node:fs');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const A=require('../../coby-animation.js');
const root=path.resolve(__dirname,'../..');
const base=path.join(root,'assets/skins/visual-completo/coby');
const a=JSON.parse(fs.readFileSync(path.join(base,'atlas.json')));
const target=process.argv[2]||path.join(root,'coby-animations.mp4');
const names={sword:'Espadachim',brawler:'Lutador',gunner:'Atirador',rogue:'Gatuno',cyborg:'Ciborgue',strategist:'Estrategista',healer:'Curandeiro',all:'Poder com mão livre'};
const kinds={idle:'Repouso',walk:'Caminhada',attack:'Ataque',hurt:'Reação a dano',special:'Golpe especial',guard:'Proteção',burst:'Rajada',dance:'Dança das adagas',taunt:'Provocação',channel:'Canalização',bless:'Bênção',cast:'Conjuração sem arma'};
const dirs=['south','north','east','west'],labels=['SUL · FRENTE','NORTE · COSTAS','LESTE · DIREITA','OESTE · ESQUERDA'];
const W=1280,H=580,FPS=24,canvas=createCanvas(W,H),ctx=canvas.getContext('2d');
const ffmpeg=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','rawvideo','-pixel_format','rgba','-video_size',W+'x'+H,'-framerate',String(FPS),'-i','pipe:0','-an','-c:v','libx264','-preset','fast','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart',target],{stdio:['pipe','ignore','pipe']});
let failure='';ffmpeg.stderr.on('data',d=>failure+=d);ffmpeg.stdin.on('error',()=>{});
async function main(){
 const clips=Object.values(a.clips);let rendered=0;let imageCount=0;
 for(let ci=0;ci<clips.length;ci++){
  const clip=clips[ci],images=await Promise.all(dirs.map(d=>loadImage(path.join(base,a.sources[clip.directions[d].source].file))));imageCount+=images.length;
  const count=Math.ceil(16*FPS/clip.fps);
  for(let n=0;n<count;n++){
   const frame=Math.floor(n/FPS*clip.fps)%8;
   ctx.fillStyle='#101f2b';ctx.fillRect(0,0,W,H);ctx.fillStyle='#efc46d';ctx.font='bold 17px sans-serif';ctx.fillText('KAIZOKU IDLE  /  VISUAL COMPLETO',28,35);ctx.font='bold 29px sans-serif';ctx.fillStyle='#f2f5ef';ctx.fillText('Coby — Tripulação da Alvida',28,74);ctx.font='18px sans-serif';ctx.fillStyle='#a8bdc9';ctx.fillText(names[clip.classId]+' · '+kinds[clip.kind],28,108);
   for(let i=0;i<4;i++){
    const x=i*320;ctx.fillStyle='#1c3342';ctx.fillRect(x+10,128,300,374);ctx.fillStyle='#ecc16b';ctx.font='bold 13px sans-serif';ctx.fillText(labels[i],x+25,155);ctx.strokeStyle='#405868';ctx.beginPath();ctx.moveTo(x+25,467);ctx.lineTo(x+295,467);ctx.stroke();
    const pose=A.pose(a,{classId:clip.classId==='all'?'brawler':clip.classId,weaponEquipped:true,weaponId:2,clip:clip.id,direction:dirs[i],frame});
    if(!pose)throw Error('Unresolved '+clip.id+'/'+dirs[i]);
    A.draw(ctx,images[i],pose,x+160,467,245);
   }
   ctx.font='15px sans-serif';ctx.fillStyle='#b6c9d3';ctx.fillText('Quadro '+(frame+1)+'/8 · '+clip.fps+' FPS · quatro direções',28,535);ctx.textAlign='right';ctx.fillText('Ciclo '+(ci+1)+'/'+clips.length,W-28,535);ctx.textAlign='left';ctx.fillStyle='#7d99aa';ctx.font='12px sans-serif';ctx.fillText('Prévia dos sprites reais · efeitos e lógica de combate permanecem no jogo',28,560);
   if(!ffmpeg.stdin.write(canvas.data()))await once(ffmpeg.stdin,'drain');rendered++;
  }
  if((ci+1)%7===0)console.log('Rendered '+(ci+1)+'/'+clips.length+' clips');
  global.gc?.();
 }
 ffmpeg.stdin.end();const[code]=await once(ffmpeg,'close');if(code)throw Error(failure||'ffmpeg exit '+code);
 console.log(JSON.stringify({video:target,clips:clips.length,atlasImagesDecoded:imageCount,videoFrames:rendered,fps:FPS,bytes:fs.statSync(target).size}));
}
main().catch(e=>{console.error(e.message);ffmpeg.kill();process.exitCode=1});
