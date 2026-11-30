/* Original female identity on signed South/profile weapon composites.
   All native material validation finishes before this isolated adapter. */
(function(root){'use strict';
function signature(r){return JSON.stringify({item:r.item,body:r.body,direction:r.direction,density:r.density,nativeCanvas:r.nativeCanvas,pivot:r.pivot,timeline:r.timeline,fps:r.fps,renderOffsetPhysical:r.renderOffsetPhysical??null,sourceRasterPadding:r.sourceRasterPadding??null,states:r.states.map(s=>({state:s.state,layers:s.layers,attachment:s.attachment??null,bodyPatch:s.bodyPatch??null,canvasRoundingPatch:s.canvasRoundingPatch??null,staffNorthRanks:s.staffNorthRanks??null,staffSouthRanks:s.staffSouthRanks??null}))});}
function create({makeCanvas,index,baseIndex}={}){
 if(typeof makeCanvas!=='function'||index?.schema!=='female-atomic-weapons-v1'||!baseIndex?.records)throw Error('Female atomic weapon dependencies missing');
 const registered=new Map();for(const row of index.records||[])for(const signed of row.signatures||[])registered.set(signed,row);
 const necks={};for(const direction of ['south','east','west']){
  const r=baseIndex.records.find(r=>r.body==='female'&&r.action==='idle'&&r.direction===direction&&r.hairStyle==='original');
  necks[direction]=r?.pack?.directions?.[direction]?.rest?.NECK;if(!necks[direction])throw Error('Missing original female head anchor '+direction);
 }
 const prefix=index.sourcePrefix||'tools/rework-female-shared-base/assets/',path=sha=>prefix+sha+'.png',image=(images,sha)=>images.get(path(sha))||images.get(sha);
 function resolve(source){
  if(source?.body!=='male'||source.direction==='north'||source.hdKind!=='weapon'||!Array.isArray(source.states))return null;
  return registered.get(signature(source))||null;
 }
 function requiredFiles(reg,{frame}={}){
  if(!reg)return [];const rows=frame===undefined?reg.frames:[reg.frames[frame]];if(rows.some(r=>!r))throw Error('Unregistered female atomic weapon frame');
  return [...new Set(rows.flatMap(r=>[r.headMask,r.garment,r.foregroundMask,...Object.values(r.foreground||{})]).filter(Boolean))].map(path);
 }
 function compose(reg,canvas,parts,images,{frame=0,look={},needsBaseGarment=true,nativeHelmet=null}={}){
  const row=reg?.frames?.[frame];if(!row||canvas?.width!==reg.nativeCanvas[0]||canvas.height!==reg.nativeCanvas[1])throw Error('Female atomic weapon geometry differs from its signed source');
  if(!['faceNeck','hairFront','hairRear'].every(k=>parts?.[k]?.width===512&&parts[k].height===512))throw Error('Female atomic weapons require original 512px identity tiles');
  const W=canvas.width,H=canvas.height,output=makeCanvas(W,H),ctx=output.getContext('2d');ctx.imageSmoothingEnabled=false;ctx.drawImage(canvas,0,0);
  const p=ctx.getImageData(0,0,W,H),sc=makeCanvas(W,H),sx=sc.getContext('2d');
  const read=sha=>{const im=image(images,sha);if(im?.width!==W||im.height!==H)throw Error('Missing signed female atomic weapon asset '+sha);sx.clearRect(0,0,W,H);sx.drawImage(im,0,0);return sx.getImageData(0,0,W,H).data;};
  const mask=read(row.headMask),cloth=needsBaseGarment?read(row.garment):null;let foreground;
  if(row.foreground){const sha=row.foreground[look.skin];if(!sha)throw Error('Missing atomic foreground palette '+look.skin);foreground=read(sha);}
  else {const own=read(row.foregroundMask);foreground=new Uint8ClampedArray(p.data.length);for(let i=0;i<own.length;i+=4)if(own[i+3])foreground.set(p.data.subarray(i,i+4),i);}
  if(nativeHelmet){
   if(nativeHelmet.width!==W||nativeHelmet.height!==H)throw Error('Native helmet changed atomic receiving plane');
   sx.clearRect(0,0,W,H);sx.drawImage(nativeHelmet,0,0);
   const upper=makeCanvas(W,H),uc=upper.getContext('2d'),ink=uc.createImageData(W,H);ink.data.set(foreground);uc.putImageData(ink,0,0);
   sx.drawImage(upper,0,0);foreground=sx.getImageData(0,0,W,H).data;upper.width=1;
  }
  let removed=0,dressed=0;
  for(let i=0;i<p.data.length;i+=4){
   if(mask[i+3]){p.data.set(foreground.subarray(i,i+4),i);removed++;}
   else if(cloth?.[i+3]&&p.data[i+3]){
    // Replace the body material behind native foreground. Preserve its source
    // alpha and the exact foreground contribution (weapon, glove, or hand).
    const a=p.data[i+3],g=Math.min(a,foreground[i+3]);
    if(g<a){for(let k=0;k<3;k++)p.data[i+k]=Math.round((cloth[i+k]*(a-g)+foreground[i+k]*g)/a);dressed++;}
   }
  }
  if(needsBaseGarment&&!dressed)throw Error('Female atomic base garment did not cover its registered body');
  ctx.putImageData(p,0,0);
  const neck=necks[reg.direction],matrix=[1,0,0,1,row.neck[0]-neck.x*4,row.neck[1]-neck.y*4];
  ctx.save();ctx.globalCompositeOperation='destination-over';ctx.setTransform(...matrix);ctx.drawImage(parts.hairRear,0,0);ctx.restore();
  sx.clearRect(0,0,W,H);sx.imageSmoothingEnabled=false;sx.save();sx.setTransform(...matrix);sx.drawImage(parts.faceNeck,0,0);sx.drawImage(parts.hairFront,0,0);sx.restore();
  const identity=sx.getImageData(0,0,W,H).data,out=ctx.getImageData(0,0,W,H);
  for(let i=0;i<out.data.length;i+=4){
   const ia=identity[i+3]/255;if(!ia||foreground[i+3]===255)continue;
   const a=out.data[i+3]/255,g=foreground[i+3]/255,alpha=a+ia*(1-a);
   for(let k=0;k<3;k++){
    const prior=out.data[i+k]*a,after=prior+ia*((1-g)*identity[i+k]-(prior-foreground[i+k]*g));
    out.data[i+k]=alpha?Math.round(Math.max(0,Math.min(alpha*255,after))/alpha):0;
   }
   out.data[i+3]=Math.round(alpha*255);
  }
  ctx.putImageData(out,0,0);sc.width=1;
  output.femaleAtomicRegistration={kind:'south-profile',item:reg.item,direction:reg.direction,state:row.state,headIdentity:'original-female-face',headMatrix:matrix,nativePivot:reg.pivot.map(n=>n*4),headRemovedPixels:removed,baseGarmentApplied:!!needsBaseGarment,garmentPixels:dressed,sourceMaterialPreserved:true,foregroundMethod:row.sourceMethod};
  return output;
 }
 return {resolve,requiredFiles,compose};
}
const api={create};root.MareFemaleAtomicWeaponHD=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
