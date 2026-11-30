'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const H=require('./rework-audit-support.cjs'),cases=require('./fixtures/pistol114-sleeve-witnesses.json');
const rgba=c=>c.getContext('2d').getImageData(0,0,640,640).data;

// These pixels were measured on the original receiving arm, outside both
// hands and inside the long sleeve. Two real saved skin tones distinguish
// exposed anatomy from the garment's own similarly colored textile.
test('pistol 114 sleeves cover the native upper arm and wrist through recoil',async()=>{
 await H.ready();let witnesses=0;
 for(const direction of ['south','east','west','north'])for(const item of [...new Set(cases.filter(c=>c.direction===direction).map(c=>c.item))]){
  const rows=cases.filter(c=>c.direction===direction&&c.item===item),pairs=[];
  for(const skinColor of ['light','ebony']){
   const q=await H.prepare({weapon:114,coat:item},'attack-firearm',direction,'masculino',{skinColor}),saved=JSON.stringify(q.player),frames=new Map();
   try{for(const {frame} of rows){const c=H.frame640(q.v,frame);frames.set(frame,rgba(c));c.width=1;}assert.equal(JSON.stringify(q.player),saved);}
   finally{q.bundle.release();global.gc?.();}pairs.push(frames);
  }
  for(const row of rows){let exposed=0;const a=pairs[0].get(row.frame),b=pairs[1].get(row.frame);
   for(const [x,y]of row.points){const p=(y*640+x)*4;exposed+=+(Math.max(Math.abs(a[p]-b[p]),Math.abs(a[p+1]-b[p+1]),Math.abs(a[p+2]-b[p+2]))>12);witnesses++;
    if(direction==='south'&&item===137)assert.ok(Math.max(a[p],a[p+1],a[p+2])<115,`coat137 frame ${row.frame}: inner lining became light trim`);
   }
   assert.equal(exposed,0,`${direction}, coat ${item}, frame ${row.frame}: ${exposed} exposed arm pixels`);
  }
 }
 assert.equal(witnesses,cases.reduce((n,c)=>n+c.points.length,0));
});
