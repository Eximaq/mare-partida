'use strict';
/* Cosmetic observer shared by every Zoan; time is in world seconds. */
((root)=>{
 if(typeof module!=='undefined')require('./zoan-transition-data.js');
 const data=root.MareZoanTransitionData;let image=null,phoenixImage=null;
 function legacy(){if(!image&&typeof Image!=='undefined'){image=new Image();image.src=data.image;}return image;}
 function preload(fruitId){const binding=fruitId==='akuma_tori_phoenix'?'zoan-transition:phoenix':'zoan-transition:cover';return root.MareSkillRemake?.preloadFallback(binding,legacy)??legacy();}
 function profile(fruit,transformed,multiplier=1){const zoan=fruit?.family==='zoan'&&transformed,v=fruit?.transformationVisual||{},size=zoan?128:74;return {form:zoan?fruit.id:'human',width:Math.max(1,Number(v.width)||size)*multiplier,height:Math.max(1,Number(v.height)||size)*multiplier};}
 function create(){return {previous:null,effect:null};}
 function observe(state,next,now){
  const previous=state.previous;state.previous={...next};
  if(previous&&previous.form!==next.form)state.effect={started:now,from:previous.form,to:next.form,width:Math.max(previous.width,next.width),height:Math.max(previous.height,next.height)};
  if(state.effect&&(now-state.effect.started)*1000+1e-6>=data.duration)state.effect=null;
  return state.effect;
 }
 function clear(state){state.previous=null;state.effect=null;}
 function frame(elapsed){if(!Number.isFinite(elapsed)||elapsed<0||elapsed+1e-6>=data.duration)return null;let t=elapsed;for(const f of data.frames){if(t+1e-6<f.duration)return f;t-=f.duration;}return null;}
 function bodyAlpha(state,now){const e=state?.effect;if(!e)return 1;const progress=(now-e.started)*1000/data.duration;return Math.max(0,Math.min(1,(progress-.25)/.45));}
 function layout(effect,x,y){const b=data.cover,scale=Math.max(effect.width/b.w,effect.height/b.h)*data.padding;return {x:x-(b.x+b.w/2)*scale,y:y+8-(b.y+b.h)*scale,scale};}
 function drawPhoenix(c,e,x,y,now){
  const elapsed=(now-e.started)*1000,p=elapsed/data.duration;if(!Number.isFinite(p)||p<0||elapsed+1e-6>=data.duration)return false;
  if(root.MareSkillRemake?.draw(c,'zoan-transition:phoenix',{x,y:y+4,elapsedMs:elapsed,durationMs:data.duration,mode:'once',width:220,height:220,opacity:Math.sqrt(Math.sin(Math.PI*p))})||root.MareSkillRemake?.shouldFallback('zoan-transition:phoenix')===false)return true;
  if(!phoenixImage&&typeof Image!=='undefined'){phoenixImage=new Image();phoenixImage.src='assets/akuma/reworks/rank-s/flame.png';}
  if(!phoenixImage?.complete||!phoenixImage.naturalWidth)return false;
  const cell=phoenixImage.naturalWidth/4,index=Math.min(15,Math.floor(p*16)),size=220;
  c.save();c.imageSmoothingEnabled=false;c.globalAlpha*=Math.sqrt(Math.sin(Math.PI*p));
  c.drawImage(phoenixImage,index%4*cell,Math.floor(index/4)*cell,cell,cell,Math.round(x-size*.5),Math.round(y+4-size*.89),size,size);c.restore();return true;
 }
 function draw(c,state,x,y,now){const e=state?.effect;if(!e)return false;if(e.from==='akuma_tori_phoenix'||e.to==='akuma_tori_phoenix')return drawPhoenix(c,e,x,y,now);const elapsed=(now-e.started)*1000;if(elapsed<0||elapsed+1e-6>=data.duration)return false;const size=Math.max(e.width,e.height)*data.padding;if(root.MareSkillRemake?.draw(c,'zoan-transition:cover',{x,y:y+8,elapsedMs:elapsed,durationMs:data.duration,mode:'once',width:size,height:size})||root.MareSkillRemake?.shouldFallback('zoan-transition:cover')===false)return true;const f=frame(elapsed),im=legacy();if(!f||!im?.complete||!im.naturalWidth)return false;const box=layout(e,x,y);c.save();c.imageSmoothingEnabled=false;c.drawImage(im,f.x,f.y,f.w,f.h,Math.round(box.x),Math.round(box.y),Math.round(f.w*box.scale),Math.round(f.h*box.scale));c.restore();return true;}
 if(!root.MareSkillRemake)preload();root.MareZoanTransition={data,preload,profile,create,observe,clear,frame,bodyAlpha,layout,draw};if(typeof module!=='undefined')module.exports=root.MareZoanTransition;
})(globalThis);
