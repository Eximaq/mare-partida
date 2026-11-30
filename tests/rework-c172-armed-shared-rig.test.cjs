'use strict';
// Weapon118 uses the same signed punch body. Its coat must survive mounting.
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


const boxes={east:[235,190,272,250],west:[240,190,277,250],north:[220,190,292,250]};
async function prepare(equipment,direction,gender){
 const player={classId:equipment.weapon==null?'brawler':items[equipment.weapon].type,
  appearance96:global.MareCharacterAppearance.normalize({gender,skinColor:'light',hairColor:'black',hairStyle:'original',eyeColor:'blue'}),
  equipment:Object.fromEntries(Object.entries(equipment).map(([slot,item])=>[slot,{def:item}]))};
 const options={consumer:'world',action:'attack-unarmed',direction},source=world.selectWorldHDOnly(api,weapons,player,options);assert(source);
 const bundle=await api.prepareConfiguration([{player,options}],{inspectPositions:true,resolve:()=>({player,options,source})}),view=bundle.positionView(options);
 assert.deepEqual(view.set(positions,false),[]);return {source,bundle,view};
}
function pixels(out,box){const pad=out.info.pivot.x-256,[a,b,c,d]=box;return Buffer.from(out.canvas.getContext('2d').getImageData(a+pad,b+pad,c-a,d-b).data);}
(async()=>{
 await api.ready;assert.equal(api.snapshot().state,'ready');let checked=0;
 for(const gender of ['masculino','feminino'])for(const direction of ['east','west','north']){
  const eq={coat:172,legs:175,boots:176,gloves:173},reference=await prepare(eq,direction,gender),armed=await prepare({...eq,weapon:118},direction,gender);
  try{
   // Weapon118 holds the last pose in its existing twenty-tick clock.
   // The unarmed reference supplies the same eight anatomical poses.
   assert.deepEqual([...new Set(reference.view.clock.map(x=>x.frame))],[...new Set(armed.view.clock.map(x=>x.frame))]);
   assert.deepEqual(armed.view.clock,Array.from({length:20},(_,tick)=>({frame:Math.min(tick,7),phase:Math.min(tick,7)})));
   assert.equal(armed.source.slotRoutes.coat.quality,'hd');
   for(const frame of [0,4]){
    const a=reference.view.frame(frame),b=armed.view.frame(frame);
    assert.equal(Buffer.compare(pixels(b,boxes[direction]),pixels(a,boxes[direction])),0,`172/${gender}/${direction}/F${frame}: armed torso must retain the same original coat as its verified body`);checked++;
   }
  }finally{reference.bundle.release();armed.bundle.release();global.gc?.();}
 }
 console.log('PASS C172 armed shared body:',checked,'torso checkpoints, M/F E/W/N; weapon clock and HD routes preserved');
})().catch(e=>{console.error(e);process.exitCode=1;});
