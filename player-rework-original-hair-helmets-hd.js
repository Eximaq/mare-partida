/* Gear-only candidate registration. Original hairstyle is never mapped to a named style. */
(function(root){'use strict';
const ITEMS=[129,136,143,150,157,164,171,178],prefix='tools/rework-accessories/assets/';
// Measured inner brim, relative to the native neck at density four. These
// closed crowns clip only hair outside the bare skull; fringe and temple
// pixels over the face remain owned by the original hairstyle.
const crownInsets={129:{south:-40.07655502392345,north:-36,east:-42,west:-42},
 171:{south:-40.07655502392345,north:-37,east:-34,west:-34},
 143:{south:-71.07655502392345,north:-33,east:-49,west:-48},
 150:{south:-60.07655502392345,north:-39,east:-61,west:-64}};
const crownTiles=new WeakMap();
function crownInset(item,direction){return crownInsets[item]?.[direction];}
function clipCrown(image,anatomy,line,makeCanvas,key=''){
 if(!image||!anatomy.length||!Number.isFinite(line))return image;
 let cached=crownTiles.get(image);if(!cached){cached=new Map();crownTiles.set(image,cached);}
 const cacheKey=line+':'+key;if(cached.has(cacheKey))return cached.get(cacheKey);
 const w=image.width,h=image.height,tile=makeCanvas(w,h),ctx=tile.getContext('2d'),bare=makeCanvas(w,h),bc=bare.getContext('2d');
 for(const part of anatomy){if(part.width!==w||part.height!==h){tile.width=bare.width=1;return image;}bc.drawImage(part,0,0);}
 ctx.drawImage(image,0,0);const pixels=ctx.getImageData(0,0,w,h),owned=bc.getImageData(0,0,w,h).data;
 for(let y=0;y<Math.min(h,Math.floor(line));y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;if(!owned[i+3])pixels.data.fill(0,i,i+4);}
 ctx.putImageData(pixels,0,0);bare.width=1;cached.set(cacheKey,tile);return tile;
}
function removedCrown(image,anatomy,line,makeCanvas,key=''){
 const kept=clipCrown(image,anatomy,line,makeCanvas,key);
 if(kept===image)return null;if(kept.removedCrown)return kept.removedCrown;
 const tile=makeCanvas(image.width,image.height),ctx=tile.getContext('2d');ctx.drawImage(image,0,0);
 const raw=ctx.getImageData(0,0,tile.width,tile.height),alpha=kept.getContext('2d').getImageData(0,0,tile.width,tile.height).data;
 for(let i=0;i<raw.data.length;i+=4)if(alpha[i+3])raw.data.fill(0,i,i+4);
 ctx.putImageData(raw,0,0);kept.removedCrown=tile;return tile;
}
function create(index,{compat=root.MareNativeHeadCompat?.create(),makeCanvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h})}={}){
 if(index?.schema!=='rework-head-layer-index-v1'||!compat)throw Error('Missing exact-head compatibility dependency');
 function resolve({body,direction,item,look={},allowNamedHair=false}={}){if(!['male','masculino'].includes(body)||![...ITEMS,18,19].includes(Number(item))||!allowNamedHair&&[look.hair,look.hairStyle].some(x=>x&&x!=='original'))return null;
  const received=index.maleOriginalGear?.find(r=>r.item===Number(item)&&r.direction===direction);
  const rows=index.records.filter(r=>r.body==='male'&&r.item===Number(item)&&r.direction===direction&&!r.entry.pack.directions[direction].renderMirrorFrom);rows.sort((a,b)=>{const score=r=>Math.abs((r.adjustmentRecord.adjustment.gearScale??100)-100)*100+Math.abs(r.adjustmentRecord.adjustment.gearX||0)+Math.abs(r.adjustmentRecord.adjustment.gearY||0);return score(a)-score(b)||a.snapshot.localeCompare(b.snapshot)});
  const h=received||rows[0];if(!h)return null;const d=h.entry.pack.directions[direction],gear=d.layers.find(l=>l.id===d.headgearPolicy?.gearId);if(!gear||gear.binding?.kind!=='fixed')return null;
  const policy=root.MareHeadgear||(typeof require==='function'?require('./headgear-visibility.js'):null);
  const hideHair=policy?.resolve({def:Number(item)}).hideHair??(d.headgearPolicy.mode==='full');
  return {id:`original-hair-gear-only-${item}-${direction}`,item:Number(item),direction,body:'male',sourceRecord:h,gear,candidate:true,occlusion:hideHair?'full-hair-hidden':'source-alpha-only',hideHair,hairReplacement:false,sourceScale:1,approvalScope:'Existing gear pixels and source head approved; registration on original hair is candidate; no source hairstyle approval inferred'};
 }
 function requiredFiles(r){const h=r.sourceRecord,d=h.entry.pack.directions[h.direction];return [...new Set([r.gear.source,...d.layers.filter(l=>l.slot==='headBase').map(l=>l.source)].map(s=>prefix+s+'.png'))];}
 function validate(r,{basePack,baseBody,baseDirection,baseFrame=0,baseMirrorX=false,baseImages,headImages}={}){return compat.validate({basePack,baseBody,baseDirection,baseFrame,baseMirrorX,baseImages,headRecord:r.sourceRecord,headImages,replaceFace:false});}
 function draw(ctx,r,images,proof,{paddingPhysical=0,carryInset=0}={}){
  if(!proof?.compatible)throw Error('Exact native head proof required');
  const h=r.sourceRecord,a=h.adjustmentRecord.adjustment,prior=h.entry.pack.directions[h.direction].headgearPolicy?.headAdjustment||{};
  const img=images.get(prefix+r.gear.source+'.png')||images.get(r.gear.source);
  if(!img)throw Error('Missing original helmet PNG');
  const dx=Math.round((proof.targetNeck.x-h.rest.NECK.x+(prior.x||0)+(a.gearX||0))*4)+paddingPhysical;
  const dy=Math.round((proof.targetNeck.y-h.rest.NECK.y+(prior.y||0)+(a.gearY||0))*4)+paddingPhysical;
  // The carry receiver already includes the inset in its signed canvas and pivot.
  // Keep the signed neck attachment in body space and place it once on that canvas.
  const at=[dx+carryInset,dy+carryInset];
  ctx.save();
  try{
   ctx.imageSmoothingEnabled=false;
   if(root.MareHDPosition?.active)root.MareHDPosition.blit(ctx,'head','helmet',r.gear.source,img,at,1,null,null,'helmet',[dx,dy]);
   else ctx.drawImage(img,...at);
  }finally{ctx.restore();}
  return {source:r.id,sourceScale:1,offsetPhysical:at,occlusion:r.occlusion,hairReplacement:false,candidate:true,sourceGearScale:a.gearScale??100,appliedGearScale:100};
 }
 return {resolve,requiredFiles,validate,draw};
}
const api={create,items:ITEMS,crownInset,clipCrown,removedCrown};root.MareOriginalHairHelmetsHD=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
