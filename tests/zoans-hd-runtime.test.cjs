'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path');
require('../sprite-combat-v2-data.js');
const D=globalThis.MareSpriteCombatV2Data;
const timing=()=>JSON.stringify(Object.fromEntries(Object.entries(D).map(([k,v])=>[k,v.logical_attack])));
const snapshot=timing();
require('../sprite-combat-v2.js');
const s=globalThis.MareSpriteCombatV2;
const names={tori:[],uma:['special'],inu:[],neko:['dash'],ushi:['headbutt'],wolf:['charge','finish'],bison:['dash'],ryu:['bite','tail'],phoenix:['dash']};
const card=['south','north','west','east'];
const diags=['south-west','south-east','north-west','north-east'];
const hits=Object.create(null);
const urls=new Map();
for(const [k,ex] of Object.entries(names)){
 for(const action of ['idle','walk','attack','hurt',...ex]){
  for(const d of [...card,...diags]){
   const p=s.resolve(k,action,d); const clip=p.clip;assert.ok(clip?.atlas,k+' '+action+' '+d);
   assert.match(clip.image,/^assets\/sprites-combat-v2\/zoans-hd\//);
   assert.ok(fs.existsSync(path.join(__dirname,'..',clip.image)));
   const arr=clip.atlas.seq; assert.equal(arr.length,clip.frames);
   if(action==='attack'||ex.includes(action)){
    assert.ok(Number.isInteger(clip.impact_frame));const contact=s.frameAt(clip,{progress:.76,hitRatio:.76});
    assert.equal(contact,clip.impact_frame,k+' contato');
    if(p.action!=='attack'||k!=='phoenix'){
      const native=D[k].clips[p.action]?.[p.facing];if(native?.impact_frame!==undefined)assert.equal(clip.impact_frame,native.impact_frame);
    }
   }
   urls.set(clip.image,clip.atlas);
  }
 }
}
assert.equal(timing(),snapshot,'Do not overwrite legacy gameplay timing or scoped metadata');
assert.equal(s.resolve('phoenix','idle','south').clip.fps,32);
assert.equal(s.resolve('phoenix','walk','south').clip.fps,18);
assert.equal(s.resolve('tori','walk','north-west').facing,'north-west');
assert.equal(s.resolve('tori','hurt','west').facing,'west');
assert.notEqual(s.resolve('phoenix','idle','east').clip.image,s.resolve('phoenix','walk','east').clip.image);
const got=[];
global.Image=class{constructor(){this.complete=true;}addEventListener(){}decode(){return Promise.resolve();}set src(url){this.url=url;const {width,height}=urls.get(url);this.naturalWidth=width;this.naturalHeight=height;}};
const ctx={save(){},restore(){},drawImage(...p){got.push(p);}};
for(const k of Object.keys(names)){
 for(const d of card){
  assert.equal(s.draw(ctx,k,200,200,{action:'idle',direction:d,time:.2}),true);
  assert.equal(s.draw(ctx,k,200,200,{action:'walk',direction:d,time:.2}),true);
  assert.equal(s.draw(ctx,k,200,200,{action:'hurt',direction:d,progress:.55}),true);
  assert.equal(s.draw(ctx,k,200,200,{action:'attack',direction:d,progress:.4,hitRatio:.4}),true);
  for(const a of names[k])assert.equal(s.draw(ctx,k,200,200,{action:a,direction:d,progress:.6,hitRatio:.6}),true);
 }
}
for(const d of card){
 const c=s.resolve('phoenix','idle',d).clip;
 const p0=c.atlas.seq[s.frameAt(c,{time:0})],p1=c.atlas.seq[s.frameAt(c,{time:.19})];
 assert.notEqual(p0,p1);
 s.draw(ctx,'phoenix',200,200,{action:'idle',direction:d,time:0});
 s.draw(ctx,'phoenix',200,200,{action:'idle',direction:d,time:.19});
 const f=got.slice(-2);
 assert.notEqual(f[0][1],f[1][1]);
 assert.deepEqual(f[0].slice(5),f[1].slice(5),'retiming cannot move or resize the body on canvas');
}
if(D.cocox)assert.match(s.resolve('cocox','attack','south').clip.image,/cocox\//);
assert.equal(s.resolve('phoenix','invented-special','south').clip,undefined);
console.log('9 Zoans: HD-only resolver, full cardinal coverage, diagonal policy, contact windows, visual clocks, and 32 FPS Phoenix hover passed.');
