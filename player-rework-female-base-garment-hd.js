(function(root){'use strict';
function create({makeCanvas,vendor,index}={}){
 if(!makeCanvas||!vendor?.compositor||index?.schema!=='female-compatible-base-garment-v1')throw Error('Missing registered base garment dependencies');
 const cache=new Map(),prefix=index.sourcePrefix||'tools/rework-female-shared-base/assets/';
 const name=l=>l.id.replace(/^base:/,'');
 const get=(images,sha)=>images.get(sha)||images.get(prefix+sha+'.png')||images.get('tools/rework-base-hd/assets/'+sha+'.png')||images.get('tools/rework-modular-outfits-hd/assets/'+sha+'.png');
 const source=(l,f)=>l.frames?.[f]||l.source;
 function approved(record){
  const d=record.pack.directions[record.direction];return index.directions[record.direction].approved?.find(r=>r.action===record.action&&r.mirrorX===!!record.mirrorX&&r.pack.frame.width===record.pack.frame.width&&r.pack.pivot.x===record.pack.pivot.x&&r.pack.pivot.y===record.pack.pivot.y&&r.pack.directions[record.direction].clip.frames===d.clip.frames&&r.pack.directions[record.direction].poses.every((p,f)=>['NECK','HIP'].every(k=>p[k]?.x===d.poses[f]?.[k]?.x&&p[k]?.y===d.poses[f]?.[k]?.y)));
 }
 function requiredFiles(record,{frame}={}){
  const saved=approved(record);if(saved){const layers=saved.pack.directions[record.direction].layers;return [...new Set(layers.flatMap(l=>frame===undefined?l.frames||[l.source]:[source(l,frame)]))].map(s=>prefix+s+'.png');}
  const ref=index.directions[record.direction],md=ref.male.pack.directions[record.direction];
  return [...new Set([ref.female.source,...md.layers.filter(l=>name(l)==='torso').map(l=>source(l,0))])].map(s=>prefix+s+'.png');
 }
 const pixels=c=>c.getContext('2d').getImageData(0,0,c.width,c.height);
 function cleanTemplate(ref,images){
  const sha=ref.female.source;if(cache.has(sha))return cache.get(sha);
  const image=get(images,sha);if(!image)throw Error('Missing original female garment '+sha);
  const c=makeCanvas(512,512),ctx=c.getContext('2d');ctx.drawImage(image,0,0);const p=pixels(c),seen=new Uint8Array(512*512);let largest=[];
  const isCloth=i=>{const j=i*4,R=p.data[j],G=p.data[j+1],B=p.data[j+2];return p.data[j+3]>128&&R-G<=42&&G-B<=42&&R-B<=80;};
  for(let seed=0;seed<seen.length;seed++)if(!seen[seed]&&isCloth(seed)){
   const component=[seed];seen[seed]=1;for(let k=0;k<component.length;k++){const i=component[k],x=i%512,y=Math.floor(i/512);for(const n of [x?i-1:-1,x<511?i+1:-1,y?i-512:-1,y<511?i+512:-1])if(n>=0&&!seen[n]&&isCloth(n)){seen[n]=1;component.push(n);}}
   if(component.length>largest.length)largest=component;
  }
  const keep=new Uint8Array(seen.length);for(const i of largest)keep[i]=1;
  let left=512,top=512,right=0,bottom=0;
  for(let i=0;i<keep.length;i++)if(keep[i]){left=Math.min(left,i%512);right=Math.max(right,i%512+1);top=Math.min(top,Math.floor(i/512));bottom=Math.max(bottom,Math.floor(i/512)+1);}else p.data.fill(0,i*4,i*4+4);
  ctx.putImageData(p,0,0);const result={canvas:c,bounds:{left,top,right,bottom,width:right-left,height:bottom-top}};cache.set(sha,result);return result;
 }
 function renderLayers(record,layers,images,frame){
  const p=record.pack,d=p.directions[record.direction],c=makeCanvas(p.frame.width*4,p.frame.height*4),ctx=c.getContext('2d');ctx.imageSmoothingEnabled=false;
  const map=new Map();for(const l of layers){const s=source(l,frame),im=get(images,s);if(!im)throw Error('Missing base garment body mask '+s);map.set(s,im);}
  const q={...p,directions:{[record.direction]:{...d,layers}}};
  if(record.mirrorX){ctx.translate(c.width,0);ctx.scale(-1,1);}
  const mirrored=new Set([...(record.mirrorLayerIDs||[]),...(record.preMirroredLayers||[])]);
  if(mirrored.size){for(const op of vendor.compositor.plan(q,record.direction,frame)){const layer=layers.find(l=>l.id===op.id);ctx.save();if(mirrored.has(op.id)){ctx.translate(p.pivot.x*8,0);ctx.scale(-1,1);}vendor.compositor.render(ctx,{...q,directions:{[record.direction]:{...d,layers:[layer]}}},map,{direction:record.direction,frame,density:4,clear:false});ctx.restore();}}
  else vendor.compositor.render(ctx,q,map,{direction:record.direction,frame,density:4});return c;
 }
 function bbox(c){const a=pixels(c).data;let l=c.width,t=c.height,r=0,b=0;for(let i=0;i<a.length;i+=4)if(a[i+3]>128){const p=i/4,x=p%c.width,y=Math.floor(p/c.width);l=Math.min(l,x);r=Math.max(r,x+1);t=Math.min(t,y);b=Math.max(b,y+1);}return {left:l,top:t,right:r,bottom:b,width:r-l,height:b-t};}
 function compose(record,images,{frame=0}={}){
  const saved=approved(record);if(saved)return renderLayers({...saved,id:record.id,direction:record.direction},saved.pack.directions[record.direction].layers,images,frame);
  const p=record.pack,d=p.directions[record.direction],ref=index.directions[record.direction],template=cleanTemplate(ref,images),W=p.frame.width*4,H=p.frame.height*4;
  const bodyLayers=d.layers.filter(l=>['body','pants','foreground','underArms'].includes(l.slot)),torsoLayers=bodyLayers.filter(l=>name(l)==='torso');
  const body=renderLayers(record,bodyLayers,images,frame),bodyPixels=pixels(body),mask=makeCanvas(W,H),mx=mask.getContext('2d');mx.imageSmoothingEnabled=false;
  if(torsoLayers.length){mx.drawImage(renderLayers(record,torsoLayers,images,frame),0,0);}
  else{
   const m=ref.male,md=m.pack.directions[m.direction],mask0=renderLayers(m,md.layers.filter(l=>name(l)==='torso'),images,0),rest=md.rest,pose=d.poses[frame];
   const map=(r,point)=>r.mirrorX?{x:r.pack.frame.width-point.x,y:point.y}:point;
   const sourceNeck=map(m,rest.NECK),sourceHip=map(m,rest.HIP),targetNeck=map(record,pose.NECK),targetHip=map(record,pose.HIP);
   const transform=vendor.compositor.bone(sourceNeck,sourceHip,targetNeck,targetHip);mx.save();mx.scale(4,4);mx.transform(...transform);mx.drawImage(mask0,0,0,m.pack.frame.width,m.pack.frame.height);mx.restore();
  }
  const initialBounds=bbox(mask),underbodyLayer=bodyLayers.find(l=>name(l)==='underbody'),pantsLayers=bodyLayers.filter(l=>l.slot==='pants');
  let waist=initialBounds.bottom;
  if(pantsLayers.length){const pp=pixels(renderLayers(record,pantsLayers,images,frame)).data;for(let y=0;y<H;y++){let n=0;for(let x=0;x<W;x++){const i=(y*W+x)*4;if(pp[i+3]>128&&pp[i+2]>pp[i]+6&&pp[i+2]>pp[i+1])n++;}if(n>=8){waist=y+2;break;}}}
  // In back-facing attacks the hand/forearm panels are facing away. Their
  // segmented cut-outs must not carve holes through the visible shirt/back.
  // The authored underbody is its complete, same-frame silhouette.
  if(underbodyLayer){const donor=renderLayers(record,[underbodyLayer],images,frame),dp=pixels(donor).data,mp=pixels(mask);for(let y=initialBounds.top;y<Math.max(initialBounds.bottom,waist);y++)for(let x=initialBounds.left;x<initialBounds.right;x++){
    const i=(y*W+x)*4;if((record.direction==='north'||y>=initialBounds.bottom)&&dp[i+3])mp.data.set(dp.subarray(i,i+4),i);
   }mx.putImageData(mp,0,0);}
  if(waist>initialBounds.bottom){const mp=pixels(mask);for(let y=initialBounds.bottom;y<waist;y++)for(let x=initialBounds.left;x<initialBounds.right;x++){const i=(y*W+x)*4;if(bodyPixels.data[i+3])mp.data.set(bodyPixels.data.subarray(i,i+4),i);}mx.putImageData(mp,0,0);}
  const bounds=bbox(mask),tb=template.bounds,placed=makeCanvas(W,H),cx=placed.getContext('2d');cx.imageSmoothingEnabled=false;
  if(bounds.width<=0||bounds.height<=0)throw Error('Missing authored torso mask');
  // The garment is registered to the actual visible torso mask. This avoids
  // copying an absolute BODY NECK coordinate from a differently padded rig.
  cx.drawImage(template.canvas,tb.left,tb.top,tb.width,tb.height,bounds.left,bounds.top,bounds.width,bounds.height+2);
  const mp=pixels(mask).data,garment=pixels(placed),gp=garment.data;
  for(let i=0;i<gp.length;i+=4){if(mp[i+3]<128||bodyPixels.data[i+3]!==255)gp.fill(0,i,i+4);}
  cx.putImageData(garment,0,0);
  // A standalone overlay never changes the receiving body's exterior alpha.
  placed.garmentRegistration={source:ref.female.source,bodyRecord:record.id,frame,torsoBounds:bounds,usedNativeTorsoMask:!!torsoLayers.length,bodySilhouettePreserved:true};
  return placed;
 }
 return {requiredFiles,compose};
}
const api={create};root.MareFemaleBaseGarmentHD=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
