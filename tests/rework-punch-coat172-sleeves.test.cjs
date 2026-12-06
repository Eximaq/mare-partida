'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const ROOT=path.resolve(__dirname,'..'),{make,cv}=require('./rework-integration-support.cjs');
for(const file of ['player-rework-hair-anatomy-hd.js','player-rework-skin-hd.js','player-rework-sword0-checkpoint.js',
 'player-rework-female-head-palette-data.js','player-rework-female-head-materials.js','player-rework-female-hair-parts-hd.js',
 'player-rework-female-shared-appearance-hd.js','player-rework-female-base-garment-hd.js','player-rework-female-body-skin-hd.js',
 'player-rework-female-atomic-north-hd.js','player-rework-female-atomic-weapon-hd.js','player-rework-female-signed-garment-hd.js',
 'player-rework-female-shared-base-hd.js'])require(path.join(ROOT,file));
const world=require('../paper-doll-96-lobby.js'),weapons=require('../tools/paper-doll-96-v3/weapons.json');
const load=require('../tools/rework-hd-test-loader.cjs').create(ROOT);

test('the shared lateral punch mounts the complete coat172 and reflects only its west clothing',async()=>{
 const api=make({fetchJSON:async file=>{
  const p=[path.join(ROOT,file),path.join(ROOT,'dist',file)].find(p=>fs.existsSync(p)||fs.existsSync(p+'.gz'));
  if(!p)throw Error('Missing fixture '+file);
  return JSON.parse(fs.existsSync(p)?fs.readFileSync(p):zlib.gunzipSync(fs.readFileSync(p+'.gz')));
 },loadImage:p=>fs.existsSync(path.join(ROOT,'dist',p))&&!fs.existsSync(path.join(ROOT,p))?cv.loadImage(path.join(ROOT,'dist',p)):load(p)});
 await api.ready;await api.warmSwordCheckpoint();
 const actor=(gender,coat=172)=>({classId:'brawler',appearance96:global.MareCharacterAppearance.normalize({gender,hairStyle:gender==='feminino'?'hair-bob':'original'}),
  equipment:{coat:{def:coat},legs:{def:22},boots:{def:148},gloves:{def:173}}});
 const get=(gender,action,direction,coat=172)=>{
  const source=world.selectWorldHDOnly(api,weapons,actor(gender,coat),{consumer:'world',action,direction});
  assert(source);if(gender==='feminino')assert(source.femaleSharedBase);
  return source.femaleSharedBase?.source||source;
 };
 for(const direction of ['east','west']){
  const male=get('masculino','attack-unarmed',direction),female=get('feminino','attack-unarmed',direction);
  for(const source of [male,female]){
   const mounted=source.nativeSlotPack.mounted,d=mounted.pack.directions[direction],ids=new Set(d.layers.map(l=>l.id));
   for(const id of ['corrected-core-core','corrected-core-hem','corrected-sleeve-near-upper','corrected-sleeve-near-lower',
    'front-cuff-rim-rim','original-neck-coverage-only-collar','own-torso-behind-sleeve','coat172-lateral-own-sleeve-contact-f05'])
    assert(ids.has(id),'the independent coat must retain its own panel '+id);
   assert.deepEqual(d.clip,{frames:8,fps:12,loop:false,contactFrame:4});
   assert(!mounted.mirrorX,'the authored west anatomy must not be reflected again');
   const near=d.layers.find(l=>l.id==='corrected-sleeve-near-upper');
   assert.notDeepEqual(d.poses[1][near.binding.b],d.poses[0][near.binding.b],'the sleeve must follow its own punch joints');
   const contact=d.layers.find(l=>l.id==='coat172-lateral-own-sleeve-contact-f05');
   assert.notEqual(contact.frames[4],contact.frames[0],'retain the drawn contact-frame sleeve');
   const reflected=mounted.nativePunchLayerMirrors||[];
   if(direction==='west'){
    for(const id of ['corrected-sleeve-near-upper','corrected-sleeve-near-lower',contact.id])assert(reflected.includes(id));
    assert(reflected.every(id=>d.layers.find(l=>l.id===id)?.slot==='top'),'only coat panels may reflect');
   }else assert.deepEqual(reflected,[]);
  }
  assert.deepEqual(female.pack,male.pack,'both appearances must use the same garment and anatomical pose');
 }
 for(const direction of ['south','east','west','north'])for(const action of ['walk','idle'])
  assert.equal(get('masculino',action,direction).nativeSlotPack?.mounted.nativePunchLayerMirrors,undefined,'locomotion keeps its existing reflection contract');
 for(const coat of [6,7,130,137,144,151,158,165,179]){
  const other=get('masculino','attack-unarmed','west',coat);
  const mounted=other.nativeSlotPack?.mounted;
  const layers=new Set(other.independentPlan?.passes.get('torso')?.layers.map(layer=>layer.id)??[]);
  for(const id of mounted?.nativePunchLayerMirrors??[])
   assert(layers.has(id),'reflection is confined to the registered garment: '+id);
 }
});
