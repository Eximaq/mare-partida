'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {make,cv}=require('./rework-integration-support.cjs'),world=require('../paper-doll-96-lobby.js');
const catalog=require('../tools/paper-doll-96-v3/weapons.json'),A=require('../hd-position.js');
const load=require('../tools/rework-hd-test-loader.cjs').create(path.resolve(__dirname,'..'));
const V=global.ReworkAccessoryVendor.compositor;
const pixels=c=>new Uint32Array(c.getContext('2d').getImageData(0,0,c.width,c.height).data.buffer);
function sameGrip(actual,expected,cloth){
 if((actual>>>24)!==(expected>>>24))return false;
 // A translucent sleeve edge can quantize its premultiplied contribution by
 // one RGB level. Fully uncovered opaque hand pixels remain byte exact.
 const alpha=cloth>>>24,tolerance=alpha>0&&alpha<255?1:0;
 return [0,8,16].every(shift=>Math.abs(((actual>>>shift)&255)-((expected>>>shift)&255))<=tolerance);
}
function withoutWeapon(source,keep=()=>true){
 const r=source.nativeSlotPack.mounted,d=r.pack.directions.south;
 const pack={...r.pack,directions:{...r.pack.directions,south:{...d,layers:d.layers.filter(keep)}}};
 const mounted={...r,pack,base:{...r.base,pack},plan:{...r.plan,parts:[]}};
 return {...source,id:source.id+':independent-pixel-proof',pack,base:mounted.base,plan:mounted.plan,
  nativeSlotPack:{...source.nativeSlotPack,mounted}};
}

test('idle W4 hardware clears coat137 while the visible G25 grip and sleeve occlusion stay registered',async()=>{
 const api=make();await api.ready;
 const player={classId:'gunner',appearance96:MareCharacterAppearance.normalize({gender:'masculino'}),
  equipment:{weapon:{def:4},coat:{def:137},gloves:{def:25}}};
 const options={action:'idle',direction:'south',consumer:'world'},saved=JSON.stringify(player),
  source=world.selectWorldHDOnly(api,catalog,player,options),bundles=[];
 assert(source?.nativeSlotPack,'the real independent garment receiver must resolve');
 const r=source.nativeSlotPack.mounted,d=r.pack.directions.south,part=r.plan.parts[0],
  signed=JSON.stringify({plan:r.plan,pivot:r.pack.pivot,pose:d.poses[0]}),
  sameBinding=l=>l.binding?.a===part.binding.a&&l.binding?.b===part.binding.b,
  grip=l=>sameBinding(l)&&(l.id.startsWith('hand')||l.id.startsWith('glove25-')||l.id.startsWith('cuff-emergence-')),
  sleeve=l=>l.id.startsWith('coat137-front-');
 const prepare=async record=>{
  const b=await api.prepareConfiguration([{player,options}],{inspectPositions:true,resolve:()=>({player,options,source:record})});
  bundles.push(b);return b;
 };
 try{
  const actual=await prepare(source),bare=await prepare(withoutWeapon(source)),
   hand=await prepare(withoutWeapon(source,grip)),cloth=await prepare(withoutWeapon(source,sleeve)),
   nativeHand=await prepare(withoutWeapon(source,l=>grip(l)&&!l.id.startsWith('glove25-')));
  const frame=b=>b.positionView(options).frame(0,true).canvas,
   out=frame(actual),body=frame(bare),handOnly=frame(hand),sleeveOnly=frame(cloth);
  if(process.env.IDLE_FOREGROUND_PNG)fs.writeFileSync(process.env.IDLE_FOREGROUND_PNG,out.toBuffer('image/png'));
  const hardware=cv.createCanvas(out.width,out.height),ctx=hardware.getContext('2d'),pose=d.poses[0],
   {a,b}=part.binding,m=V.rigid(part.sourceBone[b],part.sourceBone[a],pose[b],pose[a]),
   [dx,dy]=part.calibrationOffsetPhysical||[0,0],inset=r.plan.paddingPhysical||0;
  assert.equal(r.base.mirrorX,undefined,'this witness is the authored South receiver');
  ctx.imageSmoothingEnabled=false;ctx.translate(inset,inset);
  ctx.transform(m[0],m[1],m[2],m[3],m[4]*4+dx,m[5]*4+dy);
  ctx.drawImage(await load('tools/rework-weapon-layers-hd/'+part.source.url),0,0);
  const bodyPixels=pixels(body),handPixels=pixels(handOnly),clothPixels=pixels(sleeveOnly),nativeHandPixels=pixels(frame(nativeHand));
  const check=(painted,projection)=>{
   const actualPixels=pixels(painted),weaponPixels=pixels(projection);
   let crossedCloth=0,visibleGrip=0,opaqueGrip=0,visibleNativeHand=0,opaqueNativeHand=0,preservedCloth=0,outsideChanges=0,gripChanges=0,nativeHandChanges=0,coveredHardware=0,resurrectedArm=0,gripDiffMax=0;
   let firstGrip;
   for(let i=0;i<actualPixels.length;i++){
    const weaponAlpha=weaponPixels[i]>>>24,handAlpha=handPixels[i]>>>24;
    if(!weaponAlpha&&actualPixels[i]!==bodyPixels[i])outsideChanges++;
    if(handAlpha===255&&handPixels[i]===bodyPixels[i]){
     visibleGrip++;if(!(clothPixels[i]>>>24))opaqueGrip++;
     if(!sameGrip(actualPixels[i],bodyPixels[i],clothPixels[i])){
      gripChanges++;
      firstGrip??={x:i%painted.width,y:Math.floor(i/painted.width),actual:actualPixels[i],body:bodyPixels[i],hand:handPixels[i],cloth:clothPixels[i],weapon:weaponPixels[i]};
      for(let shift=0;shift<32;shift+=8)gripDiffMax=Math.max(gripDiffMax,Math.abs(((actualPixels[i]>>>shift)&255)-((bodyPixels[i]>>>shift)&255)));
     }
    }
    if((nativeHandPixels[i]>>>24)===255&&nativeHandPixels[i]===bodyPixels[i]){
     visibleNativeHand++;if(!(clothPixels[i]>>>24))opaqueNativeHand++;
     if(!sameGrip(actualPixels[i],bodyPixels[i],clothPixels[i]))nativeHandChanges++;
    }
    if(weaponAlpha===255&&!handAlpha&&(bodyPixels[i]>>>24)===255){
     crossedCloth++;if(actualPixels[i]!==weaponPixels[i])coveredHardware++;
    }
    if([0,255].includes(weaponAlpha)&&(clothPixels[i]>>>24)===255&&clothPixels[i]===bodyPixels[i]){
     preservedCloth++;if(actualPixels[i]!== (weaponAlpha?weaponPixels[i]:bodyPixels[i]))resurrectedArm++;
    }
   }
   const counts=JSON.stringify({crossedCloth,visibleGrip,opaqueGrip,visibleNativeHand,opaqueNativeHand,preservedCloth,outsideChanges,gripChanges,nativeHandChanges,gripDiffMax,coveredHardware,resurrectedArm,firstGrip});
   assert(crossedCloth>0,'the witness must cross opaque clothing: '+counts);
   assert(visibleGrip>100,'the witness must retain a real visible grip: '+counts);
   assert(visibleNativeHand>100,'the witness must include native skin, independent of the glove: '+counts);
   assert(opaqueGrip>100&&opaqueNativeHand>100,'opaque hand and glove interiors are checked byte exactly: '+counts);
   assert(preservedCloth>20,'the witness must include opaque garment and sleeve surfaces: '+counts);
   assert.equal(outsideChanges,0,'only the weapon domain may change');
   assert.equal(gripChanges,0,'the already visible hand/glove must stay in front: '+counts);
   assert.equal(nativeHandChanges,0,'native hand pixels must remain visible without relying on glove coverage');
   assert.equal(coveredHardware,0,'the registered hardware must remain visible in front of torso and garments');
   assert.equal(resurrectedArm,0,'moving hardware forward cannot resurrect skin covered by the sleeve');
  };
  check(out,hardware);
  const view=actual.positionView(options),target=view.targets.find(t=>t.slot==='weapon'&&t.part==='*');
  assert(target,'hardware remains an editable native weapon target');
  assert.equal(target.receiver,'512x512@256,448@7b7b8b0ba1b54f9c');
  assert.equal(target.source,'7b7b8b0ba1b54f9cb747e928ec05d7156a38f473a58b376b75ddb09164a3994a','existing JSON keeps the same signed native target');
  view.set(A.withPosition(A.empty(),target,'direction',[3,-2]));
  const shifted=cv.createCanvas(out.width,out.height);shifted.getContext('2d').drawImage(hardware,3,-2);
  check(view.frame(0,false).canvas,shifted);
  assert.equal(JSON.stringify({plan:r.plan,pivot:r.pack.pivot,pose:d.poses[0]}),signed,'source, binding, calibration and pivot are immutable');
  assert.equal(JSON.stringify(player),saved);
 }finally{for(const b of bundles)b.release();}
});
