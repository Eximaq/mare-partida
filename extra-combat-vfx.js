'use strict';
/* Presentation only: confirmed talent events and fields keep their existing
 * positions and lifetime. The shared remake renderer owns decoding and budgets.
 */
((root)=>{
 const finite=Number.isFinite,clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 const triggers=Object.freeze({
  meteor:{width:96,height:184},lightning:{width:140,height:190},ice:{width:126,height:126},
  emp:{width:160,height:160},guardianAngel:{width:142,height:116},
  immortal:{width:118,height:104},energyShield:{width:112,height:96},
 });
 const point=p=>!!p&&finite(p.x)&&finite(p.y);
 const manifest=root.MARE_EXTRA_COMBAT_VFX_MANIFEST;
 root.MareSkillRemake?.registerManifest(manifest);
 const meteorBinding=manifest?.bindings?.['talent:meteor'],meteorClip=manifest?.clips?.[typeof meteorBinding==='string'?meteorBinding:meteorBinding?.clip];
 const meteorReference=meteorClip?.referenceCanvas||meteorClip?.canvas;
 // The reused falling meteor has an internal travel anchor. Restore its
 // authored lower edge at contact without changing the manifest crop or pivot.
 const meteorFoot=meteorReference&&meteorClip.anchor?(meteorClip.canvas[1]-meteorClip.anchor[1])*Math.min(triggers.meteor.width/meteorReference[0],triggers.meteor.height/meteorReference[1]):0;

 function drawTrigger(ctx,event,{elapsedMs,durationMs}={}){
  const size=Object.hasOwn(triggers,event?.kind)?triggers[event.kind]:null;
  if(!ctx||!size||!point(event)||!finite(elapsedMs)||!finite(durationMs)||durationMs<=0||elapsedMs<0||elapsedMs>=durationMs)return false;
  const y=event.kind==='meteor'?event.y-meteorFoot-Math.max(0,1-elapsedMs/(durationMs*.65))*64:event.y;
  if(root.MareSkillRemake?.draw(ctx,'talent:'+event.kind,{x:event.x,y,...size,elapsedMs,durationMs,mode:'once'}))return true;
  // Pending or failed WebP decoding keeps the existing cheap ring; no legacy
  // sprite is requested alongside the shared atlas.
  const progress=elapsedMs/durationMs;ctx.save();
  ctx.strokeStyle=event.color||'#e5c47f';ctx.lineWidth=4;ctx.beginPath();
  ctx.ellipse(event.x,event.y-4,progress*61+6,progress*26+5,0,0,Math.PI*2);ctx.stroke();ctx.restore();return true;
 }

 function drawFields(ctx,ultimate,{elapsedMs=0,quality='desktop'}={}){
  if(!ctx||!Array.isArray(ultimate?.fields)||!finite(elapsedMs)||elapsedMs<0)return 0;
  let drawn=0;ctx.save();
  try{for(const field of ultimate.fields){
   const durationMs=field?.kind==='gravity'?2000:field?.kind==='burnLine'?4000:0;
   if(!durationMs||!finite(field.remaining))continue;
   const remainingMs=field.remaining*1000-elapsedMs;
   if(remainingMs<=0||field.kind==='gravity'&&!point(field)||field.kind==='burnLine'&&(!point(field.from)||!point(field.to)))continue;
   const age=clamp(durationMs-remainingMs,0,durationMs),opacity=clamp(remainingMs/250,0,1);
   if(field.kind==='gravity'){
    // Preserve the previous visual footprint; field.radius remains owned by
    // the authoritative gravity simulation and is never rewritten here.
    const rx=Math.max(15,remainingMs/2000*80),ry=Math.max(8,remainingMs/2000*40);
    if(!root.MareSkillRemake?.draw(ctx,'talent:gravity',{x:field.x,y:field.y,width:rx*2,height:ry*2,fit:'stretch',elapsedMs:age,durationMs,mode:'loop',opacity})){
     ctx.strokeStyle='#a895d099';ctx.fillStyle='#16102655';ctx.beginPath();ctx.ellipse(field.x,field.y,rx,ry,0,0,Math.PI*2);ctx.fill();ctx.stroke();
    }
   }else{
    const dx=field.to.x-field.from.x,dy=field.to.y-field.from.y,length=Math.hypot(dx,dy),limit=quality==='economico'?5:quality==='mobile'?8:12;
    const count=length<1?1:Math.min(limit,Math.max(2,Math.ceil(length/48)+1));let ready=true;
    for(let i=0;i<count;i++){
     const t=count===1?0:i/(count-1);
     if(!root.MareSkillRemake?.draw(ctx,'talent:burnLine',{x:field.from.x+dx*t,y:field.from.y+dy*t,width:56,height:52,elapsedMs:age,durationMs,mode:'loop',opacity}))ready=false;
    }
    if(!ready){ctx.strokeStyle='#d35c3866';ctx.lineWidth=55;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(field.from.x,field.from.y);ctx.lineTo(field.to.x,field.to.y);ctx.stroke();ctx.strokeStyle='#efac4c66';ctx.lineWidth=13;ctx.stroke();}
   }
   drawn++;
  }}finally{ctx.restore();}return drawn;
 }
 // Peers use the buffered server clock; replays supply their recorded relative
 // clock. Sampling is stateless so pause, seek and repeated snapshots cannot
 // restart an effect, consume an event or move a confirmed contact point.
 function drawPresentation(ctx,visual,clockMs,{layer='front',quality='desktop'}={}){
  if(!ctx||visual?.version!==1||!finite(clockMs))return 0;
  let drawn=0;const seen=new Set();
  if(layer==='front'&&Array.isArray(visual.events)){
   for(const event of visual.events.slice(-16)){
    if(!Number.isSafeInteger(event?.seq)||event.seq<0||seen.has(event.seq)||!point(event)||
     !Object.hasOwn(triggers,event.kind)||!finite(event.at)||!finite(event.durationMs)||event.durationMs<=0||
     clockMs<event.at||clockMs>=event.at+event.durationMs)continue;
    seen.add(event.seq);
    if(drawTrigger(ctx,event,{elapsedMs:clockMs-event.at,durationMs:event.durationMs}))drawn++;
   }
  }else if(layer==='back'&&Array.isArray(visual.fields)){
   const fields=[];
   for(const field of visual.fields.slice(-16)){
    if(typeof field?.id!=='string'||!field.id||seen.has(field.id)||
     !finite(field.startedAt)||!finite(field.until)||field.until<=field.startedAt||
     clockMs<field.startedAt||clockMs>=field.until)continue;
    if(field.kind==='gravity'?!point(field):field.kind!=='burnLine'||!point(field.from)||!point(field.to))continue;
    seen.add(field.id);fields.push({...field,remaining:(field.until-clockMs)/1000});
   }
   drawn=drawFields(ctx,{fields},{quality});
  }
  return drawn;
 }
 const api=Object.freeze({drawTrigger,drawFields,drawPresentation});root.MareExtraCombatVfx=api;
 if(typeof module!=='undefined')module.exports=api;
})(globalThis);
