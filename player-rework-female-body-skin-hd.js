(function(root){'use strict';
// Material-only adapter: source registration, pivots and source alpha are never
// changed. Clothing is recolored only when an authored skin-rank mask says so.
function create({makeCanvas,baseIndex,appearanceAPI=root.MareAppearance96,skinAPI=root.MareNativeSkinHD}={}){
 if(!makeCanvas||!baseIndex?.records||!appearanceAPI?.skins||!skinAPI?.ownership)throw Error('Body skin dependencies missing');
 const headSlots=new Set(['headBase','face','hair']),pinned=new Map();
 const normalize=l=>({...l,id:l.id.replace(/^base:/,'')});
 for(const r of baseIndex.records)for(const l of r.pack.directions[r.direction].layers){
  if(headSlots.has(l.slot))continue;
  const kind=skinAPI.ownership([normalize(l)]);if(!kind)continue;
  for(const s of l.frames||[l.source]){
   if(pinned.has(s)&&pinned.get(s)!==kind)throw Error('Conflicting body source material');
   pinned.set(s,kind);
  }
 }
 const imageFor=(images,source,prefix)=>images.get(prefix+source+'.png')||images.get(source);
 function bodyMaterialPlan(record,images,{prefix='',frame}={}){
  const d=record.pack.directions[record.direction],uses=new Map();
  for(const l of d.layers)for(const s of frame===undefined?(l.frames||[l.source]):[l.frames?.[frame]||l.source]){
   if(!uses.has(s))uses.set(s,[]);uses.get(s).push(l);
  }
  const plan=[];
  for(const [source,layers]of uses){
   if(layers.some(l=>headSlots.has(l.slot)))continue;
   const explicitMask=record.paletteSourceMasks?.[source]?.skin;
   const declared=record.baseMaterialSources?.[source];
   const kind=skinAPI.ownership(layers.map(normalize));
   // A recognized id alone cannot claim a new raster. The PNG must match the
   // original body index, or carry explicit native material ownership.
   const trustedKind=kind&&pinned.get(source)===kind?kind:['anatomy','mixed'].includes(declared)?declared:null;
   if(!explicitMask&&!trustedKind)continue;
   const image=imageFor(images,source,prefix);if(!image)throw Error('Missing body material source '+source);
   if(explicitMask&&!imageFor(images,explicitMask,prefix))throw Error('Missing authored skin mask '+explicitMask);
   plan.push({source,image,kind:trustedKind,maskSource:explicitMask||null,layers:layers.map(l=>l.id),padding:record.sourceRasterPadding?.[source]||null});
  }
  return plan;
 }
 function recolorBodySources(record,images,{skin='original',prefix='',frame}={}){
  const out=new Map(images);if(skin==='original'||skin==null)return out;
  const ramp=appearanceAPI.skins[skin]?.ramp;if(!ramp)throw Error('Unsupported skin palette '+skin);
  for(const own of bodyMaterialPlan(record,images,{prefix,frame})){
   const {image,source}=own,w=image.width,h=image.height,c=makeCanvas(w,h),ctx=c.getContext('2d');ctx.drawImage(image,0,0);
   const data=ctx.getImageData(0,0,w,h);let ranks;
   if(own.maskSource){
    const im=imageFor(images,own.maskSource,prefix),mask=makeCanvas(w,h),mx=mask.getContext('2d');
    if(im.width===w&&im.height===h)mx.drawImage(im,0,0);
    else if(own.padding?.sourceSize===512&&own.padding.offset===64&&w===512&&h===512&&im.width===640&&im.height===640)mx.drawImage(im,-64,-64);
    else throw Error('Skin mask/source dimensions mismatch '+source);
    const md=mx.getImageData(0,0,w,h).data;ranks=new Uint8Array(w*h);for(let p=0;p<ranks.length;p++){
     const rank=md[p*4];if(rank>5)throw Error('Invalid authored skin rank '+rank);ranks[p]=rank;
    }
    mask.width=1;
   }else ranks=skinAPI.mask(data.data,w,own.kind);
   data.data.set(appearanceAPI.recolor(data.data,ranks,ramp));ctx.putImageData(data,0,0);
   // Preserve every key form already used by the source renderer.
   if(images.has(source))out.set(source,c);
   if(images.has(prefix+source+'.png'))out.set(prefix+source+'.png',c);
  }
  return out;
 }
 return {bodyMaterialPlan,recolorBodySources};
}
const api={create};root.MareFemaleSharedBodySkinHD=api;
if(typeof module!=='undefined')module.exports=api;
})(globalThis);
