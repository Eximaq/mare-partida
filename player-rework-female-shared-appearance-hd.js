/* Female identity on the shared equipped body. The native face registration
   and palette ownership are independent from the receiving body/equipment. */
(function(root){
 'use strict';
 function create({baseIndex,heads,ownership,partsIndex,makeCanvas}={}){
  if(!baseIndex?.records||!heads?.records||!ownership?.directions||!partsIndex||!makeCanvas)
   throw Error('Female shared appearance dependencies missing');
  const baseRegistry=root.MareReworkBaseHD.create(baseIndex);
  const registry=root.MareFemaleNamedHairHD.create(heads,ownership,{baseRegistry,makeCanvas});
  const references=new Map(['south','west','east','north'].map(direction=>{
   const source=baseIndex.records.find(r=>r.body==='female'&&r.action==='idle'&&r.direction===direction&&r.hairStyle==='original');
   if(!source||source.pack.density!==4||source.pack.frame.width!==128||source.pack.frame.height!==128)
    throw Error('Missing native female identity '+direction);
   return [direction,source];
  }));
  const original={registry,
   resolve(direction,value={}){
    const source=references.get(direction);if(!source)throw Error('Unknown female direction');
    const head=value.head==null?null:Number(value.head);
    const appearance={face:value.eyeStyle||'original',eyeColor:value.eyeColor||'original',hairColor:value.hairColor||'original',skin:value.skin||'original'};
    // The existing helmet recipe owns full/partial/no hair occlusion. Preserve
    // the chosen hairstyle so partial hats and accessories retain their hair.
    const policy=root.MareHeadgear?.resolve(head);
    const hair=policy?.hideHair?'none':value.hair||'original';
    const recipe=registry.resolve(source,{hair,head,appearance});
    if(head!=null&&!recipe?.gearRecord)throw Error('Missing registered female helmet '+head+'/'+direction);
    return {source,recipe};
   },
   requiredFiles(resolved){return registry.requiredFiles(resolved.recipe);},
   compose(resolved,images){return registry.compose(resolved.source,resolved.recipe,images);}
  };
  const vendor=root.ReworkAccessoryVendor,HP='tools/rework-accessories/assets/';
  function gearRaster(recipe,layer){
   const g=recipe.gearRecord,approved=ownership.approvedGearRasters?.[g.snapshot];
   return recipe.ownHelmetSource?.source?.source||
    (recipe.gearPolicy==='approved-same-hairstyle-policy'&&approved?.originalLayer===layer.source&&approved.item===g.item&&approved.style===g.style&&approved.direction===g.direction?approved.source:layer.source);
  }
  function gearPack(resolved){
   const g=resolved.recipe.gearRecord,entry=JSON.parse(JSON.stringify(g.entry)),direction=resolved.source.direction;
   const a=vendor.headFemale.adjustment(g.adjustmentRecord.adjustment),d=entry.pack.directions[direction];
   d.headgearPolicy.headAdjustment={x:0,y:0,scale:100,...d.headgearPolicy.headAdjustment};
   return {entry,a,pack:vendor.headFemale.apply(entry.pack,direction,a,entry)};
  }
  // Apply the approved helmet-specific hair fit to every authored part, including
  // rear tails that were omitted by the old slot==='hair' catalog projection.
  // A transparent gear layer activates the existing compositor's occlusion mask;
  // the actual helmet is drawn once, after the skin/neck and hair composition.
  function prepareHelmetHair(resolved,row,raw){
   const {pack,a}=gearPack(resolved),direction=resolved.source.direction,d=pack.directions[direction];
   const gear=d.layers.find(l=>l.id===d.headgearPolicy.gearId);
   if(!gear||row.hairLayers.some(l=>!d.headgearPolicy.hairIds.includes(l.id)))throw Error('Unregistered helmet hair ownership');
   d.layers=[...row.hairLayers.map(l=>({...l})),gear];
   const sources=new Map(raw);sources.set(gear.source,makeCanvas(512,512));
   return {pack,images:vendor.headPreview.imagesForHair(pack,direction,sources,a,makeCanvas),raw:sources,gearId:gear.id,adjustment:a};
  }
  function composeHelmet(resolved,images){
   const {recipe,source:base}=resolved,g=recipe.gearRecord,direction=base.direction;
   const layer=g.layers.find(l=>l.id===g.headgearPolicy?.gearId);
   if(!layer)throw Error('Missing registered female helmet layer');
   const sha=gearRaster(recipe,layer),image=images.get(HP+sha+'.png'),out=makeCanvas(512,512),ctx=out.getContext('2d');
   if(!image)throw Error('Missing female helmet raster '+sha);
   const neck=base.pack.directions[direction].rest.NECK;
   if(recipe.gearPolicy==='approved-same-hairstyle-policy'){
    const {pack}=gearPack(resolved),d=pack.directions[direction];
    d.layers=d.layers.filter(l=>l.id===d.headgearPolicy.gearId).map(l=>({...l,positionOwner:'head',positionPart:'helmet',positionSource:sha}));
    const local=makeCanvas(512,512);
    vendor.compositor.render(local.getContext('2d'),pack,new Map([[layer.source,image]]),{direction,frame:0,density:4});
    ctx.drawImage(local,Math.round((neck.x-g.rest.NECK.x)*4),Math.round((neck.y-g.rest.NECK.y)*4));local.width=1;
   }else{
    const a=g.adjustmentRecord.adjustment,prior=g.headgearPolicy?.headAdjustment||{};
    const dx=Math.round((neck.x-g.rest.NECK.x+(a.gearX||0)+(prior.x||0))*4),dy=Math.round((neck.y-g.rest.NECK.y+(a.gearY||0)+(prior.y||0))*4);
    if(root.MareHDPosition?.active)root.MareHDPosition.blit(ctx,'head','helmet',sha,image,[dx,dy]);else ctx.drawImage(image,dx,dy);
   }
   return out;
  }
  let materials,hair;
  function prepareMaterials(){
   // The regular appearance loader initializes its palette API asynchronously.
   // Loading native indexes alone must not fail while that script is pending.
   if(!root.MareAppearance96)return false;
   if(!materials){
    materials=root.MareFemaleHeadPaletteV3.create({appearance:original,ownership,makeCanvas});
    hair=root.MareFemaleHairPartsV3.create({appearance:materials,partsIndex,makeCanvas,prepareHelmetHair});
   }
   return true;
  }
  function resolve(direction,value={}){
   if(!prepareMaterials())return null;
   const result=materials.resolve(direction,{
    hair:String(value.hair||value.hairStyle||'original').replace(/^hair-/,''),
    hairColor:value.hairColor||'original',eyeStyle:value.eyeStyle||value.face||'original',
    eyeColor:value.eyeColor||'original',skin:value.skin||value.skinColor||'original',head:value.head
   });
   return result;
  }
  function requiredFiles(resolved){return hair.requiredFiles(resolved);}
  function composeParts(resolved,images,{nativeHeadgear}={}){
   const parts=hair.composeParts(resolved,images);
   if(resolved.recipe?.gearRecord&&nativeHeadgear!==resolved.recipe.gearRecord.item){
    const helmet=composeHelmet(resolved,images),combined=makeCanvas(512,512),cx=combined.getContext('2d');
    for(const layer of [parts.hairRear,parts.faceNeck,parts.hairFront,helmet])cx.drawImage(layer,0,0);
    const silhouette=helmet.getContext('2d').getImageData(0,0,512,512).data,head=cx.getImageData(0,0,512,512).data;
    const contexts=['faceNeck','hairFront','hairRear'].map(k=>parts[k].getContext('2d'));
    const pixels=contexts.map(c=>c.getImageData(0,0,512,512));
    // Helmet pixels belong to the native head depth, below a hand or weapon
    // crossing the face. Preserve the exact composited hair under translucent
    // helmet edges in that same authored silhouette; tails outside it keep
    // their independent front/rear depths and are never clipped by the hat.
    for(let i=0;i<silhouette.length;i+=4)if(silhouette[i+3]){
     pixels[0].data.set(head.subarray(i,i+4),i);
     pixels[1].data.fill(0,i,i+4);pixels[2].data.fill(0,i,i+4);
    }
    contexts.forEach((c,i)=>c.putImageData(pixels[i],0,0));
    helmet.width=combined.width=1;
   }
   return parts;
  }
  return {resolve,requiredFiles,composeParts,references};
 }
 const api={create};root.MareFemaleSharedAppearance=api;
 if(typeof module!=='undefined')module.exports=api;
})(globalThis);
