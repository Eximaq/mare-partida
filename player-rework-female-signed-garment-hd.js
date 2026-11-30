/* Mandatory female base garment for signed native receivers whose basePack
   owns only the head. The source canvas, head, equipment and clock stay native. */
(function(root){'use strict';
 function sourceSignature(s){return JSON.stringify([s.body,s.item,s.direction,s.density,s.nativeCanvas,s.logicalFrame,s.pivot,s.sourceArchiveSHA256,s.fps,s.timeline,s.states,s.basePack]);}
 function create({makeCanvas,index}={}){
  if(!makeCanvas||index?.schema!=='female-signed-base-garments-v1'||!Array.isArray(index.records))throw Error('Signed female base garment dependencies missing');
  const prefix=index.sourcePrefix||'tools/rework-female-shared-base/assets/',rows=new Map();
  for(const row of index.records){
   if(typeof row.sourceSignature!=='string'||!row.id||!Number.isInteger(row.width)||!Number.isInteger(row.height)||!row.frames?.length||rows.has(row.sourceSignature))throw Error('Invalid signed female garment registry');
   rows.set(row.sourceSignature,row);
  }
  function resolve(source){
   if(source?.body!=='male'||!source.states?.length||!source.basePack?.pack)return null;
   const row=rows.get(sourceSignature(source));
   if(!row||Object.entries(row.requiredFlags||{}).some(([key,value])=>source[key]!==value))return null;
   return row;
  }
  function checked(reg,frame){
   if(!reg||rows.get(reg.sourceSignature)!==reg||!Number.isInteger(frame)||frame<0||!reg.frames[frame])throw Error('Unregistered female garment state');
   const row=reg.frames[frame];
   if(!/^[a-f0-9]{64}$/.test(row.file)||!Number.isInteger(row.garmentPixels)||row.garmentPixels<=0||row.foregroundPreserved!==true)throw Error('Invalid signed female garment state');
   return row;
  }
  function requiredFiles(reg,{frame}={}){
   if(frame===undefined)return [...new Set(reg.frames.map((_,i)=>prefix+checked(reg,i).file+'.png'))];
   return [prefix+checked(reg,frame).file+'.png'];
  }
  function compose(reg,canvas,images,{frame=0,protectHead=null}={}){
   const row=checked(reg,frame),path=prefix+row.file+'.png',top=images.get(path)||images.get(row.file);
   if(canvas?.width!==reg.width||canvas?.height!==reg.height||top?.width!==reg.width||top?.height!==reg.height)throw Error('Signed female garment changed native registration');
   const out=makeCanvas(reg.width,reg.height),ctx=out.getContext('2d');ctx.drawImage(canvas,0,0);
   const before=ctx.getImageData(0,0,reg.width,reg.height),scratch=makeCanvas(reg.width,reg.height),sx=scratch.getContext('2d');sx.drawImage(top,0,0);
   const cloth=sx.getImageData(0,0,reg.width,reg.height),rgba=cloth.data;let owned=0,applied=0,headProtectedPixels=0;
   if(protectHead&&(protectHead.width!==reg.width||protectHead.height!==reg.height||!protectHead.getContext)){scratch.width=out.width=1;throw Error('Signed female garment changed head protection registration');}
   const head=protectHead?.getContext('2d').getImageData(0,0,reg.width,reg.height).data;
   for(let i=0;i<rgba.length;i+=4)if(rgba[i+3]){
    owned++;
    if(rgba[i+3]!==255||before.data[i+3]!==255){scratch.width=out.width=1;throw Error('Signed female garment would change body alpha');}
    // The registered head is already present after native material rendering.
    // Keep its actual silhouette, including helmet edges, at native depth.
    if(head?.[i+3]){headProtectedPixels++;rgba.fill(0,i,i+4);continue;}
    applied++;
   }
   if(owned!==row.garmentPixels||applied<400){scratch.width=out.width=1;throw Error('Signed female garment coverage changed');}
   sx.putImageData(cloth,0,0);ctx.drawImage(scratch,0,0);scratch.width=1;
   out.femaleBaseGarmentRegistration={id:reg.id,frame,garmentPixels:applied,registeredGarmentPixels:owned,headProtectedPixels,sourceMaterialPreserved:true,foregroundPreserved:true,bodySilhouettePreserved:true};
   return out;
  }
  return {resolve,requiredFiles,compose};
 }
 const api={create,sourceSignature};root.MareFemaleSignedGarmentHD=api;
 if(typeof module!=='undefined')module.exports=api;
})(globalThis);
