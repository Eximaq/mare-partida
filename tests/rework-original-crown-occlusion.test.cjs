'use strict';
// Closed partial crowns retain their original fringe, face and nape.
// Fused attack paths must deliver the same visible hat and female identity.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const ROOT=path.resolve(process.env.HD_PUBLISHED_ROOT||path.join(__dirname,'..'));
const runtime=file=>require(path.join(ROOT,file));
global.MareHDPosition=runtime('hd-position.js');
const {make,cv}=runtime('tests/rework-integration-support.cjs');
for(const file of ['player-rework-hair-anatomy-hd.js','player-rework-skin-hd.js','player-rework-eye-styles-hd.js','player-rework-original-hair-helmets-hd.js',
 'player-rework-female-head-palette-data.js','player-rework-female-head-materials.js','player-rework-female-hair-parts-hd.js',
 'player-rework-female-shared-appearance-hd.js','player-rework-female-base-garment-hd.js','player-rework-female-body-skin-hd.js',
 'player-rework-female-atomic-north-hd.js','player-rework-female-atomic-weapon-hd.js','player-rework-female-signed-garment-hd.js','player-rework-female-shared-base-hd.js'])runtime(file);
const json=file=>{const p=[path.join(ROOT,file),path.join(ROOT,'dist',file)].find(p=>fs.existsSync(p)||fs.existsSync(p+'.gz'));assert(p,'Missing fixture '+file);return JSON.parse(fs.existsSync(p)?fs.readFileSync(p):zlib.gunzipSync(fs.readFileSync(p+'.gz')));};
const nativeLoad=runtime('tools/rework-hd-test-loader.cjs').create(ROOT);
const loadImage=p=>fs.existsSync(path.join(ROOT,'dist',p))&&!fs.existsSync(path.join(ROOT,p))?cv.loadImage(path.join(ROOT,'dist',p)):nativeLoad(p);
const items=runtime('item-catalog.js').create({forge:runtime('forge-system.js'),prison:runtime('prison-system.js'),haki:runtime('haki-system.js'),akuma:runtime('akuma-system.js'),hakiProgression:runtime('haki-progression.js')}).items;
const api=make({fetchJSON:async f=>json(f),loadImage}),world=runtime('paper-doll-96-lobby.js');
const weapons=json('tools/paper-doll-96-v3/weapons.json'),positions=json('hd-position-approved.json');

let count=0;
const actor=gender=>({classId:'brawler',appearance96:global.MareCharacterAppearance.normalize({gender,skinColor:'light',hairColor:'black',hairStyle:'original',eyeColor:'blue'}),equipment:{coat:{def:6},legs:{def:22},boots:{def:148},gloves:{def:25}}});
async function capture(player,direction='south',action='walk',all=false){
 const options={consumer:'world',action,direction},saved=JSON.stringify(player),source=world.selectWorldHDOnly(api,weapons,player,options);assert(source);
 const bundle=await api.prepareConfiguration([{player,options}],{inspectPositions:true,resolve:()=>({player,options,source})});
 try{const view=bundle.positionView(options);assert.deepEqual(view.set(positions,false),[]);const phases=all?[...new Set(view.clock.map(x=>x.frame))]:[0],pictures=phases.map(frame=>{const out=view.frame(frame),canvas=out.canvas;count++;return {frame,bytes:Buffer.from(canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data),width:canvas.width,pad:out.info.pivot.x-256,info:out.info};});
  assert.equal(JSON.stringify(player),saved,'drawing must preserve saved appearance and equipment');
  return {source,...pictures[0],pictures,clock:view.clock};
 }finally{bundle.release();global.gc?.();}
}
function crop(result,[left,top,right,bottom]){const bytes=[];for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){const at=((y+result.pad)*result.width+x+result.pad)*4;bytes.push(...result.bytes.subarray(at,at+4));}return Buffer.from(bytes);}
function visibleDifferences(a,b,tolerance=0){assert.equal(a.length,b.length);let n=0;for(let i=0;i<a.length;i+=4)if([0,1,2,3].some(k=>Math.abs(a[i+k]-b[i+k])>tolerance))n++;return n;}
(async()=>{
 await api.ready;assert.equal(api.snapshot().state,'ready');
 // Stay above the native fringe. The authored hat is slightly translucent:
 // up to five RGB levels under its opaque-looking crown are legitimate alpha
 // composition, while the former external spikes differ by tens of levels.
 const crown={south:[180,40,340,104],north:[180,40,340,105],east:[175,40,345,100],west:[175,40,345,100]};
 for(const head of [143,150])for(const gender of ['masculino','feminino'])for(const direction of ['south','north','east','west']){
  const player=actor(gender);player.equipment.head={def:head};const black=await capture(player,direction);
  assert.equal(black.source.slotRoutes.head.quality,'hd');assert.equal(black.source.slotRoutes.head.item,head);
  const pink=await capture({...player,appearance96:{...player.appearance96,hairColor:'pink'}},direction);
  assert.equal(visibleDifferences(crop(black,crown[direction]),crop(pink,crown[direction]),5),0,`${head}/${gender}/${direction}: no visible original hair outside the closed crown`);
  assert(visibleDifferences(crop(black,[180,125,340,180]),crop(pink,[180,125,340,180]),5)>20,'original fringe/nape must retain its saved color below the brim');
 }
 for(const [gender,head] of [['masculino',143],['feminino',150]]){
  const player=actor(gender),saved=JSON.stringify(player.appearance96),bare=await capture(player,'north');
  player.equipment.head={def:head};await capture(player,'north');player.preferences={hideHeadgear:true};const hidden=await capture(player,'north');
  delete player.preferences;delete player.equipment.head;const removed=await capture(player,'north');
  assert.deepEqual(hidden.bytes,bare.bytes,'hidden hat must restore the entire saved original hairstyle');assert.deepEqual(removed.bytes,bare.bytes,'unequipping must restore the hairstyle on the same renderer');assert.equal(JSON.stringify(player.appearance96),saved);
  // Named hairstyles keep their separate authored fit; the original-hair
  // marker must never be attached to the semantic named-head recipe.
  player.equipment.head={def:head};player.appearance96.hairStyle=gender==='feminino'?'hair-bob':'hair-cropped';
  const named=await capture(player,'south');assert.equal(named.source.slotRoutes.head.quality,'hd');
  const recipe=named.source.femaleSharedBase?.headRecipe?.recipe;
  if(recipe){assert.notEqual(recipe.style,'original');assert.equal(recipe.originalHairCrown,undefined);}else assert.equal(named.source.originalHairCrown,undefined);
 }

 // Exercise the signed receivers that do not expose a normal hair layer.
 // Every phase comes from the consumer clock, including the three rifle
 // North states and the nine South dagger poses.
 for(const [head,weapon,action,direction] of [[143,17,'attack-focus','east'],[150,17,'attack-focus','west'],[143,12,'attack-daggers','south'],[150,4,'attack-firearm','north']]){
  const pair=[];
  for(const gender of ['masculino','feminino']){const player=actor(gender);player.classId=items[weapon].type;player.equipment.weapon={def:weapon};player.equipment.head={def:head};pair.push(await capture(player,direction,action,true));}
  assert.deepEqual(pair[0].clock,pair[1].clock,'both bodies must retain the shared attack clock');
  assert.equal(pair[0].pictures.length,pair[1].pictures.length);
  for(let n=0;n<pair[0].pictures.length;n++){
   const male=pair[0].pictures[n],female=pair[1].pictures[n];assert(female.info.femaleHeadIdentity,'female identity must reach the final frame');
   assert.equal(visibleDifferences(crop(male,[180,40,340,85]),crop(female,[180,40,340,85]),5),0,'the shared native crown must remain above both identities');
   assert.deepEqual(crop(male,[0,250,512,512]),crop(female,[0,250,512,512]),'head composition must preserve shared clothing and weapon below the head');
  }
  if(direction==='east'||direction==='west'){
   const male=pair[0].pictures.find(p=>p.frame===4),female=pair[1].pictures.find(p=>p.frame===4),face=direction==='east'?[276,141,301,169]:[211,141,236,169];
   assert(visibleDifferences(crop(male,face),crop(female,face),5)>50,'a temporary scalp witness cannot substitute for the actual female face');
  }
 }
 console.log(`PASS original crown ownership: ${count} actual frames; 143/150, M/F, four directions, fringe/nape colors retained, hidden/removed restoration, named recipes unchanged`);
})().catch(e=>{console.error(e);process.exitCode=1;});
