/* Modular garment / anatomical fit. Authored pixels are never repainted.
 * Fit sockets live in source pixels and follow the very same shin/head transform
 * as the visible art. No screen-space Y cutoff, no male fallback for female art.
 */
(function (root) {
  'use strict';
  const EPS = 1e-7;
  const I = [1, 0, 0, 1, 0, 0];
  const copy = x => x == null ? x : JSON.parse(JSON.stringify(x));
  const finitePoint = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
  const point = (m, p) => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
  const mul = (a, b) => [a[0]*b[0]+a[2]*b[1], a[1]*b[0]+a[3]*b[1], a[0]*b[2]+a[2]*b[3], a[1]*b[2]+a[3]*b[3], a[0]*b[4]+a[2]*b[5]+a[4], a[1]*b[4]+a[3]*b[5]+a[5]];
  const inverse = m => {
    const d = m[0]*m[3]-m[1]*m[2];
    if (Math.abs(d) < EPS) throw new Error('Transformação de encaixe singular.');
    return [m[3]/d,-m[1]/d,-m[2]/d,m[0]/d,(m[2]*m[5]-m[3]*m[4])/d,(m[1]*m[4]-m[0]*m[5])/d];
  };
  const sub = (a,b) => [a[0]-b[0],a[1]-b[1]];
  const dot = (a,b) => a[0]*b[0]+a[1]*b[1];
  const norm = v => {const l=Math.hypot(...v);return l>EPS?[v[0]/l,v[1]/l]:[0,1];};
  const polygonArea = p => p.reduce((s,a,i) => {const b=p[(i+1)%p.length];return s+a[0]*b[1]-b[0]*a[1];},0)/2;
  const halfPlane = (poly, distance) => {
    const out=[];
    for (let i=0;i<poly.length;i++) {
      const a=poly[i],b=poly[(i+1)%poly.length],da=distance(a),db=distance(b),ia=da<=EPS,ib=db<=EPS;
      if(ia)out.push(a.slice());
      if(ia!==ib){const t=da/(da-db);out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}
    }
    return out;
  };
  const intersect = (subject, convexClip) => {
    let result=subject.map(p=>p.slice());
    const sign=polygonArea(convexClip)>=0?1:-1;
    for(let i=0;i<convexClip.length&&result.length;i++){
      const a=convexClip[i],b=convexClip[(i+1)%convexClip.length];
      result=halfPlane(result,p=>-sign*((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])));
    }
    return result;
  };

  function genderOf(state) {
    const value=state.gender || state.appearance?.gender || state.selection?.body;
    return ['female','woman','feminino'].includes(value)?'female':'male';
  }
  function resolveGenderOption(option,state,slot) {
    if(!option)return option;
    const variants=option.variants||option.byGender;
    if(!variants)return option;
    const gender=genderOf(state),variant=variants[gender];
    if(!variant)return {...option,_missingVariant:gender,_missingDirection:state.view||'south',_variantSlot:slot};
    const merged={...option,...variant,_gender:gender};
    delete merged.variants;delete merged.byGender;
    return merged;
  }

  function defaultDestination(d,rect) {
    if(d.sourceAnchor&&d.anchor){
      const scale=Number(d.scale??1),ax=d.flipX?rect[2]-d.sourceAnchor[0]:d.sourceAnchor[0];
      return[d.anchor[0]-ax*scale,d.anchor[1]-d.sourceAnchor[1]*scale,rect[2]*scale,rect[3]*scale];
    }
    const box=d.dest||[0,0,rect[2],rect[3]],s=Math.min(box[2]/rect[2],box[3]/rect[3]),a=d.align||[.5,.5];
    return[box[0]+(box[2]-rect[2]*s)*a[0],box[1]+(box[3]-rect[3]*s)*a[1],rect[2]*s,rect[3]*s];
  }
  function sourceToRest(layer,destination=defaultDestination) {
    const d=layer.descriptor,r=layer.rect,box=destination(d,r),sx=box[2]/r[2],sy=box[3]/r[3];
    let m=[d.flipX?-sx:sx,0,0,sy,box[0]+(d.flipX?box[2]:0),box[1]];
    const p=d.anchor||[box[0]+box[2]/2,box[1]+box[3]/2],a=(d.restRotation||0)*Math.PI/180;
    if(a)m=mul([Math.cos(a),Math.sin(a),-Math.sin(a),Math.cos(a),p[0]-Math.cos(a)*p[0]+Math.sin(a)*p[1],p[1]-Math.sin(a)*p[0]-Math.cos(a)*p[1]],m);
    return m;
  }
  function alignSockets(layer,sourcePair,targetPair) {
    if(!sourcePair?.every(finitePoint)||!targetPair?.every(finitePoint)||sourcePair.length!==2||targetPair.length!==2)throw new Error('Encaixe requer dois pares de pontos válidos.');
    const a=sub(sourcePair[1],sourcePair[0]),b=sub(targetPair[1],targetPair[0]),distance=Math.hypot(...a);
    if(distance<EPS||Math.hypot(...b)<EPS)throw new Error('Pontos de encaixe coincidentes.');
    return{...layer,descriptor:{...layer.descriptor,sourceAnchor:sourcePair[0].slice(),anchor:targetPair[0].slice(),scale:Math.hypot(...b)/distance,restRotation:(Math.atan2(b[1],b[0])-Math.atan2(a[1],a[0]))*180/Math.PI,flipX:false}};
  }
  function sourcePolygon(layer) {
    return layer.descriptor.clipPolygon||[[0,0],[layer.rect[2],0],[layer.rect[2],layer.rect[3]],[0,layer.rect[3]]];
  }
  function clipToRestPolygon(layer,restPolygon,destination) {
    const inv=inverse(sourceToRest(layer,destination));
    const clip=restPolygon.map(p=>point(inv,p)),poly=intersect(sourcePolygon(layer),clip);
    return poly.length<3?null:{...layer,descriptor:{...layer.descriptor,clipPolygon:poly}};
  }
  function clipToRestPlanes(layer,planes,destination) {
    const m=sourceToRest(layer,destination);
    let poly=sourcePolygon(layer).map(p=>p.slice());
    for(const plane of planes)poly=halfPlane(poly,p=>plane(point(m,p)));
    return poly.length<3?null:{...layer,descriptor:{...layer.descriptor,clipPolygon:poly}};
  }
  function mouthFrame(shaft,settings,destination) {
    const m=sourceToRest(shaft,destination),center=point(m,settings.center);
    const sourceX=point(m,[settings.center[0]+1,settings.center[1]]),sourceY=point(m,[settings.center[0],settings.center[1]+1]);
    const scaleX=Math.hypot(...sub(sourceX,center)),scaleY=Math.hypot(...sub(sourceY,center));
    return {center,axis:norm(sub(sourceY,center)),tangent:norm(sub(sourceX,center)),
      halfWidth:settings.halfWidth*scaleX,halfHeight:settings.halfHeight*scaleY,
      overlap:settings.overlap??3,inset:settings.inset??1.5,taperLength:settings.taperLength??34,
      bone:shaft.descriptor.bone,sourcePart:shaft.descriptor.part};
  }
  const framePoint=(f,x,y)=>[f.center[0]+f.tangent[0]*x+f.axis[0]*y,f.center[1]+f.tangent[1]*x+f.axis[1]*y];
  function trouserPlanes(layer,frame,destination) {
    const m=sourceToRest(layer,destination),rest=sourcePolygon(layer).map(p=>point(m,p));
    const sourceWidth=Math.max(...rest.map(p=>Math.abs(dot(sub(p,frame.center),frame.tangent))));
    const width=Math.max(2,frame.halfWidth-frame.inset),end=frame.halfHeight+frame.overlap;
    const taper=Math.max(.1,(Math.max(width+2,sourceWidth)-width)/frame.taperLength);
    return [
      p=>dot(sub(p,frame.center),frame.axis)-end,
      p=>dot(sub(p,frame.center),frame.tangent)-width-(end-dot(sub(p,frame.center),frame.axis))*taper,
      p=>-dot(sub(p,frame.center),frame.tangent)-width-(end-dot(sub(p,frame.center),frame.axis))*taper
    ];
  }
  function frontRimPolygon(layer,settings) {
    const [cx,cy]=settings.center,rx=settings.halfWidth,ry=settings.halfHeight,w=layer.rect[2],h=layer.rect[3];
    const poly=[[0,cy],[cx-rx,cy]];
    // Bottom half of the actual opening. Raster rim pixels remain intact.
    for(let i=1;i<=12;i++){const a=Math.PI-i*Math.PI/12;poly.push([cx+Math.cos(a)*rx,cy+Math.sin(a)*ry]);}
    poly.push([w,cy],[w,h],[0,h]);return poly;
  }
  const ROLES={'rear-rim':0,'skin-continuity':1,'trouser-thigh':2,'trouser-shin':3,'front-rim':4,'foot-skin':5,foot:6};
  function withRole(layer,side,role,order) {
    return {...layer,order:order??layer.order,fitSide:side,fitOrderRole:role,descriptor:{...layer.descriptor,fitSide:side,fitOrderRole:role}};
  }

  class Adapter {
    constructor(manifest){this.manifest=manifest;}
    applyPlan(plan,context={}) {
      const raw=context.rawLayers||plan.layers,selected=context.selected||{},destination=context.destination||defaultDestination;
      const boot=selected.boots?.option||selected.boots,head=selected.head?.option||selected.head;
      const fit=boot?.fit||{},sides=fit.sides||{};
      plan.fitSockets=[];plan.fitWarnings=[];
      // A real source variant is mandatory if an option declares gendered art.
      for(const [slot,selection] of Object.entries(selected)){
        const option=selection?.option||selection;
        if(option?._missingVariant)plan.diagnostics.push({code:'missing-gender-art',slot,gender:option._missingVariant,message:`A arte ${option._missingVariant} de ${slot} não foi fornecida.`});
      }
      if((selected.body?.option||selected.body)?.anatomicalFit?.trimJoints)this.applyAnatomicalJoints(plan,raw,destination);
      for(const side of ['R','L']) {
        if(fit.exactWithLegs&&String(plan.state.selection?.legs)===String(fit.exactWithLegs))continue;
        const socket=sides[side];if(!socket)continue;
        if(!finitePoint(socket.center)||!(socket.halfWidth>0)||!(socket.halfHeight>0)){
          plan.fitWarnings.push({code:'invalid-boot-socket',side});continue;
        }
        const shaft=raw.find(l=>l.slot==='boots'&&l.descriptor.part===(socket.part||'boot-shaft-'+side))||plan.layers.find(l=>l.slot==='boots'&&l.descriptor.part===(socket.part||'boot-shaft-'+side));
        if(!shaft){plan.fitWarnings.push({code:'missing-boot-shaft',side});continue;}
        const frame=mouthFrame(shaft,socket,destination),shin='shin'+side;
        const isFullShin=l=>l.slot==='legs'&&l.descriptor.bone===shin&&(l.descriptor.fitPart==='full-shin'||l.descriptor.part==='trouser-shin-'+side||l.descriptor.requiresEmptySlot==='boots');
        // A synthesized visible far shin must win over the auxiliary fabric
        // in the unposed input. Otherwise the boot fit replaces the new limb
        // with that hidden helper and opens a gap at the far knee in E/W.
        const isVisibleShin=l=>isFullShin(l)&&!String(l.descriptor.part||'').startsWith('hidden-fabric')&&!String(l.descriptor.part||'').endsWith('-fit-input')&&l.descriptor.requiresSlot!=='_fit-input';
        const pants=plan.layers.find(isVisibleShin)||raw.find(isVisibleShin)||raw.find(isFullShin)||plan.layers.find(isFullShin);
        const skin=raw.find(l=>l.slot==='body'&&l.descriptor.bone===shin);
        const base=pants?.order??(side==='L'&&plan.pose?.sourceView==='east'?23:26);
        plan.layers=plan.layers.filter(l=>!(l.slot==='boots'&&l.descriptor.part===shaft.descriptor.part)&&!(l.slot==='legs'&&l.descriptor.bone===shin)&&!(l.slot==='body'&&l.descriptor.bone===shin));
        // Rear opening, anatomical leg, trouser, front opening. Entire limb stays
        // in one depth group; the projection renderer can use fitSide/fitOrderRole.
        plan.layers.push(withRole({...shaft,descriptor:{...shaft.descriptor,part:'boot-rear-rim-'+side}},side,'rear-rim',base-2));
        if(skin) {
          const hasPants=!!pants,reach=hasPants?(selected.legs?.option||selected.legs)?.fit?.skinExposure?.[side]?.reachAboveMouth??socket.skinReachWithPants??8:10000;
          const skinPlanes=[p=>dot(sub(p,frame.center),frame.axis)-(frame.halfHeight+frame.overlap),p=>-dot(sub(p,frame.center),frame.axis)-reach];
          // Below the mouth the skin must stay inside it, not outside the cuff.
          const width=Math.max(2,frame.halfWidth-frame.inset);
          if(hasPants){skinPlanes.push(p=>dot(sub(p,frame.center),frame.tangent)-width,p=>-dot(sub(p,frame.center),frame.tangent)-width);}
          const s=clipToRestPlanes(skin,skinPlanes,destination);
          if(s)plan.layers.push(withRole({...s,descriptor:{...s.descriptor,part:'skin-continuity-'+side}},side,'skin-continuity',base-1));
        }
        if(pants) {
          let p=clipToRestPlanes(pants,trouserPlanes(pants,frame,destination),destination);
          if(p){p={...p,descriptor:{...p.descriptor,part:'trouser-socket-'+side}};delete p.descriptor.requiresEmptySlot;plan.layers.push(withRole(p,side,'trouser-shin',base));}
          else plan.fitWarnings.push({code:'pants-do-not-reach-mouth',side,item:pants.item});
        }
        const front={...shaft,descriptor:{...shaft.descriptor,part:'boot-front-rim-'+side,clipPolygon:frontRimPolygon(shaft,socket)}};
        plan.layers.push(withRole(front,side,'front-rim',base+1));
        for(let i=0;i<plan.layers.length;i++) {
          const l=plan.layers[i],d=l.descriptor;
          if(d.bone==='thigh'+side)plan.layers[i]=withRole(l,side,l.slot==='legs'?'trouser-thigh':'skin-continuity',l.order);
          if(d.bone==='foot'+side){const role=l.slot==='body'||d.part?.startsWith('skin-')?'foot-skin':'foot';plan.layers[i]=withRole(l,side,role,base+(role==='foot-skin'?1.5:2));}
        }
        const transform=plan.pose?.transforms?.[shin]||I;
        plan.fitSockets.push({slot:'boots',item:shaft.item,side,frame,posedCenter:point(transform,frame.center),posedLeft:point(transform,framePoint(frame,-frame.halfWidth,0)),posedRight:point(transform,framePoint(frame,frame.halfWidth,0)),source:shaft.descriptor.source});
      }
      this.combineRigidHair(plan,raw);
      this.applyHeadFit(plan,head,destination);
      plan.layers.sort((a,b)=>a.order-b.order||a.insertion-b.insertion);
      return plan;
    }
    applyAnatomicalJoints(plan,raw,destination) {
      // Skin sections have no sleeve/cuff to conceal a long overlap. Cap both
      // ends at the actual articulated joints, then keep the small authored
      // bridge inside the original skin silhouette. The caps use the existing art.
      const view=plan.pose?.sourceView||plan.state.view,table=this.manifest.rig?.skeletons?.[view];
      const bones=table?.bones||table;if(!bones)return;
      const at=name=>{const b=bones[name];return Array.isArray(b)?b:b?.position||b?.rest;};
      plan.layers=plan.layers.map(layer=>{
        if(layer.slot!=='body')return layer;
        const d=layer.descriptor;
        if(d.jointBridge){
          if(String(d.bone).startsWith('kneeBridge'))return layer;
          const source=raw.find(l=>l.slot==='body'&&l.descriptor.bone===d.sortBone&&l.descriptor.source===d.source&&!l.descriptor.handPose);
          if(!source)return layer;
          const outline=sourcePolygon(source).map(p=>[p[0]+source.rect[0]-layer.rect[0],p[1]+source.rect[1]-layer.rect[1]]);
          return{...layer,descriptor:{...d,fitIntersections:[...(d.fitIntersections||[]),outline],anatomicalBridge:true}};
        }
        const match=/^(upperArm|forearm)(R|L)$/.exec(d.bone||'');if(!match)return layer;
        const [,bone,side]=match,next={upperArm:'forearm',forearm:'hand',thigh:'shin',shin:'foot'}[bone],start=at(bone+side),end=at(next+side);
        if(!finitePoint(start)||!finitePoint(end))return layer;
        const axis=norm(sub(end,start)),overlap=bone==='thigh'||bone==='shin'?5:4;
        const planes=[p=>dot(sub(p,end),axis)-overlap];
        if(bone==='forearm'||bone==='shin')planes.push(p=>-dot(sub(p,start),axis)-overlap);
        const clipped=clipToRestPlanes(layer,planes,destination);
        return clipped?{...clipped,descriptor:{...clipped.descriptor,anatomicalJointTrim:true}}:layer;
      });
    }
    combineRigidHair(plan,raw) {
      if(plan.referenceHead||plan.hidden?.includes('hair'))return;
      const a=plan.pose?.transforms?.head,b=plan.pose?.transforms?.hairFront;
      if(!a||!b||a.some((n,i)=>Math.abs(n-b[i])>1e-7))return;
      // Adjacent crown/fringe clips rendered independently at half resolution
      // antialias their shared edge twice. One union mask removes that seam.
      // The long/back locks keep their own transform and painter order.
      const candidates=raw.filter(l=>l.slot==='hair'&&['crown','front-crown','fringe-and-near-locks'].includes(l.descriptor.part)&&['head','hairFront'].includes(l.descriptor.bone));
      const groups=new Map();
      for(const l of candidates){const d=l.descriptor,key=JSON.stringify([d.source,l.rect,d.sourceAnchor,d.anchor,d.scale,d.restRotation||0,!!d.flipX]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(l);}
      for(const group of groups.values()){
        if(group.length<2)continue;
        const sample=group[0],parts=new Set(group.map(l=>l.descriptor.part)),source=sample.descriptor.source;
        const visible=plan.layers.filter(l=>l.slot==='hair'&&l.descriptor.source===source&&parts.has(l.descriptor.part));
        if(!visible.length)continue;
        const descriptor={...sample.descriptor,bone:'head',part:'crown',fitCombinedHair:true,
          clipPolygons:group.map(l=>sourcePolygon(l).map(p=>p.slice()))};
        delete descriptor.clipPolygon;
        plan.layers=plan.layers.filter(l=>!(l.slot==='hair'&&l.descriptor.source===source&&parts.has(l.descriptor.part)));
        plan.layers.push({...sample,descriptor,order:Math.max(...visible.map(l=>l.order)),insertion:Math.min(...visible.map(l=>l.insertion))});
      }
    }
    applyHeadFit(plan,head,destination) {
      if(plan.referenceHead)return;
      if(!head||head.hairPolicy==='overlay'){
        if(head?.hairPolicy==='overlay'){plan.hairClips=[];plan.hairOcclusions=[];}
        return;
      }
      const fit=head.fit||{};
      // A tied tail is one connected source shape even when legacy crown/
      // fringe partitions cross it. Relocate the complete authored tail to
      // the closed hat's rear opening, leaving its pixels and aspect intact.
      for(const attachment of fit.rearHairAttachments||[]){
        if(String(plan.state.selection?.hair)!==String(attachment.hairOption))continue;
        const sample=plan.layers.find(l=>l.slot==='hair'&&(!attachment.source||l.descriptor.source===attachment.source));
        if(!sample||!attachment.sourcePolygon?.length)continue;
        const polygon=attachment.sourcePolygon,source=sample.descriptor.source;
        plan.layers=plan.layers.map(l=>l.slot==='hair'&&l.descriptor.source===source?{...l,descriptor:{...l.descriptor,fitOcclusions:[...(l.descriptor.fitOcclusions||[]),polygon]}}:l);
        const descriptor={...sample.descriptor,bone:'hairBack',part:'fitted-rear-tail',z:50,clipPolygon:polygon,fitOcclusions:[],anchor:[sample.descriptor.anchor[0]+attachment.offset[0],sample.descriptor.anchor[1]+attachment.offset[1]]};
        delete descriptor.clipPolygons;
        plan.layers.push({...sample,descriptor,order:50,insertion:sample.insertion-.1});
      }
      const occlusions=(fit.hairOcclusionPolygons||[]).map(mask=>{
        if(mask.space!=='source')return mask;
        const source=plan.layers.find(l=>l.slot==='head'&&(!mask.sourcePart||l.descriptor.part===mask.sourcePart));
        if(!source){plan.fitWarnings.push({code:'missing-head-mask-source',part:mask.sourcePart});return null;}
        return{...mask,polygon:(mask.polygon||[]).map(p=>point(sourceToRest(source,destination),p))};
      }).filter(Boolean);
      if(!occlusions.length)return;
      // Masks in resting head coordinates are transformed back to each hair
      // source, then cached. Long rear locks are intentionally preserved unless
      // the fitted helmet explicitly covers their part.
      plan.layers=plan.layers.map(l=>{
        if(l.slot!=='hair')return l;
        // A high tied root can be enclosed by a closed hat without clipping
        // the long lengths of unrelated hair styles. The filter is metadata,
        // not a replacement texture, and follows the same rigid head mount.
        const hairId=String(plan.state.selection?.hair??'');
        const masks=occlusions.filter(o=>(!o.parts||o.parts.includes(l.descriptor.part))&&(!o.hairOptions||o.hairOptions.includes(hairId)));
        if(!masks.length)return l;
        const inv=inverse(sourceToRest(l,destination)),polys=masks.map(o=>(o.polygon||o).map(p=>point(inv,p)));
        return{...l,descriptor:{...l.descriptor,fitOcclusions:[...(l.descriptor.fitOcclusions||[]),...polys]}};
      });
      // Exact authored masks replace old generic rectangular crown cuts.
      plan.hairClips=[];plan.hairOcclusions=[];
    }
  }

  function decorateRenderer(Rig,Base) {
    return class FitRig extends Rig {
      constructor(manifest,options={}){super(manifest,options);this.fitAdapter=new Adapter(manifest);this.fitPreparedCache=new Map();this.fitRawCache=new Map();}
      _sortFitLayers(plan) {
        super._sortFitLayers(plan);
        // Skin caps cover the cut edge of their two adjoining segments. Cloth
        // keeps the approved order; its sleeve/cuff already hides that edge.
        for(const layer of plan.layers)if(layer.slot==='body'&&layer.descriptor.anatomicalBridge)layer.order+=.5;
        plan.layers.sort((a,b)=>a.order-b.order||a.insertion-b.insertion);
        return plan;
      }
      optionFor(slot,state) {
        const selected=Base.prototype.optionFor.call(this,slot,state);
        if(!selected.option)return selected;
        const original=resolveGenderOption(selected.option,state,slot.id),view=state.view==='west'?'east':state.view;
        const dirs=original.directions||original.views;
        if(!dirs)return{...selected,option:original};
        const entry=dirs[view];if(!entry)return{...selected,option:{...original,_missingDirection:view}};
        if(entry.hidden===true)return{...selected,option:null,empty:true};
        const override=entry.actions?.[state.action]||original.actions?.[state.action]||{};
        const option={...original,...entry,...override,_sourceView:view,_coverageViews:Object.keys(dirs).filter(v=>!dirs[v]?.hidden),_rigged:true};
        if(option.fit?.hairOcclusionPolygons?.length&&option.hairPolicy==='crown')option.hairPolicy='mask';
        return{...selected,option};
      }
      buildPlan(input,options={}) {
        const plan=super.buildPlan(input,options),selected={},only=options.onlySlots?new Set(options.onlySlots):null,s=plan.state;
        const key=JSON.stringify([s.view,s.action,s.selection,s.gender,s.appearance?.gender,s.revision||'current',s.anatomyRevision||null,s.baseBodyRevision||null,s.baseBodyRefinement!==false,!!s.hideHeadgear,!!s.hideHelmet,options.onlySlots||null,this.images.size]);
        let raw=this.fitRawCache.get(key);
        if(!raw){raw=Base.prototype.buildPlan.call(this,input,options);this.fitRawCache.set(key,raw);if(this.fitRawCache.size>32)this.fitRawCache.delete(this.fitRawCache.keys().next().value);}
        for(const slot of this.slots)if(!plan.hidden.includes(slot.id)&&(!only||only.has(slot.id)))selected[slot.id]=this.optionFor(slot,plan.state);
        this.fitAdapter.applyPlan(plan,{rawLayers:raw.layers,selected,destination:(d,r)=>this._destination(d,r)});
        plan.layers=plan.layers.map(l=>l.descriptor.fitOcclusions?.length||l.descriptor.clipPolygons?.length||l.descriptor.fitIntersections?.length?l:this._trimPolygon(l));
        if(typeof this._sortFitLayers==='function')this._sortFitLayers(plan);
        return plan;
      }
      _preparedLayer(layer,state) {
        const holes=layer.descriptor.fitOcclusions||[],polygons=layer.descriptor.clipPolygons||[],intersections=layer.descriptor.fitIntersections||[];
        if(!holes.length&&!polygons.length&&!intersections.length)return super._preparedLayer(layer,state);
        const key=JSON.stringify([layer.descriptor.source,layer.rect,layer.descriptor.clipPolygon,polygons,holes,intersections,layer.descriptor.tints||layer.descriptor.tint,state.palettes,state.colors]);
        if(this.fitPreparedCache.has(key))return this.fitPreparedCache.get(key);
        const source=super._preparedLayer(layer,state),w=Math.ceil(layer.rect[2]),h=Math.ceil(layer.rect[3]),canvas=this.createCanvas(w,h),ctx=canvas.getContext('2d');
        ctx.save();
        if(polygons.length){ctx.beginPath();for(const poly of polygons){poly.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();}ctx.clip();}
        for(const poly of intersections){ctx.beginPath();poly.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.clip();}
        ctx.drawImage(source.image,...source.rect,0,0,w,h);ctx.restore();ctx.globalCompositeOperation='destination-out';ctx.fillStyle='#000';
        for(const poly of holes){ctx.beginPath();poly.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.fill();}
        const prepared={image:canvas,rect:[0,0,w,h]};
        this.fitPreparedCache.set(key,prepared);if(this.fitPreparedCache.size>96)this.fitPreparedCache.delete(this.fitPreparedCache.keys().next().value);
        return prepared;
      }
      clearCache() {
        super.clearCache();
        this.fitPreparedCache?.clear();
        this.fitRawCache?.clear();
      }
    };
  }
  const api={Adapter,decorateRenderer,resolveGenderOption,genderOf,alignSockets,sourceToRest,clipToRestPolygon,clipToRestPlanes,mouthFrame,ROLES,math:{point,mul,inverse,intersect,halfPlane}};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.KaizokuFit=api;
})(typeof globalThis!=='undefined'?globalThis:this);
