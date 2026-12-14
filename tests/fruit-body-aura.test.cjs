'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const A=require('../fruit-body-aura.js');
const {W,H,X,Y}=A.sample;
function model(shift=0){
 const a=new Uint8ClampedArray(W*H*4);
 for(let y=Y-154;y<Y;y++){
   const width=y<Y-120?15:y<Y-52?23:12;
   for(let x=X-width+shift;x<X+width+shift;x++)a[(y*W+x)*4+3]=255;
 }
 return A.geometry(a);
}
test('only the six approved passive auras have a body renderer',()=>{
 assert.deepEqual(A.ids,['akuma_yami_yami','akuma_mera_mera','akuma_hie_hie','akuma_beta_beta','akuma_gura_gura','akuma_tori_phoenix']);
 for(const id of ['akuma_kuku_kuku','akuma_beri_beri','akuma_inu_wolf',null])assert.equal(A.has(id),false);
});
test('the continuous materials reach the whole body, fade outward and never paint actor pixels',()=>{
 const g=model(), t=.73;
 const sample=A.ids.filter(id=>id!=='akuma_beta_beta').map(id=>A.pixels(id,g,t));
 for(const p of sample){
   for(let y=g.minY;y<=g.maxY;y+=18){
     let seen=false;
     for(let x=g.minX-14;x<=g.maxX+14;x++)if(p[(y*W+x)*4+3]>25)seen=true;
     assert.ok(seen,`height ${y}`);
   }
   for(let i=0;i<g.mask.length;i++)if(g.mask[i])assert.equal(p[i*4+3],0);
 }
 for(const p of sample){
   const inner=[],outer=[];
   for(let j=0;j<g.indices.length;j++){
     if(g.distances[j]<=3)inner.push(p[g.indices[j]*4+3]);
     if(g.distances[j]>=15)outer.push(p[g.indices[j]*4+3]);
   }
   const average=a=>a.reduce((sum,value)=>sum+value,0)/a.length;
   assert.ok(average(inner)>average(outer)*3,'continuous material dissolves away from the body');
 }
 assert.ok(new Set(sample.map(p=>Buffer.from(p).toString('base64'))).size===sample.length);
});
test('the aura follows pose alpha, is animated, and empty poses do not produce artwork',()=>{
 const a=model(), b=model(14);
 assert.equal(A.geometry(new Uint8ClampedArray(W*H*4)),null);
 const id='akuma_mera_mera';
 assert.notDeepEqual(A.pixels(id,a,.25),A.pixels(id,a,1.2));
 assert.notDeepEqual(A.pixels(id,a,.25),A.pixels(id,b,.25));
 assert.equal(b.minX-a.minX,14);
});
test('the world, peer and portrait paths use the body renderer without a second floor aura',()=>{
 const s=fs.readFileSync(require.resolve('../game.js'),'utf8');
 for(const [from,to] of [['function drawTalentedHero','function playerMapHudBox'],['function drawSharedLobbyPlayer','function drawEntityLayer']]){
   const part=s.slice(s.indexOf(from),s.indexOf(to,s.indexOf(from)+1));
   assert.ok(part.includes('MareFruitBodyAura.draw'));
   assert.ok(!/vfx_aura\.draw|MareRankS\.drawAura|MareRankB\.drawLegs/.test(part));
 }
 assert.ok(s.includes('projectFruitPortraitAura'));
 assert.ok(s.includes('X.drawLegs(ctx,m,elapsed)'), 'Beta skill target root effect is retained');
});

test('both static page entry points load the renderer first, and export it',()=>{
 for(const path of ['../index.html','../ui-preview.html']){
  const s=fs.readFileSync(require.resolve(path),'utf8');
  const a=s.indexOf('src="fruit-body-aura.js"'),b=s.indexOf('src="game.js"');
  assert.ok(a>=0&&b>a,path);
 }
 assert.match(fs.readFileSync(require.resolve('../tools/build_pages.py'),'utf8'),/'fruit-body-aura\.js'/);
});
