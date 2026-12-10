(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else root.KaizokuSeaKingRig=factory();
})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  // Raster landmarks in the first idle cell. The 85-row neck is the only
  // flexible part; the head is rigid and the coiled body stays at its pivot.
  const muzzle=Object.freeze({x:394,y:154}),pivot=Object.freeze({x:226,y:417});
  const first=190,last=275,width=664,height=480;
  const center=[181,195,193,202,225,232,245,250];
  const rows=[190,200,212,225,242,250,267,275];
  const power=[0,-.025,-.055,-.08,.12,.62,1,1,.58,.32,.095,0];
  const frameMs=[90,90,95,75,55,45,85,75,70,65,65,85];
  const blend=(a,b,t)=>a+(b-a)*t;
  function strength(elapsed){
    let t=Math.max(0,elapsed);
    for(let i=0;i<frameMs.length;i++){
      if(t<frameMs[i]){
        if(i===6)return 1;
        const u=t/frameMs[i],s=u*u*(3-2*u);
        return blend(power[i],power[i+1]??0,s);
      }
      t-=frameMs[i];
    }
    return 0;
  }
  function neutral(y){
    let i=1;
    while(i<rows.length-1&&y>rows[i])i++;
    return center[i-1]+(center[i]-center[i-1])*(y-rows[i-1])/(rows[i]-rows[i-1]);
  }
  function pose(attack,elapsed){
    const s=strength(elapsed);
    const direction=attack.facing==='west'?-1:1;
    const dx=s*(pivot.x+direction*(attack.point.x-attack.origin.x)-muzzle.x);
    const dy=s*(pivot.y+attack.point.y-attack.origin.y-muzzle.y);
    const angle=Math.max(0,s)*(0.11+attack.cell.y*.085);
    const cos=Math.cos(angle),sin=Math.sin(angle);
    const headX=center[0]-muzzle.x,headY=first-muzzle.y;
    const p0=[muzzle.x+dx+cos*headX-sin*headY,muzzle.y+dy+sin*headX+cos*headY];
    const p3=[center.at(-1),last];
    const bend=Math.max(0,Math.min(1,s));
    const reach=Math.hypot(dx,dy);
    // Keep the tangents vertical at both seams. The S shape makes the neck
    // visibly bend toward low and diagonal tiles without scaling the head.
    const p1=[p0[0]+(p3[0]-p0[0])*.41,p0[1]+(p3[1]-p0[1])*.38+18];
    const p2=[p3[0]+(p0[0]-p3[0])*.28,p3[1]-30-Math.min(55,reach*.15)];
    function sample(t){
      const u=1-t,y=first+(last-first)*t;
      const tail=1-t*t*(3-2*t);
      const x0=neutral(y)+(p0[0]-center[0])*tail,y0=y+(p0[1]-first)*tail;
      return [
        blend(x0,u*u*u*p0[0]+3*u*u*t*p1[0]+3*u*t*t*p2[0]+t*t*t*p3[0],bend),
        blend(y0,u*u*u*p0[1]+3*u*u*t*p1[1]+3*u*t*t*p2[1]+t*t*t*p3[1],bend)
      ];
    }
    function strip(t){
      const point=sample(t);
      const a=sample(Math.max(0,t-.01)),b=sample(Math.min(1,t+.01));
      const vx=b[0]-a[0],vy=b[1]-a[1],length=Math.hypot(vx,vy);
      let cross=length>1e-6?[vy/length,-vx/length]:[1,0];
      // The rigid pieces touch the first and last scanline, even in a fast cast.
      if(t===1)cross=[1,0];
      return {point,cross};
    }
    return {dx,dy,angle,strip,mouth:{x:attack.origin.x+direction*(muzzle.x+dx-pivot.x),y:attack.origin.y+muzzle.y+dy-pivot.y}};
  }
  function draw(c,img,attack,elapsed){
    const p=pose(attack,elapsed);
    c.save();
    c.translate(attack.origin.x,attack.origin.y);
    if(attack.facing==='west')c.scale(-1,1);
    c.translate(-pivot.x,-pivot.y);
    c.imageSmoothingEnabled=false;
    if(strength(elapsed)===0){
      c.drawImage(img,0,0,width,height,0,0,width,height);
      c.restore();
      return p.mouth;
    }
    c.drawImage(img,0,last,width,height-last,0,last,width,height-last);
    // Use a continuous triangle mesh; adjacent slices share their vertices.
    // Taper the bending section slightly under tension while keeping seams full width.
    const segments=24,x0=121,x1=304;
    function vertex(t,x){
      const r=p.strip(t),y=first+(last-first)*t;
      const power=Math.max(0,strength(elapsed));
      const taper=1-.49*Math.sin(Math.PI*t)*power-.3*(1-t)**4*power;
      const inset=(x-neutral(y))*taper;
      return [r.point[0]+r.cross[0]*inset,r.point[1]+r.cross[1]*inset];
    }
    function tri(A,B,C,ax,ay,bx,by,cx,cy){
      const ux=bx-ax,uy=by-ay,vx=cx-ax,vy=cy-ay,det=ux*vy-uy*vx;
      const r=B[0]-A[0],s=B[1]-A[1],t=C[0]-A[0],u=C[1]-A[1];
      const a=(r*vy-t*uy)/det,b=(s*vy-u*uy)/det;
      const d=(t*ux-r*vx)/det,e=(u*ux-s*vx)/det;
      if(Math.abs(a*e-b*d)<.00001)return;
      c.save();c.beginPath();c.moveTo(...A);c.lineTo(...B);c.lineTo(...C);c.closePath();c.clip();
      c.transform(a,b,d,e,A[0]-a*ax-d*ay,A[1]-b*ax-e*ay);
      c.drawImage(img,x0,first,x1-x0,last-first,x0,first,x1-x0,last-first);
      c.restore();
    }
    for(let i=segments-1;i>=0;i--){
      const t=i/segments,u=(i+1)/segments;
      const y=first+(last-first)*t,z=first+(last-first)*u;
      const a=vertex(t,x0),b=vertex(t,x1),d=vertex(u,x0),e=vertex(u,x1);
      tri(a,b,d,x0,y,x1,y,x0,z);tri(b,e,d,x1,y,x1,z,x0,z);
    }
    c.translate(muzzle.x+p.dx,muzzle.y+p.dy);
    c.rotate(p.angle);
    c.drawImage(img,0,0,width,first+7,-muzzle.x,-muzzle.y,width,first+7);
    c.restore();
    return p.mouth;
  }
  return Object.freeze({pose,draw,pivot,muzzle,strength});
});
