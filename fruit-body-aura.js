'use strict';
((root)=>{
  const material=root.MareFruitAuraMaterial||(typeof module==='object'&&module.exports?require('./fruit-body-aura-material.js'):null);
  if(!material)throw Error('The fruit aura material module must load before the body renderer.');
  const {W,H,X,Y,K}=material.sample,N=W*H,TAU=2*Math.PI,PAD=18;
  const ids=material.ids,has=id=>Object.hasOwn(material.materials,id);
  const clamp=v=>Math.min(1,Math.max(0,v));
  const compiled=new WeakMap(),tables=new Map();
  const prepare=g=>{let value=compiled.get(g);if(!value){value=material.compileGeometry(g);compiled.set(g,value);}return value;};
  const table=id=>{let value=tables.get(id);if(!value){value=material.makeTables(id);tables.set(id,value);}return value;};
  const frameAt=seconds=>Math.floor(Math.max(0,seconds)*48)%material.frames;
  function ink(data){
    const mask=new Uint8Array(N);let h=0x811c9dc5,j=0x188807b3;
    for(let i=0;i<N;i++){
      const v=data[i*4+3],m=v>25?2:v>5?1:0;
      if(m){mask[i]=m;h=Math.imul(h^i,0x01000193);j=Math.imul(j^(i*3+m),0x27d4eb2d);}
    }
    return {mask,key:h+':'+j};
  }
  function build(mask){
    let minX=W,minY=H,maxX=-1,maxY=-1;
    for(let i=0;i<N;i++)if(mask[i]===2){
      const x=i%W,y=(i/W)|0;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
    }
    if(maxX<0)return null;
    const x0=Math.max(0,minX-PAD),x1=Math.min(W-1,maxX+PAD),y0=Math.max(0,minY-PAD),y1=Math.min(H-1,maxY+PAD);
    const cw=x1-x0+1,ch=y1-y0+1,area=cw*ch;
    // Flood from the outside. Hair gaps enclosed by the same sprite are not a second aura.
    const outside=new Uint8Array(area),queue=new Int32Array(area);let q=0,tail=0;
    function push(x,y){
      const i=y*cw+x;
      if(outside[i]||mask[(y+y0)*W+x+x0]===2)return;
      outside[i]=1;queue[tail++]=i;
    }
    for(let x=0;x<cw;x++){push(x,0);push(x,ch-1);}
    for(let y=1;y<ch-1;y++){push(0,y);push(cw-1,y);}
    while(q<tail){
      const i=queue[q++],x=i%cw,y=(i/cw)|0;
      if(x)push(x-1,y);if(x+1<cw)push(x+1,y);if(y)push(x,y-1);if(y+1<ch)push(x,y+1);
    }
    // Separable squared Euclidean transform, retaining the nearest silhouette pixel.
    const horiz=new Int16Array(area).fill(-1),f=new Float64Array(ch),v=new Int32Array(ch),z=new Float64Array(ch+1);
    const left=new Float32Array(H).fill(NaN),right=new Float32Array(H).fill(NaN);
    for(let y=0;y<ch;y++){
      const a=y*cw;let s=-1;
      for(let x=0;x<cw;x++){
        if(!outside[a+x]){s=x;if(Number.isNaN(left[y+y0]))left[y+y0]=x+x0;right[y+y0]=x+x0;}
        horiz[a+x]=s;
      }
      s=-1;
      for(let x=cw-1;x>=0;x--){
        if(!outside[a+x])s=x;
        if(s>=0&&(horiz[a+x]<0||s-x<x-horiz[a+x]))horiz[a+x]=s;
      }
    }
    const indices=[],distances=[],angles=[],tangents=[],anchorY=[],anchorX=[];
    for(let x=0;x<cw;x++){
      let k=-1;
      for(let y=0;y<ch;y++){const n=horiz[y*cw+x];f[y]=n<0?Infinity:(x-n)**2;}
      for(let y=0;y<ch;y++)if(Number.isFinite(f[y])){
        let s=-Infinity;
        while(k>=0){const b=v[k];s=(f[y]+y*y-f[b]-b*b)/(2*(y-b));if(s>z[k])break;k--;}
        if(k<0)s=-Infinity;
        v[++k]=y;z[k]=s;z[k+1]=Infinity;
      }
      if(k<0)continue;
      k=0;
      for(let y=0;y<ch;y++){
        while(z[k+1]<y)k++;
        const id=(y+y0)*W+x+x0;
        if(!outside[y*cw+x]||mask[id])continue;
        const ny=v[k],sq=(y-ny)**2+f[ny];if(sq>PAD*PAD)continue;
        const ax=horiz[ny*cw+x]+x0,ay=ny+y0;
        indices.push(id);distances.push(Math.sqrt(sq));
        angles.push(Math.atan2((ay-(Y-83))/78,(ax-X)/33));
        tangents.push((ay-(Y-191))*.21+(ax-(X-110))*.17);anchorY.push(ay-(Y-191));anchorX.push(ax-(X-110));
      }
    }
    function smooth(raw){
      const values=new Float32Array(H);
      let a=minY;
      for(let y=0;y<H;y++){
        const p=Math.max(minY,Math.min(maxY,y));let b=Math.max(a,p);
        while(b<maxY&&Number.isNaN(raw[b]))b++;
        if(b===p)a=b;
        values[y]=a===b?raw[a]:raw[a]+(raw[b]-raw[a])*(p-a)/(b-a);
      }
      const blurred=new Float32Array(H),weights=[1,2,4,5,4,2,1];
      for(let y=0;y<H;y++)for(let j=-3;j<=3;j++)blurred[y]+=values[Math.max(0,Math.min(H-1,y+j))]*weights[j+3]/19;
      return blurred;
    }
    return {mask,minX,minY,maxX,maxY,x0,x1,y0,y1,left:smooth(left),right:smooth(right),indices:Uint32Array.from(indices),
      distances:Float32Array.from(distances),angles:Float32Array.from(angles),tangents:Float32Array.from(tangents),anchorY:Float32Array.from(anchorY),anchorX:Float32Array.from(anchorX)};
  }
  const geometry=data=>build(ink(data).mask);
  // Legacy envelope utility retained for older preview consumers.
  function envelope(g,t){
    const a=new Float32Array(N),p=t*TAU/4;
    for(let j=0;j<g.indices.length;j++){
      const d=g.distances[j],h=g.angles[j],s=g.tangents[j];
      const wave=Math.sin(10*h+.59*d+2*p+g.anchorY[j]*.16);
      const w=9+3*(Math.sin(3*h+2*p)+.58*Math.sin(s-3*p))+2*Math.cos(11*h-p);
      const detail=Math.exp(-(((d-w*.68)/1.55)**2))*clamp(.31+.69*(wave>.12));
      a[g.indices[j]]=Math.max(.9*clamp(1.10-d/Math.max(4,w)),detail*.58);
    }
    return a;
  }
  // Synchronous diagnostic/transport fallback uses the same approved material.
  function pixels(id,g,t){
    const out=new Uint8ClampedArray(N*4);
    if(has(id)&&g&&Number.isFinite(t))material.reconstruct(out,id,prepare(g),material.generateField(id,frameAt(t)),table(id));
    return out;
  }
  function browserImage(url){
    if(typeof root.Image!=='function')return Promise.reject(Error('Image loading is unavailable.'));
    return new Promise((resolve,reject)=>{
      const image=new root.Image();let settled=false;
      const done=ok=>{if(settled)return;settled=true;image.onload=image.onerror=null;
        if(ok&&(image.naturalWidth||image.width))resolve(image);else reject(Error('Unable to load aura material.'));};
      image.onload=()=>done(true);image.onerror=()=>done(false);image.src=url;
      if(image.decode)image.decode().then(()=>done(true),()=>{if(image.complete&&!image.naturalWidth)done(false);});
      if(image.complete&&image.naturalWidth)done(true);
    });
  }
  function createRenderer(makeCanvas,{loadImage=browserImage,clock=()=>root.performance?.now?.()??Date.now()}={}){
    let surface,fx,sc,fc,raster,lastClock=null;
    const lastEffects=new Map(),framePool=[],cache=new Map(),entries=new Map(),fallbacks=new Map();
    const {fw,fh}=material.dimensions(),atlasWidth=fw*12,atlasHeight=fh*12;
    function preload(id){
      if(!has(id))return Promise.resolve(false);
      let entry=entries.get(id);
      if(entry&&(entry.source||entry.pending||clock()<entry.retryAt))return entry.promise;
      entry={attempt:(entry?.attempt||0)+1,pending:true,source:null,retryAt:Infinity,revision:0,promise:null};
      entries.set(id,entry);
      entry.promise=Promise.resolve().then(()=>loadImage('assets/akuma/body-aura-v2/'+id+'.webp')).then(image=>{
        const width=image.naturalWidth||image.width,height=image.naturalHeight||image.height;
        if(width!==atlasWidth||height!==atlasHeight)throw Error('Unexpected aura material dimensions.');
        const decode=makeCanvas(width,height);
        try{
          const c=decode.getContext('2d',{willReadFrequently:true});c.drawImage(image,0,0);
          const rgba=c.getImageData(0,0,width,height).data,data=new Uint8Array(width*height*3);
          for(let from=0,to=0;from<rgba.length;from+=4){
            if(rgba[from+3]!==255)throw Error('Aura coefficients must be opaque.');
            data[to++]=rgba[from];data[to++]=rgba[from+1];data[to++]=rgba[from+2];
          }
          entry.source={data,channels:3,width,height,fw,fh,cols:12,frames:material.frames};
        }finally{decode.width=decode.height=1;}
        entry.pending=false;entry.revision=1;
        // Also invalidate a frozen reduced-motion fallback on image completion.
        lastEffects.clear();fallbacks.delete(id);return true;
      }).catch(()=>{
        entry.pending=false;entry.retryAt=clock()+Math.min(8000,1000*2**Math.min(3,entry.attempt-1));return false;
      });
      return entry.promise;
    }
    function sourceFor(id,frame){
      const ready=entries.get(id)?.source;if(ready)return ready;
      let fallback=fallbacks.get(id);
      if(!fallback||fallback.frame!==frame){fallback=material.generateField(id,frame);fallbacks.set(id,fallback);}
      return fallback;
    }
    function init(){
      if(surface)return;
      surface=makeCanvas(W,H);fx=makeCanvas(W,H);
      sc=surface.getContext('2d',{willReadFrequently:true});fc=fx.getContext('2d');raster=fc.createImageData(W,H);
    }
    function draw(ctx,id,x,y,seconds,scale,drawSubject,{reduced=false}={}){
      if(!has(id)||typeof drawSubject!=='function'||![x,y,seconds,scale].every(Number.isFinite)||scale<=0)return false;
      init();void preload(id);
      sc.clearRect(0,0,W,H);sc.save();sc.imageSmoothingEnabled=false;
      const k=K/scale;sc.scale(k,k);
      let drawn;
      try{drawn=drawSubject(sc,X/k,Y/k);}finally{sc.restore();}
      if(drawn===false)return false;
      const {mask,key}=ink(sc.getImageData(0,0,W,H).data);
      let g=cache.get(key);
      if(!g){g=build(mask);if(!g)return false;cache.set(key,g);if(cache.size>48)cache.delete(cache.keys().next().value);}
      const q=reduced?108:frameAt(seconds);
      if(q!==lastClock){lastClock=q;lastEffects.clear();}
      const effectKey=key+':'+id+':'+(entries.get(id)?.revision||0),prior=lastEffects.get(effectKey);
      const dx=x-X/k,dy=y-Y/k;
      ctx.save();ctx.imageSmoothingEnabled=false;if(reduced)ctx.globalAlpha*=.7;
      try{
        if(prior){ctx.drawImage(prior,dx,dy,W/k,H/k);return true;}
        const source=sourceFor(id,q);
        material.reconstruct(raster.data,id,prepare(g),source,table(id),1,source.frames===1?0:q);
        fc.clearRect(0,0,W,H);fc.putImageData(raster,0,0);ctx.drawImage(fx,dx,dy,W/k,H/k);
        // Bounded snapshots share an effect between world, portrait and peers.
        if(lastEffects.size<6){
          const i=lastEffects.size,snapshot=framePool[i]??(framePool[i]=makeCanvas(W,H)),c=snapshot.getContext('2d');
          c.clearRect(0,0,W,H);c.drawImage(fx,0,0);lastEffects.set(effectKey,snapshot);
        }
        return true;
      }finally{ctx.restore();}
    }
    return {draw,preload};
  }
  const renderer=createRenderer((w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;});
  const api=Object.freeze({ids,has,sample:Object.freeze({W,H,X,Y,K}),period:material.period,frames:material.frames,
    geometry,envelope,pixels,createRenderer,draw:renderer.draw,preload:renderer.preload});
  root.MareFruitBodyAura=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
