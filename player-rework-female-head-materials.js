/* Shared female material adapter. Reuses native face/iris/hair rasters and signed
   ownership. No head scaling, pose changes or inferred painted pixels. */
(function(root){
'use strict';
const BP='tools/rework-base-hd/assets/',HP='tools/rework-accessories/assets/';
function create({appearance,ownership,makeCanvas,appearanceAPI=root.MareAppearance96,skinAPI=root.MareNativeSkinHD,data=root.MareFemalePaletteDataV3||(typeof require==='function'?require('./player-rework-female-head-palette-data.js'):null)}={}){
 if(!appearance?.registry?.compose||!ownership?.directions||!makeCanvas||!appearanceAPI||!skinAPI||data?.schema!=='female-head-material-ownership-v3')throw Error('Female head material dependencies missing');
 const get=(images,p)=>{const v=images.get(p);if(!v)throw Error('Missing head material source '+p);return v;};
 const retainedNeckRows=new Map();
 function neckRows(direction){
  if(retainedNeckRows.has(direction))return retainedNeckRows.get(direction);
  const points=new Map(data.hairSkin[direction].rows.map(row=>[row[1]*640+row[0],row])),seen=new Set(),keep=[];
  const [x0,y0,x1,y1]=ownership.directions[direction].walkDifferenceBounds.map(v=>v+64);
  // Keep the authored skin components that touch the already registered neck
  // junction. Forehead, ear and isolated jaw-edge skin are different components.
  for(const start of points.keys()){
   if(seen.has(start))continue;const queue=[start];seen.add(start);
   for(let at=0;at<queue.length;at++){const p=queue[at];for(const next of [p-641,p-640,p-639,p-1,p+1,p+639,p+640,p+641])if(points.has(next)&&!seen.has(next)){seen.add(next);queue.push(next);}}
   const rows=queue.map(p=>points.get(p));
   if(rows.some(([x,y])=>x>=x0-1&&x<=x1+1&&y>=y0-1&&y<=y1+1))keep.push(...rows);
  }
  retainedNeckRows.set(direction,keep);return keep;
 }
 function read(image){const c=makeCanvas(image.width,image.height),x=c.getContext('2d');x.drawImage(image,0,0);const d=x.getImageData(0,0,c.width,c.height);c.width=1;return d;}
 function resolve(direction,options={}){
  const look={hair:options.hair||'bob',hairColor:options.hairColor||'original',eyeStyle:options.eyeStyle||'original',eyeColor:options.eyeColor||'original',skin:options.skin||options.skinColor||'original',head:options.head};
  const resolved=appearance.resolve(direction,look);
  let recipe=resolved.recipe;
  if(!recipe)recipe=appearance.registry.resolve(resolved.source,{hair:'original',appearance:{eyeColor:'brown'}});
  if(!recipe)throw Error('Original head material recipe unavailable');
  return {...resolved,original:false,look,recipe:{...recipe,id:recipe.id+':material-v3:'+JSON.stringify(look)}};
 }
 function requiredFiles(resolved){return appearance.registry.requiredFiles(resolved.recipe);}
 function compose(resolved,images){
  const base=resolved.source,recipe=resolved.recipe,o=ownership.directions[base.direction];
  if(!recipe||!recipe.fused||base.pack.density!==4||base.pack.frame.width!==128||base.pack.frame.height!==128||recipe.ownership.walkHead!==o.walkHead)throw Error('Expected registered 512px female head recipe');
  const look=resolved.look||{hair:recipe.style,hairColor:recipe.hairColor||'original',eyeStyle:recipe.eyeStyle||'original',eyeColor:recipe.eyeColor||'original',skin:recipe.skinColor||'original'};
  const hairRamp=look.hairColor!=='original'?appearanceAPI.hairs[look.hairColor]?.ramp:null;
  const skinRamp=look.skin!=='original'?appearanceAPI.skins[look.skin]?.ramp:null;
  const eyeRamp=look.eyeColor!=='original'?root.MareCharacterAppearance?.eyes[look.eyeColor]?.ramp:null;
  if(look.hairColor!=='original'&&!hairRamp||look.skin!=='original'&&!skinRamp||look.eyeColor!=='original'&&!eyeRamp)throw Error('Unknown requested head palette');
  const prepared=new Map(images),temporary=[];
  const raw=new Map(o.attackLayers.map(l=>[l.source,read(get(images,BP+l.source+'.png'))]));
  const faceLayer=o.attackLayers.find(l=>l.id==='face'),irisLayer=o.attackLayers.find(l=>l.id==='iris'),face=raw.get(faceLayer.source),iris=raw.get(irisLayer.source);
  const jawTrim=new Uint8Array(640*640);
  // The clean bald scaffold has a wider blank jaw than the actual female face.
  // It leaked as a light stripe below the cheek when original hair was removed.
  // Below the authored mouth box, use the existing face alpha as its boundary.
  if(base.direction==='south'&&recipe.style!=='original'){
   const clean=raw.get(o.cleanHead)||read(get(images,BP+o.cleanHead+'.png'));
   const mouth=o.protectedFaceBoxes.find(b=>b[1]===205&&b[3]===221);
   if(!mouth)throw Error('Signed South mouth boundary missing');
   for(let y=mouth[1];y<=mouth[3];y++)for(let x=0;x<640;x++){const p=y*640+x;if(clean.data[p*4+3]&&!face.data[p*4+3])jawTrim[p]=1;}
  }
  function store(source,path,original,skinRanks,hairRanks,irisRanks,trim){
   const c=makeCanvas(original.width,original.height),ctx=c.getContext('2d'),pixels=ctx.createImageData(original.width,original.height);pixels.data.set(original.data);
   for(const [ranks,ramp]of [[skinRanks,skinRamp],[hairRanks,hairRamp],[irisRanks,eyeRamp]])if(ranks&&ramp)pixels.data.set(appearanceAPI.recolor(pixels.data,ranks,ramp));
   if(trim)for(let p=0;p<trim.length;p++)if(trim[p])pixels.data.fill(0,p*4,p*4+4);
   ctx.putImageData(pixels,0,0);prepared.set(path+source+'.png',c);temporary.push(c);return c;
  }
  for(const layer of o.attackLayers){
   if(prepared.get(BP+layer.source+'.png')!==images.get(BP+layer.source+'.png'))continue;
   const original=raw.get(layer.source),rgba=original.data,w=original.width,n=w*original.height;
   let sm=null,hm=null,im=null,trim=null;
   if(layer.slot==='headBase'){
    sm=skinAPI.mask(rgba,w,'anatomy');if(jawTrim.some(Boolean))trim=jawTrim;
   }else if(layer.id==='face'){
    sm=skinAPI.mask(rgba,w,'mixed');hm=new Uint8Array(n);const hr=appearanceAPI.materialMask(rgba,'hair');
    for(const [y,left,right]of o.fringeSpans)for(let x=left;x<=right;x++){const p=y*w+x;sm[p]=0;hm[p]=hr[p];}
    // Restore only already registered skin pixels that share the fringe's bbox.
    const signed=new Uint8Array(n);
    if(base.direction==='south'&&layer.source===skinAPI.boundedSouthForeheadSource)skinAPI.boundedSouthForehead(layer.source,rgba,signed,w,original.height);
    if(['east','west'].includes(base.direction)&&layer.source===data.lateralForehead.source[base.direction])for(const [westX,y,rank,R,G,B,A]of data.lateralForehead.rows){
     const x=base.direction==='west'?westX:639-westX,p=y*w+x,i=p*4;
     if(rgba[i]!==R||rgba[i+1]!==G||rgba[i+2]!==B||rgba[i+3]!==A)throw Error('Signed lateral forehead source changed');signed[p]=rank;
    }
    for(let p=0;p<n;p++){if(signed[p]){sm[p]=signed[p];hm[p]=0;}if(iris.data[p*4+3]){sm[p]=0;hm[p]=0;}}
   }else if(layer.id==='iris'){
    im=appearanceAPI.materialMask(rgba,'iris');
    // The registered iris is brown pigment, neutral catchlights and black ink.
    // The existing blue-iris repair already uses this pigment boundary.
    for(let p=0;p<n;p++){const i=p*4;if(!(rgba[i]>rgba[i+1]+10&&rgba[i+1]>rgba[i+2]))im[p]=0;}
   }else if(layer.slot==='hair'){
    const signed=data.hairSkin[base.direction];if(layer.source!==signed.source)throw Error('Original hair skin source changed');
    sm=new Uint8Array(n);for(const[x,y,rank,R,G,B,A]of signed.rows){const p=y*w+x,i=p*4;if(rgba[i]!==R||rgba[i+1]!==G||rgba[i+2]!==B||rgba[i+3]!==A)throw Error('Signed hair skin pixel changed');sm[p]=rank;}
    hm=appearanceAPI.materialMask(rgba,'hair');for(let p=0;p<n;p++)if(sm[p])hm[p]=0;
   }
   store(layer.source,BP,original,sm,hm,im,trim);
  }
  // Preserve the original walk/idle neck differences, but assign them to skin
  // rather than hair. Outside that signed junction use the same layered source.
  const oldProject=makeCanvas(640,640),newProject=makeCanvas(640,640),ox=oldProject.getContext('2d'),nx=newProject.getContext('2d');
  for(const l of [...o.attackLayers].sort((a,b)=>a.depth-b.depth)){ox.drawImage(get(images,BP+l.source+'.png'),0,0);nx.drawImage(get(prepared,BP+l.source+'.png'),0,0);}
  const oldPixels=ox.getImageData(64,64,512,512).data,newPixels=nx.getImageData(64,64,512,512).data,walk=read(get(images,BP+o.walkHead+'.png'));
  const neckRanks=skinAPI.mask(walk.data,512,'mixed',[[o.walkDifferenceBounds[0],o.walkDifferenceBounds[1],o.walkDifferenceBounds[2],o.walkDifferenceBounds[3]]]);
  const neckPixels=skinRamp?appearanceAPI.recolor(walk.data,neckRanks,skinRamp):walk.data;
  const wc=makeCanvas(512,512),wx=wc.getContext('2d'),wd=wx.createImageData(512,512),[x0,y0,x1,y1]=o.walkDifferenceBounds;
  for(let p=0;p<512*512;p++){
   const i=p*4,x=p%512,y=Math.floor(p/512),different=walk.data[i+3]!==oldPixels[i+3]||walk.data[i+3]&&(walk.data[i]!==oldPixels[i]||walk.data[i+1]!==oldPixels[i+1]||walk.data[i+2]!==oldPixels[i+2]);
   if(different&&(x<x0||x>x1||y<y0||y>y1))throw Error('Original neck source differs outside signed junction');
   const correctJaw=jawTrim[(y+64)*640+x+64];
   wd.data.set((different&&!correctJaw?neckPixels:newPixels).subarray(i,i+4),i);
  }
  wx.putImageData(wd,0,0);prepared.set(BP+o.walkHead+'.png',wc);temporary.push(wc);oldProject.width=1;newProject.width=1;
  // Named hair assets have their own semantic layer and never contain the face.
  if(recipe.source&&hairRamp)for(const layer of recipe.source.layers.filter(l=>l.slot==='hair')){
   const original=read(get(images,HP+layer.source+'.png'));store(layer.source,HP,original,null,appearanceAPI.materialMask(original.data,'hair'),null,null);
  }
  const nativeRecipe={...recipe,id:recipe.id+':source-materials-v3:'+JSON.stringify(look)+':'+recipe.style,hairColor:null,eyeColor:null,skinColor:null,eyeStyle:look.eyeStyle==='original'?null:look.eyeStyle,registeredBlueIris:undefined,profileNeckRestore:false,profileNeckBridge:false,northNeckContact:false};
  const tile=appearance.registry.compose(base,nativeRecipe,prepared),copy=makeCanvas(512,512),copyContext=copy.getContext('2d');copyContext.drawImage(tile,0,0);
  // The authored original hair raster also carries anatomical islands, including
  // most of the profile neck. Removing that whole raster for a named hairstyle
  // omitted the neck while the fused walk restoration kept only its bottom strip.
  // Restore those already signed skin pixels at their exact source coordinates,
  // beneath existing face/hair and only into fully transparent missing coverage.
  // No pixels are extended, moved, sampled from another row or painted.
  if(recipe.style!=='original'){
   const skinIslands=data.hairSkin[base.direction],source=read(get(prepared,BP+skinIslands.source+'.png')),out=copyContext.getImageData(0,0,512,512);
   for(const[x,y]of neckRows(base.direction)){const tx=x-64,ty=y-64;if(tx<0||ty<0||tx>=512||ty>=512)throw Error('Signed neck island outside native head registration');const to=(ty*512+tx)*4,from=(y*640+x)*4;if(!out.data[to+3])out.data.set(source.data.subarray(from,from+4),to);}
   copyContext.putImageData(out,0,0);
  }
  // The receiving male body pack stores its last neck rows in headBase. The
  // body-only atlas therefore omits them. Reuse those signed authored pixels
  // at the registered NECK socket and the existing profile-neck junction,
  // with the exact source-to-female transform.
  // This registration is RGBA-exact for every current idle/walk/attack matrix.
  const socket=data.maleNeckSocket?.directions[base.direction],rest=base.pack.directions[base.direction].rest.NECK;
  if(!socket||socket.femaleRestNeck.x!==rest.x||socket.femaleRestNeck.y!==rest.y)throw Error('Native male neck socket registration missing');
  const nativeSupport=makeCanvas(640,640),supportContext=nativeSupport.getContext('2d'),supportPixels=supportContext.createImageData(640,640);
  const palette=skinRamp?.map(hex=>hex.slice(1).match(/../g).map(v=>parseInt(v,16)));
  for(const[x,y,rank,R,G,B,A]of socket.rows){const rgb=palette?palette[rank-1]:[R,G,B];supportPixels.data.set([...rgb,A],(y*640+x)*4);}
  supportContext.putImageData(supportPixels,0,0);
  const registeredSupport=makeCanvas(512,512),registeredContext=registeredSupport.getContext('2d');registeredContext.imageSmoothingEnabled=false;
  registeredContext.drawImage(nativeSupport,...socket.translationToFemaleTileNative);
  const support=registeredContext.getImageData(0,0,512,512),out=copyContext.getImageData(0,0,512,512);
  // The lower socket belongs to the receiving body. The original female walk
  // head includes its old body's neckline; keeping that outline on top of a
  // different body creates a dark double seam. Replace only the signed lower
  // neck region with the exact receiving-body pixels. Facial pixels are above
  // this region, and the authored original hair keeps its separate ownership.
  const junction=socket.lowerJunction;
  if(!junction)throw Error('Registered receiving neck junction missing');
  const originalHair=recipe.style==='original'?raw.get(data.hairSkin[base.direction].source):null;
  const originalHairSkin=originalHair?new Set(data.hairSkin[base.direction].rows.map(([x,y])=>y*640+x)):null;
  const [jx0,jy0,jx1,jy1]=junction.femaleTileBounds;
  for(let i=0;i<out.data.length;i+=4){
   const p=i/4,x=p%512,y=Math.floor(p/512),sourceP=(y+64)*640+x+64;
   const keepOriginalHair=originalHair&&originalHair.data[sourceP*4+3]&&!originalHairSkin.has(sourceP);
   if(x>=jx0&&x<jx1&&y>=jy0&&y<jy1&&!keepOriginalHair&&!face.data[sourceP*4+3])out.data.set(support.data.subarray(i,i+4),i);
   else if(!out.data[i+3]&&support.data[i+3])out.data.set(support.data.subarray(i,i+4),i);
  }
  copyContext.putImageData(out,0,0);nativeSupport.width=1;registeredSupport.width=1;
  for(const canvas of temporary)canvas.width=1;
  return copy;
 }
 return {...appearance,resolve,requiredFiles,compose,materialVersion:'female-head-materials-v3'};
}
const api={create};root.MareFemaleHeadPaletteV3=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
