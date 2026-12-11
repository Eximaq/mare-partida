/* Source-resolution adapter for articulated directional sprites.
 * Logical anchors, skeletal pivots and angular values are invariant.
 */
(function(root){
 'use strict';
 const clone=v=>JSON.parse(JSON.stringify(v));
 const PROFILE_IDS=['desktop','mobile','economy'];
 function environment(){const n=typeof navigator==='undefined'?{}:navigator;return{width:typeof innerWidth==='number'?innerWidth:1440,coarse:typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches,saveData:!!n.connection?.saveData,deviceMemory:Number(n.deviceMemory)||null};}
 function choose(mode='auto',env=environment()){
  if(PROFILE_IDS.includes(mode))return mode;
  if(env.saveData||(env.deviceMemory!=null&&env.deviceMemory<=2))return'economy';
  return env.width<=820||(env.coarse&&env.width<=1180)?'mobile':'desktop';
 }
 function prepare(master,profileId='desktop'){
  const profile=master.lods?.[profileId];if(!profile)throw new Error('Nível de detalhe indisponível: '+profileId);
  // Keep source URL strings immutable and avoid serializing every embedded LOD
  // when only one profile is selected. Geometry still gets an independent copy.
  const {lods,...meta}=master;
  const result=clone(meta);
  result.sources=Object.fromEntries(Object.entries(profile.sources).map(([key,value])=>[key,value&&typeof value==='object'?{...value}:value]));
  const nominal=Number(profile.scale);if(!(nominal>0&&nominal<=1))throw new Error('Escala do nível de detalhe inválida.');
  function sourceScale(source){
   const actual=profile.actualScales?.[source]||[profile.uniformScales?.[source]||nominal,profile.uniformScales?.[source]||nominal];
   if(!(actual[0]>0&&actual[1]>0)||Math.abs(actual[0]-actual[1])>1e-7)throw new Error('LOD requer escala uniforme na fonte: '+source);
   return actual[0];
  }
  function rectScale(rect,s){const x=Math.floor(rect[0]*s),y=Math.floor(rect[1]*s),right=Math.ceil((rect[0]+rect[2])*s),bottom=Math.ceil((rect[1]+rect[3])*s);return[x,y,right-x,bottom-y];}
  function convertTint(tint,s,offset){
   for(const key of ['includeRects','excludeRects'])if(tint[key])tint[key]=tint[key].map(r=>[r[0]*s+offset[0],r[1]*s+offset[1],r[2]*s,r[3]*s]);
   if(tint.mask?.rect)tint.mask.rect=rectScale(tint.mask.rect,sourceScale(tint.mask.source));
  }
  const geometries=new WeakMap();
  function convertRegion(region,geometry){
   if(!region||!geometry)return;
   const {s,offset}=geometry;
   if(region.center)region.center=region.center.map((v,i)=>v*s+offset[i]);
   if(region.polygon)region.polygon=region.polygon.map(p=>[p[0]*s+offset[0],p[1]*s+offset[1]]);
   if(region.rect)region.rect=[region.rect[0]*s+offset[0],region.rect[1]*s+offset[1],region.rect[2]*s,region.rect[3]*s];
   for(const key of ['halfWidth','halfHeight','radius'])if(Number.isFinite(region[key]))region[key]*=s;
  }
  function convertFit(node){
   const fit=node.fit;if(!fit)return;
   const parts=node.layers||node.passes||[];
   const geometryFor=part=>{
    let layer=parts.find(p=>p.part===part);
    // The east reference has one authored visible leg. Its far-leg runtime
    // copy uses the exact same crop, with the bindpoint changed by the rig.
    if(!layer&&part?.endsWith('-L'))layer=parts.find(p=>p.part===part.slice(0,-1)+'R');
    if(!layer&&!part)layer=parts.find(p=>geometries.has(p));
    return layer?geometries.get(layer):null;
   };
   for(const side of Object.values(fit.sides||{})){
    const geometry=geometryFor(side.part);convertRegion(side,geometry);
    if(side.sourceRect&&geometry)side.sourceRect=rectScale(side.sourceRect,geometry.s);
    for(const window of side.skinWindows||[])convertRegion(window,geometryFor(window.sourcePart)||geometry);
   }
   for(const window of fit.skinWindows||[])if(window.space==='source')convertRegion(window,geometryFor(window.sourcePart));
   for(const mask of fit.hairOcclusionPolygons||[])if(mask.space==='source')convertRegion(mask,geometryFor(mask.sourcePart));
   // Insets, overlap, taperLength and skinExposure remain logical distances.
   // ExactWithLegs, body/head anchors and resting world masks are invariant.
  }
  // Effective original values are passed down before any conversion. Raster
  // children get explicit source geometry, avoiding double-scaled inheritance.
  function visit(node,inherited={}){
   if(!node||typeof node!=='object'||Array.isArray(node))return;
   const effective={};
   for(const key of ['source','rect','sourceAnchor','scale','tint','tints','clipPolygon']){
    const value=Object.prototype.hasOwnProperty.call(node,key)?node[key]:inherited[key];
    if(value!==undefined)effective[key]=typeof value==='object'?clone(value):value;
   }
   const hasOwnGeometry=Array.isArray(node.rect)||Array.isArray(node.clipPolygon)||Array.isArray(node.sourceAnchor);
   if(effective.source&&Array.isArray(effective.rect)&&hasOwnGeometry){
    const s=sourceScale(effective.source),old=effective.rect,rect=rectScale(old,s),offset=[old[0]*s-rect[0],old[1]*s-rect[1]];
    node.source=effective.source;node.rect=rect;
    geometries.set(node,{s,offset,source:effective.source});
    if(effective.sourceAnchor)node.sourceAnchor=effective.sourceAnchor.map((v,i)=>v*s+offset[i]);
    // Weapon sockets are authored in the same rect-local pixel coordinates as
    // the primary source anchor. Logical palm/wrist offsets remain invariant.
    for(const key of ['supportGrip','aimPoint'])if(Array.isArray(node[key]))node[key]=node[key].map((v,i)=>v*s+offset[i]);
    if(Array.isArray(node.aimAxis))node.aimAxis=node.aimAxis.map(v=>v*s);
    node.scale=Number(effective.scale??1)/s;
    if(effective.clipPolygon)node.clipPolygon=effective.clipPolygon.map(p=>[p[0]*s+offset[0],p[1]*s+offset[1]]);
    if(node.fitOcclusions)node.fitOcclusions=node.fitOcclusions.map(poly=>poly.map(p=>[p[0]*s+offset[0],p[1]*s+offset[1]]));
    if(effective.tints){node.tints=clone(effective.tints);for(const t of node.tints)convertTint(t,s,offset);delete node.tint;}
    else if(effective.tint){node.tint=clone(effective.tint);convertTint(node.tint,s,offset);}
   }
   for(const key of ['layers','passes','frames'])for(const child of node[key]||[])visit(child,effective);
   for(const key of ['directions','views','actions','variants','byGender'])for(const child of Object.values(node[key]||{}))visit(child,effective);
   for(const clip of Object.values(node.clips||{})){
    if(Array.isArray(clip))for(const frame of clip)visit(frame,effective);else visit(clip,effective);
   }
   convertFit(node);
   // anchor, dest, hairClip, hairOcclusionRects, skeleton positions, z,
   // restRotation and all other angles remain in logical/game coordinates.
  }
  for(const slot of result.slots||[])for(const option of Object.values(slot.options||{}))visit(option);
  for(const group of Object.values(result.referenceHeadGroups||{}))visit(group);
  result.runtime={profile:profileId,label:profile.label,sourceScale:nominal,sourceBytes:profile.bytes,sourcePixels:profile.pixels,estimatedSourceRgbaBytes:profile.rgbaBytes,cachePixelLimit:profileId==='desktop'?16*1024*1024:profileId==='mobile'?4*1024*1024:1024*1024,logicalFrame:[master.width,master.height],resizeKernel:'nearest',uniformSourceScale:true};
  return result;
 }
 const api={environment,choose,prepare,profiles:PROFILE_IDS.slice()};if(typeof module!=='undefined'&&module.exports)module.exports=api;root.KaizokuLOD=api;
})(typeof globalThis!=='undefined'?globalThis:this);
