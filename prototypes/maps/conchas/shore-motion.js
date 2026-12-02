/* Continuous surf: approaching crests, shoreline foam and retreat. Time in ms. */
'use strict';
((root)=>{
 function profile(t,index=0,front=0,runup=12,enabled=true){
  if(!enabled)return{offset:0,alpha:0,phase:0,breaking:0};
  const phase=((t/5000+Math.sin(index*.019)*.06+front*.51)%1+1)%1;
  let offset;
  if(phase<=.6){const u=phase/.6;offset=82-(82+runup)*(1-(1-u)**3);}
  else{const u=(phase-.6)/.4;offset=-runup+27*(u*u*(3-2*u));}
  return{offset,alpha:Math.sin(phase*Math.PI)**.8*.63,phase,breaking:Math.max(0,1-Math.abs(phase-.61)/.17)};
 }
 function draw(ctx,shore,t,camera,enabled=true){
  if(!enabled||!shore?.length)return;
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
  for(let front=0;front<2;front++)for(let start=0;start<shore.length-2;start+=8){
   const slice=shore.slice(start,Math.min(start+8,shore.length)),center=slice[Math.floor(slice.length/2)];
   if(center.x<camera.x-140||center.x>camera.x+camera.width+140||center.y<camera.y-140||center.y>camera.y+camera.height+140)continue;
   const state=profile(t,start,front,center.runup);
   if(state.alpha<.01)continue;
   const pts=slice.map((p,k)=>{const s=profile(t,start+k,front,p.runup),ripple=Math.sin((start+k)*.8+t*.0016)*1.4;return[p.x+p.nx*(s.offset+ripple),p.y+p.ny*(s.offset+ripple)];});
   const end=profile(t,start+slice.length-1,front,center.runup);if(Math.abs(end.phase-state.phase)>.3)continue;
   ctx.globalAlpha=state.alpha;
   ctx.beginPath();ctx.moveTo(...pts[0]);for(const p of pts.slice(1))ctx.lineTo(...p);ctx.strokeStyle='#e8fff4';ctx.lineWidth=1.8+state.breaking*2.1;ctx.stroke();
   ctx.globalAlpha=state.alpha*.3;ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p[0]+center.nx*5,p[1]+center.ny*5):ctx.moveTo(p[0]+center.nx*5,p[1]+center.ny*5));ctx.lineWidth=1.2;ctx.stroke();
   if(state.breaking>.1){
    ctx.globalAlpha=state.breaking*.1;ctx.beginPath();ctx.moveTo(...pts[0]);for(const p of pts.slice(1))ctx.lineTo(...p);for(const p of slice.slice().reverse())ctx.lineTo(p.x,p.y);ctx.closePath();ctx.fillStyle='#e1f9e8';ctx.fill();
    // Small broken foam flecks, strongest where a wave reaches the bank.
    ctx.globalAlpha=state.breaking*.52;
    for(let j=1;j<pts.length;j+=3){const p=pts[j];ctx.beginPath();ctx.ellipse(p[0]+Math.sin(start+j)*5,p[1]+Math.cos(start+j)*3,2.6,1.1,-.2,0,Math.PI*2);ctx.fill();}
   }
  }ctx.restore();
 }
 root.ConchasShoreMotion={profile,draw};if(typeof module!=='undefined')module.exports=root.ConchasShoreMotion;
})(globalThis);
