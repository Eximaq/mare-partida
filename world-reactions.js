/* Cosmetic consequences of authored action contacts, in world coordinates.
 * No timers, image requests, gameplay writes or map-sized surfaces. Call update
 * before actors emit their events. ground precedes depth sorting; effects/draw
 * participate in that sort by base; lighting follows actors but precedes HUD.
 * A fishing event may retain a live {x,y,base} anchor owned by its actor. */
'use strict';
((root)=>{
  const TAU=Math.PI*2,CAPACITY=24;
  const finite=(n,f=0)=>Number.isFinite(n)?n:f;
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const aliases={'smith-forge':'forge',hammer:'forge','cook-toss':'cook','fisher-cast':'cast','fish-cast':'cast','fisher-reel':'reel','fish-tug':'reel','fisher-catch':'catch','fish-catch':'catch','fish-splash':'splash',splash:'splash',step:'step','porter-load':'load','porter-unload':'load'};
  const lifetimes={forge:.52,cook:.88,cast:2.6,reel:.7,catch:.92,splash:.85,dust:.48,wet:.52,load:.6};
  const foodColors=['#e7a34b','#d47c43','#9cae58','#f1d59a'];
  const fishing=type=>type==='cast'||type==='reel'||type==='catch';
  function hash(value){let h=2166136261;const text=String(value);for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);return(h>>>0)/4294967296;}
  function create(options={}){
    const make=options.createCanvas||((w,h)=>{if(!root.document?.createElement)return null;const c=root.document.createElement('canvas');c.width=w;c.height=h;return c;});
    const pool=Array.from({length:CAPACITY},()=>({kind:'reaction',active:false})),active=[],recent=new Array(96),probe={};
    const data=options.environmentData||root.MareWorldEnvironmentData;
    let map=null,environment=null,camera=null,width=0,height=0,time=0,density=1,limit=CAPACITY,stopped=false,wasStopped=false,hidden=false,reduced=false,seenFrame=false;
    let texture=null,textureFailed=false,cachePixels=0,recentCursor=0,accepted=0,dropped=0,drawn=0,lightDraws=0;
    function waterAt(x,y){return typeof environment?.waterAt==='function'?!!environment.waterAt(x,y):!!data?.waterAt?.(map,x,y);}
    function skyAt(x,y){return typeof environment?.skyAt==='function'?!!environment.skyAt(x,y):!!data?.openSky?.(map,x,y);}
    function inWorld(x,y){return Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&y>=0&&x<map.width&&y<map.height;}
    function wetFootprint(x,y,r){return inWorld(x-r,y-r*.45)&&inWorld(x+r,y+r*.45)&&waterAt(x,y)&&waterAt(x-r,y)&&waterAt(x+r,y)&&waterAt(x,y-r*.45)&&waterAt(x,y+r*.45);}
    function visible(e,view=camera,w=width,h=height){
      if(!view||!(w>0&&h>0))return true;
      const x=finite(e.anchor?.x,e.x),y=finite(e.anchor?.y,e.y),r=64*e.size;
      return Math.max(x,e.targetX)+r>=view.x&&Math.min(x,e.targetX)-r<=view.x+w&&Math.max(y,e.targetY)+r>=view.y&&Math.min(y,e.targetY)-r<=view.y+h;
    }
    function clear(){for(const e of active){e.active=false;e.anchor=null;}active.length=0;recent.fill(undefined);recentCursor=0;}
    function prepare(){
      if(texture||textureFailed||!seenFrame||!active.length)return;
      try{
        const c=make(192,64),ctx=c?.getContext?.('2d');if(!ctx)throw Error('no optional surface');
        const colors=['255,190,85','176,158,120','242,241,218'];
        for(let i=0;i<3;i++){
          const x=i*64+32,g=ctx.createRadialGradient(x,32,0,x,32,31);
          g.addColorStop(0,'rgba('+colors[i]+',.95)');g.addColorStop(.3,'rgba('+colors[i]+',.65)');g.addColorStop(1,'rgba('+colors[i]+',0)');
          ctx.fillStyle=g;ctx.fillRect(i*64,0,64,64);
        }
        texture=c;cachePixels=192*64;
      }catch(_){textureFailed=true;texture=null;cachePixels=0;}
    }
    function update(nextMap,dt,frame={}){
      hidden=!!frame.hidden||!!root.document?.hidden;reduced=!!frame.reduced;environment=frame.environment||null;
      density=clamp(finite(frame.density,finite(environment?.density,1)),0,1);
      camera=frame.camera||null;width=finite(frame.width,camera?.width||nextMap?.width);height=finite(frame.height,camera?.height||nextMap?.height);
      const changed=nextMap!==map;
      if(changed){clear();map=nextMap&&nextMap.width>0&&nextMap.height>0?nextMap:null;time=0;}
      stopped=hidden||reduced||!!frame.paused||density<=0||!map;
      const step=stopped||wasStopped||changed?0:clamp(finite(dt),0,.1);wasStopped=stopped;
      time+=step;drawn=0;lightDraws=0;
      limit=density<=0?0:density<.4?8:density<.7?16:CAPACITY;
      if(frame.frameMs>30||frame.actorCount>40||frame.combat)limit=Math.min(limit,8);
      let count=0;
      for(const e of active){
        e.age+=step;
        if(e.age>=e.life||count>=limit){e.active=false;e.anchor=null;continue;}
        if(e.anchor&&Number.isFinite(e.anchor.base))e.base=e.anchor.base;
        active[count++]=e;
      }
      active.length=count;
      if(!stopped)prepare();
    }
    function emit(event={}){
      let type=aliases[event.kind];
      if(!map||stopped||!type||!inWorld(event.x,event.y)||event.mapId&&event.mapId!==map.id){dropped++;return false;}
      const size=clamp(finite(event.humanHeight,105)/105,.65,1.5),x=event.x,y=event.y;
      let tx=finite(event.targetX,finite(event.targetWorld?.x,x)),ty=finite(event.targetY,finite(event.targetWorld?.y,y));
      if(fishing(type)||type==='splash'){
        if(type==='splash'){tx=x;ty=y;}
        if(!wetFootprint(tx,ty,15*size)){dropped++;return false;}
      }
      if(type==='step'||type==='load'){
        if(typeof map.terrainWalkable==='function'&&!map.terrainWalkable(x,y,2)){dropped++;return false;}
        const surface=event.surface,open=skyAt(x,y);
        if(surface==='wood'||surface==='stone'||!open&&surface!=='water'){dropped++;return false;}
        const wet=surface==='water'?wetFootprint(x,y,8*size):waterAt(x,y)||(open&&finite(environment?.rain)>.06);
        if(surface==='water'&&!wet){dropped++;return false;}
        type=wet?'wet':type==='load'?'load':'dust';
      }
      const source=String(event.sourceId||event.kind+':'+Math.round(x)+':'+Math.round(y));
      const key=String(event.id??(event.cycle!==undefined?source+':'+(event.action||event.kind)+':'+event.cycle+':'+(event.event||'contact'):'')).slice(0,220);
      if(key&&recent.includes(key)){dropped++;return false;}
      // Repeated render calls cannot turn one contact into continuous emission.
      for(const e of active)if(e.source===source&&e.type===type&&e.age<(type==='dust'||type==='wet'?.18:.07)){dropped++;return false;}
      probe.x=x;probe.y=y;probe.targetX=tx;probe.targetY=ty;probe.size=size;
      probe.anchor=event.anchor&&Number.isFinite(event.anchor.x)&&Number.isFinite(event.anchor.y)?event.anchor:null;
      if(!visible(probe)){probe.anchor=null;dropped++;return false;}
      if(fishing(type)){
        // One rod owns one line. An authored phase transition replaces its
        // previous phase, even when a short clip ends before the default life.
        let count=0;
        for(const effect of active){
          if(effect.source===source&&fishing(effect.type)){effect.active=false;effect.anchor=null;}
          else active[count++]=effect;
        }
        active.length=count;
      }
      if(active.length>=limit){dropped++;return false;}
      const e=pool.find(item=>!item.active);if(!e){dropped++;return false;}
      e.x=x;e.y=y;e.targetX=tx;e.targetY=ty;e.size=size;e.anchor=probe.anchor;
      e.active=true;e.type=type;e.source=source;e.id=key||source+':'+time;e.map=map;e.base=finite(event.base,y);e.age=0;
      e.life=clamp(finite(event.duration,lifetimes[type]),type==='cast'?.12:.2,type==='cast'?6:type==='catch'||type==='cook'?1.8:1.2);
      e.direction=event.direction<0?-1:1;e.seed=hash(e.id);e.count=limit<=8?3:5;
      // Preparing a later cache cannot change a paused, already visible burst.
      e.cached=!!texture;
      e.wind=skyAt(x,y)?clamp(finite(environment?.windX)*finite(environment?.windStrength),-1.5,1.5):0;
      active.push(e);accepted++;
      if(key){recent[recentCursor]=key;recentCursor=(recentCursor+1)%recent.length;}
      return true;
    }
    function allowed(ctx,currentMap=map){return !!ctx&&!!map&&currentMap===map&&!hidden&&!reduced&&density>0;}
    function puff(ctx,column,x,y,w,h,alpha,cached){
      if(alpha<=0)return;
      const previous=ctx.globalAlpha;ctx.globalAlpha*=alpha;
      if(cached&&texture)ctx.drawImage(texture,column*64,0,64,64,x-w*.5,y-h*.5,w,h);
      else{ctx.fillStyle=column===0?'#ffca79':column===1?'#baa883':'#ecebd6';ctx.beginPath();ctx.ellipse(x,y,w*.34,h*.34,0,0,TAU);ctx.fill();}
      ctx.globalAlpha=previous;
    }
    function ripple(ctx,x,y,q,size=1,strength=1){
      if(q<0||q>=1)return;
      ctx.globalAlpha*=Math.pow(1-q,.8)*strength;ctx.strokeStyle='#d6f8ef';ctx.lineWidth=Math.max(.75,1.15*size);
      ctx.beginPath();ctx.ellipse(x,y,(3+q*13)*size,(1+q*5)*size,0,.15,Math.PI-.15);ctx.stroke();
      ctx.beginPath();ctx.ellipse(x,y,(3+q*13)*size,(1+q*5)*size,0,Math.PI+.25,TAU-.25);ctx.stroke();
    }
    function ground(ctx,currentMap,view=camera,w=width,h=height){
      if(!allowed(ctx,currentMap))return 0;seenFrame=true;let n=0;
      for(const e of active){
        if(!visible(e,view,w,h))continue;
        const q=e.age/e.life,s=e.size;ctx.save();
        if(e.type==='dust'||e.type==='load'){
          for(let i=0;i<(e.type==='load'?3:2);i++){
            const r=(4+q*10)*s,x=e.x+(i-.7)*7*s+e.wind*q*5,y=e.y-2-q*3;
            puff(ctx,1,x,y,r,r*.55,(1-q)*.28,e.cached);
          }n++;
        }else if(e.type==='wet'){ripple(ctx,e.x,e.y,q,s*.65,.55);n++;}
        else if(e.type==='splash'||e.type==='catch'){ripple(ctx,e.targetX,e.targetY,e.age/.8,s,.7);n++;}
        else if(e.type==='cast'){
          const flight=Math.min(.5,e.life*.3),since=e.age-flight;
          if(since>=0){ripple(ctx,e.targetX,e.targetY,(since%.85)/.85,s*.8,since<.85?.6:.25);n++;}
        }else if(e.type==='reel'){ripple(ctx,e.targetX,e.targetY,q,s,.55);n++;}
        ctx.restore();
      }
      return n;
    }
    function line(ctx,x,y,tx,ty,sag,size){
      ctx.strokeStyle='rgba(238,226,186,.85)';ctx.lineWidth=Math.max(.65,size*.85);ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo((x+tx)*.5,(y+ty)*.5+sag,tx,ty);ctx.stroke();
    }
    function fish(ctx,x,y,size,rotation){
      ctx.save();ctx.translate(x,y);ctx.rotate(rotation);ctx.scale(size,size);
      ctx.fillStyle='#2c7482';ctx.beginPath();ctx.moveTo(-4,0);ctx.lineTo(-10,-4);ctx.lineTo(-9,4);ctx.closePath();ctx.fill();
      ctx.fillStyle='#9bddd1';ctx.beginPath();ctx.ellipse(0,0,6.5,3.3,0,0,TAU);ctx.fill();
      ctx.fillStyle='#e5f5df';ctx.fillRect(-3,0,7,1);ctx.fillStyle='#233e47';ctx.fillRect(3,-1.5,1.2,1.2);ctx.restore();
    }
    function draw(ctx,e,view=camera,w=width,h=height){
      if(!allowed(ctx)||!e?.active||e.map!==map||!visible(e,view,w,h))return false;
      seenFrame=true;const q=e.age/e.life,s=e.size,x=finite(e.anchor?.x,e.x),y=finite(e.anchor?.y,e.y);
      if(e.type==='dust'||e.type==='load')return false;
      ctx.save();
      if(e.type==='forge'){
        const t=e.age;ctx.strokeStyle='#ffd079';ctx.lineWidth=1.6*s;ctx.globalAlpha*=Math.max(0,1-q);
        ctx.beginPath();
        for(let i=0;i<e.count;i++){
          const angle=-2.8+i*.5+e.seed*.25,speed=(62+19*i)*s,vx=Math.cos(angle)*speed,vy=Math.sin(angle)*speed;
          const px=e.x+vx*t,py=e.y+vy*t+130*t*t*s;
          ctx.moveTo(px-vx*.025,py-vy*.025);ctx.lineTo(px,py);
        }ctx.stroke();
        if(t<.15){ctx.fillStyle='#fff4c8';const r=(1-t/.15)*4.5*s;ctx.beginPath();ctx.moveTo(e.x-r,e.y);ctx.lineTo(e.x,e.y-r);ctx.lineTo(e.x+r,e.y);ctx.lineTo(e.x,e.y+r);ctx.closePath();ctx.fill();}
      }else if(e.type==='cook'){
        const lift=Math.sin(q*Math.PI);
        for(let i=0;i<4;i++){
          const fx=x+(i-1.5)*5*s+e.direction*lift*(i-1.5)*3*s,fy=y-lift*(28+i*4)*s;
          ctx.save();ctx.translate(fx,fy);ctx.rotate((q*3+i*.6)*e.direction);ctx.fillStyle=foodColors[i];ctx.fillRect(-2.8*s,-1.8*s,5.6*s,3.6*s);ctx.fillStyle='#fff0ba';ctx.fillRect(-2*s,-1.8*s,2*s,.7*s);ctx.restore();
        }
        for(let i=0;i<2;i++){const p=clamp((q-.12-i*.08)/.85,0,1);puff(ctx,2,x+e.wind*p*10+(i-.5)*5*s,y-8-p*28*s,(7+p*13)*s,(9+p*17)*s,Math.sin(p*Math.PI)*.17,e.cached);}
        if(q<.2){ctx.globalAlpha*=Math.max(0,1-q/.2)*.7;ctx.fillStyle='#efad4a';ctx.beginPath();ctx.moveTo(x-8*s,y+3*s);ctx.quadraticCurveTo(x-3*s,y-10*s,x,y-5*s);ctx.quadraticCurveTo(x+5*s,y-10*s,x+8*s,y+3*s);ctx.fill();}
      }else if(e.type==='cast'){
        const flight=Math.min(.5,e.life*.3),p=clamp(e.age/flight,0,1),tx=x+(e.targetX-x)*p,ty=y+(e.targetY-y)*p-Math.sin(p*Math.PI)*30*s;
        line(ctx,x,y,tx,ty,(1-p)*12*s+Math.sin(e.age*2)*1.5,s);
        ctx.fillStyle='#e9eee1';ctx.beginPath();ctx.ellipse(tx,ty,2.8*s,3.4*s,0,0,TAU);ctx.fill();ctx.fillStyle='#d56c4f';ctx.fillRect(tx-2*s,ty-3*s,4*s,2*s);
      }else if(e.type==='reel'){
        const tug=Math.sin(q*Math.PI*4)*(1-q)*2*s;line(ctx,x,y,e.targetX+tug,e.targetY,1-q*3,s);
        fish(ctx,e.targetX+tug,e.targetY+2,s*.8,.15+tug*.08);ctx.globalAlpha*=.7;
      }else if(e.type==='catch'){
        const fx=e.targetX+(x-e.targetX)*q,fy=e.targetY+(y-e.targetY)*q-Math.sin(q*Math.PI)*35*s;
        line(ctx,x,y,fx,fy,Math.sin(q*Math.PI)*4*s,s);
        if(q<.94)fish(ctx,fx,fy,s,Math.atan2(y-e.targetY-Math.cos(q*Math.PI)*70*s,x-e.targetX));
        if(e.age<.45){ctx.fillStyle='#dcf9ef';for(let i=0;i<3;i++){const t=e.age/.45;ctx.globalAlpha=(1-t)*.7;ctx.fillRect(e.targetX+(i-1)*t*16*s,e.targetY-Math.sin(t*Math.PI)*(12+i*2)*s,1.5*s,2*s);}}
      }else if(e.type==='wet'||e.type==='splash'){
        const count=e.type==='wet'?2:e.count;ctx.fillStyle='#d5f3ed';ctx.globalAlpha*=1-q;
        for(let i=0;i<count;i++){const px=e.x+(i-(count-1)*.5)*q*10*s,py=e.y-Math.sin(q*Math.PI)*(e.type==='wet'?5:14+i*2)*s;ctx.fillRect(px,py,1.3*s,2*s);}
      }
      ctx.restore();drawn++;return true;
    }
    function lighting(ctx,currentMap,view=camera,w=width,h=height){
      if(!allowed(ctx,currentMap))return 0;seenFrame=true;let n=0;
      ctx.save();ctx.globalCompositeOperation='screen';
      for(const e of active){
        if(n>=4||!visible(e,view,w,h)||(e.type!=='forge'&&e.type!=='cook'))continue;
        const fade=Math.max(0,1-e.age/(e.type==='forge'?.16:.18));if(fade<=0)continue;
        const x=finite(e.anchor?.x,e.x),y=finite(e.anchor?.y,e.y),r=(e.type==='forge'?52:38)*e.size;
        puff(ctx,0,x,y,r,r*.65,fade*fade*(e.type==='forge'?.24:.14),e.cached);n++;
      }
      ctx.restore();lightDraws=n;return n;
    }
    return{update,emit,ground,draw,lighting,effects:()=>active,snapshot:()=>({mapId:map?.id||null,time,active:active.length,capacity:CAPACITY,budget:limit,cachePixels,accepted,dropped,drawn,lightDraws})};
  }
  root.MareWorldReactions={create};if(typeof module!=='undefined')module.exports=root.MareWorldReactions;
})(globalThis);
