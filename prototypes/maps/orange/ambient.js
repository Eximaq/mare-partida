/* Orange Town — deterministic, bounded environmental motion.
 * All positions are visual only. No particle collection, collision or save state is mutated. */
'use strict';
((root)=>{
  const TAU=Math.PI*2;
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const hash=value=>{let h=2166136261;for(const ch of String(value||''))h=Math.imul(h^ch.charCodeAt(0),16777619);return(h>>>0)/4294967296*TAU;};
  const phaseTime=(t,enabled)=>enabled?Math.max(0,Number.isFinite(t)?t:0):0;
  const visible=(x,y,rx,ry,camera)=>!camera||(x+rx>=camera.x&&x-rx<=camera.x+camera.width&&y+ry>=camera.y&&y-ry<=camera.y+camera.height);
  function ellipse(c,x,y,rx,ry,color){c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fill();}

  function flagProfile(width,height,t,enabled,phase=0){
    const seconds=phaseTime(t,enabled)*.001,points=[];
    for(let i=0;i<=16;i++){
      const u=i/16;
      const wave=(Math.sin(seconds*2.65-u*5.9+phase)*.105+Math.sin(seconds*1.44-u*2.3+phase)*.034)*height;
      points.push({x:width*u,y:u===0?0:wave*Math.pow(u,.8)+height*.035*u*u});
    }
    return points;
  }
  function drawFlag(c,x,y,config,t,enabled,phase){
    const w=config.width||72,h=config.height||40,points=flagProfile(w,h,t,enabled,phase);
    const pole=config.pole||0;
    if(pole>0){
      c.lineCap='round';c.lineWidth=4;c.strokeStyle='#5b6c64';c.beginPath();c.moveTo(x,y-5);c.lineTo(x,y+pole);c.stroke();
      c.lineWidth=1.4;c.strokeStyle='#e7e2b8';c.beginPath();c.moveTo(x-1,y-4);c.lineTo(x-1,y+pole);c.stroke();ellipse(c,x,y-8,3.8,3.8,'#d5b76e');
    }
    c.lineJoin='round';
    for(let i=0;i<points.length-1;i++){
      const a=points[i],b=points[i+1],u=(i+.5)/16;
      const shade=Math.round(38+Math.sin(phaseTime(t,enabled)*.00265-u*5.9+phase)*8);
      c.fillStyle=`rgb(${shade},${Math.max(24,shade-4)},${shade+5})`;
      c.beginPath();c.moveTo(x+a.x,y+a.y);c.lineTo(x+b.x+.4,y+b.y);c.lineTo(x+b.x+.4,y+b.y+h);c.lineTo(x+a.x,y+a.y+h);c.closePath();c.fill();
    }
    c.strokeStyle='#4e787888';c.lineWidth=1;c.beginPath();for(let i=0;i<points.length;i++){const p=points[i];i?c.lineTo(x+p.x,y+p.y):c.moveTo(x+p.x,y+p.y);}for(let i=points.length-1;i>=0;i--){const p=points[i];c.lineTo(x+p.x,y+p.y+h);}c.closePath();c.stroke();
    // Buggy's red-nose pirate mark is deformed with the cloth itself.
    const cloth=(u,v)=>{const n=clamp(u,0,1)*16,i=Math.min(15,Math.floor(n)),a=points[i],b=points[i+1],mix=n-i;return[x+w*u,y+a.y+(b.y-a.y)*mix+h*v];};
    c.lineCap='round';c.lineWidth=Math.max(2,h*.065);c.strokeStyle='#f1ead2';
    for(const [a,b]of [[[.29,.24],[.73,.81]],[[.29,.81],[.73,.24]]]){c.beginPath();c.moveTo(...cloth(...a));c.lineTo(...cloth(...b));c.stroke();}
    c.fillStyle='#f3eada';c.beginPath();for(let i=0;i<24;i++){const a=i/24*TAU,p=cloth(.51+Math.cos(a)*.15,.43+Math.sin(a)*.26);i?c.lineTo(...p):c.moveTo(...p);}c.closePath();c.fill();
    c.beginPath();c.moveTo(...cloth(.43,.58));c.lineTo(...cloth(.60,.58));c.lineTo(...cloth(.58,.78));c.lineTo(...cloth(.45,.78));c.closePath();c.fill();
    for(const side of [-1,1]){const eye=cloth(.51+side*.067,.42);ellipse(c,...eye,w*.025,h*.052,'#272930');const hair=cloth(.51+side*.185,.48);ellipse(c,...hair,w*.052,h*.12,'#4975a3');}
    const nose=cloth(.51,.53);ellipse(c,...nose,Math.max(2,w*.048),Math.max(2,h*.078),'#db453b');
    c.strokeStyle='#2c2c35';c.lineWidth=1;for(const u of [.48,.54]){c.beginPath();c.moveTo(...cloth(u,.64));c.lineTo(...cloth(u,.76));c.stroke();}
  }
  function drawSmoke(c,x,y,config,t,enabled,phase){
    const seconds=phaseTime(t,enabled)*.001,h=config.height||108,w=config.width||23;
    for(let i=0;i<6;i++){
      const u=((seconds*.15+i/6+phase*.04)%1),fade=Math.sin(u*Math.PI);
      const px=x+u*25+Math.sin(seconds*.7+phase+i)*u*9,py=y-u*h,r=w*(.25+u*.8);
      const g=c.createRadialGradient(px,py,0,px,py,r);g.addColorStop(0,`rgba(211,219,202,${(.18*fade).toFixed(3)})`);g.addColorStop(1,'rgba(211,219,202,0)');
      c.fillStyle=g;c.fillRect(px-r,py-r,r*2,r*2);
    }
  }
  function drawFire(c,x,y,config,t,enabled,phase){
    const seconds=phaseTime(t,enabled)*.001,w=config.width||25,h=config.height||43;
    const glow=c.createRadialGradient(x,y-6,0,x,y-6,w*2);glow.addColorStop(0,'#ffc55a42');glow.addColorStop(1,'#f8a33900');c.fillStyle=glow;c.fillRect(x-w*2,y-w*2-6,w*4,w*4);
    const colors=['#cf5c29cc','#f29a36ee','#ffdd78f5'];
    for(let i=0;i<3;i++){
      const spread=w*(.55-i*.12),height=h*(.98-i*.19)*(1+.07*Math.sin(seconds*5.3+phase+i)),tip=Math.sin(seconds*3.8+phase+i*1.5)*spread*.35;
      c.fillStyle=colors[i];c.beginPath();c.moveTo(x-spread,y+2);c.bezierCurveTo(x-spread*1.18,y-height*.33,x-spread*.22,y-height*.48,x+tip,y-height);c.bezierCurveTo(x+tip+spread*.1,y-height*.5,x+spread*1.1,y-height*.31,x+spread,y+2);c.quadraticCurveTo(x,y+7,x-spread,y+2);c.fill();
    }
    if(enabled)for(let i=0;i<3;i++){
      const u=(seconds*.31+i*.33+phase*.1)%1,px=x+Math.sin(phase+i*4+u*3)*w*.4+u*10,py=y-h*.55-u*h;
      ellipse(c,px,py,1.1,1.7,`rgba(255,206,91,${(Math.sin(u*Math.PI)*.6).toFixed(3)})`);
    }
  }
  function drawFountain(c,p,x,y,f,t,enabled){
    const seconds=phaseTime(t,enabled)*.001,wx=x+p.w*(f.x??.5),wy=y+p.h*(f.y??.72),rx=p.w*(f.rx??.3),ry=p.h*(f.ry??.1);
    c.save();c.beginPath();c.ellipse(wx,wy,rx,ry,0,0,TAU);c.clip();
    if(f.occluders?.length){c.beginPath();c.rect(x-p.w,y-p.h,p.w*3,p.h*3);for(const poly of f.occluders){poly.forEach(([u,v],i)=>i?c.lineTo(x+p.w*u,y+p.h*v):c.moveTo(x+p.w*u,y+p.h*v));c.closePath();}c.clip('evenodd');}
    ellipse(c,wx,wy,rx,ry,'#67becb37');
    for(let i=0;i<4;i++){
      const u=(seconds*.25+i*.25)%1;
      c.strokeStyle=`rgba(225,251,242,${((1-u)*.52).toFixed(3)})`;c.lineWidth=1.15;
      c.beginPath();c.ellipse(wx+Math.sin(i*2.1)*rx*.18,wy,rx*(.12+u),ry*(.12+u),0,0,TAU);c.stroke();
    }
    for(let i=0;i<6;i++){const px=wx+Math.sin(i*2.7+seconds*.55)*rx*.87,py=wy+Math.cos(i*1.7+seconds*.36)*ry*.62;ellipse(c,px,py,2.4,.7,'#e8fcf1a0');}
    c.restore();
    // Highlights travel only along art-aligned water streams supplied in map data.
    for(const [i,stream]of (f.streams||[]).entries()){
      const a={x:x+p.w*stream.from[0],y:y+p.h*stream.from[1]},b={x:x+p.w*stream.to[0],y:y+p.h*stream.to[1]};
      const mid=stream.bend||[(stream.from[0]+stream.to[0])/2,stream.from[1]],q={x:x+p.w*mid[0],y:y+p.h*mid[1]};
      c.lineWidth=stream.width||1.9;c.strokeStyle='#cbf4f095';c.lineCap='round';c.beginPath();c.moveTo(a.x,a.y);c.quadraticCurveTo(q.x,q.y,b.x,b.y);c.stroke();
      for(let j=0;j<5;j++){const u=(seconds*.58+j*.2+i*.11)%1,v=1-u,px=v*v*a.x+2*v*u*q.x+u*u*b.x,py=v*v*a.y+2*v*u*q.y+u*u*b.y;ellipse(c,px,py,1.4,2.3,'#f3ffedb0');}
    }
  }
  function drawBunting(c,p,x,y,b,t,enabled,phase){
    const a={x:x+p.w*b.from[0],y:y+p.h*b.from[1]},end={x:x+p.w*b.to[0],y:y+p.h*b.to[1]},sag=b.sag||14,count=b.count||7,seconds=phaseTime(t,enabled)*.001;
    const at=u=>({x:a.x+(end.x-a.x)*u,y:a.y+(end.y-a.y)*u+sag*4*u*(1-u)});
    c.strokeStyle='#745741';c.lineWidth=1.4;c.beginPath();c.moveTo(a.x,a.y);c.quadraticCurveTo((a.x+end.x)/2,(a.y+end.y)/2+sag*2,end.x,end.y);c.stroke();
    const colors=['#bd514c','#e4c48a','#565c84'];
    for(let i=0;i<count;i++){const l=at((i+.18)/count),r=at((i+.82)/count),mid=at((i+.5)/count),swing=Math.sin(seconds*2.3+phase+i*.8)*2.5;c.fillStyle=colors[i%3];c.beginPath();c.moveTo(l.x,l.y);c.lineTo(r.x,r.y);c.lineTo(mid.x+swing,mid.y+(b.length||21));c.closePath();c.fill();}
  }
  function drawObject(c,p,x,y,t,enabled,camera,lit=true){
    if(!visible(x+p.w/2,y+p.h/2,p.w/2+160,p.h/2+160,camera))return;
    const phase=hash(p.id),f=p.flag;
    if(f){const px=x+p.w*(f.x??.5),py=y+p.h*(f.y??.12);if(visible(px+(f.width||72)/2,py,(f.width||72)+10,Math.max(f.pole||0,70),camera))drawFlag(c,px,py,f,t,enabled,phase);}
    if(p.fire){const f=p.fire,px=x+p.w*(f.x??.5),py=y+p.h*(f.y??.25);if(visible(px,py,70,110,camera)){drawFire(c,px,py,f,t,enabled,phase);drawSmoke(c,px,py-(f.height||43)*.7,{width:14,height:74},t,enabled,phase);}}
    if(p.smoke){const s=p.smoke,px=x+p.w*(s.x??.5),py=y+p.h*(s.y??.1);if(visible(px+25,py-(s.height||108)/2,(s.width||23)*2,(s.height||108),camera))drawSmoke(c,px,py,s,t,enabled,phase);}
    if(p.fountain)drawFountain(c,p,x,y,p.fountain,t,enabled);
    if(p.bunting)drawBunting(c,p,x,y,p.bunting,t,enabled,phase);
    if(p.lantern){
      const l=p.lantern,lx=x+p.w*(l.x??.5),ly=y+p.h*(l.y??.2),r=l.radius||24,seconds=phaseTime(t,enabled)*.001;
      if(lit){const glow=c.createRadialGradient(lx,ly,0,lx,ly,r),a=.27+Math.sin(seconds*2.4+phase)*.025;glow.addColorStop(0,`rgba(255,202,109,${a.toFixed(3)})`);glow.addColorStop(1,'rgba(255,202,109,0)');c.fillStyle=glow;c.fillRect(lx-r,ly-r,r*2,r*2);}
      else ellipse(c,lx,ly,l.darkRx||p.w*.12,l.darkRy||p.h*.055,'#476064c0');
    }
  }
  function drawPaintedCloth(c,sprite,regions,x,y,w,h,t,enabled,phase,drawBody){
    if(!regions.length){drawBody();return;}
    c.save();c.beginPath();c.rect(x-8,y-8,w+16,h+16);
    for(const r of regions)c.rect(x+r.x*w,y+r.y*h,r.w*w,r.h*h);
    c.clip('evenodd');drawBody();c.restore();
    for(const [index,r]of regions.entries()){
      const sx=r.x*sprite.width,sy=r.y*sprite.height,sw=r.w*sprite.width,sh=r.h*sprite.height;
      const dx=x+r.x*w,dy=y+r.y*h,dw=r.w*w,dh=r.h*h;
      if(!enabled){c.drawImage(sprite,sx,sy,sw,sh,dx,dy,dw,dh);continue;}
      const curve=flagProfile(dw,dh,t,true,phase+index*2.4),step=sw/16;
      const amplitudeScale=r.amplitude==null?1:r.amplitude/Math.max(1,dh*.14);
      if(r.anchor==='top'){
        const lock=Math.min(4,dh*.15),sourceLock=sh*lock/dh;
        c.drawImage(sprite,sx,sy,sw,sourceLock,dx,dy,dw,lock);
        for(let i=0;i<16;i++){const u=(i+.5)/16,shift=curve[i].y*amplitudeScale*Math.sin(u*Math.PI);c.drawImage(sprite,sx+i*step,sy+sourceLock,step,sh-sourceLock,dx+i*dw/16,dy+lock,dw/16+.25,Math.max(1,dh-lock+shift));}
      }else for(let i=0;i<16;i++){const q=r.anchor==='right'?15-i:i;c.drawImage(sprite,sx+i*step,sy,step,sh,dx+i*dw/16,dy+curve[q].y*amplitudeScale,dw/16+.25,dh);}
    }
  }
  function drawSprite(c,sprite,p,x,y,t,enabled){
    const phase=hash(p.id),seconds=phaseTime(t,enabled)*.001;
    if(p.breathing){
      const b=p.breathing,fixed=clamp(b.fixedFootFraction??.14,.05,.45),edge=sprite.height*(1-fixed),rise=enabled?Math.sin(seconds*(b.speed||1.75)+phase)*p.h*clamp(b.amplitude??.006,0,.015):0;
      c.save();if(p.flip){c.translate(x+p.w,y);c.scale(-1,1);x=0;y=0;}
      c.drawImage(sprite,0,0,sprite.width,edge,x,y+rise,p.w,p.h*(1-fixed)-rise);
      c.drawImage(sprite,0,edge,sprite.width,sprite.height-edge,x,y+p.h*(1-fixed),p.w,p.h*fixed);c.restore();return true;
    }
    const regions=p.clothRegions||[];
    if(!p.water){
      if(!regions.length)return false;
      c.save();if(p.flip){c.translate(x+p.w,y);c.scale(-1,1);x=0;y=0;}
      drawPaintedCloth(c,sprite,regions,x,y,p.w,p.h,t,enabled,phase,()=>c.drawImage(sprite,x,y,p.w,p.h));c.restore();return true;
    }
    c.save();
    const angle=enabled?Math.sin(seconds*.92+phase)*.0045:0;
    c.translate(x+p.w*.5,y+p.h*.82);c.rotate(angle);if(p.flip)c.scale(-1,1);
    const left=-p.w*.5,top=-p.h*.82,sail=p.sail;
    drawPaintedCloth(c,sprite,regions,left,top,p.w,p.h,t,enabled,phase,()=>{
      if(sail){
        const a=clamp(sail.top??.08,0,.9)*sprite.height,b=clamp(sail.bottom??.68,.1,1)*sprite.height;
        c.drawImage(sprite,0,0,sprite.width,a,left,top,p.w,a/sprite.height*p.h);
        const step=Math.max(2,sprite.height/65);
        for(let sy=a;sy<b;sy+=step){const sh=Math.min(step,b-sy),u=(sy-a)/(b-a),shift=enabled?Math.sin(seconds*1.7-u*4+phase)*(sail.amplitude||2.2)*Math.sin(u*Math.PI):0;c.drawImage(sprite,0,sy,sprite.width,sh,left+shift,top+sy/sprite.height*p.h,p.w,sh/sprite.height*p.h+.45);}
        c.drawImage(sprite,0,b,sprite.width,sprite.height-b,left,top+b/sprite.height*p.h,p.w,(1-b/sprite.height)*p.h);
      }else c.drawImage(sprite,left,top,p.w,p.h);
    });
    c.restore();return true;
  }
  function drawAtmosphere(c,M,t,camera,enabled){
    if(!enabled)return;
    const seconds=phaseTime(t,true)*.001,ambient=M.ambient||{};
    c.save();
    for(const [z,zone] of (ambient.dust||[]).entries()){
      if(!visible(zone.x,zone.y,zone.rx+50,zone.ry+20,camera))continue;
      c.save();c.beginPath();c.ellipse(zone.x,zone.y,zone.rx,zone.ry,0,0,TAU);c.clip();
      if(M.land?.length){c.beginPath();M.land.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.clip();}
      for(let i=0;i<5;i++){
        const u=(seconds*.048+i*.21+z*.17)%1,px=zone.x-zone.rx+u*zone.rx*2,py=zone.y+Math.sin(i*2.6+z)*zone.ry*.8;
        if(M.inside&&!M.inside(px,py,M.land))continue;
        const alpha=Math.sin(u*Math.PI)*.12,g=c.createRadialGradient(px,py,0,px,py,35);g.addColorStop(0,`rgba(239,216,165,${alpha.toFixed(3)})`);g.addColorStop(1,'rgba(239,216,165,0)');
        c.save();c.translate(px,py);c.scale(2.1,.23);c.fillStyle=g;c.translate(-px,-py);c.fillRect(px-36,py-36,72,72);c.restore();
      }c.restore();
    }
    for(const [z,zone] of (ambient.butterflies||[]).entries()){
      if(!visible(zone.x,zone.y,zone.rx+12,zone.ry+12,camera))continue;
      for(let i=0;i<2;i++){
        const q=seconds*.5+i*3+z,px=zone.x+Math.sin(q*.7)*zone.rx,py=zone.y+Math.cos(q*.94)*zone.ry+Math.sin(q*3)*4,flap=.4+Math.abs(Math.sin(seconds*8+i));
        ellipse(c,px-2*flap,py,2.8*flap,2,i?'#f0d470cc':'#d8eec9dd');ellipse(c,px+2*flap,py,2.8*flap,2,i?'#efbd64cc':'#c5e9decc');ellipse(c,px,py,.7,2,'#556553b0');
      }
    }
    for(const [z,zone] of (ambient.gulls||[]).entries()){
      if(!visible(zone.x,zone.y,zone.rx+20,zone.ry+20,camera))continue;
      for(let i=0;i<4;i++){
        const q=seconds*.12+i*1.4+z,x=zone.x+Math.sin(q)*zone.rx,y=zone.y+Math.cos(q*.73)*zone.ry+i*11,flap=Math.sin(seconds*4.4+i)*3.4;
        c.strokeStyle='#fffce8cf';c.lineWidth=2;c.lineCap='round';c.beginPath();c.moveTo(x-9,y-flap);c.quadraticCurveTo(x-4,y-4,x,y);c.quadraticCurveTo(x+4,y-4,x+9,y-flap);c.stroke();
      }
    }
    c.restore();
  }
  root.OrangeAmbient={flagProfile,drawObject,drawSprite,drawAtmosphere};
  if(typeof module!=='undefined')module.exports=root.OrangeAmbient;
})(globalThis);
