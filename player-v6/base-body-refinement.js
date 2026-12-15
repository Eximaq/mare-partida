/* Approved V6 base bodies. Wearable descriptors and the equipped rig stay intact. */
(function(root){
 'use strict';
 const node=typeof module!=='undefined'&&module.exports;
 const LOD=node?require('./lod.js'):root.KaizokuLOD;
 const Fit=node?require('./fit/fit-adapter.js'):root.KaizokuFit;
 const SCHEMA='kaizoku.base-body-refinement.v6.1';
 const BODY_SLOTS=['coat','legs','gloves','boots'];
 const EMPTY=new Set(['','none','empty','null','undefined']);
 const PRESERVE_ART=/^(head|hand[RL])$/;
 const LOWER=/^(pelvis|thigh[RL]|shin[RL]|kneeBridge[RL]|coatTail[RL])$/;
 const FOOT=/^foot[RL]$/;
 const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
 const point=(m,p)=>[m[0]*p[0]+m[2]*p[1]+m[4],m[1]*p[0]+m[3]*p[1]+m[5]];
 const multiply=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
 const translate=(x,y)=>[1,0,0,1,x,y];
 const isPoint=value=>Array.isArray(value)&&value.length>=2&&value.slice(0,2).every(Number.isFinite);
 const clone=value=>value==null?value:JSON.parse(JSON.stringify(value));
 const empty=value=>value==null||EMPTY.has(String(value));

 function isBaseState(state={},manifest){
  if(state.revision==='previous'||state.baseBodyRevision==='previous'||state.baseBodyRefinement===false)return false;
  const selection=state.selection||{};
  return BODY_SLOTS.every(id=>empty(Object.hasOwn(selection,id)?selection[id]:manifest?.slots?.find(slot=>slot.id===id)?.default));
 }
 const genderFor=state=>state?.selection?.body==='female'||state?.appearance?.gender==='feminino'?'female':'male';

 function registeredOption(original,registration){
  const option=clone(original);
  for(const [view,direction]of Object.entries(option.directions||{})){
   const patches=registration.registration?.[view]?.parts||{};
   direction.layers=(direction.layers||[]).map(layer=>{
    if(PRESERVE_ART.test(layer.bone||'')||layer.source!=='pirateBase')return layer;
    const patch=patches[layer.part]||patches[layer.bone]||{};
    return {...layer,source:registration.source,...clone(patch)};
   });
  }
  option.genderPolicy='separate-base-art-only';
  option.status='approved-unequipped-base';
  option.baseBodySource=registration.source;
  return option;
 }

 function prepareManifest(master,profile='desktop'){
  const config=master.baseBodyRefinement;
  if(!config?.approved)return master.lods?.[profile]?LOD.prepare(master,profile):master;
  const body=master.slots.find(slot=>slot.id==='body');
  if(!body)throw new Error('V6 base-body slot is missing.');
  const temporary={};
  for(const gender of ['male','female']){
   const registration=config.bodies?.[gender];
   if(!registration?.source||!master.sources[registration.source])throw new Error('V6 base-body source is not registered: '+gender);
   temporary['__refined_'+gender]=registeredOption(body.options[gender],registration);
  }
  // Let the existing source adapter convert the revised descriptors together
  // with the original wardrobe. Source rounding, tint masks and anchors then
  // obey exactly the same contract at every LOD; logical pivots never scale.
  const input={...master,slots:master.slots.map(slot=>slot.id==='body'?{...slot,options:{...slot.options,...temporary}}:slot)};
  const result=master.lods?.[profile]?LOD.prepare(input,profile):clone(input);
  const preparedBody=result.slots.find(slot=>slot.id==='body'),options={};
  for(const gender of ['male','female']){
   options[gender]=preparedBody.options['__refined_'+gender];
   delete preparedBody.options['__refined_'+gender];
  }
  result.baseBodyRefinement={...result.baseBodyRefinement,options};
  return result;
 }

  function refinePose(pose, skeleton, options = {}) {
    if (!pose?.joints?.pelvis || !skeleton?.pelvis) return pose;
    const legScale = clamp(Number(options.legScale ?? .85), .72, 1);
    const widthScale = clamp(Number(options.legWidthScale ?? .96), .86, 1);
    const p = bone => skeleton[bone]?.position;
    const pelvis = pose.joints.pelvis;
    const restPelvis = p('pelvis');
    const ankles = ['footR', 'footL'].map(p).filter(isPoint);
    const ankleY = ankles.length ? ankles.reduce((sum, v) => sum + v[1], 0) / ankles.length : 813.16;
    const lowerMatrix = [widthScale, 0, 0, legScale, restPelvis[0] * (1 - widthScale), ankleY * (1 - legScale)];
    const shortenedPelvis = point(lowerMatrix, pelvis);
    const upperMatrix = translate(shortenedPelvis[0] - pelvis[0], shortenedPelvis[1] - pelvis[1]);
    const matrixFor = bone => {
      if (LOWER.test(bone)) return lowerMatrix;
      if (FOOT.test(bone)) {
        // The feet keep their shape. Their ankle follows the shortened leg;
        // this preserves a planted sole and the existing ankle articulation.
        const before = pose.joints[bone], after = point(lowerMatrix, before);
        return translate(after[0] - before[0], after[1] - before[1]);
      }
      return upperMatrix;
    };
    const joints = Object.fromEntries(Object.entries(pose.joints).map(([bone, value]) => [bone, point(LOWER.test(bone) || FOOT.test(bone) ? lowerMatrix : upperMatrix, value)]));
    const transforms = Object.fromEntries(Object.entries(pose.transforms).map(([bone, value]) => [bone, multiply(matrixFor(bone), value)]));
    const weaponTransforms = Object.fromEntries(Object.entries(pose.weaponTransforms || {}).map(([hand, value]) => [hand, multiply(upperMatrix, value)]));
    const projectedEnds = Object.fromEntries(Object.entries(pose.projectedEnds || {}).map(([bone, value]) => [bone, point(LOWER.test(bone) ? lowerMatrix : upperMatrix, value)]));
    const boneScales = {...pose.boneScales};
    for (const side of ['R', 'L']) {
      for (const [start, end] of [['thigh' + side, 'shin' + side], ['shin' + side, 'foot' + side]]) {
        const a = p(start), b = p(end), c = joints[start], d = joints[end];
        if (a && b && c && d) boneScales[start] = Math.hypot(d[0] - c[0], d[1] - c[1]) / Math.max(.001, Math.hypot(b[0] - a[0], b[1] - a[1]));
      }
    }
    const armMetrics = Object.fromEntries(Object.entries(pose.armMetrics || {}).map(([hand, metric]) => {
      const result = {...metric};
      for (const key of ['elbow', 'wrist', 'requested']) if (isPoint(result[key])) result[key] = point(upperMatrix, result[key]);
      return [hand, result];
    }));
    const supportMetric = pose.supportMetric ? {...pose.supportMetric, target: point(upperMatrix, pose.supportMetric.target), actual: point(upperMatrix, pose.supportMetric.actual)} : null;
    const feet = Object.fromEntries(Object.entries(pose.feet || {}).map(([side, foot]) => [side, {...foot, x: foot.x * widthScale, y: foot.y * legScale}]));
    return {...pose, joints, transforms, weaponTransforms, projectedEnds, boneScales, armMetrics, supportMetric, feet,
      root: pose.root ? {x: pose.root.x * widthScale, y: pose.root.y * legScale} : pose.root,
      baseBodyRefinement: {schema: SCHEMA, active: true, legScale, legWidthScale: widthScale, footShapePreserved: true, upperBodyTranslation: upperMatrix.slice(4), equippedSourcePreserved: true}
    };
  }

  function trimExposedLegJoints(plan, renderer) {
    if (!Fit?.clipToRestPlanes) return plan;
    const skeleton = renderer.rigSkeletons[plan.pose.sourceView];
    const destination = (descriptor, rect) => renderer._destination(descriptor, rect);
    plan.layers = plan.layers.map(layer => {
      const d = layer.descriptor;
      if (layer.slot !== 'body' || d.jointBridge) return layer;
      const match = /^(thigh|shin)([RL])$/.exec(d.bone || '');
      if (!match) return layer;
      const [, segment, side] = match;
      const start = skeleton[segment + side]?.position;
      const end = skeleton[(segment === 'thigh' ? 'shin' : 'foot') + side]?.position;
      if (!start || !end) return layer;
      const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
      const axis = [(end[0] - start[0]) / length, (end[1] - start[1]) / length];
      const planes = [];
      // The inherited naked-leg crops contain long overlaps above/below
      // the actual knee. On a bent leg these turn into a visible square
      // spur. Keep a short overlap and let the authored knee bridge seal
      // the two capped skin pieces; clothing pixels are never cropped.
      if (segment === 'thigh') planes.push(p => (p[0] - end[0]) * axis[0] + (p[1] - end[1]) * axis[1] - 3);
      else {
        planes.push(p => -(p[0] - start[0]) * axis[0] - (p[1] - start[1]) * axis[1] - 3);
        // The original shin is registered at a larger scale than the
        // thigh. Match its opening to the thigh at the knee, then relax
        // the side planes into the existing calf outline below it.
        const halfWidth = genderFor(plan.state) === 'female' ? 20 : 22;
        const transverse = [-axis[1], axis[0]];
        for (const sign of [-1, 1]) planes.push(p => {
          const dx = p[0] - start[0], dy = p[1] - start[1];
          return sign * (dx * transverse[0] + dy * transverse[1]) - halfWidth - (dx * axis[0] + dy * axis[1] + 3) * .30;
        });
      }
      const clipped = Fit.clipToRestPlanes(layer, planes, destination);
      return clipped ? {...clipped, descriptor: {...clipped.descriptor, refinedBaseKneeCap: true}} : layer;
    });
    return plan;
  }


 function decorateRenderer(Rig){
  if(Rig?.baseBodyRefinementSchema===SCHEMA)return Rig;
  class BaseBodyRig extends Rig{
   constructor(manifest,options={}){super(manifest,options);this.baseBodyOptions={...manifest.baseBodyRefinement?.proportions,...options.baseBodyProportions};}
   optionFor(slot,state){
    const selected=super.optionFor(slot,state);
    const config=this.manifest.baseBodyRefinement;
    if(slot.id!=='body'||!selected.option||!config?.approved||!isBaseState(state,this.manifest))return selected;
    const original=config.options?.[genderFor(state)],view=state.view==='west'?'east':state.view;
    const entry=original?.directions?.[view];
    if(!entry)return selected;
    // Source discovery runs before decoding. A declared body must be visible
    // here even while RuntimeRig.images is empty, otherwise it can never load.
    return {...selected,option:{...selected.option,...original,...entry,
     ...entry.actions?.[state.action],_sourceView:view,_rigged:true}};
   }
   refineBasePose(pose,state){return isBaseState(state,this.manifest)?refinePose(pose,this.rigSkeletons[pose.sourceView],this.baseBodyOptions):pose;}
   buildPlan(input,options={}){const plan=super.buildPlan(input,options);return isBaseState(plan.state,this.manifest)?trimExposedLegJoints(plan,this):plan;}
   render(canvas,state={},options={}){
    const report=super.render(canvas,state,options),current=report.state||state,active=isBaseState(current,this.manifest);
    report.baseBody={schema:SCHEMA,active,mode:active?'base-refined':'original-v6',gender:genderFor(current),legScale:active?Number(this.baseBodyOptions.legScale??.85):1,equippedSourcePreserved:true};
    return report;
   }
   _pose(state){return this.refineBasePose(super._pose(state),state);}
  }
  BaseBodyRig.baseBodyRefinementSchema=SCHEMA;
  return BaseBodyRig;
 }
 const api={schema:SCHEMA,bodySlots:BODY_SLOTS.slice(),isBaseState,prepareManifest,refinePose,trimExposedLegJoints,decorateRenderer};
 root.KaizokuBaseBodies=api;
 if(node)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
