'use strict';
const assert=require('node:assert/strict');
require('../zoan-art.js');require('../sprite-combat-v2-data.js');require('../sprite-combat-v2.js');
const S=globalThis.MareSpriteCombatV2,D=globalThis.MareSpriteCombatV2Data,calls=[];
const atlas=new Map(Object.values(D).filter(e=>e.hdZoan).flatMap(e=>Object.values(e.clips).flatMap(dirs=>Object.values(dirs).map(c=>[c.image,c.atlas]))));
global.Image=class {
 set src(url){this.url=url;const d=atlas.get(url);this.complete=true;this.naturalWidth=d.width;this.naturalHeight=d.height;}
};
const ctx={save(){},restore(){},drawImage(...args){calls.push(args);}};
for(const [key,id,scale] of [['inu','akuma_inu_dachshund',74/48],['tori','akuma_tori_albatroz',104/64]]){
 for(const action of ['idle','walk','attack'])for(const direction of ['front','back','left','right']){
  const {clip,entry}=S.resolve(key,action,direction),{cell,anchor,ppu}=clip.atlas;
  const factor=entry.legacyHeight*scale/(entry.hdZoan.worldHeight*ppu);
  for(const time of [0,.25,.7]){
   assert.equal(MareZoanArt.draw(ctx,id,100,200,{action,direction,time,scale}),true);
   const [, , , , ,dx,dy,width,height]=calls.pop();
   assert.deepEqual([dx,dy,width,height],[Math.round(100-anchor[0]*factor),Math.round(200-anchor[1]*factor),Math.round(cell[0]*factor),Math.round(cell[1]*factor)]);
  }
 }
}
console.log('Dachshund and Albatross keep the authored HD pivot and scale across idle, walk and attack.');
