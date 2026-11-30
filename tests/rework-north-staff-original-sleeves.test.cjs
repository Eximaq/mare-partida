'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const h=require('./rework-audit-support.cjs'),witness=require('./fixtures/north-staff-sleeve-witnesses.json');
// Frozen witnesses come from signed native ranks and hand mattes. Only the
// proximal half of the hand contour is sleeve territory; distal finger edges
// and the original translucent hand overlay are preserved independently.
const cases=[{weapon:127,coat:130,frame:4},{weapon:127,coat:137,frame:4},{weapon:127,coat:172,frame:4},{weapon:127,coat:172,frame:6},{weapon:123,coat:172,frame:4},{weapon:128,coat:172,frame:4},{weapon:127,coat:172,frame:6,gender:'feminino'}];
const pixels=c=>c.getContext('2d').getImageData(0,0,640,640).data;
const same=(a,b,i)=>[0,1,2,3].every(k=>Math.abs(a[i+k]-b[i+k])<=2);
test('North staff sleeves reach the signed hand contours without reusing the clipped focus sleeve',async()=>{
 await h.ready();const bare=new Map(),errors=[],metrics=[];
 for(const row of cases){const gender=row.gender||'masculino',key=row.weapon+'/'+row.frame+'/'+gender,fixture=witness.find(r=>r.weapon===row.weapon&&r.frame===row.frame);let b=bare.get(key);
  if(!b){const a=await h.prepare({weapon:row.weapon},'attack-focus','north',gender,{skinColor:'light',hairStyle:'original'}),d=await h.prepare({weapon:row.weapon},'attack-focus','north',gender,{skinColor:'ebony',hairStyle:'original'});b={a:pixels(h.frame640(a.v,row.frame)),d:pixels(h.frame640(d.v,row.frame))};a.bundle.release();d.bundle.release();bare.set(key,b);}
  const q=await h.prepare({weapon:row.weapon,coat:row.coat},'attack-focus','north',gender,{skinColor:'light',hairStyle:'original'});assert.deepEqual(q.source.omitted||[],[]);assert.deepEqual(q.positionIssues,[]);const canvas=h.frame640(q.v,row.frame),p=pixels(canvas);let total=0,exposed=0;const exposedPixels=[];
  for(const [x,y]of fixture.wrist){const i=(y*640+x)*4;if(b.a[i+3]<240||Math.abs(b.a[i]-b.d[i])+Math.abs(b.a[i+1]-b.d[i+1])+Math.abs(b.a[i+2]-b.d[i+2])<55)continue;total++;if(same(p,b.a,i)){exposed++;exposedPixels.push([x,y]);}}
  if(row.weapon===127&&row.coat===130&&row.frame===4){let oldCuff=0;for(let y=307;y<321;y++)for(let x=214;x<222;x++){const i=(y*640+x)*4;if(p[i+3]>128&&p[i]>175&&p[i+1]>135&&p[i+2]>95&&p[i]-p[i+2]>15)oldCuff++;}assert.equal(oldCuff,0,'The elbow underlap must not retain the old fur cuff outside the native arm');}
  const handBytes=[];for(const[start,length]of fixture.opaqueHandRuns)for(let n=start;n<start+length;n++)handBytes.push(...p.subarray(n*4,n*4+4));const fingers=handBytes.length/4;assert(fingers>100);assert.equal(h.hash(Buffer.from(handBytes)),row.gender?fixture.femaleHandDigest:fixture.handDigests[row.coat],'The original dressed hand raster must remain byte-for-byte unchanged');
  assert(total>20,JSON.stringify({...row,total,reason:'Independent visible wrist skin'}));const result={...row,total,exposed,fingers,...(process.env.NORTH_SLEEVE_EVIDENCE?{exposedPixels}:{})};metrics.push(result);if(exposed>12)errors.push(result);
  if(process.env.NORTH_SLEEVE_EVIDENCE){fs.mkdirSync(process.env.NORTH_SLEEVE_EVIDENCE,{recursive:true});fs.writeFileSync(path.join(process.env.NORTH_SLEEVE_EVIDENCE,`staff-${row.weapon}-${row.coat}-${row.frame}${row.gender?'-'+row.gender:''}.png`),canvas.toBuffer('image/png'));}
  q.bundle.release();global.gc?.();
 }
 if(process.env.NORTH_SLEEVE_EVIDENCE)fs.writeFileSync(path.join(process.env.NORTH_SLEEVE_EVIDENCE,'staff-metrics.json'),JSON.stringify(metrics,null,2));
 assert.deepEqual(errors,[],'Original staff sleeves must meet the signed wrist boundary');
});
