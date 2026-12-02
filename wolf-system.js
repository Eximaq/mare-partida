'use strict';
((root)=>{
 if(typeof module!=='undefined')require('./wolf-data.js');
 const {rules,clips,effects}=root.MareWolfData,visuals=Object.freeze({worldScale:112/64,labelLift:32}),images=new Map();
 function auraActive({equipped,transformed,hp,until},now=Date.now()){return equipped===rules.id&&transformed&&hp>0&&until>now;}
 const cycle=speed=>Math.max(.15,1/Math.max(.35,speed)),leech=(actual,active)=>active?Math.max(0,actual)*rules.lifesteal:0;
 const damage=(attack,armor,multiplier)=>Math.max(1,Math.floor(attack*multiplier-armor*.30));
 function dueTicks(bleed,now){const ticks=[];while(bleed.nextTick<=5&&now-bleed.started>=bleed.nextTick-1e-9)ticks.push(bleed.nextTick++);return ticks;}
 function frameIndex(action,time,duration=.75){const step=Math.max(0,Math.floor(time*12+1e-8));if(action==='charge')return step<3?step:3+(step-3)%6;if(action==='finish')return 9+Math.min(3,step);if(action==='walk')return step%8;if(action==='attack')return Math.min(8,Math.floor(Math.max(0,time)/duration*9));return 0;}
 function image(url){if(!images.has(url)){const im=new Image();im.addEventListener?.('load',()=>{if(typeof window!=='undefined')window.dispatchEvent(new Event('mare-zoan-sprite-ready'));});im.src=url;images.set(url,im);}return images.get(url);}
 function preload(){root.MareSpriteCombatV2?.preload('wolf');for(const f of Object.values(effects))image(f.image);}
 function status(action,direction){return root.MareSpriteCombatV2?.status('wolf',action,direction)??'missing';}
 function drawActor(c,x,y,options={}){return root.MareSpriteCombatV2?.draw(c,'wolf',x,y,options)??false;}
 function effectFrame(kind,elapsed){const fx=effects[kind];let t=Math.max(0,elapsed)%fx.duration;for(const f of fx.frames){if(t<f.duration)return f;t-=f.duration;}return fx.frames[0];}
 function drawEffect(c,kind,x,y,elapsed){if(kind==='aura'&&(!Number.isFinite(elapsed)||elapsed<0||elapsed>=rules.auraDuration))return false;const fx=effects[kind],im=image(fx.image),f=effectFrame(kind,elapsed);if(!im.complete||!im.naturalWidth)return false;const scale=kind==='aura'?1:1.25,scaleY=scale,lift=kind==='aura'?0:48;c.save();c.imageSmoothingEnabled=false;if(kind==='aura')c.globalAlpha*=Math.min(1,.25+elapsed/160,(rules.auraDuration-elapsed)/160);c.drawImage(im,f.x,f.y,f.w,f.h,Math.round(x-fx.anchor.x*scale),Math.round(y-lift-fx.anchor.y*scaleY),Math.round(f.w*scale),Math.round(f.h*scaleY));c.restore();return true;}
 root.MareWolf={rules,clips,effects,visuals,auraActive,cycle,leech,damage,dueTicks,frameIndex,preload,status,drawActor,effectFrame,drawEffect};
 if(typeof module!=='undefined')module.exports=root.MareWolf;
})(globalThis);
