/* Approved PR 518 sprite atlas presentation. No combat entity or saved position. */
(function(root,factory){
 const api=factory(root);
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.MarePetRenderer=api;
})(globalThis,function(root){
 'use strict';
 const scriptBase=root.document?.currentScript?.src;
 const ART_ROOT='prototypes/pets-hd/';
 const canonical=id=>({'den-den-mushi':'den_den_mushi','dugongo-kung-fu':'kung_fu_dugong'})[id]||id;
 const finite=(value,fallback=0)=>Number.isFinite(value)?value:fallback;
 const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
 const direction=value=>({front:'south',back:'north',left:'west',right:'east'})[value]||(['south','north','east','west'].includes(value)?value:'south');
 const offset={south:[-29,-24],north:[29,30],east:[-34,18],west:[34,18]};
 function phase(id){let n=2166136261;for(const char of String(id))n=Math.imul(n^char.charCodeAt(0),16777619);return(n>>>0)/4294967296;}

 function create(options={}){
  let manifest=options.manifest??null,manifestPromise=null,manifestError=false,touch=0;
  let worldManifest=options.worldManifest??null,worldPromise=null;
  let hudManifest=options.hudManifest??null,hudPromise=null,hudFailed=false;
  const records=new Map(),meta=new Map();
  const url=path=>{
   const base=options.baseUrl??scriptBase;if(!base)return path;
   const result=new URL(path,base),revision=new URL(base).searchParams.get('v');
   if(revision)result.searchParams.set('v',revision);return result.href;
  };
  function indexManifest(){
   meta.clear();
   if(!manifest||!Array.isArray(manifest.pets)||!Array.isArray(manifest.cell)||!Array.isArray(manifest.anchor))return;
   for(const pet of manifest.pets){
    const id=canonical(pet.id);if(!pet.clips?.idle)continue;
    meta.set(id,{...pet,id,artId:pet.id,gestureDuration:finite(pet.clips.gesture?.frames)/finite(manifest.fps,24),
     worldScale:finite(manifest.worldPixelScale,.5)*Math.min(1,48/Math.max(1,pet.nominalWorldHeight)),
     icon:'assets/pets/icons/'+id+'.png'});
   }
  }
  if(manifest)indexManifest();
  function loadManifest(){
   if(manifest)return Promise.resolve(manifest);
   if(manifestPromise)return manifestPromise;
   const fetcher=options.fetch??root.fetch?.bind(root);
   if(!fetcher)return Promise.resolve(null);
   manifestPromise=fetcher(url(ART_ROOT+'manifest.json')).then(response=>{
    if(!response.ok)throw Error('pet_manifest_unavailable');return response.json();
   }).then(value=>{manifest=value;indexManifest();return manifest;}).catch(()=>{manifestError=true;return null;});
   return manifestPromise;
  }
  function loadWorldManifest(){
   if(worldManifest)return Promise.resolve(worldManifest);
   if(worldPromise)return worldPromise;
   const fetcher=options.fetch??root.fetch?.bind(root);if(!fetcher)return Promise.resolve(null);
   worldPromise=fetcher(url('assets/pets/world/manifest.json')).then(response=>{
    if(!response.ok)throw Error('pet_world_manifest_unavailable');return response.json();
   }).then(value=>{
    if(value.version!==1||value.pixelRatio!==.5||value.sourceAnimationRevision!==manifest.animationRevision)throw Error('pet_world_manifest_mismatch');
    for(const [id,pet]of meta)for(const [action,clip]of Object.entries(pet.clips)){
     const packed=value.pets?.[id]?.[action];
     if(!packed||!/^assets\/pets\/world\/[a-z_]+-(idle|move|gesture)\.webp$/.test(packed.file)||
        !Array.isArray(packed.size)||packed.size.length!==2||!packed.size.every(n=>Number.isInteger(n)&&n>0&&n<=4096)||
        !Array.isArray(packed.rects)||!Array.isArray(packed.frames)||packed.frames.length!==4||
        packed.frames.some(row=>!Array.isArray(row)||row.length!==clip.frames||row.some(f=>!Array.isArray(f)||f.length!==3||!f.every(Number.isInteger)||!packed.rects[f[0]])))
      throw Error('pet_world_clip_mismatch');
     for(const rect of packed.rects)if(rect.length!==4||!rect.every(Number.isInteger)||rect[0]<0||rect[1]<0||rect[2]<1||rect[3]<1||rect[0]+rect[2]>packed.size[0]||rect[1]+rect[3]>packed.size[1])throw Error('pet_world_rect_mismatch');
    }
    worldManifest=value;return value;
   }).catch(()=>null);return worldPromise;
  }
  function assetFor(pet,action,world){
   const clip=pet.clips[action];if(!clip)return null;
   const packed=(world?worldManifest:hudManifest)?.pets?.[pet.id]?.[action],ratio=world?finite(manifest.worldPixelScale,.5):1;
   return {clip,packed,key:(packed?.file??clip.file)+':'+ratio,file:packed?.file??ART_ROOT+clip.file,
    width:packed?.size[0]??Math.round(clip.cols*manifest.cell[0]*ratio),
    height:packed?.size[1]??Math.round(clip.rowsPerDirection*manifest.directions.length*manifest.cell[1]*ratio),ratio};
  }
  function loadHudManifest(){
   if(hudManifest)return Promise.resolve(hudManifest);
   if(hudPromise)return hudPromise;
   hudFailed=false;
   const fetcher=options.fetch??root.fetch?.bind(root);if(!fetcher){hudFailed=true;return Promise.resolve(null);}
   hudPromise=fetcher(url('assets/pets/hud/manifest.json')).then(async response=>{
    // Older published builds may not have the compact HUD manifest. Only an
    // explicit absence permits the native source; errors must stay observable.
    if(response.status===404||response.status===410)return null;
    if(!response.ok)throw Error('pet_hud_manifest_unavailable');
    const value=await response.json();
    if(value.version!==1||value.pixelRatio!==1||value.sourceAnimationRevision!==manifest.animationRevision)throw Error('pet_hud_manifest_mismatch');
    for(const [id,pet]of meta)for(const [action,clip]of Object.entries(pet.clips)){
     const packed=value.pets?.[id]?.[action];
     if(!packed||packed.file!=='assets/pets/hud/'+id+'-'+action+'.webp'||
        !Array.isArray(packed.size)||packed.size.length!==2||!packed.size.every(n=>Number.isInteger(n)&&n>0&&n<=4096)||
        !Array.isArray(packed.rects)||!Array.isArray(packed.frames)||packed.frames.length!==4||
        packed.frames.some(row=>!Array.isArray(row)||row.length!==clip.frames||row.some(f=>!Array.isArray(f)||f.length!==3||!f.every(Number.isInteger)||!packed.rects[f[0]])))
      throw Error('pet_hud_clip_mismatch');
     for(const rect of packed.rects)if(!Array.isArray(rect)||rect.length!==4||!rect.every(Number.isInteger)||rect[0]<0||rect[1]<0||rect[2]<1||rect[3]<1||rect[0]+rect[2]>packed.size[0]||rect[1]+rect[3]>packed.size[1])throw Error('pet_hud_rect_mismatch');
     for(const row of packed.frames)for(const frame of row){
      const rect=packed.rects[frame[0]];
      if(frame[1]<0||frame[2]<0||frame[1]+rect[2]>manifest.cell[0]||frame[2]+rect[3]>manifest.cell[1])throw Error('pet_hud_offset_mismatch');
     }
    }
    hudManifest=value;return value;
   }).catch(()=>{hudFailed=true;hudPromise=null;return null;});return hudPromise;
  }
  async function decodeImage(src,width,height){
   if(options.loadImage)return options.loadImage(src,{width,height});
   // One bitmap per atlas, shared by every follower. Decode the world copy at
   // its authored scale; a selected HUD preview can request the native copy.
   if(root.createImageBitmap&&root.fetch){
    const response=await root.fetch(src);if(!response.ok)throw Error('pet_atlas_unavailable');
    const blob=await response.blob();
    try{return await root.createImageBitmap(blob,{resizeWidth:width,resizeHeight:height,resizeQuality:'pixelated'});}
    catch{/* Older engines can display the original atlas without changing frames. */}
   }
   const ImageClass=options.Image??root.Image;if(!ImageClass)throw Error('pet_image_unavailable');
   return new Promise((resolve,reject)=>{const image=new ImageClass();image.onload=()=>resolve(image);image.onerror=reject;image.src=src;});
  }
  function trimPreviews(){
   const previews=[...records.entries()].filter(([,entry])=>!entry.world&&entry.image).sort((a,b)=>b[1].touch-a[1].touch);
   // Native HUD atlases are only needed for the selected idle and its gesture.
   for(const [key,entry]of previews.slice(2)){entry.image.close?.();records.delete(key);}
  }
  async function prepare(id,settings={}){
   if(!manifest)await loadManifest();
   const pet=meta.get(id);if(!pet)return false;
   if(settings.world&&!worldManifest&&!options.manifest)await loadWorldManifest();
   if(!settings.world&&!hudManifest&&!options.manifest)await loadHudManifest();
   if(!settings.world&&hudFailed)return false;
   const actions=['idle',...(settings.move?['move']:[]),...(settings.gesture?['gesture']:[])];
   const world=settings.world===true;
   const results=await Promise.all(actions.map(action=>{
    const art=assetFor(pet,action,world);if(!art)return false;
    const {key,ratio,clip,packed}=art;
    let entry=records.get(key);
    if(entry&&entry.state!=='failed'){entry.touch=++touch;return entry.promise;}
    entry={world,ratio,packed,pixelRatio:ratio,image:null,state:'loading',touch:++touch,promise:null};records.set(key,entry);
    entry.promise=decodeImage(url(art.file),art.width,art.height).then(image=>{
     entry.image=image;entry.state='ready';entry.ratio=image.width/(packed?packed.size[0]:clip.cols*manifest.cell[0]);
     // Selection and drawing determine recency. A slow response for a pet the
     // user already left must not evict the current preview when it completes.
     if(!world)trimPreviews();return true;
    }).catch(()=>{entry.state='failed';return false;});
    return entry.promise;
   }));
   return results.every(Boolean);
  }
  function metadata(id){return meta.get(id)??null;}
  function hasGesture(id){return !!meta.get(id)?.clips.gesture;}
  function drawAt(ctx,id,x,y,settings={}){
   const pet=meta.get(id);if(!pet)return false;
   const fps=finite(manifest.fps,24),seconds=Math.max(0,finite(settings.seconds));
   let action=pet.clips[settings.action]?settings.action:'idle',clip=pet.clips[action],time=seconds;
   if(!clip.loop&&time>=clip.frames/fps){time-=clip.frames/fps;action='idle';clip=pet.clips.idle;}
   let art=assetFor(pet,action,settings.world),entry=records.get(art.key);
   if(!entry?.image){
    // No static placeholder or false locomotion: fall back to a prepared idle
    // while the authored moving clip loads in the shared cache.
    clip=pet.clips.idle;art=assetFor(pet,'idle',settings.world);entry=records.get(art.key);
    if(!entry?.image)return false;
   }
   entry.touch=++touch;
   const index=clip.loop?Math.floor(time*fps)%clip.frames:Math.min(clip.frames-1,Math.floor(time*fps));
   const row=manifest.directions.indexOf(direction(settings.direction));
   const [cw,ch]=manifest.cell,[ax,ay]=manifest.anchor,scale=finite(settings.scale,settings.world?pet.worldScale:finite(manifest.worldPixelScale,.5));
   const sx=(index%clip.cols)*cw,sy=(Math.max(0,row)*clip.rowsPerDirection+Math.floor(index/clip.cols))*ch;
   ctx.save();ctx.imageSmoothingEnabled=false;
   if(settings.alpha!==undefined)ctx.globalAlpha=finite(ctx.globalAlpha,1)*clamp(settings.alpha,0,1);
   if(entry.packed){
    const frame=entry.packed.frames[Math.max(0,row)][index],rect=entry.packed.rects[frame[0]],pixelRatio=entry.pixelRatio;
    const factor=scale/pixelRatio;
    ctx.drawImage(entry.image,rect[0]*entry.ratio,rect[1]*entry.ratio,rect[2]*entry.ratio,rect[3]*entry.ratio,
     x+(frame[1]-ax*pixelRatio)*factor,y+(frame[2]-ay*pixelRatio)*factor,rect[2]*factor,rect[3]*factor);
   }else ctx.drawImage(entry.image,sx*entry.ratio,sy*entry.ratio,cw*entry.ratio,ch*entry.ratio,x-ax*scale,y-ay*scale,cw*scale,ch*scale);
   ctx.restore();return true;
  }
  function drawPreview(ctx,id,settings={}){
   const pet=meta.get(id);if(!pet)return false;
   const size=Math.max(16,finite(settings.size,144));
   return drawAt(ctx,id,finite(settings.x,size/2),finite(settings.y,size*.85),{...settings,world:false,
    scale:size/(2*Math.max(64,pet.nominalWorldHeight*2))});
  }
  function createScene(){
   const followers=new Map(),entries=[];let sceneKey=null,drawn=0,culled=0;
   function clear(){followers.clear();entries.length=0;sceneKey=null;drawn=0;culled=0;}
   function actors(owners,seconds,view={}){
    const key=String(view.mapId??'')+':'+String(view.instanceId??'');
    if(key!==sceneKey){clear();sceneKey=key;}
    const now=finite(seconds),retained=new Set();entries.length=0;drawn=0;culled=0;
    for(const owner of owners??[]){
     const point=owner?.hero??owner,id=owner?.id,petId=owner?.equippedPetId;
     if(!id||!petId||!Number.isFinite(point?.x)||!Number.isFinite(point?.y)||owner.visible===false||point.visible===false||
        owner.hidden===true||owner.petHidden===true||point.hidden===true||owner.connected===false||owner.withdrawn||owner.alive===false||Number.isFinite(owner.hp)&&owner.hp<=0)continue;
     if(manifest&&!meta.has(petId))continue;
     retained.add(id);
     const facing=direction(point.direction??owner.direction),delta=offset[facing];
     const targetX=point.x+delta[0],targetY=point.y+delta[1];
     let state=followers.get(id);
     const teleported=!state||state.petId!==petId||now<state.lastTime||now-state.lastTime>1||Math.hypot(point.x-state.ownerX,point.y-state.ownerY)>240;
     if(teleported){
      state={ownerId:id,petId,x:targetX,y:targetY,direction:facing,ownerX:point.x,ownerY:point.y,lastTime:now,animation:phase(id)*2,
       action:'idle',seconds:0,alpha:1,gestureStarted:null,prepared:false,entry:null};
      state.entry={kind:'pet',y:state.y,obj:state};followers.set(id,state);
     }
     const dt=clamp(now-state.lastTime,0,.1),dx=targetX-state.x,dy=targetY-state.y,distance=Math.hypot(dx,dy);
     const moved=distance>.6&&dt>0,blend=1-Math.exp(-dt*10);
     if(moved){
      const travel=distance*blend;state.x+=dx*blend;state.y+=dy*blend;
      state.direction=Math.abs(dx)>Math.abs(dy)?dx<0?'west':'east':dy<0?'north':'south';
      state.animation+=dt*clamp(travel/Math.max(dt,.001)/100,.5,1.8);state.gestureStarted=null;
     }else {state.direction=facing;state.animation+=dt;}
     state.action=moved?'move':'idle';state.seconds=state.animation;
     const pet=meta.get(petId);
     if(state.gestureStarted!==null){
      const elapsed=now-state.gestureStarted;
      if(pet&&elapsed<pet.gestureDuration){state.action='gesture';state.seconds=Math.max(0,elapsed);}else state.gestureStarted=null;
     }
     state.lastTime=now;state.ownerX=point.x;state.ownerY=point.y;state.alpha=clamp(finite(owner.alpha,1),0,1);state.entry.y=state.y;
     const camera=view.camera,width=view.width??camera?.width,height=view.height??camera?.height;
     if(camera&&width>0&&height>0&&(state.x+64<camera.x||state.x-64>camera.x+width||state.y+20<camera.y||state.y-100>camera.y+height)){culled++;continue;}
     if(!view.hidden){
      if(!state.prepared){state.prepared=true;void prepare(petId,{world:true,move:true});}
      entries.push(state.entry);
     }
    }
    for(const id of followers.keys())if(!retained.has(id))followers.delete(id);
    return entries;
   }
   function interact(id,seconds){
    const state=followers.get(id);if(!state||state.action==='move'||!hasGesture(state.petId))return false;
    state.gestureStarted=finite(seconds,state.lastTime);void prepare(state.petId,{world:true,gesture:true});return true;
   }
   function draw(ctx,entry){
    const state=entry?.obj??entry;if(!state)return false;
    const result=drawAt(ctx,state.petId,state.x,state.y,{world:true,direction:state.direction,action:state.action,seconds:state.seconds,alpha:state.alpha});
    if(result)drawn++;return result;
   }
   return {actors,draw,interact,clear,snapshot:()=>({owners:followers.size,visible:entries.length,drawn,culled})};
  }
  function snapshot(){return {manifest:manifest?'ready':manifestError?'failed':'loading',worldAtlases:worldManifest?'compact':'original',hudAtlases:hudManifest?'compact':hudFailed?'failed':'original',assets:records.size,
   ready:[...records.values()].filter(r=>r.image).length,decodedBytes:[...records.values()].reduce((n,r)=>n+(r.image?r.image.width*r.image.height*4:0),0),
   failed:[...records.values()].filter(r=>r.state==='failed').length};}
  return {prepare,metadata,hasGesture,drawPreview,createScene,snapshot};
 }
 const shared=create();return {...shared,create};
});
