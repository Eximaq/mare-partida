'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const C=global.MareCosmetics=require('../cosmetics.js');
global.MareHeadgear=require('../headgear-visibility.js');
global.MareCosmeticArt=require('../cosmetic-art.js');
const {fixture,canvas}=require('./helpers/player-v6-fixture.cjs');
const equipped={head:'law-hair',coat:'law-coat',legs:'law-jeans',boots:'law-boots',weapon:'law-kikoku'};
const owned=Object.values(equipped);
test('Law pieces are individual cosmetics only, gated by ownership',()=>{
 let state={owned};
 for(const [slot,cosmeticId] of Object.entries(equipped)){
  assert.equal(C.get(cosmeticId)?.slot,slot);
  assert(!C.demoIds.includes(cosmeticId));
  assert.throws(()=>C.execute({},'cosmetics.equip',{cosmeticId}),{code:'cosmetic_not_owned'});
  state=C.execute(state,'cosmetics.equip',{cosmeticId});
 }
 assert.deepEqual(state.equipped,equipped);
 assert.deepEqual(C.execute(state,'cosmetics.unequip',{slot:'weapon'}).equipped,{...Object.fromEntries(Object.entries(equipped).slice(0,4))});
});
test('seven classes keep equipment while V6 renders the five cosmetics in four directions',async()=>{
 const f=fixture(),r=f.createRuntime();assert(await r.ready,r.snapshot().error);
 const wardrobe=global.MareCosmeticArt.lawWardrobe(f.manifest);
 const sword=wardrobe.slots.find(s=>s.id==='weapon').options['law-kikoku'];
 for(const {layers:[blade]} of Object.values(sword.directions)){
  assert.deepEqual(blade.sourceAnchor,[348,32]);
  assert(blade.scale*Math.hypot(...blade.aimAxis)>=360,'Long scabbard must extend at least 360 bind pixels from the hand');
 }
 const ctx=canvas.createCanvas(420,360).getContext('2d');
 for(const [classId,def] of Object.entries({sword:0,brawler:2,gunner:4,rogue:12,cyborg:15,strategist:17,healer:31})){
  const p={classId,equipment:{weapon:{def},coat:{def:6},head:{def:18},boots:{def:8},legs:{def:21}},cosmetics:{owned,equipped}};
  const prior=JSON.stringify(p);
  assert.deepEqual(global.MareCosmeticArt.selection(p),equipped);
  assert(await r.prepare(p,{allDirections:true}),r.snapshot().error);
  for(const direction of ['north','east','west','south'])for(const action of ['idle','walk','attack','hurt','death']){
   assert(r.draw(ctx,p,{x:210,y:250,action,direction,time:.25,progress:.4}),r.snapshot().error);
  }
  assert.equal(JSON.stringify(p),prior);
 }
 assert.equal(f.loads.filter(url=>url.includes('/law/')).length,1);
});
