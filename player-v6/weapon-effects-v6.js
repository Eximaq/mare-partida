/* Cosmetic muzzle flash. Source artwork, poses, hit timing and gameplay stay separate.
 * Call sampleLayer/drawFlash immediately after drawing a weapon layer, using its
 * final frame transform and destination. Later body layers occlude north flashes.
 */
(function(root){
 'use strict';
 const TYPE='muzzle-flash-v6';
 const FAMILIES=new Set(['musket','dual_pistol','arm_cannon']);
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const point=(m,p)=>[m[0]*p[0]+m[2]*p[1]+m[4],m[1]*p[0]+m[3]*p[1]+m[5]];
 const smooth=v=>{const t=clamp(v,0,1);return t*t*(3-2*t);};
 function phasesFor(pose,side,config){
  const byHand=pose.shotPhasesByHand?.[side]||pose.controls?.shotPhasesByHand?.[side];
  const raw=byHand||pose.contactPhases||[config.contactPhase??.34];
  return (Array.isArray(raw)?raw:[raw]).filter(Number.isFinite).map(v=>clamp(v,0,1));
 }
 function sampleLayer({layer,pose,state={},transform,dest,rect,options={}}){
  const d=layer?.descriptor,c=d?.muzzleFlash;
  if(layer?.slot!=='weapon'||!c||c.enabled===false||!FAMILIES.has(d.weaponFamily))return null;
  if(pose?.kind!=='attack'||options.effects===false||options.muzzleFlash===false||state.showMuzzleFlash===false)return null;
  if(Number.isFinite(pose.transitionWeight)&&pose.transitionWeight<.999)return null;
  if(!Array.isArray(transform)||!Array.isArray(dest)||!c.originUv?.every(Number.isFinite)||!c.directionUv?.every(Number.isFinite))return null;
  const side=d.gripSide||(/hand([RL])$/.exec(d.bone||'')?.[1])||'R';
  const contacts=phasesFor(pose,side,c),phase=clamp(Number(pose.phase)||0,0,1);
  if(!contacts.length)return null;
  const contact=contacts.reduce((best,p)=>Math.abs(p-phase)<Math.abs(best-phase)?p:best,contacts[0]);
  const start=Math.max(0,contact-(c.leadPhase??.045)),peak=Math.max(start,contact-(c.peakLeadPhase??.015)),end=Math.min(1,contact+(c.tailPhase??.045));
  const active=phase>start&&phase<end;
  const intensity=active?(phase<=peak?smooth((phase-start)/Math.max(.0001,peak-start)):1-smooth((phase-peak)/Math.max(.0001,end-peak))):0;
  const box=rect||layer.rect;
  // aimPoint/aimAxis are already converted by the existing LOD adapter. Use
  // those exact sockets when available; normalized metadata is the fallback.
  const uv=c.useAimPointSocket!==false&&Array.isArray(d.aimPoint)&&box?.[2]>0?[d.aimPoint[0]/box[2],d.aimPoint[1]/box[3]]:c.originUv;
  const axisUv=c.useAimPointSocket!==false&&Array.isArray(d.aimAxis)&&box?.[2]>0?[d.aimAxis[0]/box[2],d.aimAxis[1]/box[3]]:c.directionUv;
  const map=p=>[dest[0]+dest[2]*(d.flipX?1-p[0]:p[0]),dest[1]+dest[3]*p[1]];
  const origin=point(transform,map(uv));
  const rayEnd=point(transform,map([uv[0]+axisUv[0],uv[1]+axisUv[1]]));
  const delta=[rayEnd[0]-origin[0],rayEnd[1]-origin[1]],norm=Math.hypot(...delta);
  if(!Number.isFinite(norm)||norm<1e-6)return null;
  const direction=delta.map(v=>v/norm),duration=Number(pose.durationMs)||0;
  return {
   type:TYPE,weaponId:String(layer.item),side,bone:d.bone,view:state.view||pose.sourceView,
   source:d.source,sourceOriginUv:uv.slice(),origin,direction,
   angle:Math.atan2(direction[1],direction[0]),length:c.length??62,halfWidth:c.halfWidth??18,
   active:active&&intensity>.00001,intensity,phase,
   startPhase:start,peakPhase:peak,projectilePhase:contact,endPhase:end,
   startMs:start*duration,projectileMs:contact*duration,endMs:end*duration,
   drawOrder:'immediately-after-weapon-layer',projectileSpawned:false,
  };
 }
 function path(ctx,points){ctx.beginPath();for(let i=0;i<points.length;i++)i?ctx.lineTo(...points[i]):ctx.moveTo(...points[i]);ctx.closePath();}
 function drawFlash(ctx,flash){
  if(!ctx||!flash?.active)return false;
  const t=flash.intensity,len=flash.length*(.48+.52*t),w=flash.halfWidth*(.54+.46*t);
  ctx.save();
  try{
   ctx.setTransform(1,0,0,1,0,0);ctx.translate(...flash.origin);ctx.rotate(flash.angle);
   ctx.globalAlpha=.92*t;ctx.globalCompositeOperation='source-over';
   // No circular halo: the fire silhouette must read at small sprite sizes on
   // both transparent/dark and light backgrounds, without an orange disc.
   const outer=[[-w*.22,-w*.16],[0,-w*.72],[len*.19,-w*.48],[len*.32,-w*.94],[len*.49,-w*.32],[len,-w*.02],[len*.56,w*.24],[len*.38,w*.87],[len*.2,w*.46],[0,w*.66],[-w*.22,w*.15]];
   path(ctx,outer);ctx.fillStyle='#f58c26';ctx.fill();ctx.lineWidth=1.25;ctx.lineJoin='round';ctx.strokeStyle='rgba(121,53,18,.65)';ctx.stroke();
   path(ctx,[[-w*.08,0],[len*.15,-w*.38],[len*.29,-w*.23],[len*.67,0],[len*.3,w*.29],[len*.12,w*.4]]);ctx.fillStyle='#ffe28a';ctx.fill();
   ctx.fillStyle='#fff8d7';ctx.beginPath();ctx.ellipse(len*.08,0,len*.22,w*.3,0,0,Math.PI*2);ctx.fill();
   return true;
  }finally{ctx.restore();}
 }
 const api={type:TYPE,families:[...FAMILIES],sampleLayer,drawFlash};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 root.KaizokuWeaponEffectsV6=api;
})(typeof globalThis!=='undefined'?globalThis:this);
