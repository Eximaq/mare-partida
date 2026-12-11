'use strict';
/* Transient presentation only: callers provide confirmed amounts and existing clocks. */
((root)=>{
 const numeric=new Set(['normal','critical','incoming','heal','energy']);
 const definitions={
  normal:{color:'#fff5e4',size:18,icon:'strike',duration:1.18},
  critical:{color:'#ffcf75',size:22,icon:'burst',duration:1.35},
  incoming:{color:'#ff9a91',size:18,icon:'received',duration:1.18},
  heal:{color:'#8de5ac',size:18,icon:'plus',duration:1.18},
  energy:{color:'#83ddec',size:18,icon:'spark',duration:1.18},
  dodge:{color:'#c3e7f5',size:14,icon:'dodge',label:'ESQUIVA',duration:1.05},
  miss:{color:'#d5dce3',size:14,icon:'miss',label:'ERROU',duration:1.05},
  block:{color:'#f1d899',size:14,icon:'parry',label:'APAROU',duration:1.05},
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
  const age=progress*effect.max,recovery=effect.type==='heal'||effect.type==='energy';
  const entry=reduced?1:clamp(age/(effect.critical?.19:recovery?.20:.17),0,1);
  const start=effect.continuous?.96:effect.critical?.86:recovery?.94:.92;
  const overshoot=effect.continuous?.01:effect.critical?.045:recovery?.02:.025;
  const settle=clamp((entry-.45)/.55,0,1);
  // One short anticipation/impact/settle, derived only from the caller's clock.
  // The readable number never rotates or shakes; only its small ink mark turns.
  const pop=reduced?1:entry<.45?start+(1+overshoot-start)*(1-(1-entry/.45)**3)
   :1+overshoot*(1-settle*settle*(3-2*settle));
  const accent=reduced||effect.continuous?0:(1-clamp(age/(recovery?.36:.28),0,1))**2;
  const rise=reduced?0:(effect.type==='dodge'?5:effect.type==='heal'?9:8)*progress;
  return {x,y:baseY-(effect.lane*38+rise)/scale,fontSize:theme.size/scale,
   alpha:progress<=.68?1:clamp((1-progress)/.32,0,1),iconSize:(effect.critical?20:18)/scale,
   strokeWidth:3/scale,gap:4/scale,maxWidth:clamp(finite(options.maxWidth,176),48,176)/scale,
   scale,color:theme.color,icon:theme.icon,progress,reducedMotion:!!reduced,pop,accent,entry};
 }
 function ink(ctx,color,filled=false,weight=1.7,opacity=1){
  const alpha=ctx.globalAlpha;ctx.globalAlpha*=opacity;
  ctx.strokeStyle='#10151c';ctx.lineWidth=filled?1.5:weight+1.5;ctx.stroke();
  if(filled){ctx.fillStyle=color;ctx.fill();}
  else{ctx.strokeStyle=color;ctx.lineWidth=weight;ctx.stroke();}
  ctx.globalAlpha=alpha;
 }
 function icon(ctx,kind,x,y,size,color,motion){
  ctx.save();
  try{
   ctx.translate(x,y);ctx.scale(size/24,size/24);ctx.lineCap='round';ctx.lineJoin='round';
   const accent=motion.accent,entry=motion.entry;
   // All curved marks and their two brief accents live inside this 24px cell.
   // There is no badge, particle system, texture, blur or independent animation.
   if(kind==='strike'||kind==='received'||kind==='burst'){
    const angle=(kind==='received'?1:-1)*(kind==='burst'?.13:.10)*(1-entry);
    ctx.translate(12,12);ctx.rotate(angle);ctx.translate(-12,-12);
   }
   if(kind==='strike'||kind==='received'){
    if(kind==='received'){ctx.translate(24,0);ctx.scale(-1,1);}
    ctx.beginPath();ctx.moveTo(3.4,19.7);
    ctx.bezierCurveTo(6,11.3,12.8,4.5,21,3.4);
    ctx.quadraticCurveTo(14.4,8,11.3,13.1);ctx.quadraticCurveTo(7.2,18.2,3.4,19.7);
    ctx.closePath();ink(ctx,color,true);
    ctx.beginPath();ctx.moveTo(5.2,21);ctx.quadraticCurveTo(10,19.3,13.2,15.6);ink(ctx,color,false,1.15,.8);
    if(accent>.02){ctx.beginPath();ctx.moveTo(3.5,12.5-accent);ctx.quadraticCurveTo(5.5,7.4,10,4.5);ink(ctx,color,false,1.2,accent*.7);}
   }else if(kind==='burst'){
    ctx.beginPath();ctx.moveTo(13.1,2.8);
    ctx.quadraticCurveTo(12.8,8.6,16,7.1);ctx.lineTo(20.7,5.4);
    ctx.quadraticCurveTo(16.7,10.3,18.5,12.8);ctx.lineTo(21.2,15.1);
    ctx.quadraticCurveTo(15.8,14.4,13.8,17.5);ctx.lineTo(10.7,21.1);
    ctx.quadraticCurveTo(11.1,15.1,7.1,16.5);ctx.lineTo(3.5,18.2);
    ctx.quadraticCurveTo(7.4,12.6,5.8,10.5);ctx.lineTo(3.6,7.3);
    ctx.quadraticCurveTo(9.1,9.2,10.5,6.5);ctx.closePath();ink(ctx,color,true);
    ctx.beginPath();ctx.moveTo(9.5,14.5);ctx.quadraticCurveTo(11,11,14.6,8.9);ink(ctx,'#fff9e9',false,1.2,.9);
    if(accent>.02){ctx.beginPath();ctx.moveTo(6.3,4.5);ctx.lineTo(5.1-accent,3.2);
     ctx.moveTo(18.4,18.8);ctx.quadraticCurveTo(19.4+accent,19.1,20.2,20.3);ink(ctx,color,false,1.1,accent*.8);}
   }else if(kind==='plus'){
    ctx.beginPath();ctx.moveTo(12,7);ctx.quadraticCurveTo(11.6,12,12,17);
    ctx.moveTo(7,12);ctx.quadraticCurveTo(12,11.6,17,12);ink(ctx,color,false,3.1);
    ctx.beginPath();ctx.moveTo(4.2,14.5);ctx.bezierCurveTo(2.9,9.5,5.2,5.9,8.2,4.7);ink(ctx,color,false,1.4,.75);
    if(accent>.02){const radius=7.2+accent*1.5;ctx.beginPath();ctx.arc(12,12,radius,-.15,.95);ink(ctx,color,false,1.3,accent*.9);}
   }else if(kind==='spark'){
    ctx.beginPath();ctx.moveTo(14.7,3.1);
    ctx.bezierCurveTo(13,8.4,7.2,9.2,8.4,13.9);ctx.quadraticCurveTo(9.3,17.1,12.2,14.5);
    ctx.quadraticCurveTo(14,12.7,16.8,10.7);ctx.bezierCurveTo(20.4,16.8,15,22,10.2,20.5);
    ctx.bezierCurveTo(1.4,17.3,5.1,7.8,14.7,3.1);ctx.closePath();ink(ctx,color,true);
    if(accent>.02){ctx.beginPath();ctx.moveTo(19,10);ctx.quadraticCurveTo(20.4,7.6,19.1,5.2-accent);ink(ctx,color,false,1.25,accent*.8);}
   }else if(kind==='dodge'){
    const slip=accent*1.4;ctx.translate(slip,0);
    ctx.beginPath();ctx.moveTo(3.4,10.8);ctx.bezierCurveTo(7,6.7,14.5,6.5,18.4,9.1);
    ctx.bezierCurveTo(21.6,11.3,18.3,15.4,15.8,13.1);ctx.quadraticCurveTo(14.5,11.8,16,10.8);ink(ctx,color,false,1.9);
    ctx.beginPath();ctx.moveTo(4.5,16);ctx.quadraticCurveTo(8.7,19.4,13.5,16.6);ink(ctx,color,false,1.5,.9);
    if(accent>.02){ctx.beginPath();ctx.moveTo(4.1,5.9);ctx.quadraticCurveTo(7.5,4.1,10.5,4.8);ink(ctx,color,false,1.1,accent*.7);}
   }else if(kind==='miss'){
    ctx.beginPath();ctx.moveTo(6,7.4);ctx.quadraticCurveTo(8,12,16.9,16.5);
    ctx.moveTo(17.7,6.8);ctx.quadraticCurveTo(13.5,13.6,7.1,17.8);ink(ctx,color,false,1.6,.9);
    if(accent>.02){ctx.beginPath();ctx.moveTo(3.6,15.1);ctx.quadraticCurveTo(2.9,11,4.2,9);
     ctx.moveTo(20,9.5);ctx.quadraticCurveTo(21.1,14.6,19.6,17);ink(ctx,color,false,1.1,accent*.65);}
   }else if(kind==='parry'){
    ctx.beginPath();ctx.moveTo(4.5,19);ctx.bezierCurveTo(4.1,11.9,8.1,6.7,15.8,5.9);ink(ctx,color,false,2.7);
    ctx.beginPath();ctx.moveTo(8.1,18.9);ctx.quadraticCurveTo(13.3,17.7,17,12.5);ink(ctx,color,false,1.35,.8);
    ctx.beginPath();ctx.moveTo(18.2,3.7);ctx.quadraticCurveTo(17,7.2,20.4,8.6);
    ctx.quadraticCurveTo(16.8,7.6,15.7,10.7);ctx.quadraticCurveTo(16.7,7.5,13.4,6.3);
    ctx.quadraticCurveTo(16.6,7.1,18.2,3.7);ctx.closePath();ink(ctx,color,true);
   }else if(kind==='shield'){
    ctx.beginPath();ctx.moveTo(4.4,6.2);ctx.quadraticCurveTo(12,2.1,19.6,6.2);
    ctx.bezierCurveTo(19.9,13.8,17.4,18.4,12,21);ctx.bezierCurveTo(6.6,18.4,4.1,13.8,4.4,6.2);ctx.closePath();ink(ctx,color,false,1.9);
    ctx.beginPath();ctx.moveTo(8.5,11.8);ctx.quadraticCurveTo(10.3,12.5,11.1,14.4);
    ctx.quadraticCurveTo(13.3,11.6,15.9,9.5);ink(ctx,color,false,1.7);
   }else{
    ctx.beginPath();ctx.moveTo(12.6,3.5);ctx.quadraticCurveTo(12.9,10.5,20.5,11.4);
    ctx.quadraticCurveTo(13.6,12.6,11.4,20.5);ctx.quadraticCurveTo(11.4,13.1,3.5,12.2);
    ctx.quadraticCurveTo(10.8,10.7,12.6,3.5);ctx.closePath();ink(ctx,color,true);
   }
  }finally{ctx.restore();}
 }
 function draw(ctx,effect,options={}){
  const box=layout(effect,options);if(!box)return null;
  ctx.save();
  try{
   ctx.globalAlpha*=box.alpha;ctx.font='800 '+box.fontSize+'px "Kaizoku Inter", Inter, "Segoe UI", sans-serif';
   ctx.textBaseline='alphabetic';ctx.textAlign='left';ctx.lineJoin='round';
   const padding=1/box.scale,key=ctx.font+'|'+effect.text+'|'+box.maxWidth;
   // One metric record per effect; no process-wide or per-string cache.
   let metrics=effect.metrics;
   if(!metrics||metrics.key!==key){const text=ctx.measureText(effect.text);metrics=effect.metrics={key,
    width:Math.max(1,Math.min(text.width,box.maxWidth/1.06-box.iconSize-box.gap-box.strokeWidth-2*padding)),
    ascent:text.actualBoundingBoxAscent||box.fontSize*.8,descent:Math.max(0,text.actualBoundingBoxDescent||box.fontSize*.2)};}
   const width=metrics.width+box.iconSize+box.gap,left=-width/2,iconY=-box.fontSize*.78;
   const inset=box.strokeWidth/2+padding,top=Math.min(-metrics.ascent,iconY)-inset;
   const bottom=Math.max(metrics.descent,iconY+box.iconSize)+inset;
   ctx.translate(box.x,box.y);ctx.scale(box.pop,box.pop);
   icon(ctx,box.icon,left,iconY,box.iconSize,box.color,box);
   const textX=left+box.iconSize+box.gap;
   ctx.strokeStyle='#10151c';ctx.lineWidth=box.strokeWidth;ctx.strokeText(effect.text,textX,0,metrics.width);
   ctx.fillStyle=box.color;ctx.fillText(effect.text,textX,0,metrics.width);
   const resultLeft=box.x+(left-inset)*box.pop,resultTop=box.y+top*box.pop;
   const resultWidth=(width+inset*2)*box.pop,resultHeight=(bottom-top)*box.pop;
   return {...box,left:resultLeft,top:resultTop,width:resultWidth,height:resultHeight,right:resultLeft+resultWidth,bottom:resultTop+resultHeight};
  }finally{ctx.restore();}
 }
 const api=Object.freeze({create,enqueue,style,layout,draw});
 root.MareCombatFeedback=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
