/* Continuous tree and foliage bending in world units. The bottom 15% stays rooted.
 * relativeY: 0 = sprite top, 1 = p.base. t: milliseconds, as in ConchasWorld.draw.
 * Optional p.wind selects a gentle amplitude and speed for small vegetation.
 * draw owns horizontal flipping and restores the caller's Canvas state. */
'use strict';
((root)=>{
  const TAU=Math.PI*2,HINGE=.85,profiles=new Map();
  function profile(p){
    const id=String(p.id??`${p.kind}:${p.x}:${p.base}`);
    let value=profiles.get(id);
    if(!value){
      let hash=2166136261;
      for(let i=0;i<id.length;i++)hash=Math.imul(hash^id.charCodeAt(i),16777619);
      hash=Math.imul(hash^(hash>>>16),0x85ebca6b);
      hash=(hash^(hash>>>13))>>>0;
      value={phase:hash/4294967296*TAU,amplitude:4+5*((hash>>>8)&255)/255,speed:.95+.1*((hash>>>20)&255)/255};
      profiles.set(id,value);
    }
    return value;
  }
  function offset(p,relativeY,t,enabled=true){
    if(!enabled||relativeY>=HINGE)return 0;
    const {phase,amplitude:treeAmplitude,speed}=profile(p),seconds=t*.001;
    let amplitude=treeAmplitude,swaySeconds=seconds;
    if(p.wind){
      const requested=Number.isFinite(p.wind.amplitude)?p.wind.amplitude:2.2;
      const rate=Number.isFinite(p.wind.speed)?p.wind.speed:1;
      const height=Number.isFinite(p.h)?Math.max(0,p.h):0;
      amplitude=Math.min(Math.max(1.5,Math.min(3.2,requested)),height*.06);
      swaySeconds=seconds*Math.max(.85,Math.min(1.2,rate));
    }
    // A gentle common gust passes through the grove; individual phases prevent lockstep.
    const gust=Math.sin(seconds*.42-(p.x||0)*.00035-(p.base||0)*.00015);
    const wave=.78*Math.sin(swaySeconds*.9*speed+phase)+.12*Math.sin(swaySeconds*1.65+phase*.71)+.10*gust;
    return amplitude*wave*(HINGE-Math.max(0,relativeY))/HINGE;
  }
  function draw(ctx,sprite,p,x,y,t,enabled=true){
    const w=p.w,h=p.h;if(!(w>0&&h>0))return;
    const sway=offset(p,0,t,enabled),flipped=!!p.flip;
    ctx.save();ctx.translate(x+(flipped?w:0),y);if(flipped)ctx.scale(-1,1);
    const rootY=Number.isFinite(p.base)?Math.max(0,Math.min(h,p.base-y)):h;
    const hinge=rootY*HINGE;
    if(!enabled||sway===0||hinge<=0){ctx.drawImage(sprite,0,0,w,h);ctx.restore();return;}
    const sw=sprite.width,sh=sprite.height;
    // Two draws only: fixed trunk plus one affine bend. A subpixel overlap seals the hinge.
    const bottom=Math.max(0,hinge-.75),sourceBottom=bottom/h*sh;
    ctx.drawImage(sprite,0,sourceBottom,sw,sh-sourceBottom,0,bottom,w,h-bottom);
    const localSway=flipped?-sway:sway;
    ctx.transform(1,0,-localSway/hinge,1,localSway,0);
    ctx.drawImage(sprite,0,0,sw,hinge/h*sh,0,0,w,hinge);
    ctx.restore();
  }
  const wind={offset,draw};root.ConchasWind=wind;
  if(typeof module!=='undefined')module.exports=wind;
})(globalThis);
