/* Female identity on the existing masculine equipment rig. The receiving
   record, combat clock, outfit ownership and material checks stay native. */
(function(root){'use strict';
const HEAD=new Set(['headBase','face','hair']);
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
const isFemale=p=>['female','feminino'].includes(p?.appearance96?.gender??p?.appearance96?.body);
const slotNames={coat:'torso',torso:'torso',legs:'pants',pants:'pants',boots:'boots',gloves:'gloves',weapon:'weapon',head:'head'};
const item=value=>Number(value?.def??value);
function normalizedAppearance(player){
 const raw=player.appearance96||{},value={...raw,gender:raw.gender??raw.body,hairStyle:raw.hairStyle??raw.hair,
  eyeStyle:raw.eyeStyle??raw.face,skinColor:raw.skinColor??raw.skin};
 // Use the game's existing save-reading defaults once for both receivers.
 // Legacy "original" colors resolve to light/black/blue, just as in creation.
 return root.MareCharacterAppearance?.normalize(value)||value;
}
const cloneLook=p=>{const a=normalizedAppearance(p);return {
 hair:a.hairStyle??a.hair??'original',hairColor:a.hairColor??'original',eyeStyle:a.eyeStyle??a.face??'original',
 eyeColor:a.eyeColor??'original',skin:a.skinColor??a.skin??'original'
};};
function requestEquipment(player){
 const out={};for(const [key,value] of Object.entries(player.equipment||{}))if(slotNames[key]&&value!=null){
  const n=item(value);if(!Number.isSafeInteger(n)||n<0)return null;
  const slot=slotNames[key];if(own(out,slot)&&out[slot]!==n)return null;out[slot]=n;
 }return out;
}
function actorFor(player){
 const equipment={...player.equipment},a=normalizedAppearance(player);
 return {...player,equipment,cosmetics:null,...(isFemale(player)?{__femaleSharedReceiver:true}:{}),appearance96:{...player.appearance96,...a,skin:a.skinColor,gender:'masculino',body:'male',
  hairStyle:'original',hair:'original',hairColor:'black',eyeStyle:'original',face:'original',eyeColor:'blue'}};
}
function materialActorFor(player){
 const actor=actorFor(player);
 return {...actor,appearance96:{...actor.appearance96,skin:'original',skinColor:'original',hairColor:'original',eyeColor:'original'}};
}
function matrixProduct(a,b){return [a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];}
function nativeMatrix(logical){return [logical[0],logical[1],logical[2],logical[3],logical[4]*4,logical[5]*4];}
function finalRasterBounds(pixels,width,height){
 let left=width,top=height,right=-1,bottom=-1;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(pixels[(y*width+x)*4+3]){
  if(x<left)left=x;if(x>right)right=x;if(y<top)top=y;bottom=y;
 }
 return right<0?null:{left,top,width:right-left+1,height:bottom-top+1};
}
function findPacks(value,direction,seen=new Set(),out=[]){
 if(!value||typeof value!=='object'||seen.has(value))return out;seen.add(value);
 if(value.frame&&value.pivot&&value.density===4&&Array.isArray(value.directions?.[direction]?.layers))out.push(value);
 if(Array.isArray(value))return out;
 for(const [key,child]of Object.entries(value))if(!['poses','rest','layers','states','timeline','sourceRefs','images','paletteSourceMasks','paletteRefs'].includes(key))findPacks(child,direction,seen,out);
 return out;
}
function ownerOf(value,pack,direction,seen=new Set()){
 if(!value||typeof value!=='object'||seen.has(value))return null;seen.add(value);
 const a=value.pack?.directions?.[direction],b=pack.directions[direction];
 if(value.pack===pack||a&&a.rest===b.rest&&a.poses===b.poses&&value.pack.frame.width===pack.frame.width)return value;
 if(Array.isArray(value))return null;
 for(const [key,child]of Object.entries(value))if(!['poses','rest','layers','states','timeline','sourceRefs','images','paletteSourceMasks','paletteRefs'].includes(key)){
  const found=ownerOf(child,pack,direction,seen);if(found)return found;
 }
 return null;
}
function create({index={schema:'female-shared-base-v1',recoveredLayers:[]},baseIndex,appearance,garment,
 makeCanvas,vendor=root.ReworkAccessoryVendor,appearanceAPI=root.MareAppearance96}={}){
 if(index?.schema!=='female-shared-base-v1'||!baseIndex?.records||!makeCanvas||!vendor?.compositor)throw Error('Female shared body dependencies missing');
 const recoveries=new Map((index.recoveredLayers||[]).map(r=>[r.source,r]));
 const atomics=[['atomicNorth',root.MareFemaleAtomicNorthHD],['atomicWeapon',root.MareFemaleAtomicWeaponHD]]
  .filter(([key,api])=>index[key]&&api?.create).map(([key,api])=>api.create({makeCanvas,vendor,index:index[key],baseIndex}));
 const signedGarments=index.signedGarments&&root.MareFemaleSignedGarmentHD?.create({makeCanvas,vendor,index:index.signedGarments,baseIndex});
 const bodies=new Map(baseIndex.records.filter(r=>r.body==='male'&&r.hairStyle==='original').map(r=>[r.action+'/'+r.direction,r]));
 const femaleHeads=new Map(baseIndex.records.filter(r=>r.body==='female'&&r.action==='idle'&&r.hairStyle==='original').map(r=>[r.direction,r]));
 const recoveredCache=new WeakMap(),headPartsCache=new Map(),frontHairVisibility=new WeakMap(),bodyMasks=index.bodyMaterialMasks||{};
 let bodyMaterials;
 const pinnedBody=new Map();
 for(const row of baseIndex.records)for(const layer of row.pack.directions[row.direction].layers){
  if(HEAD.has(layer.slot))continue;
  const kind=root.MareNativeSkinHD?.ownership([{...layer,id:layer.id.replace(/^base:/,'')}]);
  if(kind)for(const source of layer.frames||[layer.source])pinnedBody.set(source,kind);
 }
 function materialRecord(owner,pack,direction){
  const paletteSourceMasks={...owner.paletteSourceMasks};
  for(const l of pack.directions[direction].layers)for(const source of l.frames||[l.source])if(bodyMasks[source])paletteSourceMasks[source]={...paletteSourceMasks[source],skin:bodyMasks[source]};
  return {...owner,pack,direction,paletteSourceMasks};
 }
 function supportsOriginalMaterials(source,packs,requested){
  if(!root.MareFemaleSharedBodySkinHD||requested.weapon!=null||source.hdKind!=='outfit'||!packs.length)return false;
  let owned=0;
  for(const pack of packs){const direction=source.direction,owner=ownerOf(source,pack,direction)||source;
   for(const layer of pack.directions[direction].layers){
    if(HEAD.has(layer.slot))continue;
    const kind=root.MareNativeSkinHD?.ownership([{...layer,id:layer.id.replace(/^base:/,'')}]);
    for(const sha of layer.frames||[layer.source]){
     const mask=bodyMasks[sha]||owner.paletteSourceMasks?.[sha]?.skin,known=pinnedBody.has(sha)||mask||recoveries.has(sha)||['anatomy','mixed'].includes(owner.baseMaterialSources?.[sha]);
     if(known)owned++;
     // Source IDs alone cannot turn an unregistered raster into anatomy.
     if(kind&&!known)return false;
    }
   }
  }
  return owned>0;
 }
 function partsFor(r,images){
  const key=r.headRecipe.recipe.id+':native-headgear:'+(r.nativeHeadgear??'none');
  if(headPartsCache.has(key)){const value=headPartsCache.get(key);headPartsCache.delete(key);headPartsCache.set(key,value);return value;}
  const parts=appearance.composeParts(r.headRecipe,images,{nativeHeadgear:r.nativeHeadgear});headPartsCache.set(key,parts);
  while(headPartsCache.size>8){const oldest=headPartsCache.keys().next().value;for(const c of Object.values(headPartsCache.get(oldest)))if(c?.getContext)c.width=1;headPartsCache.delete(oldest);}
  return parts;
 }
 function uncoveredFocusIdentity(source){
  const rig=source?.orbAnatomy||source?.orderedAnatomy||source?.fusedFocusAnatomy;
  if(![17,121,122,123,124,125,126,127,128].includes(source?.item)||!rig||
     !['east','west'].includes(source.direction)||source.density!==4||source.nativeCanvas?.join(',')!=='640,640')return source;
  const d=rig.pack.directions[source.direction],head=d.layers.find(l=>l.slot==='headBase'),url=rig.images[head?.source];
  if(!head||head.frames||head.binding?.kind!=='rigid'||head.binding.a!=='NECK'||head.binding.b!=='NOSE'||
     !/^assets\/[a-f0-9]{64}\.png$/.test(url))return source;
  // Ordered and fused focus rasters bypass the normal head compositor.
  // Their verified native rig still declares the real NECK/NOSE ownership.
  // Expose that pass to the shared female identity, retaining any native hat.
  const ownGauntletHead={headKey:head.source,headPath:'tools/rework-weapon-layers-hd/'+url,
   hideHair:false,...source.ownGauntletHead,sharedFemaleHead:true};
  const coat=source.fittedCoatPlate;
  return {...source,ownGauntletHead,...(coat?{fittedCoatPlate:{...coat,base:uncoveredFocusIdentity(coat.base)}}:{})};
 }
 function resolve(player,options,source,{adaptBody=false}={}){
  if(!isFemale(player)||player.zoanTransformed||!source||source.body!=='male'||source.omitted?.length||source.visualDegraded)return null;
  source=uncoveredFocusIdentity(source);
  const requested=requestEquipment(player);if(!requested)return null;
  const look=cloneLook(player);if(requested.head!=null&&!root.MareHeadgear?.hidden(player))look.head=requested.head;
  const direction=options.direction,head=femaleHeads.get(direction);
  if(!head)return null;
  const packs=findPacks(source,direction),ownHead=packs.some(p=>p.directions[direction].layers.some(l=>l.slot==='headBase'));
  const registeredRecovery=packs.some(p=>p.directions[direction].layers.some(l=>(l.frames||[l.source]).some(s=>recoveries.has(s))));
  let atomic=null;for(const provider of atomics){const registration=provider.resolve(source);if(registration){atomic={provider,registration};break;}}
  const signedGarment=signedGarments?.resolve(source)||null;
  // Fused atomic weapons are never relabelled as compatible without registered
  // head ownership. This is a coverage failure, not permission to drop gear.
  if(!ownHead&&!registeredRecovery&&!atomic)return null;
  if(adaptBody&&!supportsOriginalMaterials(source,packs,requested))return null;
  const action=source.resolvedAction||source.action||options.action;
  const anatomy=bodies.get(action+'/'+direction)||bodies.get(options.action+'/'+direction);
  if(!anatomy)return null;
  if(requested.head!=null&&!appearance)return null;
  const headRecipe=appearance?.resolve(direction,look);
  if(appearance&&!headRecipe)return null;
  // A retained native route owns the equipment's raster, receiving canvas and
  // approved offsets. The female recipe continues to own hair/face policy only.
  const nativeHeadgear=look.head!=null&&source.slotRoutes?.head?.item===look.head?look.head:undefined;
  const id='female-shared:'+source.id+':'+JSON.stringify(look);
  return {...source,id,body:'female',omitted:[],femaleSharedBase:{source,look,requested,anatomy,headRecipe,
   femaleHead:head,baseGarmentRequired:true,identity:'original-female-face',equipmentRig:'male',packs,adaptBody,atomic,signedGarment,
   ...(nativeHeadgear===undefined?{}:{nativeHeadgear})}};
 }
 function recoveryRows(record,frame){
  const rows=new Map();
  for(const p of record.femaleSharedBase.packs)for(const l of p.directions[record.direction].layers){
   const r=recoveries.get(l.frames?.[frame]||l.source);if(r)rows.set(r.source,r);
  }return [...rows.values()];
 }
 const recoveryPath=(row,key)=>{
  const p=row[key];if(!p)return null;
  return p.includes('/')?p:(row.replacementPrefix||'tools/rework-female-shared-base/assets/')+p+'.png';
 };
 function requiredFiles(record,frame){
  const r=record.femaleSharedBase,files=[];
  if(appearance&&r.headRecipe)files.push(...appearance.requiredFiles(r.headRecipe));
  if(r.atomic)files.push(...r.atomic.provider.requiredFiles(r.atomic.registration,{frame}));
  if(r.signedGarment&&r.requested.torso==null)files.push(...signedGarments.requiredFiles(r.signedGarment,{frame,look:r.look}));
  if(garment?.requiredFiles)files.push(...garment.requiredFiles(r.anatomy,{frame:Math.min(frame,r.anatomy.pack.directions[record.direction].clip.frames-1)}));
  if(r.adaptBody)for(const pack of r.packs)for(const l of pack.directions[record.direction].layers){
   const source=l.frames?.[frame]||l.source,mask=bodyMasks[source];
   if(mask)files.push('tools/rework-modular-outfits-hd/assets/'+mask+'.png');
  }
  for(const row of recoveryRows(record,frame)){
   for(const key of ['replacement','skinMask']){const p=recoveryPath(row,key);if(p)files.push(p);}
   const patch=row.skinPatches?.[r.look.skin];if(patch)files.push(patch.includes('/')?patch:(row.replacementPrefix||'tools/rework-female-shared-base/assets/')+patch+'.png');
  }
  // Base ownership is required for the mandatory undergarment, including when
  // a weapon route stores its anatomy in a different archive.
  const anatomy=r.anatomy.pack.directions[record.direction],phase=Math.min(frame,anatomy.clip.frames-1);
  files.push(...anatomy.layers.filter(l=>['body','pants','foreground','underArms'].includes(l.slot)).map(l=>'tools/rework-base-hd/assets/'+(l.frames?.[phase]||l.source)+'.png'));
  return [...new Set(files)];
 }
 function recoveredImage(row,images,look){
  const image=images.get(recoveryPath(row,'replacement'));if(!image)throw Error('Missing registered female body recovery '+row.source);
  let byLook=recoveredCache.get(image);if(!byLook){byLook=new Map();recoveredCache.set(image,byLook);}
  const key=row.source+'/'+look.skin;if(byLook.has(key))return byLook.get(key);
  const c=makeCanvas(image.width,image.height),x=c.getContext('2d');x.drawImage(image,0,0);
  const px=x.getImageData(0,0,c.width,c.height),patch=row.skinPatches?.[look.skin];
  if(patch){
   const path=patch.includes('/')?patch:(row.replacementPrefix||'tools/rework-female-shared-base/assets/')+patch+'.png',im=images.get(path);
   if(!im||im.width!==c.width||im.height!==c.height)throw Error('Missing exact female recovered skin patch');
   const sc=makeCanvas(c.width,c.height),sx=sc.getContext('2d');sx.drawImage(im,0,0);const rgba=sx.getImageData(0,0,c.width,c.height).data;
   for(let i=0;i<rgba.length;i+=4)if(rgba[i+3])px.data.set(rgba.subarray(i,i+4),i);sc.width=1;
  }else if(look.skin!=='original'&&row.skinMask){
   const im=images.get(recoveryPath(row,'skinMask')),api=appearanceAPI||root.MareAppearance96,ramp=api?.skins?.[look.skin]?.ramp;
   if(!im||!ramp||im.width!==c.width||im.height!==c.height)throw Error('Missing registered female recovered skin mask');
   const sc=makeCanvas(c.width,c.height),sx=sc.getContext('2d');sx.drawImage(im,0,0);const rgba=sx.getImageData(0,0,c.width,c.height).data,mask=new Uint8Array(c.width*c.height);
   for(let p=0;p<mask.length;p++)mask[p]=rgba[p*4];px.data.set(api.recolor(px.data,mask,ramp));sc.width=1;
  }else if(look.skin!=='original'&&row.requiresSkinPatch)throw Error('Recovered body lacks this skin palette');
  x.putImageData(px,0,0);byLook.set(key,c);
  while(byLook.size>2){const old=byLook.keys().next().value;byLook.get(old).width=1;byLook.delete(old);}
  return c;
 }
 function nativeHelmetForeground(record,frame,paint){
  const A=root.MareHDPosition;
  if(!A?.session)return {result:paint(),foreground:null};
  const probe=makeCanvas(1,1),proto=Object.getPrototypeOf(probe.getContext('2d')),draw=proto.drawImage,clear=proto.clearRect,
   blit=A.blit,layer=A.layer,masks=new Map();let helmet=0,lastHelmet;
  const context=(from,to)=>{const m=from.getTransform();to.setTransform(m.a,m.b,m.c,m.d,m.e,m.f);
   to.imageSmoothingEnabled=from.imageSmoothingEnabled;to.globalAlpha=from.globalAlpha;to.globalCompositeOperation=from.globalCompositeOperation;};
  const target=ctx=>{let c=masks.get(ctx.canvas);if(!c){c=makeCanvas(ctx.canvas.width,ctx.canvas.height);masks.set(ctx.canvas,c);}return c.getContext('2d');};
  // Observe the actual adjusted equipment draw and its subsequent canvas copies.
  // This keeps the native receiving plane, including padding and reflection.
  proto.drawImage=function(image,...args){
   const value=draw.call(this,image,...args),source=helmet?image:masks.get(image);
   if(source){const ctx=target(this);context(this,ctx);draw.call(ctx,source,...args);if(helmet)lastHelmet=ctx.canvas;}return value;
  };
  proto.clearRect=function(...args){const value=clear.apply(this,args),c=masks.get(this.canvas);
   if(c){const ctx=c.getContext('2d');context(this,ctx);clear.apply(ctx,args);}return value;};
  A.blit=function(ctx,slot,...args){if(slot==='head')helmet++;try{return blit.call(this,ctx,slot,...args);}finally{if(slot==='head')helmet--;}};
  A.layer=function(ctx,l,...args){const head=l.positionOwner==='head';if(head)helmet++;try{return layer.call(this,ctx,l,...args);}finally{if(head)helmet--;}};
  try{
   const r=record.femaleSharedBase,session=!A.active?A.session(record,{appearance96:{gender:'feminino'},equipment:{head:{def:r.nativeHeadgear}}},{},makeCanvas):null;
   const snapshot=canvas=>{const mask=masks.get(canvas)||lastHelmet;
    return mask&&mask.width===canvas.width&&mask.height===canvas.height?mask:null;};
   const result=session?session.visit(frame,false,()=>paint(snapshot)):paint(snapshot),mask=masks.get(result.canvas);
   return {result,foreground:mask?{width:mask.width,height:mask.height,pixels:mask.getContext('2d').getImageData(0,0,mask.width,mask.height).data}:null};
  }finally{
   A.blit=blit;A.layer=layer;proto.drawImage=draw;proto.clearRect=clear;probe.width=1;
   for(const c of masks.values())c.width=c.height=1;
  }
 }
 function paintFront(canvas,tile,owned,dx=0,dy=0,helmet=null){
  const ctx=canvas.getContext('2d'),before=(owned||helmet)&&ctx.getImageData(0,0,canvas.width,canvas.height);
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.imageSmoothingEnabled=false;ctx.drawImage(tile,0,0);ctx.restore();
  if(!owned&&!helmet)return {protectedPixels:0,partialPixels:0};
  if(!Number.isInteger(dx)||!Number.isInteger(dy))throw Error('Foreground has an unregistered final offset');
  const identity=tile.getContext('2d').getImageData(0,0,tile.width,tile.height).data,out=ctx.getImageData(0,0,canvas.width,canvas.height);
  let protectedPixels=0,partialPixels=0;
  for(let i=0;i<out.data.length;i+=4){
   const ia=identity[i+3]/255;if(!ia)continue;
   const x=i/4%canvas.width-dx,y=Math.floor(i/4/canvas.width)-dy,j=owned?(y*owned.width+x)*4:0;
   const hasOwned=owned&&x>=0&&y>=0&&x<owned.width&&y<owned.height&&owned.pixels[j+3],ha=(helmet?.pixels[i+3]||0)/255;
   if(!hasOwned&&!ha)continue;
   // Preserve a glove/clothing contribution painted after the registered base.
   const changed=hasOwned&&owned.beforeClothes&&[0,1,2,3].some(k=>owned.beforeClothes[j+k]!==before.data[i+k]),
    fg=hasOwned?(owned.maskOnly||changed?before.data:owned.pixels):helmet.pixels,at=fg===before.data||!hasOwned?i:j,
    ga=fg[at+3]/255,g=hasOwned?ga+ha*(1-ga):ga,a=before.data[i+3]/255;
   if(!g)continue;
   if(g===1){out.data.set(before.data.subarray(i,i+4),i);protectedPixels++;continue;}
   partialPixels++;
   const alpha=a+ia*(1-a);
   for(let k=0;k<3;k++){
    const pigment=hasOwned&&ha?(fg[at+k]*ga+helmet.pixels[i+k]*ha*(1-ga)):fg[at+k]*g,
     prior=before.data[i+k]*a,after=prior+ia*((1-g)*identity[i+k]-(prior-pigment));
    out.data[i+k]=alpha?Math.round(Math.max(0,Math.min(alpha*255,after))/alpha):0;
   }
   out.data[i+3]=Math.round(alpha*255);
  }
  // Outside declared foreground, retain the browser's original drawImage bytes.
  ctx.putImageData(out,0,0);return {protectedPixels,partialPixels};
 }
 function compose(record,frame,images,renderSource){
  const r=record.femaleSharedBase;
  if(!appearance||!r.headRecipe||!garment?.compose)throw Error('Female appearance or dressed base is not ready');
  const parts=partsFor(r,images),placed=[],temporary=[];
  if(r.nativeHeadgear!=null&&!frontHairVisibility.has(parts.hairFront))frontHairVisibility.set(parts.hairFront,
   parts.hairFront.getContext('2d').getImageData(0,0,512,512).data.some((v,i)=>i%4===3&&v>0));
  let helmetForeground;
  let nativeHelmetSnapshot;
  const preserveAtomicHelmet=r.atomic&&r.source.southBladeHead?.kind==='daggers'&&r.nativeHeadgear!=null;
  const renderNative=(source,...rest)=>{
   const args=[r.atomic?source:{...source,sharedFemaleIdentity:true},...rest];
   if(r.nativeHeadgear==null||!frontHairVisibility.get(parts.hairFront)&&!preserveAtomicHelmet)return renderSource(...args);
   const captured=nativeHelmetForeground(record,frame,snapshot=>{nativeHelmetSnapshot=snapshot;return renderSource(...args);});helmetForeground=captured.foreground;return captured.result;
  };
  const original=vendor.compositor.render;
  const sourceHead=r.femaleHead.pack.directions[record.direction],femaleNeck=sourceHead.rest.NECK;
  const sourceImages=new Map(images);for(const [p,im]of images)if(p.endsWith('.png'))sourceImages.set(p.split('/').pop().slice(0,-4),im);
  if(r.atomic){
   // Replace the owned head after the native base has validated its materials,
   // before independent clothing paints its collar over that same support.
   // Front hair is deferred to the final surface so those garments cannot cut
   // the tips. Rear hair keeps its authored depth behind the body and coat.
   const emptyFront=makeCanvas(512,512),baseParts={...parts,hairFront:emptyFront};
   const completed=new WeakSet();let frontOwnership;
   const afterMaterial=(source,phase,result)=>{
    if(result.info.femaleAtomicRegistration||completed.has(result.canvas)||r.atomic.provider.resolve(source)!==r.atomic.registration)return result;
    const canvas=r.atomic.provider.compose(r.atomic.registration,result.canvas,baseParts,sourceImages,{frame:phase,look:r.look,garment,
     nativeHelmet:preserveAtomicHelmet?nativeHelmetSnapshot?.(result.canvas):null,
     anatomy:r.anatomy,referenceRest:sourceHead.rest,needsBaseGarment:r.requested.torso==null});
    if(!canvas||canvas.width!==result.canvas.width||canvas.height!==result.canvas.height||!canvas.femaleAtomicRegistration)
     throw Error('Female atomic body changed native registration');
    if(r.requested.torso==null&&!(canvas.femaleAtomicRegistration.garmentPixels>0))throw Error('Female atomic base garment is empty');
    const row=r.atomic.registration.frames?.[phase],sha=row?.foreground?.[r.look.skin]||row?.foregroundMask;
    if(sha){
     const image=sourceImages.get(sha),sc=makeCanvas(canvas.width,canvas.height);
     if(image?.width!==canvas.width||image?.height!==canvas.height)throw Error('Missing atomic foreground ownership');
     sc.getContext('2d').drawImage(image,0,0);
     frontOwnership={width:canvas.width,height:canvas.height,maskOnly:!row.foreground,
      pixels:sc.getContext('2d').getImageData(0,0,sc.width,sc.height).data,
      beforeClothes:canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data};sc.width=1;
    }
    completed.add(canvas);if(canvas!==result.canvas)result.canvas.width=1;
    return {...result,canvas,info:{...result.info,femaleAtomicRegistration:canvas.femaleAtomicRegistration}};
   };
   let result;try{result=renderNative(r.source,frame,sourceImages,afterMaterial);}finally{emptyFront.width=1;}
   const proof=result.info.femaleAtomicRegistration,canvas=result.canvas;
   if(!proof)throw Error('Female atomic head did not reach its registered native material pass');
   const matrix=proof.headMatrix.slice(),pivot=proof.nativePivot;
   const dx=result.info.pivot.x-pivot[0],dy=result.info.pivot.y-pivot[1];matrix[4]+=dx;matrix[5]+=dy;
   const tile=makeCanvas(canvas.width,canvas.height),tc=tile.getContext('2d');tc.imageSmoothingEnabled=false;tc.setTransform(...matrix);tc.drawImage(parts.hairFront,0,0);
   const {protectedPixels,partialPixels}=paintFront(canvas,tile,frontOwnership,dx,dy,helmetForeground);tile.width=1;
   const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;let top=canvas.height;
   for(let y=0;y<canvas.height&&top===canvas.height;y++)for(let x=0;x<canvas.width;x++)if(pixels[(y*canvas.width+x)*4+3]){top=y;break;}
   const bounds=result.bounds!==undefined?finalRasterBounds(pixels,canvas.width,canvas.height):undefined;
   return {...result,canvas,...(bounds!==undefined?{bounds}:{}),info:{...result.info,source:record.id,visualHeight:Math.max(0,result.info.pivot.y-top),femaleSharedRig:true,
    baseGarment:true,baseGarmentPixels:proof.garmentPixels||0,femaleHeadIdentity:true,
    femaleAtomicRegistration:{...proof,frontHairForegroundPreserved:true,frontHairProtectedPixels:protectedPixels,frontHairPartialPixels:partialPixels}}};
  }
  let anchors=0,garments=0;
  function placeTile(tile,matrix,size,mirror){
   const c=makeCanvas(size,size),x=c.getContext('2d');x.imageSmoothingEnabled=false;
   x.setTransform(...nativeMatrix(matrix));
   if(mirror){x.translate(512,0);x.scale(-1,1);}
   x.drawImage(tile,0,0);temporary.push(c);return c;
  }
  function interpolate(pack,direction,tick,mirror){
   const d=pack.directions[direction],rest=d.rest,pose=d.poses[tick];
   const n=rest.NECK,v=rest.NOSE,bodyRest=rest['BODY NECK'],bodyPose=pose['BODY NECK'];
   // BODY NECK has a source segmentation origin. Only its animated delta
   // belongs on the receiving head; its absolute x/y is not a new socket.
   const t=bodyRest&&bodyPose?{x:n.x+bodyPose.x-bodyRest.x,y:n.y+bodyPose.y-bodyRest.y}:pose.NECK;
   const u={x:pose.NOSE.x+t.x-pose.NECK.x,y:pose.NOSE.y+t.y-pose.NECK.y};
   if(!n||!v||!t||!u)throw Error('Shared body has no declared head anchors');
   const m=vendor.compositor.rigid(n,v,t,u),f=mirror?{x:128-femaleNeck.x,y:femaleNeck.y}:femaleNeck;
   const tx=n.x-f.x,ty=n.y-f.y;m[4]+=m[0]*tx+m[2]*ty;m[5]+=m[1]*tx+m[3]*ty;
   return m;
  }
  function placedMatrix(placement,result){
   let matrix=placement.matrix;
   if(placement.canvas!==result.canvas){
    const p=placement.pack,shift=[1,0,0,1,result.info.pivot.x-p.pivot.x*4,result.info.pivot.y-p.pivot.y*4];
    if(placement.futureMirror)matrix=matrixProduct([-1,0,0,1,p.frame.width*4,0],matrix);
    matrix=matrixProduct(shift,matrix);
   }
   return matrix;
  }
  // Every renderer is synchronous at this point. Intercepting only its final
  // compositor call preserves the existing signed source/material validations.
  // The original callback is restored even when a source contract rejects.
  const intercept=function(ctx,pack,materials,options={}){
   if(options.nativeOriginalHeadMask)return original(ctx,pack,materials,options);
   const direction=options.direction||record.direction,d=pack.directions?.[direction],tick=options.frame??0;
   if(!d)return original(ctx,pack,materials,options);
   const head=d.layers.find(l=>l.slot==='headBase'),hasHead=d.layers.some(l=>HEAD.has(l.slot));
   const map=new Map(materials instanceof Map?materials:Object.entries(materials)),recoveriesUsed=[];
   if(r.adaptBody){
    if(!bodyMaterials)bodyMaterials=root.MareFemaleSharedBodySkinHD.create({makeCanvas,baseIndex,appearanceAPI:appearanceAPI||root.MareAppearance96,skinAPI:root.MareNativeSkinHD});
    const owner=ownerOf(r.source,pack,direction)||r.source,scoped=materialRecord(owner,pack,direction);
    const colored=bodyMaterials.recolorBodySources(scoped,sourceImages,{skin:r.look.skin,frame:tick});
    for(const l of d.layers){const sha=l.frames?.[tick]||l.source,c=colored.get(sha);if(c&&c!==sourceImages.get(sha)){map.set(sha,c);temporary.push(c);}}
   }
   for(const l of d.layers){const source=l.frames?.[tick]||l.source,row=recoveries.get(source);if(row){map.set(source,recoveredImage(row,images,r.look));recoveriesUsed.push(row);}}
   const owner=ownerOf(r.source,pack,direction)||r.anatomy,receiving=owner.pack||pack,full=receiving.directions[direction],
    torso=full.layers.find(l=>l.id.replace(/^base:/,'')==='torso')||full.layers.find(l=>l.id.replace(/^base:/,'')==='skin-arms-phase')||
     full.layers.find(l=>recoveries.has(l.frames?.[tick]||l.source));
   const dress=r.requested.torso==null&&!r.signedGarment&&torso&&d.layers.some(l=>l.id===torso.id);
   if(!hasHead&&!recoveriesUsed.length&&!dress)return original(ctx,pack,map,options);
   let layers=d.layers.filter(l=>!HEAD.has(l.slot)&&!(options.nativeBodyRetained&&l.id===torso?.id));
   // Carry renderers keep the final canvas reflection on their nested base.
   // Its shared pack can match the outer wrapper before ownerOf reaches it.
   const mirrorOwner=(owner.hdKind==='carry'||owner.hdKind==='outfit-carry')&&owner.base?.pack===owner.pack?owner.base:owner;
   const transform=ctx.getTransform(),futureMirror=!!mirrorOwner.mirrorX,size=pack.frame.width*4;
   if(head||recoveriesUsed.length){
    const mirror=futureMirror!==(transform.a*transform.d-transform.b*transform.c<0);
    const matrix=interpolate(pack,direction,tick,mirror);
    const anchor=head||{depth:Math.max(...d.layers.map(l=>l.depth??0))+1};
    const face=placeTile(parts.faceNeck,matrix,size,mirror),key='female-shared-face:'+record.id;
    map.set(key,face);layers.push({id:key,slot:'headBase',depth:anchor.depth??8,source:key,binding:{kind:'fixed'}});
    const context=[transform.a,transform.b,transform.c,transform.d,transform.e,transform.f];
    placed.push({canvas:ctx.canvas,matrix:matrixProduct(context,nativeMatrix(matrix)),mirror,futureMirror,pack});anchors++;
   }
   if(dress){
     const ownRecord={...r.anatomy,...owner,direction,pack:receiving,mirrorX:futureMirror,
      mirrorLayerIDs:owner.mirrorLayerIDs||r.source.mirrorLayerIDs},bodyImages=new Map(sourceImages);let top;
     for(const [key,im]of map)bodyImages.set(key,im);
     for(const l of full.layers){const key=l.frames?.[tick]||l.source;if(!bodyImages.has(key)){
      const sha=key.match(/(?:^|\/)([a-f0-9]{64})(?:\.png)?$/)?.[1],im=sha&&sourceImages.get(sha);if(im)bodyImages.set(key,im);
     }}
     // Garment ownership uses the unchanged body, not the female head pass.
     // Native weapons may request one layer at a time. Use its complete owned
     // receiver to measure coverage, then insert cloth directly after torso.
     vendor.compositor.render=original;
     try{top=garment.compose(ownRecord,bodyImages,{frame:tick});}finally{vendor.compositor.render=intercept;}
     if(!top||top.width!==size||top.height!==size)throw Error('Female base garment does not cover this native pose');
     const alpha=top.getContext('2d').getImageData(0,0,top.width,top.height).data;let coverage=0;
     for(let i=3;i<alpha.length;i+=4)if(alpha[i])coverage++;
     if(!coverage){top.width=1;throw Error('Female base garment is transparent on this native body');}
     if(futureMirror){const local=makeCanvas(size,size),cx=local.getContext('2d');cx.translate(size,0);cx.scale(-1,1);cx.drawImage(top,0,0);top.width=1;top=local;}
     const topKey='female-shared-top:'+record.id,bodyDepth=torso.depth??0;
     map.set(topKey,top);layers.push({id:topKey,slot:'top',depth:bodyDepth+.01,source:topKey,binding:{kind:'fixed'}});temporary.push(top);garments+=coverage;
   }
   return original(ctx,{...pack,directions:{...pack.directions,[direction]:{...d,layers,headgearPolicy:undefined}}},map,options);
  };
  vendor.compositor.render=intercept;
  let result;
  const afterMaterial=r.signedGarment&&r.requested.torso==null?(source,phase,result)=>{
   if(result.info.femaleBaseGarmentRegistration||signedGarments.resolve(source)!==r.signedGarment)return result;
   const placement=placed.find(p=>p.canvas===result.canvas)||placed[0];
   if(!placement)throw Error('Signed female garment has no head ownership mask');
   const protectHead=makeCanvas(result.canvas.width,result.canvas.height),mask=protectHead.getContext('2d');
   mask.setTransform(...placedMatrix(placement,result));if(placement.mirror){mask.translate(512,0);mask.scale(-1,1);}mask.drawImage(parts.faceNeck,0,0);
   let canvas;try{canvas=signedGarments.compose(r.signedGarment,result.canvas,sourceImages,{frame:phase,look:r.look,protectHead});}finally{protectHead.width=1;}
   const proof=canvas?.femaleBaseGarmentRegistration;
   if(canvas?.width!==result.canvas.width||canvas?.height!==result.canvas.height||!(proof?.garmentPixels>0))throw Error('Signed female garment has no verified coverage');
   if(canvas!==result.canvas)result.canvas.width=1;garments+=proof.garmentPixels;
   return {...result,canvas,info:{...result.info,femaleBaseGarmentRegistration:proof}};
  }:undefined;
  try{result=renderNative(r.source,frame,sourceImages,afterMaterial);}catch(e){for(const c of temporary)c.width=1;throw e;}finally{vendor.compositor.render=original;}
  if(!anchors)throw Error('Female shared rig has no verified head render pass');
  if(r.requested.torso==null&&!garments)throw Error('Female base garment has no verified coverage on this native body');
  const placement=placed.find(p=>p.canvas===result.canvas)||placed[0];
  if(!placement)throw Error('Female head placement did not reach the render surface');
  const output=result.canvas.getContext('2d');
  const finalMatrix=placedMatrix(placement,result);
  output.save();output.globalCompositeOperation='destination-over';output.imageSmoothingEnabled=false;
  output.setTransform(...finalMatrix);if(placement.mirror){output.translate(512,0);output.scale(-1,1);}output.drawImage(parts.hairRear,0,0);output.restore();
  const front=makeCanvas(result.canvas.width,result.canvas.height),fx=front.getContext('2d');fx.imageSmoothingEnabled=false;
  fx.setTransform(...finalMatrix);if(placement.mirror){fx.translate(512,0);fx.scale(-1,1);}fx.drawImage(parts.hairFront,0,0);
  let foreground;
  if(r.signedGarment&&signedGarments.resolve(r.source)===r.signedGarment){
   const layers=r.source.states[frame].layers.filter(l=>l.inFrontOfHead);
   if(layers.length){
    const f=makeCanvas(result.canvas.width,result.canvas.height),fc=f.getContext('2d'),dx=result.info.pivot.x-r.source.pivot[0]*4,dy=result.info.pivot.y-r.source.pivot[1]*4;
    for(const l of layers){
     const image=sourceImages.get(l.sha256);
     if(l.operation!=='source-over'||l.paletteMask||l.mask||l.mirrorX||l.offset||image?.width!==r.signedGarment.width||image?.height!==r.signedGarment.height)
      throw Error('Unregistered native head foreground operation');
     fc.drawImage(image,dx,dy);
    }
    foreground={width:f.width,height:f.height,pixels:fc.getImageData(0,0,f.width,f.height).data};f.width=1;
   }
  }
  const frontProof=paintFront(result.canvas,front,foreground,0,0,helmetForeground);front.width=1;
  for(const c of temporary)c.width=1;
  const pixels=output.getImageData(0,0,result.canvas.width,result.canvas.height).data;let top=result.canvas.height;
  for(let y=0;y<result.canvas.height&&top===result.canvas.height;y++)for(let x=0;x<result.canvas.width;x++)if(pixels[(y*result.canvas.width+x)*4+3]){top=y;break;}
  // World baking crops by bounds. They must include the final rear/front hair,
  // which is composed after the native body calculated its own rectangle.
  const bounds=result.bounds!==undefined?finalRasterBounds(pixels,result.canvas.width,result.canvas.height):undefined;
  return {...result,...(bounds!==undefined?{bounds}:{}),info:{...result.info,source:record.id,visualHeight:Math.max(0,result.info.pivot.y-top),femaleSharedRig:true,baseGarment:true,baseGarmentPixels:garments,femaleHeadIdentity:true,
   frontHairForegroundPreserved:true,frontHairProtectedPixels:frontProof.protectedPixels,frontHairPartialPixels:frontProof.partialPixels}};
 }
 return {resolve,requiredFiles,compose,actorFor,materialActorFor,isFemale};
}
const api={create,isFemale,actorFor,materialActorFor};root.MareFemaleSharedBaseHD=api;
if(typeof module!=='undefined')module.exports=api;
})(globalThis);
