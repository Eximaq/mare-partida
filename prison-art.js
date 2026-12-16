'use strict';
// Read the original atlas geometry only when an Impel Down floor is viewed.
const packs=new Map(),images=new Map();
function entry(floor){
 const key=MarePrison.rosterKey(floor),folder=Number(key)>=10?'impel-down':'instancias';
 if(!packs.has(folder)){
  const base='docs/prisioneiros-hd/'+folder+'/';
  packs.set(folder,null);
  fetch(base+'animacoes.json').then(r=>r.json()).then(data=>{
   packs.set(folder,new Map(data.monstros.map(m=>[m.etapa,{...m,base}])));
  }).catch(()=>packs.set(folder,false));
 }
 const pack=packs.get(folder);
 return pack&&pack.get(key);
}
export function height(floor){return entry(floor)?.altura||105;}
export function draw(ctx,floor,actor,seconds,preview=false){
 const mob=entry(floor);
 if(!mob)return mob===null?'loading':'unavailable';
 const direction=({west:'w',east:'e',north:'n',south:'s'})[actor.emberFacing]||'s';
 const data=mob.direcoes[direction],url=mob.base+data.arquivo;
 let image=images.get(url);
 if(!image){
  image=new Image();image.src=url;images.set(url,image);
  if(images.size>9)images.delete(images.keys().next().value);
 }
 if(!image.complete)return 'loading';
 if(!image.naturalWidth)return 'unavailable';
 const action=actor.hit>0?'hurt':actor.attackAnim>0?'attack':actor.moving>0?'walk':'idle';
 const clip=data.clips[action];
 if(actor.prisonPose!==action){actor.prisonPose=action;actor.prisonPoseAt=seconds;}
 let t=Math.max(0,seconds-actor.prisonPoseAt)*1000%clip.reduce((sum,p)=>sum+p[1],0);
 let index=0;
 for(const [i,ms] of clip){index=i;if(t<ms)break;t-=ms;}
 const [sx,sy,w,h,px,py]=data.frames[index];
 const scale=preview?Math.min(ctx.canvas.width*.88/w,ctx.canvas.height*.8/h):data.escala;
 ctx.save();
 ctx.translate(actor.x,actor.y);
 ctx.scale(data.espelhado?-scale:scale,scale);
 ctx.imageSmoothingEnabled=true;
 ctx.drawImage(image,sx,sy,w,h,-px,-py,w,h);
 ctx.restore();
 return 'ready';
}
