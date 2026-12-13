/* Approved V7 character presentation on the established V6 equipment runtime. Saved identity and combat clocks remain
 * owned by the game. All coordinates exposed to consumers use a foot anchor. */
(function(root){
  'use strict';
  const node=typeof module!=='undefined'&&module.exports;
  const Cosmetics=root.MareCharacterAppearance||(node?require('./character-appearance.js'):null);
  const Base=node?require('./player-v6/compositor.js'):root.KaizokuCompositor;
  const Rig=node?require('./player-v6/rig-engine.js'):root.KaizokuRigCompositor;
  const Fit=node?require('./player-v6/fit/fit-adapter.js'):root.KaizokuFit;
  const LOD=node?require('./player-v6/lod.js'):root.KaizokuLOD;
  const Motion=node?require('./player-v6/timelines.js'):root.KaizokuTimelines;
  const ProjectedPose=node?require('./player-v6/pose-v3.js'):root.KaizokuProjectedPose;
  const Expansion=node?require('./player-v6/motion-expansion.js'):root.KaizokuExpansion;
  const BaseBodies=node?require('./player-v6/base-body-refinement.js'):root.KaizokuBaseBodies;
  const Arms=node?require('./player-v6/v7-arm-motion.js'):root.KaizokuV7Arms;
  const Proportions=node?require('./player-v6/v7-body-proportions.js'):root.KaizokuV7Proportions;
  const Lifecycle=node?require('./player-v6/v7-lifecycle.js'):root.KaizokuV7Lifecycle;
  const FittedRig=Rig?.fitEnabled?Rig:Fit?.decorateRenderer(Rig,Base);
  const PresentationRig=Lifecycle.decorateRenderer(Proportions.decorateRenderer(BaseBodies.decorateRenderer(FittedRig)));
  const manifests=new Map(),pools=new WeakMap();
  const WORLD_HEIGHT=105;
  const directions={front:'south',back:'north',left:'west',right:'east'};
  const femaleHair={original:'female-bob','hair-bob':'female-bob','hair-ponytail':'female-ponytail','hair-wavy':'female-wavy','hair-braided':'female-braid'};
  const actionIds={idle:'idle_sword_sabre',walk:'walk_sword_sabre',run:'run_sword_sabre',attack:'attack_sword_sabre',cast:'cast_palm_shared',hurt:'hurt_sword_sabre'};
  const itemId=item=>item==null?'none':String(item?.def??item);
  const clamp=v=>Math.max(0,Math.min(1,Number(v)||0));

  function actionFor(requested='idle',options={}){
    if(['death','dead','dying'].includes(requested))return{action:'death',presentationAction:'death'};
    if(['hurt','hit','damage',actionIds.hurt].includes(requested))return{action:actionIds.hurt,presentationAction:'hurt'};
    if(options.weaponless||options.freeHandPower||['heal','castPalm','casting','channel'].includes(requested)||/^cast(?:[-_]|$)/.test(requested))return{action:actionIds.cast,presentationAction:'cast'};
    const authored=Expansion?.getAction(requested);
    if(authored)return{action:authored.id,presentationAction:authored.kind};
    const classId=Object.hasOwn(Expansion?.classes||{},options.classId)?options.classId:'sword';
    if(requested==='dodge')return{action:'dodge_'+classId,presentationAction:'dodge'};
    if(requested==='reload')return{action:'reload',presentationAction:'reload'};
    const alias=/^skill[-_]([12])$/.exec(requested),skillIndex=alias?Number(alias[1])-1:options.skillIndex;
    if((skillIndex===0||skillIndex===1)&&/^(attack|skill)(?:[-_]|$)/.test(requested))return{action:`skill_${classId}_${skillIndex}`,presentationAction:'skill'};
    if(['combat-idle','guard'].includes(requested))return{action:actionIds.idle,presentationAction:'idle'};
    if(/^(attack|skill|combo|special)(?:[-_]|$)/.test(requested))return{action:actionIds.attack,presentationAction:'attack'};
    for(const [kind,id]of Object.entries(actionIds))if(requested===kind||requested===id)return{action:id,presentationAction:kind};
    return{action:requested,presentationAction:requested};
  }

  function actionMeta(requested='idle',options={}){
    return Motion.meta(actionFor(requested,options).action,Motion.context({...options,anatomyRevision:'v7'}));
  }

  function sampleClock(meta,options={}){
    const durationMs=Math.max(1,meta.durationMs||1),seconds=Math.max(0,Number(options.time)||0);
    let phase;
    if(meta.loop)phase=Number.isFinite(options.walkPhase)&&['walk','run'].includes(meta.kind)?((options.walkPhase%1)+1)%1:(seconds*1000%durationMs)/durationMs;
    else if(Number.isFinite(options.progress)){
      phase=clamp(options.progress);
      const contact=meta.contactPhases?.[0],hit=options.timing?.hitFrameRatio;
      if(Number.isFinite(contact)&&Number.isFinite(hit)&&hit>0&&hit<1){
        phase=phase<=hit?phase*contact/hit:contact+(phase-hit)*(1-contact)/(1-hit);
      }
    }else if(options.preview&&meta.kind!=='death')phase=Math.min(1,(seconds%(durationMs/1000+.25))*1000/durationMs);
    else phase=clamp(seconds*1000/durationMs);
    return{phase,timeMs:phase*durationMs,durationMs};
  }

  function projectState(player={},options={}){
    const art=root.MareCosmeticArt,chosen=options.cosmeticSelection??art?.selection(player);
    const projected=chosen&&art?.project?art.project(player,chosen):null;
    const saved=player.appearance96||{},look={...(Cosmetics?.read(player)||{}),...saved};
    const female=['female','feminino'].includes(look.gender??look.body);
    const hair=look.hairStyle??look.hair??(player.paperDollLook?.hair==='bald'?'none':'original');
    const face=look.eyeStyle??look.face??'original';
    const equipment=projected?.player.equipment||player.equipment||{};
    const selection={
      body:female?'female':'male',
      face:female?(face==='original'?'female-original':face.replace(/^face-/,'female-')):face,
      hair:female?(femaleHair[hair]||hair):hair,
      weapon:itemId(equipment.weapon),coat:itemId(equipment.coat??equipment.torso),
      head:itemId(equipment.head),legs:itemId(equipment.legs??equipment.pants),
      boots:itemId(equipment.boots),gloves:itemId(equipment.gloves)
    };
    if((projected?.shown||chosen)?.head)selection.hair='none';
    const colors={},palettes={};
    for(const [group,table,field] of [['skin','skins','skinColor'],['hair','hairs','hairColor'],['eyes','eyes','eyeColor']]){
      const color=Cosmetics?.[table]?.[look[field]];
      if(color&&!color.preserveOriginal){palettes[group]=color.ramp.slice();colors[group]=color.ramp[Math.floor(color.ramp.length/2)];}
    }
    if(options.weaponless||options.freeHandPower)selection.weapon='none';
    const pose=actionFor(options.action||'idle',{...options,classId:player.classId});
    return{classId:player.classId||'sword',anatomyRevision:'v7',selection,appearance:{...look,gender:female?'feminino':'masculino'},colors,palettes,view:directions[options.direction]||options.direction||'south',...pose,frame:0,hideHeadgear:(player.preferences?.hideHeadgear??player.hideHeadgear)===true,cosmeticSelection:projected?.shown||chosen||null,showMuzzleFlash:options.showMuzzleFlash!==false};
  }

  const makeCanvas=(w,h)=>{
    if(typeof document!=='undefined')return Object.assign(document.createElement('canvas'),{width:w,height:h});
    if(typeof OffscreenCanvas!=='undefined')return new OffscreenCanvas(w,h);
    throw Error('A canvas factory is required outside a browser.');
  };
  const defaultLoadImage=url=>new Promise((resolve,reject)=>{
    const image=new Image();image.decoding='async';image.onload=()=>resolve(image);
    image.onerror=()=>reject(Error('V6 image unavailable: '+url));image.src=url;
  });
  const visualKey=s=>JSON.stringify([s.classId,s.selection,s.palettes,s.colors,s.hideHeadgear,s.cosmeticSelection||null]);
  const decorationKey=s=>Object.keys(s.cosmeticSelection||{}).length?JSON.stringify([s.cosmeticSelection,s.view]):null;
  function cosmeticRecord(state){
    const art=root.MareCosmeticArt,catalog=root.MareCosmetics;
    if(!art||!catalog)throw Error('V6 cosmetic compositor unavailable');
    const cosmeticLayers={};
    for(const [slot,id]of Object.entries(state.cosmeticSelection||{})){
      const item=catalog.get(id);
      if(!item||item.slot!==slot)throw Error('V6 cosmetic unavailable: '+id);
      cosmeticLayers[slot]={id,layer:item.layer};
    }
    return{direction:state.view,body:'female',colorAppearance:state.appearance,cosmeticLayers};
  }
  async function prepareDecoration({pool,state}){
    const record=cosmeticRecord(state),file=root.MareCosmeticArt.hatFile(record);
    if(!file||pool.decorationImages.has(file))return;
    const image=await pool.loadImage(new URL(file,pool.baseURL).href,{width:512,height:512});
    if((image.naturalWidth||image.width)!==512||(image.naturalHeight||image.height)!==512)throw Error('V6 cosmetic dimensions differ: '+file);
    pool.decorationImages.set(file,image);
  }
  function decorateFrame({pool,canvas,report,state}){
    if(report.deathFrameTransform&&!state.cosmeticUnfallen){
      // Decorate the already articulated receptor before its global fall.
      // The lifecycle supplies that exact transform once; no separate death
      // clock or second rotation can detach cosmetics from the defeated body.
      const source=pool.deathDecorationScratch??=pool.createCanvas(canvas.width,canvas.height);
      const unfalled={...state,cosmeticUnfallen:true},sourceReport=pool.engine.render(source,unfalled);
      if(!sourceReport.ok)throw Error('V6 cosmetic death receptor unavailable');
      const decorated=decorateFrame({pool,canvas:source,report:sourceReport,state:unfalled});
      const M=ProjectedPose.matrices,transform=report.deathFrameTransform;
      const ctx=canvas.getContext('2d');ctx.clearRect(0,0,canvas.width,canvas.height);ctx.save();
      try{ctx.setTransform(...transform);ctx.drawImage(source,0,0);}finally{ctx.restore();}
      if(decorated.bounds){
        const [l,t,r,b]=decorated.bounds,points=[[l,t],[r,t],[r,b],[l,b]].map(p=>M.point(transform,p));
        decorated.bounds=[Math.min(...points.map(p=>p[0])),Math.min(...points.map(p=>p[1])),Math.max(...points.map(p=>p[0])),Math.max(...points.map(p=>p[1]))];
      }
      return decorated;
    }
    const art=root.MareCosmeticArt,record=cosmeticRecord(state),density=4;
    // The V6 bodies share the light undershirt receptor. The existing female
    // material mask owns that cloth; cosmetic availability still uses the saved
    // actor's gender in selection(), without changing any equipment or save.
    const names={NECK:'head','BODY NECK':'chest',HIP:'pelvis',
      'RIGHT SHOULDER':'upperArmR','LEFT SHOULDER':'upperArmL',
      'RIGHT ELBOW':'forearmR','LEFT ELBOW':'forearmL',
      'RIGHT WRIST':'handR','LEFT WRIST':'handL','RIGHT ANKLE':'footR','LEFT ANKLE':'footL'};
    const pose={};
    for(const [name,bone]of Object.entries(names)){
      const point=report.frameJoints[bone];if(point)pose[name]={x:point[0]/density,y:point[1]/density};
    }
    const anchor=report.frameFootAnchor||pool.engine.getFrameAnchor('foot'),info={density,pivot:{x:anchor[0],y:anchor[1]},pose};
    const file=art.hatFile(record),image=file&&pool.decorationImages.get(file);
    let hairless=null;
    if(image&&state.selection.hair!=='none'){
      const bare=pool.hairlessScratch??=pool.createCanvas(canvas.width,canvas.height);
      const result=pool.engine.render(bare,{...state,selection:{...state.selection,hair:'none'}});
      if(!result.ok)throw Error('V6 cosmetic hair receptor unavailable');
      hairless={canvas:bare,info};
    }
    const articulatedHead=state.presentationAction==='death'&&record.cosmeticLayers.head&&report.frameJoints.head;
    const bodyRecord=articulatedHead?{...record,cosmeticLayers:Object.fromEntries(Object.entries(record.cosmeticLayers).filter(([slot])=>slot!=='head'))}:record;
    const result=art.compose({canvas,info},bodyRecord,report.animation.frame,pool.createCanvas,null,!articulatedHead&&image?{image,hairless}:null);
    const passes=[...(result.info.cosmeticPasses||[])];
    let headTransform=null;
    if(articulatedHead){
      // Head cosmetics live in the neck's local frame. Draw their original
      // artwork once, then carry it with the same independent neck release
      // as the face and hair before the lifecycle applies the whole fall.
      const overlay=pool.headDecorationScratch??=pool.createCanvas(canvas.width,canvas.height);
      if(overlay.width!==canvas.width)overlay.width=canvas.width;
      if(overlay.height!==canvas.height)overlay.height=canvas.height;
      overlay.getContext('2d').clearRect(0,0,overlay.width,overlay.height);
      const headRecord={...record,cosmeticLayers:{head:record.cosmeticLayers.head}};
      const head=art.compose({canvas:overlay,info},headRecord,report.animation.frame,pool.createCanvas,null,image?{image}:null);
      const M=ProjectedPose.matrices,neck=report.frameJoints.head;
      const angle=(report.boneRotations?.head||0)*(state.view==='west'?-1:1)*Math.PI/180;
      headTransform=M.multiply(M.translate(...neck),M.multiply(M.rotate(angle),M.translate(-neck[0],-neck[1])));
      const ctx=canvas.getContext('2d');ctx.save();
      try{ctx.setTransform(...headTransform);ctx.drawImage(overlay,0,0);}finally{ctx.restore();}
      passes.push(...(head.info.cosmeticPasses||[]));
    }
    let bounds=null;
    if(passes.includes('head')){
      // A decoration may rise outside all of the base body's drawn layers.
      // Include its mount before the shared renderer cuts the cached frame.
      const neck=report.frameJoints.head;
      const placement=image&&art.hatPlacement(record,info,report.animation.frame);
      if(placement){
        let imageBounds=pool.decorationImageBounds.get(file);
        if(!imageBounds){
          const tile=pool.createCanvas(512,512),ctx=tile.getContext('2d');ctx.drawImage(image,0,0);
          const pixels=ctx.getImageData(0,0,512,512).data;let l=512,t=512,r=-1,b=-1;
          for(let y=0;y<512;y++)for(let x=0;x<512;x++)if(pixels[(y*512+x)*4+3]){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=y;}
          imageBounds=[l,t,r+1,b+1];pool.decorationImageBounds.set(file,imageBounds);
        }
        bounds=[imageBounds[0]+placement.x,imageBounds[1]+placement.y,imageBounds[2]+placement.x,imageBounds[3]+placement.y];
      }else if(neck)bounds=[neck[0]-76,neck[1]-156,neck[0]+76,neck[1]+20];
    }
    if(bounds&&headTransform){
      const [l,t,r,b]=bounds,points=[[l,t],[r,t],[r,b],[l,b]].map(p=>ProjectedPose.matrices.point(headTransform,p));
      bounds=[Math.min(...points.map(p=>p[0])),Math.min(...points.map(p=>p[1])),Math.max(...points.map(p=>p[0])),Math.max(...points.map(p=>p[1]))];
    }
    return{bounds,passes};
  }
  async function prepareDecorations(pool,state){
    const key=decorationKey(state);
    if(!key||pool.decorations.has(key))return;
    if(pool.decorationFailures.has(key))throw Error(pool.decorationFailures.get(key));
    if(pool.decorationPending.has(key))return pool.decorationPending.get(key);
    const task=Promise.resolve().then(()=>pool.prepareDecoration({pool,state})).then(()=>pool.decorations.add(key))
      .catch(error=>{pool.decorationFailures.set(key,error.message);throw error;})
      .finally(()=>pool.decorationPending.delete(key));
    pool.decorationPending.set(key,task);return task;
  }
  const decorationsReady=(pool,state)=>!decorationKey(state)||pool.decorations.has(decorationKey(state));

  class RuntimeRig extends PresentationRig{
    // The public renderer loads an entire wardrobe for its standalone editor.
    // The game explicitly prepares the selected sources instead.
    load(){return Promise.resolve({loaded:0,failed:[]});}
    _motionContext(state){
      const context=super._motionContext(state);
      return state.selection.weapon==='none'&&state.presentationAction==='attack'?Motion.context({...context,weaponFamily:'gauntlet',gripMode:'dual'}):context;
    }
  }

  function createPool(master,profile,options,assetBase){
    const manifest=BaseBodies.prepareManifest(master,profile);
    const pixelLimit=options.cachePixelLimit??(profile==='desktop'?8*1024*1024:profile==='mobile'?3*1024*1024:1024*1024);
    const createCanvas=options.createCanvas||options.makeCanvas||makeCanvas;
    const engine=new RuntimeRig(manifest,{createCanvas,cachePixelLimit:manifest.runtime?.cachePixelLimit||pixelLimit});
    return{manifest,profile,engine,createCanvas,loadImage:options.loadImage||defaultLoadImage,assetBase,baseURL:options.baseURL,
      prepareDecoration:options.prepareDecoration||prepareDecoration,decorateFrame:options.decorateFrame||decorateFrame,
      decorationImages:new Map(),decorationImageBounds:new Map(),decorations:new Set(),decorationPending:new Map(),decorationFailures:new Map(),
      sourcePending:new Map(),sourceFailures:new Map(),sourcePixels:0,cache:new Map(),pixels:0,pixelLimit,scratch:createCanvas(engine.width,engine.height),renders:0,hits:0};
  }

  function requiredSources(pool,state){
    const found=new Set(),hidden=pool.engine.hiddenSlots(state);
    const visit=value=>{
      if(!value||typeof value!=='object')return;
      if(typeof value.source==='string'&&Object.hasOwn(pool.manifest.sources,value.source))found.add(value.source);
      for(const [key,child]of Object.entries(value))if(!['directions','views','sourceProvenance'].includes(key))visit(child);
    };
    for(const slot of pool.engine.slots){
      if(hidden.has(slot.id))continue;
      const selected=pool.engine.optionFor(slot,state);
      if(!selected.option){if(!selected.empty||slot.required)throw Error('V6 has no '+slot.id+' item '+selected.id);continue;}
      if(selected.option._missingDirection)throw Error('V6 has no '+state.view+' view for '+slot.id+'/'+selected.id);
      visit(selected.option);
    }
    if(state.selection.body==='male'&&state.selection.face==='original'&&state.selection.hair==='original'&&state.selection.head==='18'&&!state.hideHeadgear){
      visit(pool.manifest.referenceHeadGroups?.[state.view==='west'?'east':state.view]);
    }
    return found;
  }

  async function loadSource(pool,id){
    if(pool.engine.images.has(id))return;
    if(pool.sourceFailures.has(id))throw Error(pool.sourceFailures.get(id));
    if(pool.sourcePending.has(id))return pool.sourcePending.get(id);
    const task=(async()=>{
      const info=pool.manifest.sources[id],url=new URL(typeof info==='string'?info:info.url,pool.assetBase).href;
      try{
        const image=await pool.loadImage(url,info),width=image.naturalWidth||image.width,height=image.naturalHeight||image.height;
        if(!(width>0&&height>0)||info.width&&width!==info.width||info.height&&height!==info.height)throw Error('V6 source dimensions differ: '+id);
        pool.engine.images.set(id,image);pool.sourcePixels+=width*height;pool.engine.fitRawCache?.clear();
      }catch(error){pool.sourceFailures.set(id,error.message);throw error;}
      finally{pool.sourcePending.delete(id);}
    })();
    pool.sourcePending.set(id,task);return task;
  }

  function metaFor(pool,state){
    const meta=pool.engine.getActionMeta(state.action,state);
    if(!meta)throw Error('V6 action unavailable: '+state.presentationAction);
    return meta;
  }

  function raster(pool,state,options){
    const meta=metaFor(pool,state),clock=sampleClock(meta,options);
    const steps=pool.profile==='desktop'?96:pool.profile==='mobile'?64:48;
    let phase=meta.loop?Math.round(clock.phase*steps)%steps/steps:Math.round(clock.phase*steps)/steps;
    // Preserve the authored contact and the flash peak exactly when the game
    // reaches either landmark, rather than rounding them across the impact.
    for(const contact of meta.contactPhases||[])for(const critical of [contact,contact-.015])if(Math.abs(clock.phase-critical)<1e-8)phase=critical;
    const studio=!!(options.preview||options.previewFit||options.inventoryPresentation||options.fit);
    const density=studio?4:pool.profile==='desktop'?2:pool.profile==='mobile'?1.5:1;
    const key=JSON.stringify([visualKey(state),state.view,state.action,state.presentationAction,phase,density,state.showMuzzleFlash]);
    if(pool.cache.has(key)){const frame=pool.cache.get(key);pool.cache.delete(key);pool.cache.set(key,frame);pool.hits++;return frame;}
    const sampled={...state,timeMs:phase*meta.durationMs};
    const report=pool.engine.render(pool.scratch,sampled);
    if(!report.ok)throw Error(report.diagnostics.map(d=>d.message||d.code).join('; '));
    if(state.presentationAction==='death')Object.assign(report.animation,{kind:'death',durationMs:meta.durationMs,phase,loop:false,terminal:phase===1});
    const boxes=report.drawn.map(d=>d.bounds).filter(Boolean);
    if(!boxes.length)throw Error('V6 produced an empty avatar.');
    if(decorationKey(state)){
      if(!decorationsReady(pool,state))throw Error('V6 cosmetic sources are not ready');
      const decorated=pool.decorateFrame({pool,canvas:pool.scratch,report,state:sampled});
      if(decorated?.bounds)boxes.push(decorated.bounds);
      report.cosmeticPasses=decorated?.passes||Object.keys(state.cosmeticSelection);
    }
    for(const flash of report.animation.muzzleFlashes||[])if(flash.active){const r=flash.length+flash.halfWidth;boxes.push([flash.origin[0]-r,flash.origin[1]-r,flash.origin[0]+r,flash.origin[1]+r]);}
    const left=Math.max(0,Math.floor(Math.min(...boxes.map(b=>b[0])))-2),top=Math.max(0,Math.floor(Math.min(...boxes.map(b=>b[1])))-2);
    const right=Math.min(pool.scratch.width,Math.ceil(Math.max(...boxes.map(b=>b[2])))+2),bottom=Math.min(pool.scratch.height,Math.ceil(Math.max(...boxes.map(b=>b[3])))+2);
    const width=Math.max(1,right-left),height=Math.max(1,bottom-top),worldScale=WORLD_HEIGHT/(pool.manifest.rig?.bodyHeight||630.04),factor=worldScale*density;
    const canvas=pool.createCanvas(Math.max(1,Math.ceil(width*factor)),Math.max(1,Math.ceil(height*factor)));
    const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(pool.scratch,left,top,width,height,0,0,canvas.width,canvas.height);
    const frame={canvas,report,meta,phase,bounds:[left,top,width,height],anchor:report.frameFootAnchor||pool.engine.getFrameAnchor('foot'),worldScale,key};
    pool.renders++;pool.cache.set(key,frame);pool.pixels+=canvas.width*canvas.height;
    while(pool.pixels>pool.pixelLimit&&pool.cache.size>1){const oldest=pool.cache.keys().next().value,old=pool.cache.get(oldest);pool.pixels-=old.canvas.width*old.canvas.height;pool.cache.delete(oldest);}
    return frame;
  }

  function paint(ctx,frame,options){
    const scale=options.scale==null?1:Number(options.scale);
    if(!Number.isFinite(scale)||scale<=0)return false;
    const [left,top,width,height]=frame.bounds,[ax,ay]=frame.anchor;
    let k=frame.worldScale*scale,x=(options.x||0)+(left-ax)*k,y=(options.y||0)+(top-ay)*k;
    if(options.inventoryPresentation||options.previewFit||options.fit){
      const cw=ctx.canvas.width,ch=ctx.canvas.height,margin=8,available=Math.min((cw-2*margin)/width,(ch-2*margin)/height);
      const wanted=options.previewFit?Math.min(192/height,available):options.fit||options.avatarZoom===null?available:frame.worldScale*(options.avatarZoom??3);
      k=Math.min(wanted,available);
      if(!(k>0))return false;
      x=(cw-width*k)/2;y=(ch-height*k)/2;
      if(options.avatarWorldPose||options.footAnchor){
        const footX=options.x??cw/2,footY=options.y??ch-24;
        const extent=(space,size)=>size>0?space/size:Infinity;
        k=Math.min(k,extent(footX-margin,ax-left),extent(cw-footX-margin,left+width-ax),extent(footY-margin,ay-top),extent(ch-footY-margin,top+height-ay));
        x=footX+(left-ax)*k;y=footY+(top-ay)*k;
      }
    }
    ctx.save();try{ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(frame.canvas,x,y,width*k,height*k);}finally{ctx.restore();}
    return true;
  }

  function create(options={}){
    const baseURL=options.baseURL||root.document?.baseURI||root.location?.href||'http://localhost/';
    const manifestURL=new URL(options.manifestURL||'assets/player-v6/manifest.json',baseURL).href;
    const profile=LOD.choose(options.profile||'auto',options.environment||LOD.environment());
    const onChange=options.onChange||(()=>{}),held=new WeakMap();
    let pool,state='loading',error=null,last=null,loading=0;
    async function initialize(){
      state='loading';error=null;last=null;
      try{
        let master=options.manifest;
        if(!master){
          if(!manifests.has(manifestURL)){
            const request=Promise.resolve().then(()=>options.fetchJSON?options.fetchJSON(manifestURL):fetch(manifestURL).then(r=>{if(!r.ok)throw Error('V6 manifest HTTP '+r.status);return r.json();}))
              .then(data=>{if(!data||data.version<6||!Array.isArray(data.slots))throw Error('Approved V6 manifest unavailable.');return data;})
              .catch(cause=>{if(manifests.get(manifestURL)===request)manifests.delete(manifestURL);throw cause;});
            manifests.set(manifestURL,request);
          }
          master=await manifests.get(manifestURL);
        }
        if(!master||master.version<6||!Array.isArray(master.slots))throw Error('Approved V6 manifest unavailable.');
        let versions=pools.get(master);if(!versions){versions=new Map();pools.set(master,versions);}
        const key=profile+'|'+manifestURL;
        if(!versions.has(key))versions.set(key,createPool(master,profile,{...options,baseURL},new URL('.',manifestURL).href));
        pool=versions.get(key);await pool.engine.ready;state='ready';onChange();return true;
      }catch(cause){state='failed';error=cause.message;onChange();return false;}
    }
    let ready=initialize();

    const handles=player=>!!player&&!player.zoanTransformed&&player.equipment?.visual_completo==null;
    const resolve=(player,o)=>{
      const s=projectState(player,o);
      if(!['south','north','east','west'].includes(s.view))throw Error('V6 direction unavailable: '+s.view);
      metaFor(pool,s);return s;
    };
    async function prepare(player,o={}){
      if(!handles(player)||!await ready)return false;
      loading++;
      try{
        for(const view of o.allDirections?['south','east','north','west']:[o.direction||'south']){
          const s=resolve(player,{...o,direction:view}),ids=[...requiredSources(pool,s)];
          let next=0;await Promise.all(Array.from({length:Math.min(4,ids.length)},async()=>{while(next<ids.length)await loadSource(pool,ids[next++]);}));
          await prepareDecorations(pool,s);
          raster(pool,s,{...o,action:o.action||'idle',time:0,progress:0});
        }
        error=null;onChange();return true;
      }catch(cause){error=cause.message;last={state:'failed',error,consumer:o.consumer||'world'};onChange();return false;}
      finally{loading--;}
    }
    function draw(ctx,player,o={}){
      if(!handles(player))return false;
      if(!pool){void prepare(player,o);last={state:'loading',consumer:o.consumer||'world'};return false;}
      try{
        const s=resolve(player,o),sources=requiredSources(pool,s);
        if([...sources].some(id=>!pool.engine.images.has(id))||!decorationsReady(pool,s)){void prepare(player,o);const previous=held.get(player);last={state:'loading',consumer:o.consumer||'world'};return previous?paint(ctx,previous,o):false;}
        const frame=raster(pool,s,o),painted=paint(ctx,frame,o);
        if(painted){held.set(player,frame);last={state:'rendered',renderer:'v6',anatomyRevision:'v7',animationId:frame.report.animation.id,durationMs:frame.meta.durationMs,deathStage:frame.report.deathStage||null,terminal:!!frame.report.deathTerminal,frameAnchor:frame.anchor.slice(),action:s.presentationAction,direction:s.view,consumer:o.consumer||'world',frame:Math.min(frame.meta.frameCount-1,Math.floor(frame.phase*frame.meta.frameCount)),phase:frame.phase,profile,visualHeight:WORLD_HEIGHT,selection:{...s.selection},cosmeticPasses:frame.report.cosmeticPasses||[],warnings:frame.report.warnings||[]};}
        return painted;
      }catch(cause){error=cause.message;last={state:'failed',error,consumer:o.consumer||'world'};return false;}
    }
    function canDraw(player,o={}){
      if(!pool||!handles(player))return false;
      try{const s=resolve(player,o);return [...requiredSources(pool,s)].every(id=>pool.engine.images.has(id))&&decorationsReady(pool,s);}catch{return false;}
    }
    function projectileOrigin(player,heroOrOptions={},pose,scale=1){
      const o=pose===undefined?{...heroOrOptions}:{...pose,x:heroOrOptions.x,y:heroOrOptions.y,scale,direction:pose.direction||heroOrOptions.direction};
      o.action=o.action||'attack';
      if(!canDraw(player,o))return null;
      try{
        const s=resolve(player,o),meta=metaFor(pool,s);
        if(s.presentationAction==='death')return null;
        if(!Number.isFinite(o.progress))o.progress=Number.isFinite(o.timing?.hitFrameRatio)?o.timing.hitFrameRatio:meta.contactPhases?.[0]??.42;
        const frame=raster(pool,{...s,showMuzzleFlash:true},o),report=frame.report;
        let sockets=(report.animation.muzzleFlashes||[]).map(f=>({side:f.side,point:f.origin,aim:f.direction}));
        if(!sockets.length&&s.selection.weapon!=='none'){
          const selected=pool.engine.optionFor(pool.engine.slotMap.get('weapon'),s).option;
          for(const layer of report.drawn.filter(d=>d.slot==='weapon')){
            const descriptor=(selected?.layers||[selected]).find(d=>d?.bone===layer.bone&&d.source===layer.source);
            if(!descriptor?.aimPoint)continue;
            const u=descriptor.aimPoint[0]/layer.rect[2],v=descriptor.aimPoint[1]/layer.rect[3];
            const p=[layer.dest[0]+layer.dest[2]*(descriptor.flipX?1-u:u),layer.dest[1]+layer.dest[3]*v];
            sockets.push({side:layer.bone?.slice(-1)||'R',point:ProjectedPose.matrices.point(layer.transform,p)});
          }
        }
        if(!sockets.length){
          const side=s.presentationAction==='cast'?'L':'R',hand=report.frameJoints['hand'+side],elbow=report.frameJoints['forearm'+side];
          if(!hand)return null;
          const length=Math.hypot(hand[0]-elbow[0],hand[1]-elbow[1])||1;
          sockets=[{side,point:[hand[0]+(hand[0]-elbow[0])/length*18,hand[1]+(hand[1]-elbow[1])/length*18]}];
        }
        const multiplier=o.scale==null?1:Number(o.scale);if(!(multiplier>0&&Number.isFinite(multiplier)))return null;
        const k=frame.worldScale*multiplier,[ax,ay]=frame.anchor;
        const world=sockets.map(socket=>({side:socket.side,x:(o.x||0)+(socket.point[0]-ax)*k,y:(o.y||0)+(socket.point[1]-ay)*k,...(socket.aim?{aim:{x:socket.aim[0],y:socket.aim[1]}}:{})}));
        const picked=world.find(s=>s.side===o.side)||world[0];
        return{...picked,sockets:world,weapon:s.selection.weapon,direction:s.view,frame:Math.floor(frame.phase*meta.frameCount),phase:frame.phase,renderer:'v6'};
      }catch(cause){error=cause.message;return null;}
    }
    function retry(){
      if(!pool){
        if(state==='failed')ready=initialize();
        onChange();return true;
      }
      pool.sourceFailures.clear();pool.decorationFailures.clear();error=null;last=null;onChange();return true;
    }
    function snapshot(){return{state,error,last,loading:loading>0,profile,renderer:'v6',source:pool?{loaded:pool.engine.images.size,pending:pool.sourcePending.size,pixels:pool.sourcePixels,failed:[...pool.sourceFailures]}:null,cosmetics:pool?{loaded:pool.decorationImages.size,pending:pool.decorationPending.size,failed:[...pool.decorationFailures]}:null,cache:pool?{entries:pool.cache.size,pixels:pool.pixels,pixelLimit:pool.pixelLimit,renders:pool.renders,hits:pool.hits}:null};}
    const drawFittedAvatar=(ctx,player,o={})=>draw(ctx,player,{action:'idle',direction:'south',time:0,...o,inventoryPresentation:true,avatarZoom:o.fit?null:o.zoom??3});
    const getActionMeta=(player,o={})=>pool?metaFor(pool,resolve(player,o)):null;
    return{active:true,get ready(){return ready;},prepare,prepareStablePose:prepare,draw,drawFittedAvatar,getActionMeta,canDraw,projectileOrigin,handles,snapshot,retry,height:()=>WORLD_HEIGHT};
  }

  const api={projectState,actionFor,actionMeta,sampleClock,create,WORLD_HEIGHT,DEATH_DURATION_MS:Lifecycle.deathMeta().durationMs};
  root.MarePlayerV6Runtime=api;
  if(node)module.exports=api;
})(globalThis);
