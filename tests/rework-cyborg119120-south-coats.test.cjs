'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const h=require('./rework-audit-support.cjs');
const pixels=c=>c.getContext('2d').getImageData(0,0,640,640).data;
const delta=(a,b,k)=>Math.max(...[0,1,2].map(i=>Math.abs(a[k+i]-b[k+i])));
// Independently observed interior of the far elbow in the native body drawings.
// The hand and metal are outside these small discs, including recovery poses.
// The signed intermediate arm sheet has interior alpha253, so retain >=250.
const elbow=[[379,304],[378,295],[379,294],[379,296],[383,291],[380,294],
 [380,297],[377,301],[377,299],[378,304],[381,308],[379,303]];
async function pair(gear,gender='masculino'){
 return [await h.prepare(gear,'attack','south',gender,{skinColor:'light'}),
  await h.prepare(gear,'attack','south',gender,{skinColor:'ebony'})];
}
function release(pair){for(const q of pair)q.bundle.release();global.gc?.();}
test('technology South coats cover their native elbow through all twelve drawings',async()=>{
 await h.ready();const bare=await pair({weapon:120}),witnesses=[];
 for(let f=0;f<12;f++){
  const a=h.frame640(bare[0].v,f),b=h.frame640(bare[1].v,f),ap=pixels(a),bp=pixels(b),keys=[];
  const [cx,cy]=elbow[f];
  for(let y=cy-4;y<=cy+4;y++)for(let x=cx-4;x<=cx+4;x++)if((x-cx)**2+(y-cy)**2<=16){
   const k=(y*640+x)*4;if(ap[k+3]>=250&&bp[k+3]>=250&&delta(ap,bp,k)>40)keys.push(k);
  }
  assert(keys.length>=10,'native elbow witnesses at F'+f);witnesses.push(keys);a.width=b.width=1;
 }
 release(bare);const rows=[],identity=[];
 for(const coat of [130,137,144,158,165,172,179]){
  const dressed=await pair({weapon:120,coat}),q=dressed[0];
  assert.deepEqual(q.source.omitted||[],[]);
  identity.push({coat,id:q.source.id,clock:q.v.clock,targets:h.hash(JSON.stringify(q.v.targets))});
  for(let f=0;f<12;f++){
   const a=h.frame640(q.v,f),b=h.frame640(dressed[1].v,f),ap=pixels(a),bp=pixels(b);
   rows.push({coat,frame:f,exposed:witnesses[f].filter(k=>delta(ap,bp,k)>40).length,witnesses:witnesses[f].length});
   if(process.env.HD_AUDIT_OUTPUT&&[1,7,10].includes(f)){
    h.fs.mkdirSync(process.env.HD_AUDIT_OUTPUT,{recursive:true});
    h.fs.writeFileSync(h.path.join(process.env.HD_AUDIT_OUTPUT,`120-south-${coat}-${f}.png`),a.toBuffer('image/png'));
   }
   a.width=b.width=1;
  }
  release(dressed);
 }
 if(process.env.HD_AUDIT_OUTPUT)h.fs.writeFileSync(h.path.join(process.env.HD_AUDIT_OUTPUT,'proof.json'),JSON.stringify({rows,identity},null,2));
 assert.deepEqual(identity,require('./fixtures/cyborg-south-coat-calibration.json'),'original source, clock and complete position targets');
 console.log(JSON.stringify({cases:rows.length,witnesses:rows.reduce((n,r)=>n+r.witnesses,0),exposed:rows.reduce((n,r)=>n+r.exposed,0)}));assert(rows.every(r=>r.exposed===0),JSON.stringify(rows.filter(r=>r.exposed)));
});

test('both South technologies paint glove material at the native finger in the actual world renderer',async()=>{
 await h.ready();
 for(const weapon of [119,120]){
  const dressed=await pair({weapon,gloves:145});
  const a=h.frame640(dressed[0].v,4),b=h.frame640(dressed[1].v,4),k=(240*640+311)*4;
  assert.deepEqual([...pixels(a).subarray(k,k+4)],[...pixels(b).subarray(k,k+4)],'glove must conceal the original skin at the finger');
  assert.equal(pixels(a)[k+3],255);a.width=b.width=1;release(dressed);
 }
});
