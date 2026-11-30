'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const H=require('./rework-audit-support.cjs');
const raw=canvas=>canvas.getContext('2d').getImageData(0,0,640,640).data;

// The pelvis does not move when the two pistols rise. The first recoil frame
// independently records the original coat's fixed waist, before the old
// hardware mask incorrectly removed that fabric in frames 5–7.
test('pistol 114 keeps each original coat waist during the raised recoil',async()=>{
 await H.ready();let checked=0;
 for(const item of [6,7,130,137,144,151,158,165,172,179]){
  const q=await H.prepare({weapon:114,coat:item},'attack-firearm','south');
  const front=H.json('tools/rework-combat-wardrobe/index.json').southFusedClothes[114].items['torso'+item].phases[1].front;
  const material=H.cv.createCanvas(640,640);material.getContext('2d').drawImage(await H.cv.loadImage(H.path.join(H.ASSET_ROOT,'tools/rework-combat-wardrobe/assets/'+front[0]+'.png')),front[1],front[2]);const mask=raw(material);
  const saved=JSON.stringify(q.player),clock=JSON.stringify([q.source.fps,q.source.timeline]),reference=H.frame640(q.v,1),a=raw(reference);
  try{
   for(const f of [5,6,7]){
    const canvas=H.frame640(q.v,f),b=raw(canvas);let different=0;
    for(let y=350;y<414;y++)for(let x=279;x<365;x++){
     const p=(y*640+x)*4;
     if(mask[p+3]===255&&a[p+3]===255&&Math.max(...[0,1,2].map(c=>Math.abs(a[p+c]-b[p+c])))>8)different++;
    }
    assert.equal(different,0,`coat ${item}, frame ${f}: fixed waist pixels missing or changed`);
    checked++;canvas.width=1;
   }
   assert.equal(JSON.stringify(q.player),saved);assert.equal(JSON.stringify([q.source.fps,q.source.timeline]),clock);
  }finally{reference.width=material.width=1;q.bundle.release();global.gc?.();}
 }
 assert.equal(checked,30);
});
