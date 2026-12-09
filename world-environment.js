/* Small, shared Canvas atmosphere. No network, timers, save state or world-sized
 * surfaces. Optional textures are prepared only after a visible ground frame. */
'use strict';
((root)=>{
  const D=root.MareWorldEnvironmentData||(typeof require==='function'?require('./world-environment-data.js'):null);
  const TAU=Math.PI*2,DAY_SECONDS=1440;
  const finite=(v,f=0)=>Number.isFinite(v)?v:f,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const fract=v=>v-Math.floor(v);
  function seed(id){let h=2166136261;for(const c of String(id))h=Math.imul(h^c.charCodeAt(0),16777619);return(h>>>0)/4294967296;}
  function create(options={}){
    const make=options.createCanvas||((w,h)=>{if(!root.document?.createElement)return null;const c=root.document.createElement('canvas');c.width=w;c.height=h;return c;});
    const maps=new WeakMap(),clouds=[],textures=[];
    let current=null,geometry=null,local=null,profile=D.profile(''),lastSeconds=null,started=false,wasFrozen=false;
    let seenFrame=false,prepared=false,prepareFailed=false,glow=null,cachePixels=0,slow=0,fast=0,adaptive=1,windDriftX=0,windDriftY=0;
    let cloudDraws=0,lightDraws=0,splashDraws=0,sourceTime=0;
    const state={time:0,windX:.94,windY:.25,windStrength:0,cloud:0,rain:0,daylight:1,density:1,sunX:-.68,sunY:-.73,sun:0,phase:'day',weather:'clear',paused:false,hidden:false,reduced:false,combat:false,mapId:null,
      skyAt:(x,y)=>!!current&&D.openSky(current,x,y,geometry),waterAt:(x,y)=>!!current&&D.waterAt(current,x,y),clipSky:(ctx,camera,w,h)=>clipSky(ctx,camera,w,h)};
    function localData(map){
      if(maps.has(map))return maps.get(map);
      const p=seed(map.id),items={lights:null,splashes:[],seed:p};
      // A few fixed world locations; no path searches or per-frame allocations.
      for(let i=0;i<16;i++){
        const x=(.08+.84*fract(p+i*.61803398875))*map.width,y=(.08+.84*fract(p*.73+i*.38196601125))*map.height;
        if(D.openSky(map,x,y)&&map.terrainWalkable?.(x,y,2))items.splashes.push({x,y,phase:fract(p+i*.73)});
      }
      maps.set(map,items);return items;
    }
    function update(map,dt,frame={}){
      if(!map||typeof map!=='object'||!(map.width>0&&map.height>0))return state;
      const changed=state.mapId!==map.id;
      current=map;geometry=D.geometry(map);profile=geometry.profile;
      if(changed||!local){
        local=localData(map);state.mapId=map.id;clouds.length=0;windDriftX=0;windDriftY=0;
        for(let i=0;i<3;i++)clouds.push({x:i===0?finite(map.spawn?.x,map.width*.42):map.width*fract(local.seed+i*.381966),y:i===0?finite(map.spawn?.y,map.height*.5):map.height*fract(local.seed*.7+i*.618034),w:820+i*100,h:370+i*62,phase:local.seed+i*.37});
      }
      const frozen=!!(frame.paused||frame.hidden||frame.reduced),step=clamp(finite(dt),0,.1);
      state.paused=!!frame.paused;state.hidden=!!frame.hidden;state.reduced=!!frame.reduced;
      sourceTime=finite(frame.seconds,lastSeconds===null?0:lastSeconds+step);
      let elapsed=0;
      if(!started){state.time=Math.max(0,sourceTime);started=true;}
      else if(!frozen&&!wasFrozen)elapsed=clamp(lastSeconds===null?step:sourceTime-lastSeconds,0,.1);
      lastSeconds=sourceTime;state.time+=elapsed;wasFrozen=frozen;
      if(frozen&&!changed)return state;
      state.combat=!!frame.combat;
      if(!frozen){
        if(finite(frame.frameMs,16)>24){slow+=elapsed;fast=0;}else{fast+=elapsed;slow=Math.max(0,slow-elapsed);}
        if(slow>.75){adaptive=Math.max(.25,adaptive-.15);slow=0;}
        if(fast>4){adaptive=Math.min(1,adaptive+.08);fast=0;}
        const crowd=finite(frame.actorCount)>70?.3:finite(frame.actorCount)>40?.48:finite(frame.actorCount)>20?.72:1;
        const quality=frame.quality==='off'?0:frame.quality==='low'?.4:frame.quality==='medium'?.72:typeof frame.quality==='number'?clamp(frame.quality,0,1):1;
        const target=Math.min(adaptive,crowd,quality);
        state.density=target===0?0:clamp(state.density+clamp(target-state.density,-elapsed*1.2,elapsed*.12),.2,1);
      }
      const t=state.time,phase=fract(t/Math.max(60,finite(options.daySeconds,DAY_SECONDS))),day=(1+Math.cos(phase*TAU))*.5;
      state.daylight=clamp(profile.daylight-(profile.daylight-profile.night)*(1-day)*profile.cycle,.35,1);
      state.phase=day>.72?'day':day>.25?(phase<.5?'evening':'dawn'):'night';
      const weather=.5+.34*Math.sin(t*.008+local.seed*TAU)+.16*Math.sin(t*.019+local.seed*3);
      state.cloud=geometry.sky?clamp(profile.cloud*(.64+.72*weather),0,.88):0;
      state.rain=geometry.sky?profile.rain*Math.pow(clamp((weather-.38)/.62,0,1),2):0;
      state.sun=geometry.sky?profile.sun*state.daylight*(1-state.cloud*.7):0;
      state.weather=state.rain>.12?'rain':state.cloud>.48?'cloudy':'clear';
      state.windX=.94+Math.sin(t*.007+local.seed)*.045;
      state.windY=.2+Math.sin(t*.009+local.seed*4)*.08;
      state.windStrength=profile.wind*(.66+.22*Math.sin(t*.21)+.12*Math.sin(t*.47+local.seed*3))*(1+state.rain*.25);
      windDriftX+=state.windX*state.windStrength*elapsed;windDriftY+=state.windY*state.windStrength*elapsed;
      return state;
    }
    function prepare(){
      if(prepared||prepareFailed||!seenFrame)return prepared;
      try{
      // Three soft silhouettes, not full-map lightmaps. Reused by every region.
      for(let i=0;i<3;i++){
        const c=make(192,128);if(!c)throw new Error('Optional atmosphere canvas unavailable');const ctx=c.getContext('2d');
        for(let j=0;j<6;j++){
          const x=35+j*24,y=54+Math.sin(j*1.7+i)*18,r=29+((j*7+i*5)%15);
          const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba(27,45,64,.7)');g.addColorStop(.5,'rgba(27,45,64,.42)');g.addColorStop(1,'rgba(27,45,64,0)');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
        }
        textures.push(c);cachePixels+=192*128;
      }
      glow=make(128,128);if(glow){const c=glow.getContext('2d'),g=c.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'rgba(255,210,123,.8)');g.addColorStop(.25,'rgba(255,188,82,.35)');g.addColorStop(1,'rgba(255,177,70,0)');c.fillStyle=g;c.fillRect(0,0,128,128);cachePixels+=128*128;}
      prepared=true;return true;
      }catch{
        // Decoration cannot hold a map's ready gate or fail its animation loop.
        textures.length=0;glow=null;cachePixels=0;prepareFailed=true;return false;
      }
    }
    function valid(ctx,camera,w,h){return !!ctx&&!!current&&[camera?.x,camera?.y,w,h].every(Number.isFinite)&&w>0&&h>0;}
    function clipSky(ctx,camera,w,h){
      if(!geometry?.sky)return false;
      ctx.beginPath();ctx.rect(camera.x,camera.y,w,h);ctx.clip();
      // Intersect complements separately so overlapping roofs remain covered.
      for(const roof of geometry.covered){ctx.beginPath();ctx.rect(camera.x,camera.y,w,h);ctx.moveTo(...roof[0]);for(let i=1;i<roof.length;i++)ctx.lineTo(...roof[i]);ctx.closePath();ctx.clip('evenodd');}
      return true;
    }
    function visible(x,y,r,camera,w,h){return x+r>=camera.x&&y+r>=camera.y&&x-r<=camera.x+w&&y-r<=camera.y+h;}
    function ground(ctx,map,camera,w,h){
      lightDraws=0;cloudDraws=0;splashDraws=0;
      if(map!==current||!valid(ctx,camera,w,h))return 0;
      if(!seenFrame){seenFrame=true;return 0;}
      if(!prepared&&!state.paused&&!state.hidden&&!state.reduced)prepare();
      if(!glow||state.density<=0)return 0;
      if(local.lights===null)local.lights=D.lights(map);
      const power=profile.outdoor?(1-state.daylight)*.26:.055;if(power<.012)return 0;
      ctx.save();ctx.beginPath();ctx.rect(camera.x,camera.y,w,h);ctx.clip();ctx.globalAlpha=power;
      for(const p of local.lights){if(lightDraws>=Math.max(1,Math.round(6*state.density)))break;if(!visible(p.x,p.y,p.radius,camera,w,h))continue;
        ctx.drawImage(glow,p.x-p.radius,p.y-p.radius*.32,p.radius*2,p.radius*.7);lightDraws++;
      }
      ctx.restore();return lightDraws;
    }
    function lighting(ctx,map,camera,w,h){
      if(map!==current||!valid(ctx,camera,w,h)||state.density<=0)return 0;
      ctx.save();
      if(clipSky(ctx,camera,w,h)){
        const night=(1-state.daylight)*(state.combat?.21:.29),warm=state.sun;
        if(warm>0){ctx.fillStyle=profile.tint;ctx.globalAlpha=warm;ctx.fillRect(camera.x,camera.y,w,h);}
        if(night>.002){ctx.globalAlpha=night;ctx.fillStyle=state.phase==='evening'?'#754a3f':'#294365';ctx.fillRect(camera.x,camera.y,w,h);}
        if(prepared&&state.cloud>.01){
          const budget=Math.max(1,Math.round(3*state.density));
          for(let i=0;i<budget;i++){
            const p=clouds[i],span=map.width+p.w,spanY=map.height+p.h,x=fract((p.x+windDriftX*(9+i*2)+p.w*.5)/span)*span-p.w*.5,y=fract((p.y+Math.sin(state.time*.003+p.phase)*90+windDriftY*2+p.h*.5)/spanY)*spanY-p.h*.5;
            if(!visible(x,y,Math.max(p.w,p.h)*.5,camera,w,h))continue;
            ctx.globalAlpha=state.cloud*(state.combat?.14:.21)*(.55+state.daylight*.45);
            ctx.drawImage(textures[i],x-p.w*.5,y-p.h*.5,p.w,p.h);cloudDraws++;
          }
        }
      }
      ctx.restore();
      if(glow&&local.lights&&(1-state.daylight)>.1){
        let count=0;ctx.save();ctx.beginPath();ctx.rect(camera.x,camera.y,w,h);ctx.clip();ctx.globalAlpha=(1-state.daylight)*.25;
        for(const p of local.lights){if(count>=Math.max(1,Math.round(6*state.density)))break;const r=p.radius*.46;if(!visible(p.x,p.y,r,camera,w,h))continue;ctx.drawImage(glow,p.x-r,p.y-r,r*2,r*2);count++;}
        ctx.restore();
      }
      return cloudDraws;
    }
    function foreground(ctx,map,camera,w,h){
      splashDraws=0;
      if(map!==current||!valid(ctx,camera,w,h)||state.rain<.06||state.density<=0)return 0;
      ctx.save();if(!clipSky(ctx,camera,w,h)){ctx.restore();return 0;}
      ctx.lineWidth=.75;ctx.strokeStyle='#d3e5e7';
      const limit=Math.max(1,Math.round(8*state.density));
      for(const p of local.splashes){
        if(splashDraws>=limit)break;if(!visible(p.x,p.y,9,camera,w,h))continue;
        const u=fract(state.time*.62+p.phase);if(u>.65)continue;
        ctx.globalAlpha=(1-u/.65)*state.rain*.28;ctx.beginPath();ctx.ellipse(p.x,p.y,1+u*10,.6+u*3.5,0,0,TAU);ctx.stroke();splashDraws++;
      }
      ctx.restore();return splashDraws;
    }
    return{update,ground,lighting,foreground,conditions:()=>state,snapshot:()=>({mapId:state.mapId,profile:profile.id,prepared,cachePixels,cloudDraws,lightDraws,splashDraws,time:state.time,density:state.density,weather:state.weather,phase:state.phase,daylight:state.daylight,coveredAreas:geometry?.covered.length||0})};
  }
  const api={create};root.MareWorldEnvironment=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
