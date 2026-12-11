'use strict';
/* Transient presentation only: callers provide confirmed amounts and existing clocks. */
((root)=>{
 const numeric=new Set(['normal','critical','incoming','heal','energy']);
 const definitions={
  normal:{color:'#fff5e4',size:18,icon:'strike',duration:1.18},
  critical:{color:'#ffcf75',size:22,icon:'burst',duration:1.35},
  incoming:{color:'#ff9a91',size:18,icon:'received',duration:1.18},
  heal:{color:'#8de5ac',size:18,icon:'plus',duration:1.18},
  energy:{color:'#83ddec',size:18,icon:'bolt',duration:1.18},
  dodge:{color:'#c3e7f5',size:14,icon:'dodge',label:'ESQUIVA',duration:1.05},
  miss:{color:'#d5dce3',size:14,icon:'miss',label:'ERROU',duration:1.05},
  block:{color:'#f1d899',size:14,icon:'shield',label:'APAROU',duration:1.05},
  shield:{color:'#9bdcec',size:14,icon:'shield',label:'ESCUDO',duration:1.15},
  status:{color:'#e5ddc8',size:13,icon:'status',duration:1.15},
 };
 for(const definition of Object.values(definitions))Object.freeze(definition);
 Object.freeze(definitions);
 const numberFormat=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:0});
 const fractionFormat=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2});
 const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
 const finite=(value,fallback)=>Number.isFinite(value)?value:fallback;
 const clean=text=>String(text??'').replace(/[\u0000-\u001f\u007f]/g,' ').trim();
 const shorten=text=>text.length>28?text.slice(0,27)+'…':text;
 function style(type,critical=false){
  const base=definitions[type]||definitions.status;
  return type==='incoming'&&critical?{...base,size:22,icon:'burst',duration:1.35}:base;
 }
 function label(type,amount,text){
  if(numeric.has(type))return (type==='heal'||type==='energy'?'+':'−')+(amount<.01?'<0,01':amount<1?fractionFormat.format(amount):numberFormat.format(amount));
  return shorten(clean(text)||style(type).label||'');
 }
 function create(descriptor={}){
  const type=Object.hasOwn(definitions,descriptor.type)?descriptor.type:'status';
  const amount=descriptor.amount;
  if(numeric.has(type)&&(!Number.isFinite(amount)||amount<=0))return null;
  const text=label(type,amount,descriptor.text);
  if(!text)return null;
  const critical=type==='critical'||descriptor.critical===true,theme=style(type,critical);
  const x=finite(descriptor.x,0),y=finite(descriptor.y,0);
  const anchor=descriptor.anchor&&Number.isFinite(descriptor.anchor.x)&&Number.isFinite(descriptor.anchor.y)?descriptor.anchor:null;
  return {combatFeedback:true,type,amount:numeric.has(type)?amount:null,text,critical,
   x,y,anchor,anchorX:anchor?x-anchor.x:0,anchorY:anchor?y-anchor.y:0,
   targetId:String(descriptor.targetId??('point:'+Math.round(x/8)+':'+Math.round(y/8))),
   lane:clamp(Math.floor(finite(descriptor.lane,0)),0,2),
   life:theme.duration,max:theme.duration,color:theme.color,size:theme.size,
   continuous:descriptor.continuous===true,eventId:descriptor.eventId==null?null:String(descriptor.eventId),count:1};
 }
 function enqueue(effects,descriptor={},options={}){
  if(!Array.isArray(effects))return null;
  const effect=create(descriptor);if(!effect)return null;
  for(let i=effects.length-1;i>=0;i--)if(effects[i].combatFeedback&&effects[i].life<=0)effects.splice(i,1);
  const active=effects.filter(item=>item.combatFeedback),same=active.filter(item=>item.targetId===effect.targetId);
  if(effect.eventId){const duplicate=same.find(item=>item.eventId===effect.eventId);if(duplicate)return duplicate;}
  // Continuous recovery can update one short-lived label without restarting it.
  // A burst fills three fixed slots; only equal numeric kinds are summed at overflow.
  const merge=(effect.continuous?same.findLast(item=>item.continuous&&item.type===effect.type):null)
   ||(same.length>=3&&numeric.has(effect.type)?same.findLast(item=>item.type===effect.type&&item.critical===effect.critical):null);
  if(merge){merge.amount+=effect.amount;merge.text=label(merge.type,merge.amount);merge.count++;merge.metrics=null;return merge;}
  const used=new Set(same.map(item=>item.lane));
  effect.lane=[0,1,2].find(lane=>!used.has(lane))??0;
  if(same.length>=3){const oldest=same.reduce((a,b)=>a.life<b.life?a:b);effect.lane=oldest.lane;effects.splice(effects.indexOf(oldest),1);}
  const count=effects.reduce((n,item)=>n+(item.combatFeedback?1:0),0);
  if(count>=48){const oldest=effects.filter(item=>item.combatFeedback).reduce((a,b)=>a.life<b.life?a:b);effects.splice(effects.indexOf(oldest),1);}
  if(options.reducedMotion)effect.reducedMotion=true;
  effects.push(effect);return effect;
 }
 function layout(effect,options={}){
  if(!effect?.combatFeedback||!Number.isFinite(effect.life)||effect.life<=0)return null;
  const theme=style(effect.type,effect.critical),scale=clamp(finite(options.scale,1),.1,6);
  const progress=clamp(1-effect.life/effect.max,0,1),reduced=options.reducedMotion||effect.reducedMotion;
  const x=effect.anchor?effect.anchor.x+effect.anchorX:effect.x;
  const baseY=effect.anchor?effect.anchor.y+effect.anchorY:effect.y;
  const rise=reduced?0:8*progress;
  return {x,y:baseY-(effect.lane*38+rise)/scale,fontSize:theme.size/scale,
   alpha:progress<=.68?1:clamp((1-progress)/.32,0,1),iconSize:11/scale,
   strokeWidth:3/scale,gap:5/scale,maxWidth:clamp(finite(options.maxWidth,176),48,176)/scale,
   scale,color:theme.color,icon:theme.icon};
 }
 function icon(ctx,kind,x,y,size,color){
  ctx.save();ctx.translate(x,y);ctx.scale(size/12,size/12);
  ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=1.6;ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();
  if(kind==='plus'){ctx.moveTo(6,1);ctx.lineTo(6,11);ctx.moveTo(1,6);ctx.lineTo(11,6);}
  else if(kind==='bolt'){ctx.moveTo(7,0);ctx.lineTo(2,7);ctx.lineTo(6,7);ctx.lineTo(5,12);ctx.lineTo(11,4);ctx.lineTo(7,4);ctx.closePath();}
  else if(kind==='shield'){ctx.moveTo(6,1);ctx.lineTo(11,3);ctx.lineTo(10,8);ctx.lineTo(6,11);ctx.lineTo(2,8);ctx.lineTo(1,3);ctx.closePath();ctx.moveTo(4,6);ctx.lineTo(6,8);ctx.lineTo(9,4);}
  else if(kind==='burst'){ctx.moveTo(6,0);ctx.lineTo(7.8,4.2);ctx.lineTo(12,6);ctx.lineTo(7.8,7.8);ctx.lineTo(6,12);ctx.lineTo(4.2,7.8);ctx.lineTo(0,6);ctx.lineTo(4.2,4.2);ctx.closePath();}
  else if(kind==='received'){ctx.moveTo(2,1);ctx.lineTo(10,9);ctx.moveTo(10,4);ctx.lineTo(10,10);ctx.lineTo(4,10);}
  else if(kind==='dodge'){ctx.moveTo(1,3);ctx.lineTo(7,3);ctx.moveTo(0,6);ctx.lineTo(5,6);ctx.moveTo(2,9);ctx.lineTo(7,9);ctx.moveTo(8,1);ctx.lineTo(11,6);ctx.lineTo(8,11);}
  else if(kind==='miss'){ctx.moveTo(2,2);ctx.lineTo(10,10);ctx.moveTo(10,2);ctx.lineTo(2,10);}
  else if(kind==='strike'){ctx.moveTo(2,10);ctx.lineTo(9,2);ctx.lineTo(11,1);ctx.lineTo(10,4);ctx.lineTo(4,11);ctx.moveTo(1,8);ctx.lineTo(5,12);}
  else{ctx.moveTo(6,1);ctx.lineTo(11,6);ctx.lineTo(6,11);ctx.lineTo(1,6);ctx.closePath();}
  ctx.stroke();ctx.restore();
 }
 function draw(ctx,effect,options={}){
  const box=layout(effect,options);if(!box)return null;
  ctx.save();
  try{
   ctx.globalAlpha*=box.alpha;ctx.font='800 '+box.fontSize+'px "Kaizoku Inter", Inter, "Segoe UI", sans-serif';
   ctx.textBaseline='alphabetic';ctx.textAlign='left';ctx.lineJoin='round';
   const key=ctx.font+'|'+effect.text+'|'+box.maxWidth;
   // One metric record per effect; no process-wide or per-string cache.
   let metrics=effect.metrics;
   if(!metrics||metrics.key!==key){const text=ctx.measureText(effect.text);metrics=effect.metrics={key,width:Math.min(text.width,box.maxWidth-box.iconSize-box.gap-box.strokeWidth),ascent:text.actualBoundingBoxAscent||box.fontSize*.8,descent:text.actualBoundingBoxDescent||box.fontSize*.2};}
   const width=metrics.width+box.iconSize+box.gap,left=box.x-width/2;
   const top=box.y-Math.max(metrics.ascent,box.iconSize),height=Math.max(metrics.ascent,box.iconSize)+metrics.descent+box.strokeWidth;
   icon(ctx,box.icon,left,box.y-box.iconSize*.9,box.iconSize,box.color);
   const textX=left+box.iconSize+box.gap;
   ctx.strokeStyle='#10151c';ctx.lineWidth=box.strokeWidth;ctx.strokeText(effect.text,textX,box.y,metrics.width);
   ctx.fillStyle=box.color;ctx.fillText(effect.text,textX,box.y,metrics.width);
   return {...box,left:left-box.strokeWidth/2,top:top-box.strokeWidth/2,width:width+box.strokeWidth,height,right:left+width+box.strokeWidth/2,bottom:top+height};
  }finally{ctx.restore();}
 }
 const api=Object.freeze({create,enqueue,style,layout,draw});
 root.MareCombatFeedback=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
