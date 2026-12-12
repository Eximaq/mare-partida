'use strict';
// Probe alpha on the actual active art before walking. The painted fallback
// uses different objects and remains covered by each map's original probes.
module.exports=async(page,qa,map,renderer)=>page.evaluate(({qa,map,renderer})=>{
   const q=window[qa],n=q.nav(),hero=q.world.hero;
   const probe=document.createElement('canvas');probe.width=32;probe.height=72;
   const ctx=probe.getContext('2d',{willReadFrequently:true});
   for(const r of (renderer?window[renderer].props():MareWorldDepth.regions(map))){
    if(r.h<86||r.water)continue;
    for(let x=Math.round(r.x+r.w/2);x<r.x+r.w;x+=16){
     for(let y=Math.round(r.base-12);y>r.y+42;y-=12){
      if(!n.walkable(x,y))continue;
      ctx.clearRect(0,0,32,72);
      if(renderer)ctx.drawImage(r.sprite,r.x-x+16,r.y-y+72,r.w,r.h);
      else{
       ctx.save();ctx.translate(16-x,72-y);
       const drawn=MareWorldDepth.draw(ctx,r,[]);
       ctx.restore();if(!drawn)continue;
      }
      const data=ctx.getImageData(0,0,32,72).data;
      let solid=0;for(let i=3;i<data.length;i+=4)if(data[i]>160)solid++;
      const behind={x,y};
      if(solid<250||!n.path(hero,behind).length)continue;
      for(let dy=20;dy<160;dy+=10){
       const front={x,y:r.base+dy};
       if(n.walkable(x,front.y)&&n.path(behind,front).length)return {id:r.id,behind,front};
      }
     }
    }
   }
   throw Error('No walkable modular occluder');
  },{qa,map,renderer});
