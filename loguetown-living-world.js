/* Loguetown original modular presentation. All time inputs are seconds.
 * This renderer owns no navigation, encounters, persistence, or collision data. */
'use strict';
((root)=>{
  const scriptBase=typeof document==='undefined'?null:document.currentScript?.src;
  const finite=(n,fallback=0)=>Number.isFinite(n)?n:fallback;
  const fract=n=>n-Math.floor(n),TAU=Math.PI*2;
  function visible(p,camera,pad=0){
    if(!camera)return true;
    const w=camera.width??camera.w,h=camera.height??camera.h;
    return !(w>0&&h>0)||p.x+p.w+pad>=camera.x&&p.y+p.h+pad>=camera.y&&p.x-pad<=camera.x+w&&p.y-pad<=camera.y+h;
  }
  function create(options={}){
    const data=options.data||root.MareLoguetownLivingData;
    const source=options.objectData||root.MareLoguetownLivingObjects;
    const motion=options.ambient||root.MareAmbientMotion;
    const terrainFactory=options.terrainFactory||root.MareLoguetownLivingTerrain;
    const ImageClass=options.Image||root.Image;
    const doc=options.document||root.document;
    const media=(options.matchMedia||root.matchMedia)?.call(root,'(prefers-reduced-motion: reduce)');
    const sheets={...data?.sheets,...source?.sheets},sheetEntries=Object.entries(sheets),images={...options.images};
    const failures=new Set(),clock=motion?.createClock();
    const objects=(source?.objects||[]).filter(p=>[p.x,p.y,p.w,p.h,p.base].every(Number.isFinite)&&p.w>0&&p.h>0)
      .map(p=>({...p,type:'loguetown-living',mapId:'loguetown',tall:p.h>56}))
      .sort((a,b)=>a.base-b.base||a.id.localeCompare(b.id));
    const byId=new Map(objects.map(p=>[p.id,p]));
    let terrain=null,paused=false,framePaused=false,time=0,camera=null;
    function prepare(){
      if(typeof ImageClass==='function')for(const [key,file]of sheetEntries)if(!images[key]){
        const image=new ImageClass();images[key]=image;
        image.onerror=()=>failures.add(key);
        const base=options.baseUrl||scriptBase;
        image.src=base?new URL(file,base).href:file;
      }
      return images;
    }
    function state(){
      prepare();
      if(!data||!source||!motion||!terrainFactory||!sheetEntries.length||failures.size)return 'failed';
      let pending=false;
      for(const [key]of sheetEntries){
        const image=images[key];
        if(!image||image.complete===false){pending=true;continue;}
        if(!(finite(image.naturalWidth,image.width)>0&&finite(image.naturalHeight,image.height||1)>0))return 'failed';
      }
      return pending?'loading':'ready';
    }
    function beginFrame(seconds,nextCamera,framePause=false){
      if(nextCamera)camera=nextCamera;
      framePaused=!!framePause;
      const now=Number.isFinite(seconds)?seconds:time;
      time=clock?.sample(now,paused||framePaused||!!doc?.hidden||!!media?.matches)??0;
      return time;
    }
    function getTerrain(){
      if(!terrain&&state()==='ready')terrain=terrainFactory.create(images,options.createCanvas);
      return terrain;
    }
    function water(ctx,view){
      const floor=getTerrain();if(!floor)return;
      ctx.save();floor.clipWater(ctx);
      motion.sea(ctx,{segments:data.coastSegments||[],strength:.68},time,view);
      // World-anchored short ripples: only their crest moves; land and pier planks stay fixed.
      const x0=Math.floor(view.x/118)*118,y0=Math.floor(view.y/92)*92;
      ctx.lineWidth=1.15;ctx.lineCap='round';let count=0;
      for(let y=y0;y<view.y+view.height+92;y+=92)for(let x=x0;x<view.x+view.width+118;x+=118){
        if(count++>700)break;
        const phase=x*.017+y*.011,xx=x+Math.sin(phase)*30,yy=y+Math.cos(phase*.7)*19;
        if(!floor.isWater(xx,yy))continue;
        const crest=Math.sin(time*.71+phase),a=.055+.045*(crest+1)/2;
        ctx.strokeStyle=`rgba(196,237,224,${a})`;ctx.beginPath();
        ctx.moveTo(xx-16,yy+crest*1.6);ctx.quadraticCurveTo(xx,yy-2+crest*1.6,xx+20,yy+crest*1.6);ctx.stroke();
      }
      ctx.restore();
    }
    function ground(ctx,nextCamera,w,h,seconds,framePause=false){
      const view={x:finite(nextCamera?.x),y:finite(nextCamera?.y),width:w,height:h};
      beginFrame(seconds,view,framePause);
      const floor=getTerrain();if(!floor||!(w>0&&h>0))return false;
      ctx.save();floor.draw(ctx,view,w,h);water(ctx,view);ctx.restore();return true;
    }
    function fountain(ctx,p){
      const e=p.emitter||{x:p.x+p.w*.5,y:p.y+p.h*.64,w:p.w*.48,h:p.h*.4};
      if(!(e.w>0&&e.h>0))return;
      const phase=finite(p.phase,p.x*.013),t=time;
      ctx.save();ctx.beginPath();ctx.rect(e.x-e.w*.6,e.y-e.h,e.w*1.2,e.h+e.w*.25);ctx.clip();
      ctx.lineWidth=Math.max(1,e.w*.016);ctx.strokeStyle='rgba(183,230,230,.74)';
      for(const direction of [-1,1]){
        ctx.beginPath();ctx.moveTo(e.x,e.y-e.h*.9);
        ctx.quadraticCurveTo(e.x+direction*e.w*.32,e.y-e.h*1.1,e.x+direction*e.w*.45,e.y);ctx.stroke();
        for(let i=0;i<5;i++){
          const u=fract(t*.48+i/5+phase),px=e.x+direction*e.w*.45*u;
          const py=e.y-e.h*(.9*(1-u)+.54*u*(1-u));
          ctx.fillStyle=`rgba(227,253,249,${.35+.5*Math.sin(u*Math.PI)})`;
          ctx.fillRect(px,py,Math.max(1.5,e.w*.018),Math.max(2,e.h*.04));
        }
      }
      for(let i=0;i<3;i++){
        const u=fract(t*.36+i/3+phase);
        ctx.strokeStyle=`rgba(203,245,237,${(1-u)*.47})`;ctx.beginPath();
        ctx.ellipse(e.x,e.y+e.w*.04,e.w*(.12+.38*u),e.w*(.025+.07*u),0,0,TAU);ctx.stroke();
      }
      ctx.restore();
    }
    function pole(ctx,p){
      if(!p.pole)return;
      const q=p.pole;ctx.save();ctx.strokeStyle=q.color||'#605046';ctx.lineWidth=q.width||3;
      ctx.beginPath();ctx.moveTo(q.x,q.y);ctx.lineTo(q.x,q.y+q.h);ctx.stroke();ctx.restore();
    }
    function drawProp(ctx,p,seconds){
      if(state()!=='ready')return false;
      if(Number.isFinite(seconds))beginFrame(seconds,null,framePaused);
      if(!p||!visible(p,camera,Math.max(12,p.smoke?.h||0)))return false;
      const sprite=source.atlas?.[p.kind]||p,rect=p.rect||sprite.rect,image=images[p.sheet||sprite.sheet];
      if(!image||!rect||rect.length!==4)return false;
      ctx.save();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
      const parent=p.parentId?byId.get(p.parentId):null;
      const ship=p.animation==='ship'?p:parent?.animation==='ship'?parent:null;
      if(ship){
        const pose=motion.shipPose(time,ship.id),px=ship.x+ship.w*.5,py=ship.base;
        ctx.translate(px+pose.x,py+pose.y);ctx.rotate(pose.rotation);ctx.translate(-px,-py);
      }
      pole(ctx,p);
      if(p.animation==='foliage')motion.foliage(ctx,image,rect,p,time);
      else if(p.animation==='cloth')motion.cloth(ctx,image,rect,p,time,{id:p.id,anchor:p.anchor||'left',amplitude:p.amplitude??3});
      else{
        if(p.flip){ctx.save();ctx.translate(p.x+p.w,p.y);ctx.scale(-1,1);ctx.drawImage(image,...rect,0,0,p.w,p.h);ctx.restore();}
        else ctx.drawImage(image,...rect,p.x,p.y,p.w,p.h);
      }
      if(p.animation==='fountain')fountain(ctx,p);
      if(p.animation==='fire'||p.animation==='lantern'){
        const e=p.emitter||{x:p.x+p.w*.5,y:p.y+p.h*.25,w:Math.max(3,p.w*.12),h:Math.max(5,p.h*.12)};
        motion.fire(ctx,{...e,seed:p.id,glow:p.glow!==false},time);
      }
      if(p.smoke)motion.smoke(ctx,{...p.smoke,seed:p.id},time);
      ctx.restore();return true;
    }
    function foreground(ctx,nextCamera,w,h,seconds,framePause=framePaused){
      if(state()!=='ready')return false;
      if(Number.isFinite(seconds))beginFrame(seconds,null,framePause);
      const view=nextCamera?{x:nextCamera.x,y:nextCamera.y,width:w||nextCamera.width,height:h||nextCamera.height}:camera;
      ctx.save();
      for(const zone of source.paperZones||data.paperZones||[]){
        if(!visible(zone,view,20))continue;
        for(let i=0;i<Math.min(6,zone.count||3);i++){
          const u=fract(time*.04+i*.31+zone.x*.001),x=zone.x+zone.w*u,y=zone.y+zone.h*(.25+.5*fract(i*.713+zone.y*.01))+Math.sin(time*1.2+i)*4;
          ctx.save();ctx.translate(x,y);ctx.rotate(Math.sin(time*.9+i)*.6);ctx.globalAlpha*=Math.sin(u*Math.PI)*.35;
          ctx.fillStyle='#dfd4b3';ctx.fillRect(-3,-2,6,4);ctx.restore();
        }
      }
      for(const route of source.gullRoutes||data.gullRoutes||[]){
        if(!visible(route,view,40))continue;
        for(let i=0;i<Math.min(4,route.count||2);i++){
          const u=fract(time*(route.speed||.018)+i*.43),x=route.x+route.w*u,y=route.y+route.h*(.35+.2*Math.sin(u*TAU+i));
          if(!visible({x:x-15,y:y-15,w:30,h:30},view))continue;
          const wing=(4+Math.sin(time*3.3+i)*2.5)*(route.scale||1);
          ctx.lineWidth=1.8;ctx.strokeStyle='rgba(235,239,224,.88)';ctx.beginPath();ctx.moveTo(x-9,y-wing);
          ctx.quadraticCurveTo(x-3,y-wing*.9,x,y);ctx.quadraticCurveTo(x+3,y-wing*.9,x+9,y-wing);ctx.stroke();
        }
      }
      ctx.restore();return true;
    }
    return {prepare,state,beginFrame,ground,drawProp,foreground,props:()=>objects,setPaused(value){paused=!!value;},
      get time(){return time;},get paused(){return paused;},get terrain(){return getTerrain();}};
  }
  const api=create();api.create=create;
  root.MareLoguetownLiving=api;
  if(typeof module!=='undefined')module.exports=api;
})(globalThis);
