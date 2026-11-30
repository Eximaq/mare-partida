'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const h=require('./rework-audit-support.cjs');
const pixels=c=>c.getContext('2d').getImageData(0,0,640,640).data;
const delta=(a,b,k)=>Math.max(...[0,1,2].map(i=>Math.abs(a[k+i]-b[k+i])));
async function render(gear,direction,skin,gender='masculino'){
 const q=await h.prepare(gear,'attack',direction,gender,{skinColor:skin});
 assert(!(q.source.omitted||[]).includes('coat'),'coat must resolve natively');
 const canvas=h.frame640(q.v,4),data=pixels(canvas),identity={id:q.source.id,clock:q.v.clock,targets:q.v.targets};
 q.bundle.release();return {canvas,data,identity};
}
test('technologies119/120 use their signed lateral sleeve registration for all six long coats',async()=>{
 await h.ready();
 const before=await render({weapon:120},'east','light'),dark=await render({weapon:120},'east','ebony');
 const witnesses=[];
 // Independent interior of the native forearm; leave the drawn outline and
 // existing approved item offsets outside this material-presence witness.
 for(let y=258;y<270;y++)for(let x=345;x<407;x++){
  const k=(y*640+x)*4;if(before.data[k+3]===255&&dark.data[k+3]===255&&delta(before.data,dark.data,k)>40)witnesses.push(k);
 }
 assert(witnesses.length>100,'native skin witnesses exist');
 const rows=[];
 for(const coat of [130,137,144,158,165,179]){
  const a=await render({weapon:120,coat},'east','light'),b=await render({weapon:120,coat},'east','ebony');
  const exposed=witnesses.filter(k=>delta(a.data,b.data,k)>40).length;rows.push({coat,exposed,witnesses:witnesses.length});
  if(process.env.HD_AUDIT_OUTPUT){h.fs.mkdirSync(process.env.HD_AUDIT_OUTPUT,{recursive:true});h.fs.writeFileSync(h.path.join(process.env.HD_AUDIT_OUTPUT,`120-east-${coat}.png`),a.canvas.toBuffer('image/png'));}
  if(coat===130){
   const female=await render({weapon:120,coat},'east','light','feminino');
   for(const k of witnesses)assert.deepEqual([...female.data.subarray(k,k+4)],[...a.data.subarray(k,k+4)],'shared female forearm');
   female.canvas.width=1;
  }
  a.canvas.width=b.canvas.width=1;global.gc?.();
 }
 before.canvas.width=dark.canvas.width=1;
 console.log(JSON.stringify(rows));
 assert(rows.every(row=>row.exposed===0),JSON.stringify(rows));
 // Both weapon variants and their mirrored receiving body must stay supported.
 for(const weapon of [119,120])for(const direction of ['east','west']){
  const q=await h.prepare({weapon,coat:130},'attack',direction);
  assert.deepEqual(q.source.omitted||[],[]);assert(q.v.clock.length>=8);q.bundle.release();
 }
});
