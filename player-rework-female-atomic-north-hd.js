/* Female identity on signed, indivisible North weapon states. The original
   weapon renderer and its material validation finish before this pass. */
(function(root){'use strict';
function signature(r){return JSON.stringify({item:r.item,body:r.body,direction:r.direction,density:r.density,nativeCanvas:r.nativeCanvas,pivot:r.pivot,timeline:r.timeline,fps:r.fps,renderOffsetPhysical:r.renderOffsetPhysical??null,sourceRasterPadding:r.sourceRasterPadding??null,states:r.states.map(s=>({state:s.state,layers:s.layers,attachment:s.attachment??null,bodyPatch:s.bodyPatch??null,canvasRoundingPatch:s.canvasRoundingPatch??null,staffNorthRanks:s.staffNorthRanks??null,staffSouthRanks:s.staffSouthRanks??null}))});}
function create({makeCanvas,index,baseIndex}={}){
 if(typeof makeCanvas!=='function'||index?.schema!=='female-atomic-north-v1'||!baseIndex?.records)throw Error('Female atomic North dependencies missing');
 const registered=new Map();for(const row of index.records||[])for(const signed of row.signatures||[])registered.set(signed,row);
 const female=baseIndex.records.find(r=>r.body==='female'&&r.action==='idle'&&r.direction==='north'&&r.hairStyle==='original');
 const neck=female?.pack?.directions?.north?.rest?.NECK;if(!neck)throw Error('Original female North head anchor missing');
 const prefix=index.sourcePrefix||'tools/rework-female-shared-base/assets/';
 const path=sha=>prefix+sha+'.png',image=(images,sha)=>images.get(path(sha))||images.get(sha);
 function resolve(source){
  if(source?.body!=='male'||source.direction!=='north'||source.hdKind!=='weapon'||!Array.isArray(source.states))return null;
  return registered.get(signature(source))||null;
 }
 function requiredFiles(reg,{frame}={}){
  if(!reg)return [];const rows=frame===undefined?reg.frames:[reg.frames[frame]];if(rows.some(r=>!r))throw Error('Unregistered female atomic North frame');
  return [...new Set(rows.flatMap(r=>[r.headMask,r.garment]))].map(path);
 }
 function compose(reg,canvas,parts,images,{frame=0,needsBaseGarment=true}={}){
  const row=reg?.frames?.[frame];if(!row||canvas?.width!==reg.nativeCanvas[0]||canvas.height!==reg.nativeCanvas[1])throw Error('Female atomic North render geometry differs from its signed source');
  if(!['faceNeck','hairFront','hairRear'].every(k=>parts?.[k]?.width===512&&parts[k].height===512))throw Error('Female atomic North requires original 512px head parts');
  const W=canvas.width,H=canvas.height,mask=image(images,row.headMask),top=image(images,row.garment);
  if(mask?.width!==W||mask.height!==H||needsBaseGarment&&(top?.width!==W||top.height!==H))throw Error('Registered female atomic North masks are missing');
  const output=makeCanvas(W,H),ctx=output.getContext('2d');ctx.imageSmoothingEnabled=false;ctx.drawImage(canvas,0,0);
  const sc=makeCanvas(W,H),sx=sc.getContext('2d');sx.drawImage(mask,0,0);const head=sx.getImageData(0,0,W,H).data;
  let cloth;if(needsBaseGarment){sx.clearRect(0,0,W,H);sx.drawImage(top,0,0);cloth=sx.getImageData(0,0,W,H).data;}
  const p=ctx.getImageData(0,0,W,H);let removed=0,dressed=0;
  for(let i=0;i<p.data.length;i+=4){
   if(head[i+3]){p.data.fill(0,i,i+4);removed++;}
   else if(cloth?.[i+3]&&p.data[i+3]){
    // The authored staff frames include antialiasing across their full body.
    // Replace only fabric RGB; preserve every receiving body alpha sample.
    p.data[i]=cloth[i];p.data[i+1]=cloth[i+1];p.data[i+2]=cloth[i+2];dressed++;
   }
  }
  ctx.putImageData(p,0,0);sc.width=1;
  const matrix=[1,0,0,1,row.neck[0]-neck.x*4,row.neck[1]-neck.y*4];
  for(const [part,operation]of [[parts.hairRear,'destination-over'],[parts.faceNeck,'source-over'],[parts.hairFront,'source-over']]){
   ctx.save();ctx.globalCompositeOperation=operation;ctx.setTransform(...matrix);ctx.drawImage(part,0,0);ctx.restore();
  }
  output.femaleAtomicRegistration={kind:'north',item:reg.item,state:row.state,headIdentity:'original-female-face',headMatrix:matrix,nativePivot:reg.pivot.map(n=>n*4),headRemovedPixels:removed,baseGarmentApplied:!!needsBaseGarment,garmentPixels:dressed,sourceMaterialPreserved:true};
  return output;
 }
 return {resolve,requiredFiles,compose};
}
const api={create};root.MareFemaleAtomicNorthHD=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
