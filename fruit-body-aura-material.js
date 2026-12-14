'use strict';
/* Shared material recipe for adaptive passive auras: offline WebP fields and runtime reconstruction. */
((root) => {
const W = 320, H = 252, PAD = 18, FRAMES = 144, TAU = Math.PI * 2;
const materials = Object.freeze({
    akuma_yami_yami: Object.freeze({ name: 'Yami', dark: '160c25', mid: '8355b2', light: 'bb92df', opacity: .90 }),
    akuma_mera_mera: Object.freeze({ name: 'Mera', dark: 'ae310b', mid: 'ff882b', light: 'ffdda1', opacity: .90 }),
    akuma_hie_hie: Object.freeze({ name: 'Hie', dark: '28516c', mid: '75bfd8', light: 'dcf8ff', opacity: .66 }),
    akuma_beta_beta: Object.freeze({ name: 'Beta', dark: '18543d', mid: '3faa7e', light: 'b2edbe', opacity: .84 }),
    akuma_gura_gura: Object.freeze({ name: 'Gura', dark: '4a4169', mid: 'b0a7d1', light: 'f7f0ff', opacity: .77 }),
    akuma_tori_phoenix: Object.freeze({ name: 'Fênix', dark: '14549d', mid: '30caed', light: 'c5fcff', opacity: .88 })
  });
const ids = Object.freeze(Object.keys(materials));
function field(x, y, p, direction = 1) {
    const a = x * .81 + y * 1.13 + direction * p;
    const b = x * 1.73 - y * .57 + direction * p * 2 + 2.37;
    const warp = .62 * Math.sin(x * .53 - y * .77 - p + .8);
    return .5 + .5 * (
      .52 * Math.sin(a + warp) +
      .29 * Math.sin(b + .36 * Math.sin(a - p)) +
      .19 * Math.sin(x * 3.17 + y * 1.71 + direction * p * 3 + 4.16)
    );
  }
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const u = clamp((v - a) / (b - a)); return u * u * (3 - 2 * u); };
const mix = (a, b, t) => a + (b - a) * t;
const rgb = (s) => [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16));

// Exact squared distances of this raster silhouette: only 121 scalar values.
const squared = Array.from(new Set(Array.from({length: 19}, (_, y) =>
  Array.from({length: 19}, (_, x) => x*x+y*y)).flat().filter(n => n <= PAD*PAD))).sort((a,b) => a-b);
const distances = Float32Array.from(squared, Math.sqrt);
const distanceIds = new Int16Array(PAD*PAD + 1).fill(-1);
squared.forEach((n,i) => { distanceIds[n] = i; });
const DC = distances.length;

function parameters(id, nx, ny, p) {
  if (id === 'akuma_yami_yami') {
    return [field(nx*.13, ny*.087, p, -1), field(nx*.21+1.3*Math.sin(ny*.032+p), ny*.13, p, 1), 0];
  }
  if (id === 'akuma_mera_mera') {
    const lift=field(nx*.25,ny*.084,p,1);
    return [lift,field(nx*.43+.55*Math.sin(ny*.06+p),ny*.15,p*2,1),.5+.5*Math.sin(ny*.17+p*4+1.7*lift+nx*.052)];
  }
  if (id === 'akuma_hie_hie') {
    return [field(nx*.105,ny*.074,p,1),field(nx*.17+.7*Math.cos(ny*.029-p),ny*.11,p,-1),0];
  }
  if (id === 'akuma_beta_beta') {
    const flow=field(nx*.09,ny*.055,p,-1);
    const thickness=.5+.5*Math.sin(ny*.09-p*2+.75*Math.sin(nx*.14+p));
    return [thickness**.9*(.55+.45*flow),flow,smooth(.24,.83,field(nx*.11,ny*.075,p,-1))];
  }
  if (id === 'akuma_gura_gura') {
    return [field(nx*.11,ny*.095,p,1),.5+.5*Math.sin(ny*.093-p*2+1.1*Math.sin(nx*.06-p)),0];
  }
  const rise=field(nx*.19+.6*Math.sin(ny*.032+p),ny*.06,p,1);
  return [rise,field(nx*.29,ny*.11+.5*Math.sin(nx*.07-p),p,1),.5+.5*Math.sin(ny*.13+p*2+nx*.09+2*rise)];
}

function dimensions(stepX=2,stepY=4) {
  return {stepX,stepY,fw:Math.ceil(W/stepX)+1,fh:Math.ceil((H+PAD)/stepY)+1};
}

function generateField(id, frame, stepX=2, stepY=4) {
  const cfg=dimensions(stepX,stepY), {fw,fh}=cfg;
  const data=new Uint8ClampedArray(fw*fh*3),p=((frame%FRAMES)+FRAMES)%FRAMES/FRAMES*TAU;
  for(let y=0;y<fh;y++)for(let x=0;x<fw;x++) {
    const v=parameters(id,x*stepX-160,y*stepY-PAD,p),i=(y*fw+x)*3;
    data[i]=clamp(v[0])*255;data[i+1]=clamp(v[1])*255;data[i+2]=clamp(v[2])*255;
  }
  // RGB payload; exported images MUST be opaque. Never store coefficients in
  // alpha, because Canvas premultiplication would corrupt the other channels.
  return {...cfg,data,frame,id,width:fw,height:fh,channels:3,frames:1,cols:1,rows:1};
}

function generateAtlas(id, stepX=2, stepY=4) {
  const cfg=dimensions(stepX,stepY),{fw,fh}=cfg,cols=12,rows=12;
  const width=fw*cols,height=fh*rows,data=new Uint8Array(width*height*3);
  for(let frame=0;frame<FRAMES;frame++) {
    const f=generateField(id,frame,stepX,stepY),fx=(frame%cols)*fw,fy=Math.floor(frame/cols)*fh;
    for(let y=0;y<fh;y++) data.set(f.data.subarray(y*fw*3,(y+1)*fw*3),((fy+y)*width+fx)*3);
  }
  return {...cfg,width,height,cols,rows,frames:FRAMES,channels:3,data,id};
}

const weightTables = new Map();
function interpolationWeights(stepX,stepY) {
  const key=stepX+':'+stepY;
  if(weightTables.has(key))return weightTables.get(key);
  const weights=new Float32Array(stepX*stepY*4);
  for(let y=0;y<stepY;y++)for(let x=0;x<stepX;x++) {
    const tx=x/stepX,ty=y/stepY,i=(y*stepX+x)*4;
    weights[i]=(1-tx)*(1-ty);weights[i+1]=tx*(1-ty);weights[i+2]=(1-tx)*ty;weights[i+3]=tx*ty;
  }
  weightTables.set(key,weights);return weights;
}

function compileGeometry(g, stepX=2,stepY=4) {
  const {fw,fh}=dimensions(stepX,stepY),n=g.indices.length;
  const sampleX=new Uint16Array(n),sampleY=new Uint16Array(n),weightCode=new Uint8Array(n),dIndex=new Uint8Array(n),gutters=new Float32Array(n);
  const weights=interpolationWeights(stepX,stepY);
  for(let j=0;j<n;j++) {
    const i=g.indices[j],x=i%W,y=(i/W)|0,d=g.distances[j];
    const yy=y-g.minY+PAD;
    sampleX[j]=Math.floor(x/stepX);sampleY[j]=Math.floor(yy/stepY);
    weightCode[j]=(yy%stepY)*stepX+(x%stepX);
    const did=distanceIds[Math.round(d*d)];if(did<0)throw Error('Unknown raster distance '+d);dIndex[j]=did;
    gutters[j]=smooth(g.maxY+7,g.maxY+1,y)*smooth(18,15,d)*clamp(Math.min(x-2,W-3-x,y-2,H-3-y)/3);
  }
  return {points:g.indices,sampleX,sampleY,weightCode,weights,dIndex,gutters,n,fw,fh,stepX,stepY};
}

function makeTables(id) {
  const hasSecondary=id==='akuma_yami_yami'||id==='akuma_beta_beta'||id==='akuma_gura_gura';
  const primary=new Float32Array(DC*256),secondary=new Float32Array(hasSecondary?DC*256:0),core=new Float32Array(DC);
  const scalarA=new Float32Array(256),scalarB=new Float32Array(256),unit=Float32Array.from({length:256},(_,i)=>i/255);
  for(let q=0;q<256;q++) {
    const v=q/255;
    if(id==='akuma_yami_yami'){scalarA[q]=smooth(.36,.82,v);scalarB[q]=smooth(.08,.75,v);}
    else if(id==='akuma_hie_hie')scalarA[q]=smooth(.24,.81,v);
    else if(id==='akuma_tori_phoenix')scalarA[q]=smooth(.68,.95,v);
    for(let di=0;di<DC;di++) {
      const d=distances[di],at=di*256+q;let width;
      if(id==='akuma_yami_yami') {
        width=8.8+7.1*smooth(.15,.86,v);primary[at]=Math.exp(-((d/width)**1.75));secondary[at]=Math.exp(-((d-width*.65)**2)/15);core[di]=Math.exp(-d*.19);
      } else if(id==='akuma_mera_mera') {
        width=6.1+8.9*smooth(.12,.90,v)**1.55;primary[at]=Math.exp(-((d/width)**1.75));core[di]=Math.exp(-d*.16);
      } else if(id==='akuma_hie_hie') {
        width=8.5+5.6*v;primary[at]=Math.exp(-((d/width)**1.45));core[di]=Math.exp(-d*.37);
      } else if(id==='akuma_beta_beta') {
        width=4.8+9.5*v;primary[at]=Math.exp(-((d/width)**2.65));secondary[at]=Math.exp(-((d-width*.63)**2)/5);core[di]=Math.exp(-d*.18);
      } else if(id==='akuma_gura_gura') {
        primary[at]=Math.exp(-((d/(10+4*v))**1.5));secondary[at]=Math.exp(-((d-(1.5+7*v))**2)/11.5);core[di]=Math.exp(-d*.31);
      } else {
        width=6.6+8.7*smooth(.13,.9,v)**1.3;primary[at]=Math.exp(-((d/width)**1.65));core[di]=Math.exp(-d*.17);
      }
    }
  }
  const material=materials[id];
  return {primary,secondary,core,scalarA,scalarB,unit,dark:rgb(material.dark),mid:rgb(material.mid),light:rgb(material.light),opacity:material.opacity};
}

// Runtime-shaped reconstruction: reads RGB fields, then simple table lookups,
// interpolation and arithmetic. No trigonometry, noise, pow or exp in this loop.
function reconstruct(out, id, compiled, f, tables, strength=1, frame=0) {
  out.fill(0);
  const {points,sampleX,sampleY,weightCode,weights,dIndex,gutters,n}=compiled;
  const {primary,secondary,core,scalarA,scalarB,unit,dark,mid,light,opacity}=tables;
  const src=f.data,channels=f.channels||3,rowStride=f.width*channels;
  const frameNumber=((frame%(f.frames||1))+(f.frames||1))%(f.frames||1),cols=f.cols||1;
  const frameX=(frameNumber%cols)*f.fw,frameY=Math.floor(frameNumber/cols)*f.fh;
  const base=(frameY*f.width+frameX)*channels;
  for(let j=0;j<n;j++) {
    const ix=base+sampleY[j]*rowStride+sampleX[j]*channels,wi=weightCode[j]*4,w0=weights[wi],w1=weights[wi+1],w2=weights[wi+2],w3=weights[wi+3];
    const r=Math.round(src[ix]*w0+src[ix+channels]*w1+src[ix+rowStride]*w2+src[ix+rowStride+channels]*w3);
    const g=Math.round(src[ix+1]*w0+src[ix+channels+1]*w1+src[ix+rowStride+1]*w2+src[ix+rowStride+channels+1]*w3);
    const b=Math.round(src[ix+2]*w0+src[ix+channels+2]*w1+src[ix+rowStride+2]*w2+src[ix+rowStride+channels+2]*w3);
    const di=dIndex[j],offset=di*256,rv=unit[r],gv=unit[g],bv=unit[b],body=primary[offset+r],inner=core[di],d=distances[di];
    let alpha=0,tone=0,shine=0,warmth=0;
    if(id==='akuma_yami_yami') {
      alpha=Math.max(.54*inner,body*(.61+.39*gv)*.94);tone=.31+.47*gv+.09*(d/18);shine=.18*scalarA[r]*scalarB[g]*secondary[offset+r];
    } else if(id==='akuma_mera_mera') {
      alpha=inner*.61+body*(.34+.22*gv);tone=.67+.30*rv;shine=.63*inner+.39*bv*bv*body*(1-d/24);
    } else if(id==='akuma_hie_hie') {
      alpha=body*(.38+.28*gv)+inner*.16;tone=.50+.30*rv;shine=.41*inner+.25*scalarA[g]*body;
    } else if(id==='akuma_beta_beta') {
      alpha=inner*.37+body*.56;tone=.40+.34*gv;shine=secondary[offset+r]*(.045+.76*bv*bv)+inner*.075;
    } else if(id==='akuma_gura_gura') {
      const pressure=secondary[offset+g];alpha=body*(.39+.40*pressure)+inner*.17;tone=.62+.24*rv;shine=.57*pressure*body+.13*inner;
    } else {
      alpha=inner*.59+body*(.33+.23*gv);tone=.65+.30*rv;shine=.47*inner+.39*gv*gv*body;warmth=scalarA[b]*(.4+.6*gv)*.77*inner*body;
    }
    alpha=clamp(alpha*opacity*strength*gutters[j]);if(alpha<.012)continue;
    tone=clamp(tone);shine=clamp(shine);const at=points[j]*4;
    for(let k=0;k<3;k++){let channel=mix(mix(dark[k],mid[k],tone),light[k],shine);if(warmth)channel=mix(channel,[245,198,109][k],warmth);out[at+k]=channel;}
    out[at+3]=alpha*255;
  }
  return out;
}

const api=Object.freeze({ids,materials,sample:Object.freeze({W,H,X:160,Y:213,K:1.54}),period:3,fps:48,frames:FRAMES,stepX:2,stepY:4,dimensions,parameters,generateField,generateAtlas,compileGeometry,makeTables,reconstruct,distanceValues:DC});
root.MareFruitAuraMaterial=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
