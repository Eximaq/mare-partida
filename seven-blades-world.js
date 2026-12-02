/* Independent HD scenery for Desafio das Sete Lâminas. All time is in seconds. */
'use strict';
((root)=>{
  const D=root.MareSevenBladesData,T=root.MareSevenBladesTerrain,A=root.MareAmbientMotion;
  const source=root.MareDailySwordArena;
  const script=typeof document!=='undefined'?document.currentScript?.src:null;
  const url=file=>script?new URL('assets/seven-blades-hd/'+file,script).href:'assets/seven-blades-hd/'+file;
  const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=Math.ceil(w);c.height=Math.ceil(h);return c;};
  const clock=A?.createClock();
  let status='loading',pending=null,error=null,surface=null,objects=[],frames={},sprites={},clothParts={};
  let viewport=null,ambientTime=0,paused=false,drawn=0;
  const rect=im=>[0,0,im.width,im.height];
  function image(file){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(new Error('Recurso da arena indisponível: '+file));im.src=url(file);});}
  function ellipse(ctx,x,y,rx,ry,color){ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fill();}
  function bakeShadows(){
    const ctx=surface.ground.getContext('2d'),silhouettes={};
    for(const p of objects){
      if(p.ground){
        for(const f of p.feet)ellipse(ctx,f.x+f.w/2+4,f.y+f.h,Math.max(5,f.w*.52),Math.max(3,Math.min(10,f.h*.26)),'#233c3730');
      }else ellipse(ctx,p.cx,p.base-1,p.w*.26,3,'#30493b16');
      if(p.h<130)continue;
      if(!silhouettes[p.kind]){
        const im=sprites[p.kind],shadow=canvas(im.width,im.height),sc=shadow.getContext('2d');sc.drawImage(im,0,0);
        sc.globalCompositeOperation='source-in';sc.fillStyle='#294139';sc.fillRect(0,0,im.width,im.height);silhouettes[p.kind]=shadow;
      }
      ctx.save();ctx.globalAlpha=.13;ctx.translate(p.cx,p.base);ctx.transform(1,0,-.23,-.17,0,0);
      ctx.drawImage(silhouettes[p.kind],p.x-p.cx,p.y-p.base,p.w,p.h);ctx.restore();
    }
  }
  async function prepare(){
    if(pending)return pending;
    pending=(async()=>{
      if(!source||!D||!T||!A)throw new Error('Módulos da arena incompletos.');
      const response=await fetch(url('atlas.json'));if(!response.ok)throw new Error('Atlas da arena indisponível.');
      const atlas=await response.json(),sheets={};frames=atlas.frames;
      await Promise.all(Object.entries({materials:'seven-materials-v1.png',...atlas.sheets}).map(async([key,file])=>{sheets[key]=await image(file);}));
      for(const [kind,frame]of Object.entries(frames)){
        const [sx,sy,sw,sh]=frame.rect,im=canvas(sw,sh),ctx=im.getContext('2d');ctx.drawImage(sheets[frame.sheet],sx,sy,sw,sh,0,0,sw,sh);sprites[kind]=im;
        if(frame.effects?.flag){
          const [x,y,w,h]=frame.effects.flag,fixed=Math.min(h-1,frame.effects.flagFixedTop||0),part=canvas(w,h-fixed);
          // The rod and sewn upper hem remain in the static sprite. Only the
          // hanging fabric is detached into a runtime canvas for wind.
          part.getContext('2d').drawImage(im,x,y+fixed,w,h-fixed,0,0,w,h-fixed);ctx.clearRect(x,y+fixed,w,h-fixed);
          clothParts[kind]={image:part,rect:[x,y+fixed,w,h-fixed],anchor:frame.effects.flagRoot==='left'?'left':'top'};
        }
      }
      objects=D.objects(source);
      for(const p of objects){
        const frame=frames[p.kind];if(!frame)throw new Error('Sprite ausente: '+p.kind);
        const pivot=frame.pivotNormalized||[.5,1];p.x=p.cx-p.w*pivot[0];p.y=p.base-p.h*pivot[1];p.frame=frame;
      }
      surface=T.build(source,sheets,canvas);surface.waveLoops=coastalCurves(surface.geometry.land);bakeShadows();status='ready';
    })().catch(e=>{status='failed';error=e.message;throw e;});
    return pending;
  }
  function time(seconds,reduced){paused=!!reduced;ambientTime=clock.sample(seconds,paused);return ambientTime;}
  const visible=(p,pad=0)=>!viewport||p.x+p.w+pad>=viewport.x&&p.y+p.h+pad>=viewport.y&&p.x-pad<=viewport.x+viewport.width&&p.y-pad<=viewport.y+viewport.height;
  function path(ctx,loops){for(const loop of loops){if(!loop.length)continue;ctx.moveTo(...loop[0]);for(let i=1;i<loop.length;i++)ctx.lineTo(...loop[i]);ctx.closePath();}}
  function coastalCurves(loops){
    // Smooth only the foam guide. The authoritative floor and the painted
    // island retain their exact contour; an even-odd clip keeps foam at sea.
    return loops.map(loop=>{
      const samples=[];let next=0;
      for(let i=0;i<loop.length;i++){
        const a=loop[i],b=loop[(i+1)%loop.length],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
        for(;next<length;next+=24)samples.push([a[0]+(b[0]-a[0])*next/length,a[1]+(b[1]-a[1])*next/length]);
        next-=length;
      }
      const n=samples.length,at=i=>samples[(i+n)%n];
      const smooth=samples.map((_,i)=>{
        let x=0,y=0;for(let d=-3;d<=3;d++){const p=at(i+d),weight=4-Math.abs(d);x+=p[0]*weight;y+=p[1]*weight;}return [x/16,y/16];
      });
      return smooth.map((p,i)=>{const a=smooth[(i-2+n)%n],b=smooth[(i+2)%n],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy)||1;return {x:p[0],y:p[1],nx:dy/length,ny:-dx/length};});
    }).filter(loop=>loop.length>4);
  }
  function waves(ctx,t){
    ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
    for(let k=0;k<3;k++){
      const phase=(t*.09+k/3)%1,distance=9+phase*39,alpha=.12*Math.sin(Math.PI*phase);
      ctx.strokeStyle='rgba(212,236,209,'+alpha+')';ctx.lineWidth=1.3+phase*.8;
      for(const loop of surface.waveLoops){
        const points=loop.map((p,i)=>{const d=distance+Math.sin(i*.47+t*.65)*1.5+Math.sin(i*.13-t*.3)*1.8;return [p.x+p.nx*d,p.y+p.ny*d];});
        const last=points[points.length-1],first=points[0];ctx.beginPath();ctx.moveTo((last[0]+first[0])/2,(last[1]+first[1])/2);
        for(let i=0;i<points.length;i++){const p=points[i],q=points[(i+1)%points.length];ctx.quadraticCurveTo(p[0],p[1],(p[0]+q[0])/2,(p[1]+q[1])/2);}ctx.closePath();ctx.stroke();
      }
    }ctx.restore();
  }
  function glints(ctx,view,t){
    ctx.save();ctx.lineWidth=1.3;ctx.lineCap='round';
    for(let yy=Math.floor(view.y/87)*87;yy<view.y+view.height+87;yy+=87)for(let xx=Math.floor(view.x/113)*113;xx<view.x+view.width+113;xx+=113){
      const seed=Math.sin(xx*.047+yy*.033),x=xx+seed*25+Math.sin(t*.3+seed*7)*6,y=yy+Math.cos(xx*.021-yy*.027)*19;
      if(!surface.waterAt(x-24,y)||!surface.waterAt(x+30,y))continue;
      ctx.strokeStyle='rgba(205,234,216,'+(.07+.1*(.5+.5*Math.sin(t*.85+seed*6)))+')';
      ctx.beginPath();ctx.moveTo(x-17,y);ctx.bezierCurveTo(x-5,y-3,x+10,y+2,x+23,y-1);ctx.stroke();
    }ctx.restore();
  }
  function ground(ctx,camera,w,h,seconds=0,reduced=false){
    if(status!=='ready')return false;
    const t=time(seconds,reduced);viewport={x:camera.x,y:camera.y,width:camera.width||w,height:camera.height||h};drawn=0;
    const x=Math.max(0,Math.floor(viewport.x)),y=Math.max(0,Math.floor(viewport.y));
    const width=Math.min(viewport.width+3,source.width-x),height=Math.min(viewport.height+3,source.height-y);
    ctx.save();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    if(width>0&&height>0)ctx.drawImage(surface.ground,x,y,width,height,x,y,width,height);
    ctx.beginPath();ctx.rect(0,0,source.width,source.height);path(ctx,surface.geometry.land);ctx.clip('evenodd');
    glints(ctx,viewport,t);waves(ctx,t);ctx.restore();return true;
  }
  function mapped(p,point){return {x:p.x+point[0]/p.frame.rect[2]*p.w,y:p.y+point[1]/p.frame.rect[3]*p.h};}
  function prop(ctx,p,seconds=0,reduced=false){
    if(status!=='ready'||!visible(p,100))return false;
    const im=sprites[p.kind];if(!im)return false;
    const t=time(seconds,reduced);ctx.save();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    if(p.foliage||p.vegetation)A.foliage(ctx,im,rect(im),p,t,false);else ctx.drawImage(im,p.x,p.y,p.w,p.h);
    const cloth=clothParts[p.kind];if(cloth){
      const [x,y,w,h]=cloth.rect,sx=p.w/im.width,sy=p.h/im.height;
      A.cloth(ctx,cloth.image,rect(cloth.image),{x:p.x+x*sx,y:p.y+y*sy,w:w*sx,h:h*sy},t,{id:p.id,anchor:cloth.anchor,amplitude:2.8});
    }
    const e=p.frame.effects;
    if(e?.fire&&e.fireOpening){
      const at=mapped(p,e.fire),width=e.fireOpening[2]/p.frame.rect[2]*p.w;
      A.fire(ctx,{x:at.x,y:at.y,w:width*.82,h:Math.max(29,p.h*.27),seed:p.id},t,false);
    }
    ctx.restore();drawn++;return true;
  }
  function foreground(ctx,camera,w,h,seconds=0,reduced=false){
    if(status!=='ready')return;
    const t=time(seconds,reduced),view={x:camera.x,y:camera.y,width:camera.width||w,height:camera.height||h};
    A.sand(ctx,surface.sandZones,t,view,false);
    for(const p of objects){
      if(p.kind!=='brazier'||!visible(p,80)||!p.frame.effects?.fire)continue;
      const at=mapped(p,p.frame.effects.fire);A.smoke(ctx,{x:at.x,y:at.y-p.h*.24,w:19,h:58,seed:p.id},t,false);
    }
  }
  root.MareSevenBlades={prepare,state:()=>status,props:()=>objects,ground,prop,foreground,
    snapshot:()=>({state:status,error,mapId:'arena-espadachins',objects:objects.length,physicalObjects:objects.filter(p=>p.sourceId).length,
      plants:objects.filter(p=>p.vegetation).length,visibleObjects:drawn,ambientTime,paused})};
  if(typeof module!=='undefined')module.exports=root.MareSevenBlades;
})(globalThis);
