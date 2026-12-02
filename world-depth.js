'use strict';
/* Depth metadata and original-pixel overlays for flattened owner maps. */
((root)=>{
 const assetBase=typeof document!=='undefined'?document.currentScript?.src:null;
 const cache=new Map(),images=new Map(),overlays=new Map(),loadStates=new Map();let mask=null,cover=null;
 function prepare(items){if(typeof Image!=='function')return;for(const id of new Set(items.filter(p=>p.type!=='pixel'||p.mapId!=='conchas').map(p=>p.assetId).filter(Boolean)))if(!images.has(id)){const im=new Image();const file='assets/map-depth/objects/'+id+'.png';im.src=assetBase?new URL(file,assetBase).href:file;images.set(id,im);}}
 const ready=()=>[...images.values()].every(im=>im.complete&&im.naturalWidth>0);
 function maskedOverlay(p,source){const im=images.get(p.assetId);if(!im?.complete||!im.naturalWidth)return null;if(overlays.has(p))return overlays.get(p);const canvas=document.createElement('canvas');canvas.width=Math.ceil(p.w);canvas.height=Math.ceil(p.h);const c=canvas.getContext('2d');c.imageSmoothingEnabled=false;c.drawImage(source,p.x,p.y,p.w,p.h,0,0,p.w,p.h);c.globalCompositeOperation='destination-in';c.drawImage(im,0,0,p.w,p.h);overlays.set(p,canvas);if(overlays.size>64)overlays.delete(overlays.keys().next().value);return canvas;}

 function regions(id){if(cache.has(id))return cache.get(id);let items=[];
  const imported=root.MareMapExports?.get(id);
  if(id==='alabasta'&&root.MareAlabastaLiving)items=root.MareAlabastaLiving.props();
  else if(id==='loguetown'&&root.MareLoguetownLiving)items=root.MareLoguetownLiving.props();
  else if(root.MareThrillerLiving?.has(id))items=root.MareThrillerLiving.props();
  else if(imported)items=imported.props.map(p=>({...p,type:imported.spriteMode==='painted'&&(id==='marineford'||id.startsWith('marineford-')||id.startsWith('alubarna-')||['loguetown','arlong','baratie','syrup','rare','dawn','conchas','orange','alabasta','quest-dungeons'].includes(id))?(id==='marineford'||id.startsWith('marineford-')?'marineford':id==='quest-dungeons'?'boss-arena':id.startsWith('alubarna-')?'alubarna-city':id==='dawn'?'dawn-village':id==='conchas'?'conchas-marine':id==='orange'?'orange-town':id==='alabasta'?'alabasta-desert':id):'export',mapId:id,tall:p.h>56}));
  else if(root.MareSkypiea?.has(id))items=root.MareSkypiea.props.filter(p=>!p.cloud).map(p=>({...p,type:'sky',tall:p.h>96}));
  else if(id==='lobby'&&root.MareLobby){items=root.MareLobby.depthObjects.map(p=>({id:p.id,x:p.x,y:p.y,w:p.w,h:p.h,base:p.pivotY,tall:p.h>72,type:'lobby',assetId:p.assetId}));}
  else if(id==='impel-down'&&root.MareImpel){items=root.MareImpel.props.map(p=>({...p,type:'impel-down',mapId:id}));}
  else if(root.MareAlubarna?.worlds[id])items=root.MareAlubarna.props.filter(p=>p.h>40).map(p=>({...p,tall:p.h>96,type:'alubarna'}));
  else if(id==='alabasta'&&root.MareAlabasta)items=root.MareAlabasta.props.filter(p=>p.h>40).map(p=>({id:p.id,x:p.x,y:p.y,w:p.w,h:p.h,base:p.base,tall:p.h>96,type:'alabasta',assetId:p.assetId}));
  else if(id==='dawn'&&root.MareDawn)items=root.MareDawn.props.map(p=>({id:p.id,x:p.bounds.x,y:p.bounds.y,w:p.bounds.width,h:p.bounds.height,base:p.y,tall:['house','tree'].includes(p.kind),type:'dawn',prop:p}));
  else if(id==='embers'&&root.MareEmber)items=root.MareEmber.props.filter(p=>!p.ground).map(p=>{const size=128*p.scale;return {id:p.id,x:p.drawX??p.x-size/2,y:p.drawY??p.y-size*.85,w:size,h:size,base:p.y,tall:size>80,type:'ember',prop:p};});
  else if(root.MarePixelWorldMaps?.[id]){items=root.MarePixelWorldMaps[id].props.map(p=>({id:p.id||p.placementId,x:p.x,y:p.y,w:p.width,h:p.height,base:p.bottomY,tall:p.height>96,type:'pixel',mapId:id,assetId:p.assetId}));if(id==='conchas')items.push(...(root.MareConchasStructures?.colliders||[]).map((p,i)=>({id:'fort-'+i,x:p.x,y:p.y-80,w:p.w,h:p.h+80,base:p.y+p.h,tall:true,type:'pixel',mapId:id})));}
  else if(root.MareNewIslands?.[id]){const world=root.MareNewIslands[id],source=root.MareNewIslandObjects[id];items=source.placements.map(([assetIndex,x,y,w,h],i)=>{const pt=world.sourceCell(x,y),tree=source.assets[assetIndex]==='21d6c94c-29cb-440d-87d7-f2e6e54fb923';return {id:id+'-'+i,x:pt.x-w*32,y:pt.y+32-h*64,w:w*64,h:h*64,base:pt.y+32,tall:h>1.5,tree,type:'island',mapId:id,assetId:source.assets[assetIndex]};});}
  const seen=new Set();items=items.filter(p=>{if(![p.x,p.y,p.w,p.h,p.base].every(Number.isFinite)||p.w<=0||p.h<=0)return false;const key=[p.type,p.x,p.y,p.w,p.h,p.base].join(':');if(seen.has(key))return false;seen.add(key);return true;});cache.set(id,items);prepare(items);return items;
 }
 function draw(ctx,p,actors){
  if(p.type==='alabasta-living')return root.MareAlabastaLiving.drawProp(ctx,p);
  if(p.type==='loguetown-living')return root.MareLoguetownLiving.drawProp(ctx,p);
  if(p.type==='thriller-living')return root.MareThrillerLiving.drawProp(ctx,p);
  if(p.type==='impel-down'){
   if(!actors.some(a=>root.MareWorld.occluded(a,[p],a.visualHeight||120,a.visualWidth||64)))return false;
   return root.MareImpel.drawProp(ctx,p);
  }
  if(p.type==='marineford'||p.type==='boss-arena'||p.type==='alubarna-city'||p.type==='alabasta-desert'||p.type==='orange-town'||p.type==='conchas-marine'||p.type==='dawn-village'||p.type==='loguetown'||p.type==='arlong'||p.type==='baratie'||p.type==='syrup'||p.type==='rare'){
   if(!actors.some(a=>root.MareWorld.occluded(a,[{...p,tall:true}],a.visualHeight||120,a.visualWidth||64)))return false;
   return (p.type==='marineford'?root.MareMarineford:p.type==='boss-arena'?root.MareBossArena:p.type==='alubarna-city'?root.MareAlubarnaCity:p.type==='alabasta-desert'?root.MareAlabastaDesert:p.type==='orange-town'?root.MareOrangeTown:p.type==='conchas-marine'?root.MareConchasMarine:p.type==='dawn-village'?root.MareDawnVillage:p.type==='rare'?root.MareRareAnimals:p.type==='syrup'?root.MareSyrup:p.type==='baratie'?root.MareBaratie:p.type==='arlong'?root.MareArlong:root.MareLoguetown).drawProp(ctx,p);
  }
  if(p.type==='sky'){if(actors.some(a=>root.MareWorld.occluded(a,[{...p,tall:true}],a.visualHeight||120,a.visualWidth||64)))root.MareSkypiea.drawProp(ctx,p);return true;}if(!actors.some(a=>root.MareWorld.occluded(a,[{...p,tall:true}],a.visualHeight||120,a.visualWidth||64)))return false;
  if(p.type==='dawn'){root.MareDawnRenderer.prop(ctx,p.prop,actors);return true;}
  if(p.type==='ember'){root.MareEmberRenderer.prop(ctx,p.prop);return true;}
  const image=p.type==='export'?root.MareMapExports.prepare(p.mapId):p.type==='alubarna'?root.MareAlubarna.image:p.type==='alabasta'?root.MareAlabasta.image:p.type==='lobby'?root.MareLobby.image:p.type==='pixel'?root.MarePixelWorldMaps.imageCache[p.mapId==='conchas'?'conchasForeground':p.mapId]:root.MareNewIslands.images[p.mapId];
  if(!image?.complete||!image.naturalWidth)return false;
  if(p.type==='export'||p.mapId!=='conchas'){const overlay=maskedOverlay(p,image);if(!overlay)return false;ctx.save();ctx.imageSmoothingEnabled=false;ctx.drawImage(overlay,p.x,p.y);ctx.restore();return true;}
  ctx.save();ctx.imageSmoothingEnabled=false;ctx.beginPath();
  if(p.tree)ctx.ellipse(p.x+p.w/2,p.y+p.h/2,p.w/2,p.h/2,0,0,Math.PI*2);
  else ctx.rect(p.x,p.y,p.w,p.h);
  ctx.clip();ctx.drawImage(image,p.x,p.y,p.w,p.h,p.x,p.y,p.w,p.h);ctx.restore();return true;
 }
 function silhouette(ctx,actor,paint,{height=120,width=160,alpha=.48,occluders=null}={}){
  if(typeof document==='undefined')return false;mask ||= document.createElement('canvas');const w=Math.ceil(width),h=Math.ceil(height+32);if(mask.width!==w||mask.height!==h){mask.width=w;mask.height=h;}
  const c=mask.getContext('2d'),left=Math.floor(actor.x-w/2),top=Math.floor(actor.y-height);c.clearRect(0,0,w,h);c.save();c.imageSmoothingEnabled=false;c.translate(-left,-top);paint(c,actor.x,actor.y);c.restore();c.save();c.globalCompositeOperation='source-in';c.fillStyle='#edfff6';c.fillRect(0,0,w,h);c.restore();
  if(occluders){cover ||= document.createElement('canvas');if(cover.width!==w||cover.height!==h){cover.width=w;cover.height=h;}const o=cover.getContext('2d');o.clearRect(0,0,w,h);o.save();o.translate(-left,-top);for(const p of occluders)if(!['loguetown-living','alabasta-living','thriller-living'].includes(p.type)||root.MareWorld.occluded(actor,[p],height,width))draw(o,p,[{...actor,visualHeight:height,visualWidth:width}]);o.restore();c.save();c.globalCompositeOperation='destination-in';c.drawImage(cover,0,0);c.restore();}
  ctx.save();ctx.globalAlpha*=alpha;ctx.imageSmoothingEnabled=false;ctx.drawImage(mask,left,top);ctx.restore();return true;
 }
 function state(id){
  if(id==='alabasta'&&root.MareAlabastaLiving)return root.MareAlabastaLiving.state();
  if(id==='loguetown'&&root.MareLoguetownLiving)return root.MareLoguetownLiving.state();
  if(root.MareThrillerLiving?.has(id))return root.MareThrillerLiving.state();
  const previous=loadStates.get(id);
  if(typeof previous==='string')return previous;
  const assets=previous||regions(id).map(p=>images.get(p.assetId)).filter(Boolean);
  const result=assets.some(im=>im.complete&&!im.naturalWidth)?'failed':assets.every(im=>im.complete)?'ready':'loading';
  loadStates.set(id,result==='loading'?assets:result);
  return result;
 }
 root.MareWorldDepth={regions,draw,silhouette,ready,state};if(typeof module!=='undefined')module.exports=root.MareWorldDepth;
})(globalThis);

