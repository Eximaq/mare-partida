'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const h=require('./rework-audit-support.cjs'),hands=require('./fixtures/north-blade-sleeve-hands.json');
const pixel=c=>c.getContext('2d').getImageData(0,0,640,640).data;
const same=(a,b,i)=>[0,1,2,3].every(k=>Math.abs(a[i+k]-b[i+k])<=2);
const cases=[... [130,137,151,158,165,172].map(coat=>({weapon:1,coat,frame:4,regions:[[230,230,244,242],[367,305,379,317]]})),
 {weapon:67,coat:130,frame:4,regions:[[395,230,409,242],[260,305,272,317]]},
 {weapon:12,coat:137,frame:0,regions:[[253,323,268,338],[371,323,386,338]]},
 {weapon:1,coat:130,frame:4,gender:'feminino',regions:[[230,230,244,242],[367,305,379,317]]}];
// These literal crops are the proximal side of the native wrist, measured
// from the unmodified North sword/dagger drawings. Signed hand contacts
// (including their 4px proximal reservation) are excluded and checked separately.
test('North blade sleeves reach each native wrist using the original garment anchors',async()=>{
 await h.ready();const errors=[],records=[],bare=new Map();
 async function draw(eq,skin,gender='masculino'){
  const q=await h.prepare(eq,h.api.attackActionFor(eq.weapon),'north',gender,{skinColor:skin,hairStyle:'original'});
  assert.deepEqual(q.source.omitted||[],[]);assert.deepEqual(q.positionIssues,[]);
  return q;
 }
 for(const row of cases){
  const gender=row.gender||'masculino',k=row.weapon+'/'+row.frame+'/'+gender,hand=hands.find(h=>h.weapon===row.weapon&&h.frame===row.frame),protectedSkin=new Set();for(const[start,length]of hand.protectedRuns)for(let p=start;p<start+length;p++)protectedSkin.add(p);let b=bare.get(k);
  if(!b){const lo=await draw({weapon:row.weapon},'light',gender),hi=await draw({weapon:row.weapon},'ebony',gender);b={lo:pixel(h.frame640(lo.v,row.frame)),hi:pixel(h.frame640(hi.v,row.frame))};lo.bundle.release();hi.bundle.release();bare.set(k,b);}
  const q=await draw({weapon:row.weapon,coat:row.coat},'light',gender),c=h.frame640(q.v,row.frame),p=pixel(c);let witnesses=0,exposed=0;
  for(const[x0,y0,x1,y1]of row.regions)for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const i=(y*640+x)*4;if(protectedSkin.has(y*640+x))continue;if(b.lo[i+3]<240||b.hi[i+3]<240||Math.abs(b.lo[i]-b.hi[i])+Math.abs(b.lo[i+1]-b.hi[i+1])+Math.abs(b.lo[i+2]-b.hi[i+2])<55)continue;witnesses++;if(same(p,b.lo,i))exposed++;}
  let fingers=0;for(const[start,length]of hand.opaqueRuns)for(let n=start;n<start+length;n++){const i=n*4;if(b.lo[i+3]<240||Math.abs(b.lo[i]-b.hi[i])+Math.abs(b.lo[i+1]-b.hi[i+1])+Math.abs(b.lo[i+2]-b.hi[i+2])<55)continue;fingers++;assert(same(p,b.lo,i),JSON.stringify({...row,x:n%640,y:Math.floor(n/640),reason:'Original signed hand pixel changed'}));}assert(fingers>100);
  assert(witnesses>20,JSON.stringify({...row,witnesses,reason:'The crop must contain independent native-skin witnesses'}));
  const result={weapon:row.weapon,coat:row.coat,frame:row.frame,gender,witnesses,exposed,fingers};records.push(result);if(exposed>12)errors.push(result);
  if(process.env.NORTH_SLEEVE_EVIDENCE){fs.mkdirSync(process.env.NORTH_SLEEVE_EVIDENCE,{recursive:true});fs.writeFileSync(path.join(process.env.NORTH_SLEEVE_EVIDENCE,`blade-${row.weapon}-${row.coat}-${row.frame}${row.gender?'-'+row.gender:''}.png`),c.toBuffer('image/png'));}
  q.bundle.release();global.gc?.();
 }
 if(process.env.NORTH_SLEEVE_EVIDENCE)fs.writeFileSync(path.join(process.env.NORTH_SLEEVE_EVIDENCE,'blade-metrics.json'),JSON.stringify(records,null,2));
 assert.deepEqual(errors,[],'Original long sleeves must cover the proximal wrist');
});
test('North dagger returning fingers retain the inclusive original raster boundary',async()=>{
 await h.ready();const expected=hands.find(h=>h.weapon===12&&h.frame===6),q=await h.prepare({weapon:12,coat:137},h.api.attackActionFor(12),'north','masculino',{skinColor:'light',hairStyle:'original'}),canvas=h.frame640(q.v,6),p=pixel(canvas),values=[];
 for(const[start,length]of expected.opaqueRuns)for(let n=start;n<start+length;n++)values.push(...p.subarray(n*4,n*4+4));
 assert.equal(h.hash(Buffer.from(values)),expected.handDigest,'Inclusive native fingertip pixels were covered by the returning sleeve');if(process.env.NORTH_SLEEVE_EVIDENCE){fs.mkdirSync(process.env.NORTH_SLEEVE_EVIDENCE,{recursive:true});fs.writeFileSync(path.join(process.env.NORTH_SLEEVE_EVIDENCE,'blade-12-137-6.png'),canvas.toBuffer('image/png'));}q.bundle.release();
});
