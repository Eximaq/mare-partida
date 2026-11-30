'use strict';
((root)=>{
  const W=320,H=252,X=160,Y=213,K=1.54,N=W*H,TAU=2*Math.PI,PAD=18;
  const palettes={
    akuma_yami_yami:['11081b','8650b5','d19cf3'],
    akuma_mera_mera:['45110b','e35020','ffdd86'],
    akuma_hie_hie:['12354f','409ac3','d1f5ff'],
    akuma_beta_beta:['123d34','48d2a6','c4f7bf'],
    akuma_gura_gura:['182337','777eab','f7f6ff'],
    akuma_tori_phoenix:['102a55','1d99d6','8cf5ff']
  };
  const ids=Object.freeze(Object.keys(palettes)), has=id=>Object.hasOwn(palettes,id);
  const clamp=v=>Math.min(1,Math.max(0,v)), pulse=t=>Math.sin(Math.PI*t)**2;
  const rgb=h=>[0,2,4].map(i=>parseInt(h.slice(i,i+2),16));
  const palettesRGB=Object.fromEntries(ids.map(id=>[id,palettes[id].map(rgb)]));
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
  function bitmap(id,g,t,out,opacity){
    const p=t*TAU/4,[dark,mid,lit]=palettesRGB[id];out.fill(0);
    for(let j=0;j<g.indices.length;j++){
      const i=g.indices[j],y=(i/W)|0,d=g.distances[j],a=g.angles[j],s=g.tangents[j],n=g.anchorY[j],m=g.anchorX[j];
      const wave=Math.sin(10*a+.59*d+2*p+n*.16),b=Math.sin(m*.31-p)+.55*Math.sin(n*.22+m*.09-3*p);
      const beta=id==='akuma_beta_beta';
      let w=9+3*(Math.sin(3*a+2*p)+.58*Math.sin(s-3*p))+2*Math.cos(11*a-p);
      const drip=(Math.sin(((y-Y+191)-n*.08)*.19-4*p)+1)/2;
      if(beta)w=7+6.7*Math.max(0,b)*(.5+drip);
      const detail=beta?clamp((.52-drip)*2.8)*Math.exp(-(((d-w*.62)/1.8)**2))*.67:Math.exp(-(((d-w*.68)/1.55)**2))*clamp(.31+.69*(wave>.12));
      const spec=beta?Math.exp(-(((d-2.6)/1.12)**2))*.57*clamp(.2+b):clamp((wave-.55)*2)*Math.exp(-(((d-2)/1.65)**2))*.58;
      const main=beta?.88*clamp(1.36-d/Math.max(5,w)):.9*clamp(1.10-d/Math.max(4,w));
      const flow=id==='akuma_mera_mera'?.21*Math.max(0,Math.sin((y-Y+191)*.27+t*11.7+Math.sin(a*3+t*2)*1.6))*d/(d+2):
        id==='akuma_hie_hie'?.16*Math.max(0,Math.sin(s*.63+t*3.9)+.38*Math.cos(d*.8-t*3)):
        id==='akuma_tori_phoenix'?.18*Math.max(0,Math.sin((y-Y+191)*.22+t*6.8+Math.cos(a*3))):
        id==='akuma_gura_gura'?.13*Math.max(0,Math.sin(s*.48+t*7)+.5*Math.cos(d*.88-t*6)):0;
      const gain=clamp(.17+detail*.72+flow);
      for(let k=0;k<3;k++){const c=dark[k]+(mid[k]-dark[k])*gain;out[i*4+k]=c+(lit[k]-c)*spec;}
      out[i*4+3]=255*Math.max(main,detail*.58);if(opacity)opacity[i]=out[i*4+3];
    }
  }
  function pixels(id,g,t){
    const out=new Uint8ClampedArray(N*4);if(has(id)&&g)bitmap(id,g,t,out,null);return out;
  }
  function motifs(c,id,g,t){
    const T=Math.sin;const lerp=(a,b,k)=>a+(b-a)*k;
    const cubic=(a,b,c,d,u)=>{const v=1-u;return v**3*a+3*v*v*u*b+3*v*u*u*c+u**3*d;};
    function path(points,color,alpha,width=0){
      if(alpha<=0)return;c.globalAlpha=clamp(alpha);c.beginPath();
      c.moveTo(...points[0]);for(let j=1;j<points.length;j++)c.lineTo(...points[j]);
      if(width){c.strokeStyle='#'+color;c.lineWidth=width;c.stroke();}
      else{c.closePath();c.fillStyle='#'+color;c.fill();}
    }
    for(const side of [-1,1]){
      const sample=side<0?g.left:g.right;
      function at(q,gap){const y=lerp(g.minY,g.maxY,q),y0=Math.floor(y);return [lerp(sample[y0],sample[Math.min(H-1,y0+1)],y-y0)+side*gap,y];}
      function transform(x,y,r,s,points){const a=Math.cos(r),b=Math.sin(r);return points.map(([u,v])=>[x+s*(a*side*u-b*v),y+s*(b*side*u+a*v)]);}
      if(id==='akuma_mera_mera'){
        for(let j=0;j<9;j++){
          const u=(t*.73+j/9+(side>0?.11:0))%1,p=pulse(u),[x,y]=at(.93-.81*u,3.6+1.4*p),h=7+10*p;
          const a=t*5.3+j*.81,k=h/22,p0=T(a)*2.9,q0=Math.cos(a*.7)*2.5;
          const mouth=(sign,rise,n)=>{
            const pts=[];
            for(let i=0;i<=n;i++){
              const u=sign>0?i/n:1-i/n,m=u*rise;
              const width=rise===1?3.6*(1-u)**.72+.8*T(Math.PI*u):2.4*(1-u)**.79;
              const cx=cubic(0,7,-1+p0,8+q0,m);
              pts.push([x+side*k*(cx+sign*width),y-m*h-(rise<1?1:0)]);
            }return pts;
          };
          path(mouth(1,1,20).concat(mouth(-1,1,20)),'bd3916',.53*p);
          path(mouth(1,.77,16).concat(mouth(-1,.77,16)),'ff8528',.74*p);
          path([[x+side*k*.9,y-1],[x+side*k*2.7,y-h*.26],[x+side*k*2.9,y-h*.50]],'ffdb90',.82*p,1);
        }
      }else if(id==='akuma_hie_hie'){
        [ .10,.24,.41,.61,.77,.93 ].forEach((q,j)=>{
          const [x,y]=at(q,3.2),p=t*2.6+j*1.4+(side>0?.68:0),s=5+3*(.5+.5*T(p));
          const a=transform(x,y,.18*T(p)*side,1,[[0,0],[2.4,-.54*s],[2.5+s*.2,-s],[3.5+s*.16,-.24*s],[2.3,1.1]]);
          path(a,'579fc7',.77);path([a[0],a[1],a[2]],'bfecff',.89);path([a[0],a[2]],'e5fcff',.87,1);
        });
      }else if(id==='akuma_tori_phoenix'){
        for(let j=0;j<6;j++){
          const u=(t*.49+j/6+(side>0?.095:0))%1,p=pulse(u),[x,y]=at(.97-.91*u,3.7+3*u);
          const poly=a=>transform(x,y,side*(.36+.28*T(t*3+u*3+j)),.76+.29*p,a);
          path(poly([[-2,7],[-1,2],[1,-3],[5,-7],[9,-9],[8,-5],[6,0],[3,3]]),'1277ba',.86*p);
          path(poly([[-2,7],[0,2],[3,-2],[7,-6],[7,-4],[4,0]]),'60cced',.86*p);
          path(poly([[5,-7],[9,-9],[8,-5],[6.6,-3.5],[6,-5.5]]),'e9a741',.86*p);
          path(poly([[7,-6],[9,-9]]),'ffdf85',.86*p,1);
        }
      }else if(id==='akuma_gura_gura'){
        [.12,.32,.52,.73,.91].forEach((q,j)=>{
          const u=(t*.53+j*.23+(side>0?.15:0))%1,p=pulse(u),[x,y]=at(q,2.5),l=5+5*p;
          const a=[[x,y],[x+side*l*.30,y+2],[x+side*l*.51,y-2],[x+side*l*.79,y],[x+side*l,y-4]];
          path(a,'a0a5cb',.77*p,2);path(a,'fbf8ff',.91*p,1);
          path([a[2],[x+side*l*.64,y-6],[x+side*l*.82,y-8]],'eeecff',.77*p,1);
        });
      }else if(id==='akuma_beta_beta'){
        for(let j=0;j<3;j++){
          const u=(t*.68+j/3+(side>0?.16:0))%1,p=T(Math.PI*u),[x,y]=at(.10+.86*u,0);
          const q=x+side*(5+4*p),b=y+8+5*p;
          path([[x+side,y-11],[q,y-9],[q+side*3,y+1],[q+side*2,b-3],[q,b],[q-side*3,b-3],[q-side*2,y+1]],'2e9e82',.75*p);
          path([[x+side*2,y-9],[q,y-7],[q+side,y+2],[q,b-3]],'a5f5c5',.76*p,1);
        }
      }else{
        for(let j=0;j<3;j++){
          const u=(t*.55+j/3+(side>0?.11:0))%1,p=T(Math.PI*u),[x,y]=at(.14+.69*u,0);
          const pts=Array.from({length:15},(_,i)=>[x+side*(i*.9+3*i/14*T(TAU*t+i*.37+j)),y-i*.9-2*T(i*.6+j)]);
          path(pts,'130a20',.93*p,6);path(pts.slice(2),'a36cda',.67*p,1);
          for(let h=0;h<2;h++){
            const b=(t*1.4+j*.27+h*.33)%1,a=T(Math.PI*b),px=x+side*(4+18*(1-b)),py=y-5-b*9+5*h;
            path([[px-2,py],[px,py-2],[px+2,py],[px,py+2]],'794aac',.57*a);
            path([[px-1,py],[px,py-1],[px+1,py],[px,py+1]],'120817',.86*a);
          }
        }
      }
    }
  }
  function createRenderer(makeCanvas){
    let surface,fx,detail,maskCanvas,sc,fc,dc,mc,raster,clip,lastClock=null;
    const lastEffects=new Map(),framePool=[];
    const cache=new Map();
    function init(){
      if(surface)return;
      surface=makeCanvas(W,H);fx=makeCanvas(W,H);detail=makeCanvas(W,H);maskCanvas=makeCanvas(W,H);
      sc=surface.getContext('2d',{willReadFrequently:true});fc=fx.getContext('2d');
      dc=detail.getContext('2d');mc=maskCanvas.getContext('2d');raster=fc.createImageData(W,H);clip=mc.createImageData(W,H);
    }
    function draw(ctx,id,x,y,seconds,scale,drawSubject,{reduced=false}={}){
      if(!has(id)||typeof drawSubject!=='function'||![x,y,seconds,scale].every(Number.isFinite)||scale<=0)return false;
      init();
      sc.clearRect(0,0,W,H);sc.save();sc.imageSmoothingEnabled=false;
      const k=K/scale;sc.scale(k,k);
      let drawn;
      try{drawn=drawSubject(sc,X/k,Y/k);}finally{sc.restore();}
      if(drawn===false)return false;
      const {mask,key}=ink(sc.getImageData(0,0,W,H).data);
      let g=cache.get(key);
      if(!g){
        g=build(mask);if(!g)return false;
        cache.set(key,g);if(cache.size>48)cache.delete(cache.keys().next().value);
      }
      const q=reduced?0:Math.floor(Math.max(0,seconds)*48);
      if(q!==lastClock){lastClock=q;lastEffects.clear();}
      const effectKey=key+':'+id;
      const prior=lastEffects.get(effectKey);
      const dx=x-X/k,dy=y-Y/k;
      ctx.save();ctx.imageSmoothingEnabled=false;
      if(reduced)ctx.globalAlpha*=.72;
      try{
        if(prior){ctx.drawImage(prior,dx,dy,W/k,H/k);return true;}
        const t=q/48;
        bitmap(id,g,t,raster.data,null);
        fc.clearRect(0,0,W,H);fc.putImageData(raster,0,0);
        dc.clearRect(0,0,W,H);dc.save();try{motifs(dc,id,g,t);}finally{dc.restore();}
        // Approved shared envelope for S fruits. Yami's dust and Beta's drops
        // retain their own outlying details. Never paint across the actor.
        clip.data.fill(0);const limited=id!=='akuma_beta_beta'&&id!=='akuma_yami_yami';
        if(limited){
          for(const i of g.indices){
            const v=Math.min(255,raster.data[i*4+3]*4.5);if(!v)continue;
            const x=i%W,y=(i/W)|0;
            for(let a=Math.max(0,y-2);a<=Math.min(H-1,y+2);a++)for(let b=Math.max(0,x-2);b<=Math.min(W-1,x+2);b++){
              const n=a*W+b;if(!g.mask[n]&&v>clip.data[n*4+3])clip.data[n*4+3]=v;
            }
          }
        }else for(let i=0;i<N;i++)clip.data[i*4+3]=g.mask[i]?0:255;
        mc.putImageData(clip,0,0);
        dc.save();dc.globalCompositeOperation='destination-in';dc.drawImage(maskCanvas,0,0);dc.restore();
        fc.drawImage(detail,0,0);
        ctx.drawImage(fx,dx,dy,W/k,H/k);
        // Only cache additional same-frame surfaces when a second view needs them.
        if(lastEffects.size<6){
          const i=lastEffects.size,snapshot=framePool[i]??(framePool[i]=makeCanvas(W,H)),c=snapshot.getContext('2d');
          c.clearRect(0,0,W,H);c.drawImage(fx,0,0);lastEffects.set(effectKey,snapshot);
        }
        return true;
      }finally{ctx.restore();}
    }
    return {draw};
  }
  const renderer=createRenderer((w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;});
  const api=Object.freeze({ids,has,sample:Object.freeze({W,H,X,Y,K}),geometry,envelope,pixels,createRenderer,draw:renderer.draw});
  root.MareFruitBodyAura=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
