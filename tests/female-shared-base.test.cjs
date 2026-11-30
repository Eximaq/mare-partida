const {test,before}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib');
const ROOT=path.resolve(process.env.HD_PUBLISHED_ROOT||path.join(__dirname,'..'));
const hasPublishedWardrobe=fs.existsSync(path.join(ROOT,'tools/rework-combat-wardrobe/index.json'))||
 fs.existsSync(path.join(ROOT,'tools/rework-combat-wardrobe/index.json.gz'));
const canvas=require('@napi-rs/canvas');
vm.runInThisContext(fs.readFileSync(path.join(ROOT,'tools/rework-accessories/vendor.js'),'utf8'));
for(const [name,file] of Object.entries({
 MareCharacterAppearance:'character-appearance.js',MareAppearance96:'tools/paper-doll-96-v3/appearance.js',
 MareReworkBaseHD:'player-rework-base-hd.js',MareFemaleNamedHairHD:'player-rework-female-named-hair-hd.js',
 MareReworkWeaponNativeHD:'player-rework-weapon-native-hd.js',MareReworkFemaleEquipmentHD:'player-rework-female-equipment-hd.js',
 MareReworkHead:'player-rework-head-family.js',MareNativeHeadCompat:'native-head-compat.js',
 MareReworkModularOutfitsHD:'player-rework-modular-outfits-hd.js',MareReworkWeaponCarryHD:'player-rework-weapon-carry-hd.js',
 MareReworkOutfitOverlayHD:'player-rework-outfit-overlay-hd.js',MareReworkOutfitCarryOverlayHD:'player-rework-outfit-carry-overlay-hd.js',
 MareReworkZip:'player-rework-zip.js',MareReworkHDAssets:'player-rework-hd-assets.js',MareHeadgear:'headgear-visibility.js'
}))global[name]=require(path.join(ROOT,file));
for(const file of ['player-rework-hair-anatomy-hd.js','player-rework-skin-hd.js','player-rework-eye-styles-hd.js','player-rework-original-hair-helmets-hd.js','player-rework-sword0-checkpoint.js',
 'player-rework-female-head-palette-data.js','player-rework-female-head-materials.js','player-rework-female-hair-parts-hd.js',
 'player-rework-female-shared-appearance-hd.js','player-rework-female-base-garment-hd.js','player-rework-female-body-skin-hd.js'])require(path.join(ROOT,file));
for(const file of ['player-rework-female-atomic-north-hd.js','player-rework-female-atomic-weapon-hd.js','player-rework-female-signed-garment-hd.js'])if(fs.existsSync(path.join(ROOT,file)))require(path.join(ROOT,file));
const shared=path.join(ROOT,'player-rework-female-shared-base-hd.js');
if(fs.existsSync(shared))global.MareFemaleSharedBaseHD=require(shared);
const Native=require(path.join(ROOT,'player-rework-native-hd.js'));
function json(file){const p=path.join(ROOT,file);return JSON.parse(fs.existsSync(p)?fs.readFileSync(p):zlib.gunzipSync(fs.readFileSync(p+'.gz')));}
let api;
before(async()=>{
 api=Native.create({fetchJSON:async p=>json(p),loadImage:require('../tools/rework-hd-test-loader.cjs').create(ROOT),makeCanvas:canvas.createCanvas});
 await api.ready;
});
const female=(equipment={})=>({classId:'brawler',appearance96:global.MareCharacterAppearance.normalize({gender:'feminino',hairStyle:'hair-bob',hairColor:'blue',eyeColor:'green'}),equipment});

test('missing female hair index does not prevent rendering an equipped male world pose',async()=>{
 const renderer=Native.create({
  fetchJSON:async file=>{
   if(file==='tools/rework-female-shared-base/hair-parts-index.json')throw Error('HD index HTTP 404');
   return json(file);
  },
  loadImage:require('../tools/rework-hd-test-loader.cjs').create(ROOT),makeCanvas:canvas.createCanvas
 });
 await renderer.ready;
 const player={classId:'sword',appearance96:global.MareCharacterAppearance.defaults,equipment:{coat:{def:6},weapon:{def:0}}};
 const options={action:'idle',direction:'south',consumer:'world'};
 const world=require(path.join(ROOT,'paper-doll-96-lobby.js'));
 const source=world.selectWorldHDOnly(renderer,json('tools/paper-doll-96-v3/weapons.json'),player,options);
 assert.ok(source);
 const bundle=await renderer.prepareConfiguration([{player,options}],{resolve:pose=>({...pose,source})});
 try{
  assert.ok(bundle.drawNative(canvas.createCanvas(640,640).getContext('2d'),options));
  assert.deepEqual(bundle.coverage[0].omitted,[]);
  assert.equal(bundle.coverage[0].slotRoutes.weapon.item,0);
  assert.equal(bundle.coverage[0].slotRoutes.coat.item,6);
  assert.equal(renderer.selectVisual(female(),options),null);
  assert.match(renderer.snapshot().extensions.errors.femaleShared,/404/);
 }finally{bundle.release();}
});

test('female normal selector uses male body geometry while retaining female identity and equipment',()=>{
 const player=female({coat:{def:6}}),saved=JSON.stringify(player);
 for(const direction of ['south','west','east','north']){
  const r=api.selectVisual(player,{action:'attack-unarmed',direction,consumer:'world'});
  assert.ok(r?.femaleSharedBase,'female must use the shared male-compatible body route: '+direction);
  assert.equal(r.body,'female');
  assert.equal(r.femaleSharedBase.source.body,'male');
  assert.equal(r.femaleSharedBase.look.hair,'hair-bob');
  assert.equal(r.femaleSharedBase.look.hairColor,'blue');
  assert.equal(r.femaleSharedBase.look.eyeColor,'green');
  assert.equal(r.femaleSharedBase.requested.torso,6);
  assert.deepEqual(r.omitted,[],'an equipped coat cannot disappear to make the female route resolve');
 }
 assert.equal(JSON.stringify(player),saved,'rendering may not change the saved identity or equipped objects');
});

test('unequipped female keeps a required base garment in every ordinary animation and direction',()=>{
 const player=female();
 for(const action of ['idle','walk','attack-unarmed','attack-sword','attack-daggers','attack-firearm','attack-focus','attack-tech']){
  for(const direction of ['south','west','east','north']){
   const r=api.selectVisual(player,{action,direction,consumer:'world'});
   assert.ok(r?.femaleSharedBase,'shared female '+action+'/'+direction);
   assert.equal(r.femaleSharedBase.baseGarmentRequired,true,action+'/'+direction+' cannot expose the male torso');
   assert.ok(r.pack?.directions?.[direction]?.clip||r.timeline?.length,'the real animation clock must survive');
  }
 }
});

test('unknown equipment cannot be silently omitted by female compatibility',()=>{
 const r=api.selectVisual(female({coat:{def:999999}}),{action:'idle',direction:'south',consumer:'world'});
 assert.equal(r,null);
});

test('hidden headgear preserves the saved helmet and hairstyle without a visible head dependency',()=>{
 const player={...female({head:{def:19}}),preferences:{hideHeadgear:true}},saved=JSON.stringify(player);
 const r=api.selectVisual(player,{action:'idle',direction:'south',consumer:'world'});
 assert.ok(r?.femaleSharedBase);
 assert.equal(r.femaleSharedBase.look.head,undefined);
 assert.equal(r.femaleSharedBase.look.hair,'hair-bob');
 assert.equal(JSON.stringify(player),saved);
});

test('approved multi-piece outfits retain the requested skin through their signed body materials',()=>{
 const equipment={coat:{def:151},legs:{def:140},gloves:{def:152},boots:{def:155}};
 const player=female(equipment);player.appearance96.skinColor='ebony';
 for(const action of ['idle','walk','attack-unarmed'])for(const direction of ['south','west','east','north']){
  const r=api.selectVisual(player,{action,direction,consumer:'world'});
  assert.ok(r?.femaleSharedBase,'complete approved outfit '+action+'/'+direction);
  assert.equal(r.femaleSharedBase.look.skin,'ebony');
  assert.deepEqual(r.femaleSharedBase.requested,{torso:151,pants:140,gloves:152,boots:155});
  assert.deepEqual(r.omitted,[]);
 }
});

test('real female frames compose through the actual appearance and base garment modules',async()=>{
 const player=female(),render=global.ReworkAccessoryVendor.compositor.render;
 const poses=['idle','walk','attack-firearm','attack-tech'].flatMap(action=>['south','west','east','north'].map(direction=>({player,options:{action,direction,consumer:'world'}})));
 const bundle=await api.prepareConfiguration(poses);
 try{
  for(const {options}of poses){
   const c=canvas.createCanvas(1024,1024),info=bundle.drawNative(c.getContext('2d'),{...options,progress:.6});
   assert.equal(info?.femaleSharedRig,true,options.action+'/'+options.direction);
   assert.equal(info.baseGarment,true);
   const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
   assert.ok(data.some((v,i)=>i%4===3&&v),'a prepared female frame cannot be blank');
   c.width=1;
  }
 }finally{bundle.release();}
 assert.equal(global.ReworkAccessoryVendor.compositor.render,render,'shared compositing must not leak into male or other renderers');
});

test('female walking head and hair keep their direction when a mirrored carry is equipped',{skip:!hasPublishedWardrobe},async()=>{
 const world=require(path.join(ROOT,'paper-doll-96-lobby.js')),weapons=json('tools/paper-doll-96-v3/weapons.json');
 for(const direction of ['east','west']){
  const options={action:'walk',direction,consumer:'world'},player=female({coat:{def:137},gloves:{def:25}});
  Object.assign(player.appearance96,{hairStyle:'original',hairColor:'black',eyeColor:'blue',skinColor:'light'});
  const armed={...player,equipment:{...player.equipment,weapon:{def:2}}},pictures=[];
  for(const actor of [player,armed]){
   const source=world.selectWorldHDOnly(api,weapons,actor,options);
   assert.ok(source?.femaleSharedBase,direction+' must retain the female identity');
   for(const [slot,item]of [['coat',137],['gloves',25],...(actor===armed?[['weapon',2]]:[])]){
    assert.equal(source.slotRoutes[slot].item,item);
    assert.equal(source.slotRoutes[slot].quality,'hd',direction+' must retain '+slot);
   }
   const bundle=await api.prepareConfiguration([{player:actor,options}],{resolve:()=>({player:actor,options,source})});
   try{
    const c=canvas.createCanvas(512,512),info=bundle.drawNative(c.getContext('2d'),{...options,progress:.015});
    assert.deepEqual([info.width,info.height,info.pivot],[512,512,{x:256,y:448}]);
    pictures.push(c.getContext('2d').getImageData(0,0,512,512).data);c.width=1;
   }finally{bundle.release();}
  }
  const [bare,held]=pictures;let headChanges=0,lowerChanges=0,headPixels=0;
  for(let i=0;i<bare.length;i+=4){
   const y=Math.floor(i/(512*4)),changed=!bare.subarray(i,i+4).every((v,k)=>v===held[i+k]);
   if(y<192){if(bare[i+3])headPixels++;if(changed)headChanges++;}
   if(y>=352&&changed)lowerChanges++;
  }
  assert.ok(headPixels>1000,'the comparison must include the actual female face and hair');
  assert.equal(headChanges,0,direction+' equipment cannot reflect the face or either hair layer away from the body');
  assert.equal(lowerChanges,0,direction+' equipment must keep the authored leg and foot direction');
 }
});

test('atomic North weapons keep their real combat clock and render the dressed female after native materials',async()=>{
 const entries=[['gunner',4,'attack-firearm'],['healer',128,'attack-focus']].map(([classId,weapon,action])=>({
  player:{...female({weapon:{def:weapon}}),classId},options:{action,direction:'north',consumer:'world'}
 }));
 for(const {player,options}of entries){
  const r=api.selectVisual(player,options);
  assert.ok(r?.femaleSharedBase?.atomic,'signed atomic receiver '+player.classId);
  assert.deepEqual(r.timeline,r.femaleSharedBase.source.timeline);
  assert.equal(r.fps,r.femaleSharedBase.source.fps);
  const saved=JSON.stringify(player),bundle=await api.prepareConfiguration([{player,options}]);
  try{for(const progress of [0,.35,.75,.99]){
   const c=canvas.createCanvas(1024,1024),info=bundle.drawNative(c.getContext('2d'),{...options,progress}),proof=info?.femaleAtomicRegistration;
   assert.equal(proof?.headIdentity,'original-female-face');
   assert.equal(proof.baseGarmentApplied,true);
   assert.ok(proof.garmentPixels>0);
   assert.equal(proof.sourceMaterialPreserved,true);
   assert.equal(info.density,4);c.width=1;
  }}finally{bundle.release();}
  assert.equal(JSON.stringify(player),saved);
 }
});

test('world independent equipment is assembled on the male rig before the female identity is applied',{skip:!hasPublishedWardrobe},()=>{
 const world=require(path.join(ROOT,'paper-doll-96-lobby.js')),weapons=json('tools/paper-doll-96-v3/weapons.json');
 const player={...female({weapon:{def:4},coat:{def:6}}),classId:'gunner'},saved=JSON.stringify(player);
 const options={action:'attack',direction:'north',consumer:'world'};
 const r=world.selectWorldHDOnly(api,weapons,player,options);
 assert.ok(r?.femaleSharedBase,'the outer world route must retain the female identity');
 assert.ok(r.femaleSharedBase.source.independentPlan,'mount the full native equipment plan before replacing the head');
 assert.equal(r.femaleSharedBase.source.body,'male');
 assert.equal(r.slotRoutes.weapon.item,4);
 assert.equal(r.slotRoutes.weapon.quality,'hd');
 assert.equal(r.slotRoutes.coat.item,6);
 assert.equal(r.slotRoutes.coat.quality,'hd');
 assert.deepEqual(r.omitted,[]);
 assert.equal(JSON.stringify(player),saved);
});

test('atomic female head replacement preserves the native coat collar painted in front of the neck',{skip:!hasPublishedWardrobe},async()=>{
 const world=require(path.join(ROOT,'paper-doll-96-lobby.js')),weapons=json('tools/paper-doll-96-v3/weapons.json');
 const player={...female({weapon:{def:4},coat:{def:6}}),classId:'gunner'};
 player.appearance96.hairStyle='none';
 const options={action:'attack-firearm',direction:'north',consumer:'world'},source=world.selectWorldHDOnly(api,weapons,player,options);
 const hash=source.femaleSharedBase.source.rifleLower.rifleCoat[0].front;
 const image=await require('../tools/rework-hd-test-loader.cjs').create(ROOT)('tools/rework-combat-wardrobe/assets/'+hash+'.png');
 const expected=canvas.createCanvas(640,640);expected.getContext('2d').drawImage(image,0,0);
 const reference=expected.getContext('2d').getImageData(0,0,640,640).data;
 const bundle=await api.prepareConfiguration([{player,options}],{resolve:p=>({...p,source})});
 try{
  const actual=canvas.createCanvas(640,640),info=bundle.drawNative(actual.getContext('2d'),{...options,progress:0});
  assert.equal(info.femaleSharedRig,true);
  const pixels=actual.getContext('2d').getImageData(0,0,640,640).data;let opaque=0,changed=0;
  for(let i=0;i<reference.length;i+=4)if(reference[i+3]===255){opaque++;if(!reference.subarray(i,i+4).every((v,k)=>v===pixels[i+k]))changed++;}
  assert.ok(opaque>0,'the registered coat source must supply actual fabric');
  assert.equal(changed,0,'head replacement may not erase or recolor '+opaque+' opaque native coat pixels');
  actual.width=expected.width=1;
 }finally{bundle.release();}
});

test('a garment painted over an old head pixel survives the female atomic replacement',()=>{
 const male=json('tools/rework-base-hd/index.json'),registration={id:'signed-neck-overlap'},original=global.MareFemaleAtomicNorthHD;
 global.MareFemaleAtomicNorthHD={create:()=>({
  resolve:r=>r.id==='signed-test-body'?registration:null,
  compose(reg,c){const out=canvas.createCanvas(c.width,c.height),x=out.getContext('2d');x.drawImage(c,0,0);x.clearRect(10,10,2,2);
   out.femaleAtomicRegistration={headMatrix:[1,0,0,1,0,0],nativePivot:[320,556],baseGarmentApplied:false};return out;}
 })};
 let registry;
 try{registry=global.MareFemaleSharedBaseHD.create({index:{schema:'female-shared-base-v1',atomicNorth:{}},baseIndex:male,
  makeCanvas:canvas.createCanvas,garment:{compose(){}},appearance:{resolve:()=>({recipe:{id:'collar-test'}}),
   composeParts:()=>Object.fromEntries(['faceNeck','hairFront','hairRear'].map(k=>[k,canvas.createCanvas(512,512)]))}});
 }finally{global.MareFemaleAtomicNorthHD=original;}
 const source={id:'signed-test-body',body:'male',direction:'north',action:'attack-firearm',hdKind:'weapon'},
  record=registry.resolve(female({coat:{def:6}}),{action:'attack-firearm',direction:'north'},source);
 const result=registry.compose(record,0,new Map(),(r,frame,images,afterMaterial)=>{
  let out={canvas:canvas.createCanvas(640,640),info:{width:640,height:640,density:4,pivot:{x:320,y:556}}};
  out.canvas.getContext('2d').fillRect(10,10,2,2); // Owned old head support.
  if(afterMaterial)out=afterMaterial(r,frame,out);
  const x=out.canvas.getContext('2d');x.fillStyle='#234567';x.fillRect(10,10,2,2); // Native front collar.
  return out;
 });
 assert.deepEqual([...result.canvas.getContext('2d').getImageData(10,10,1,1).data],[35,69,103,255]);
 result.canvas.width=1;
});

test('family preparation, stable world drawing and inventory use the complete shared female route',{skip:!hasPublishedWardrobe},async()=>{
 const player={...female({weapon:{def:4},coat:{def:6}}),classId:'gunner'},saved=JSON.stringify(player);
 assert.equal(await api.prepareFamily(player),true,JSON.stringify(api.snapshot().families));
 const c=canvas.createCanvas(600,700),ctx=c.getContext('2d');
 for(const direction of ['south','west','east','north']){
  const options={action:'idle',direction,consumer:'world',x:300,y:600};
  assert.equal(await api.prepareStablePose(player,options),true);
  assert.equal(api.drawStable(ctx,player,options),true);
  assert.ok(api.snapshot().last.source.startsWith('female-shared:'));
  assert.deepEqual(api.snapshot().last.omitted,[]);
 }
 const info=api.drawFittedAvatar(ctx,player,{zoom:3,consumer:'inventory'});
 assert.ok(info?.source.startsWith('female-shared:'),'inventory must use the same shared identity');
 assert.deepEqual(info.omitted,[]);
 assert.equal(JSON.stringify(player),saved);c.width=1;
});

test('world frame compaction preserves every final female hair pixel',async()=>{
 const cases=[['hair-ponytail','west'],['hair-long','east'],['hair-wavy','north'],['hair-long','north',4]];
 for(const [hairStyle,direction,weapon]of cases){
  const player={...female(weapon==null?{}:{weapon:{def:weapon}}),classId:weapon==null?'brawler':'gunner'};
  player.appearance96.hairStyle=hairStyle;
  const options={action:weapon==null?'idle':'attack-firearm',direction,consumer:'world'};
  const full=await api.prepareConfiguration([{player,options}]);
  const compact=await api.prepareConfiguration([{player,options}],{bakePositions:true,compactFrames:true});
  try{
   const a=canvas.createCanvas(1024,1024),b=canvas.createCanvas(1024,1024);
   full.drawNative(a.getContext('2d'),{...options,progress:.5});compact.drawNative(b.getContext('2d'),{...options,progress:.5});
   const before=a.getContext('2d').getImageData(0,0,1024,1024).data,after=b.getContext('2d').getImageData(0,0,1024,1024).data;let changed=0;
   for(let i=0;i<before.length;i+=4)if(!before.subarray(i,i+4).every((v,k)=>v===after[i+k]))changed++;
   assert.equal(changed,0,hairStyle+' '+options.action+'/'+direction+' cannot be clipped by stale body bounds');
   a.width=b.width=1;
  }finally{full.release();compact.release();}
 }
});

test('legacy female colors use the same game defaults for the body, face and atomic foreground',async()=>{
 for(const appearance96 of [{gender:'feminino'},{gender:'female',hairStyle:'original',hairColor:'original',eyeColor:'original',skinColor:'original'}]){
  const player={classId:'brawler',appearance96,equipment:{weapon:{def:2}}},saved=JSON.stringify(player),
   options={action:'attack-unarmed',direction:'south',consumer:'world'},r=api.selectVisual(player,options);
  assert.ok(r?.femaleSharedBase?.atomic,'the legacy identity must keep its actual weapon');
  assert.equal(r.femaleSharedBase.look.skin,'light');
  assert.equal(r.femaleSharedBase.look.hairColor,'black');
  assert.equal(r.femaleSharedBase.look.eyeColor,'blue');
  assert.equal(global.MareFemaleSharedBaseHD.actorFor(player).appearance96.skinColor,'light');
  const bundle=await api.prepareConfiguration([{player,options}]);
  try{const c=canvas.createCanvas(640,640),info=bundle.drawNative(c.getContext('2d'),{...options,progress:.5});
   assert.ok(info.femaleAtomicRegistration.garmentPixels>0);c.width=1;
  }finally{bundle.release();}
  assert.equal(JSON.stringify(player),saved);
 }
});

test('a transparent base garment cannot be reported as a dressed female frame',()=>{
 const base=json('tools/rework-base-hd/index.json'),source=base.records.find(r=>r.body==='male'&&r.action==='idle'&&r.direction==='south'&&r.hairStyle==='original');
 const registry=global.MareFemaleSharedBaseHD.create({baseIndex:base,makeCanvas:canvas.createCanvas,
  appearance:{resolve:()=>({recipe:{id:'blank-garment-test'}}),composeParts:()=>Object.fromEntries(['faceNeck','hairFront','hairRear'].map(k=>[k,canvas.createCanvas(512,512)]))},
  garment:{compose:()=>canvas.createCanvas(512,512)}});
 const d=source.pack.directions.south,headOnly={...source,pack:{...source.pack,directions:{south:{...d,layers:d.layers.filter(l=>l.slot==='headBase')}}}};
 const r=registry.resolve(female(),{action:'idle',direction:'south'},headOnly);
 assert.throws(()=>registry.compose(r,0,new Map(),(body,frame,images)=>{
  const c=canvas.createCanvas(512,512);global.ReworkAccessoryVendor.compositor.render(c.getContext('2d'),body.pack,images,{direction:'south',frame,density:4});
  return {canvas:c,info:{width:512,height:512,pivot:{x:256,y:464}}};
 }),/garment.*(empty|transparent|cover)/i);
});

test('articulated weapons dress their complete body when native rendering requests one layer at a time',async()=>{
 for(const [classId,item,action,direction]of [['sword',0,'attack-sword','east'],['gunner',4,'attack-firearm','south'],['brawler',2,'attack-unarmed','west']]){
  const player={...female({weapon:{def:item}}),classId},options={action,direction,consumer:'world'},r=api.selectVisual(player,options);
  assert.ok(r?.femaleSharedBase);const bundle=await api.prepareConfiguration([{player,options}]);
  try{for(let tick=0;tick<r.timeline.length;tick++){
   const c=canvas.createCanvas(1024,1024),info=bundle.drawNative(c.getContext('2d'),{...options,progress:(tick+.1)/r.timeline.length});
   assert.ok(info.baseGarmentPixels>0,item+'/'+direction+'/'+tick+' must contain an actual base garment');c.width=1;
  }}finally{bundle.release();}
 }
});

test('final female hair preserves the opaque hand and weapon contribution of atomic attacks',async()=>{
 const player={...female({weapon:{def:12}}),classId:'rogue'};
 Object.assign(player.appearance96,{hairStyle:'hair-long',skinColor:'brown'});
 const options={action:'attack-daggers',direction:'south',consumer:'world'},r=api.selectVisual(player,options),reg=r.femaleSharedBase.atomic.registration;
 const femaleBundle=await api.prepareConfiguration([{player,options}]),malePlayer=global.MareFemaleSharedBaseHD.actorFor(player),
  maleBundle=await api.prepareConfiguration([{player:malePlayer,options}],{resolve:p=>({...p,source:r.femaleSharedBase.source})});
 const load=require('../tools/rework-hd-test-loader.cjs').create(ROOT);
 try{for(let tick=0;tick<r.timeline.length;tick++){
  const phase=r.states.findIndex(s=>s.state===r.timeline[tick]),row=reg.frames[phase],image=await load('tools/rework-female-shared-base/assets/'+row.foreground.brown+'.png');
  const foreground=canvas.createCanvas(640,640);foreground.getContext('2d').drawImage(image,0,0);
  const support=foreground.getContext('2d').getImageData(0,0,640,640).data,a=canvas.createCanvas(640,640),b=canvas.createCanvas(640,640),o={...options,progress:(tick+.1)/r.timeline.length};
  femaleBundle.drawNative(a.getContext('2d'),o);maleBundle.drawNative(b.getContext('2d'),o);
  const femalePixels=a.getContext('2d').getImageData(0,0,640,640).data,malePixels=b.getContext('2d').getImageData(0,0,640,640).data;let changed=0;
  for(let i=0;i<support.length;i+=4)if(support[i+3]===255&&!malePixels.subarray(i,i+4).every((v,k)=>v===femalePixels[i+k]))changed++;
  assert.equal(changed,0,'front hair cannot paint over native hands or daggers at tick '+tick);foreground.width=a.width=b.width=1;
 }}finally{femaleBundle.release();maleBundle.release();}
});

test('long female hair stays behind the declared foreground of the layered South sword',async()=>{
 const player={...female({weapon:{def:0}}),classId:'sword'};player.appearance96.hairStyle='hair-long';
 const options={action:'attack-sword',direction:'south',consumer:'world'},r=api.selectVisual(player,options),source=r.femaleSharedBase.source;
 assert.ok(r.femaleSharedBase.signedGarment,'this source must keep its exact garment and foreground registration');
 const a=await api.prepareConfiguration([{player,options}]),male=global.MareFemaleSharedBaseHD.actorFor(player),
  b=await api.prepareConfiguration([{player:male,options}],{resolve:p=>({...p,source})}),load=require('../tools/rework-hd-test-loader.cjs').create(ROOT);
 let checked=0;
 try{for(let phase=0;phase<r.states.length;phase++){
  const tick=r.timeline.indexOf(r.states[phase].state),o={...options,progress:(tick+.1)/r.timeline.length},
   actual=canvas.createCanvas(640,640),reference=canvas.createCanvas(640,640),info=a.drawNative(actual.getContext('2d'),o);
  assert.ok(info.baseGarmentPixels>0,'the head-only source must stay dressed in every sword phase');b.drawNative(reference.getContext('2d'),o);
  const foreground=canvas.createCanvas(640,640);
  for(const l of source.states[phase].layers.filter(l=>l.inFrontOfHead))foreground.getContext('2d').drawImage(await load('tools/rework-weapon-layers-hd/'+l.url),0,0);
  const mask=foreground.getContext('2d').getImageData(0,0,640,640).data,A=actual.getContext('2d').getImageData(0,0,640,640).data,
   B=reference.getContext('2d').getImageData(0,0,640,640).data;let changed=0;
  for(let i=0;i<mask.length;i+=4)if(mask[i+3]===255){checked++;if(!B.subarray(i,i+4).every((v,k)=>v===A[i+k]))changed++;}
  assert.equal(changed,0,'long hair must preserve the source-declared sword foreground in state '+phase);
  actual.width=reference.width=foreground.width=1;
 }}finally{a.release();b.release();}
 assert.ok(checked>500,'the regression must exercise the actual blade crossing the head');
});

test('deferred female hair retains translucent foreground and unowned hair pixels',()=>{
 const base=json('tools/rework-base-hd/index.json'),registration={id:'partial-foreground',frames:[{foreground:{light:'test-foreground'}}]},
  original=global.MareFemaleAtomicNorthHD,parts=Object.fromEntries(['faceNeck','hairFront','hairRear'].map(k=>[k,canvas.createCanvas(512,512)])),
  foreground=canvas.createCanvas(640,640),fx=foreground.getContext('2d'),pixels=fx.createImageData(640,640),alphas=[0,1,64,127,200,254,255];
 for(let x=0;x<alphas.length;x++)pixels.data.set([200,90,30,alphas[x]],((10*640)+10+x)*4);fx.putImageData(pixels,0,0);
 const hx=parts.hairFront.getContext('2d');hx.fillStyle='#2850dc';hx.fillRect(10,10,alphas.length,1);
 global.MareFemaleAtomicNorthHD={create:()=>({resolve:r=>r.id==='partial-test-body'?registration:null,
  compose(reg,c){c.femaleAtomicRegistration={headMatrix:[1,0,0,1,0,0],nativePivot:[320,556]};return c;}})};
 let registry;
 try{registry=global.MareFemaleSharedBaseHD.create({index:{schema:'female-shared-base-v1',atomicNorth:{}},baseIndex:base,
  makeCanvas:canvas.createCanvas,garment:{compose(){}},appearance:{resolve:()=>({recipe:{id:'translucent-test'}}),composeParts:()=>parts}});
 }finally{global.MareFemaleAtomicNorthHD=original;}
 const source={id:'partial-test-body',body:'male',direction:'north',action:'attack-firearm',hdKind:'weapon'},
  record=registry.resolve(female({coat:{def:6}}),{action:'attack-firearm',direction:'north'},source),
  result=registry.compose(record,0,new Map([['test-foreground',foreground]]),(r,frame,images,afterMaterial)=>{
   const c=canvas.createCanvas(640,640),x=c.getContext('2d');x.fillStyle='#243a52';x.fillRect(0,0,640,640);x.drawImage(foreground,0,0);
   return afterMaterial(r,frame,{canvas:c,info:{width:640,height:640,density:4,pivot:{x:320,y:556}}});
  }),expected=canvas.createCanvas(640,640),ex=expected.getContext('2d');
 ex.fillStyle='#243a52';ex.fillRect(0,0,640,640);ex.drawImage(parts.hairFront,0,0);ex.drawImage(foreground,0,0);
 const actual=result.canvas.getContext('2d').getImageData(10,10,alphas.length,1).data,reference=ex.getImageData(10,10,alphas.length,1).data;
 for(let x=0;x<alphas.length;x++)for(let k=0;k<4;k++)assert.ok(Math.abs(actual[x*4+k]-reference[x*4+k])<=1,
  'foreground alpha '+alphas[x]+' must match native source-over depth within one canvas quantization step');
 assert.deepEqual([...actual.subarray(0,4)],[...reference.subarray(0,4)],'hair outside foreground ownership retains exact native drawImage bytes');
 assert.equal(result.info.femaleAtomicRegistration.frontHairPartialPixels,5);
 for(const c of [...Object.values(parts),foreground,result.canvas,expected])c.width=1;
});

test('production image routing reads female PNG hashes through the verified archive store',async()=>{
 const previousAssets=global.MareReworkHDAssets,previousImage=global.Image,sharedPrefix='tools/rework-female-shared-base/',
  archiveRequests=[],sharedSources=new Set(),local=url=>path.join(ROOT,new URL(url,'https://fixture.test/').pathname);
 global.MareReworkHDAssets={create(index,options){
  const store=previousAssets.create(index,{...options,
   fetchBytes:async url=>{archiveRequests.push(new URL(url).pathname);return new Uint8Array(fs.readFileSync(local(url)));},
   decode:bytes=>canvas.loadImage(Buffer.from(bytes))});
  return {...store,load(file){if(file.startsWith(sharedPrefix+'assets/'))sharedSources.add(file);return store.load(file);}};
 }};
 global.Image=class extends canvas.Image{
  set src(url){assert.ok(!new URL(url).pathname.includes('/'+sharedPrefix+'assets/'),'female PNGs must not bypass their integrity-checked ZIP store');super.src=fs.readFileSync(local(url));}
  decode(){return Promise.resolve();}
 };
 let bundle,reference;
 try{
  // Do not inject loadImage: exercise native's production prefix dispatcher.
  const production=Native.create({baseURL:'https://fixture.test/',fetchJSON:async p=>json(p),makeCanvas:canvas.createCanvas});
  await production.ready;
  const player=female(),options={action:'idle',direction:'south',consumer:'world'};
  bundle=await production.prepareConfiguration([{player,options}]);reference=await api.prepareConfiguration([{player,options}]);
  const a=canvas.createCanvas(640,640),b=canvas.createCanvas(640,640),info=bundle.drawNative(a.getContext('2d'),options);
  reference.drawNative(b.getContext('2d'),options);
  assert.ok(info.femaleSharedRig&&info.baseGarmentPixels>0);
  assert.ok(sharedSources.size>0,'the actual frame must request shared female source hashes');
  assert.ok(archiveRequests.some(p=>p.startsWith('/'+sharedPrefix+'archives/')&&p.endsWith('.zip')),'the source bytes must come from a native ZIP');
  const actual=a.getContext('2d').getImageData(0,0,640,640).data,expected=b.getContext('2d').getImageData(0,0,640,640).data;
  let changed=0;for(let i=0;i<actual.length;i++)if(actual[i]!==expected[i])changed++;
  assert.equal(changed,0,'production archive IO must preserve every rendered RGBA byte');
  a.width=b.width=1;
 }finally{bundle?.release();reference?.release();global.MareReworkHDAssets=previousAssets;if(previousImage===undefined)delete global.Image;else global.Image=previousImage;}
});
