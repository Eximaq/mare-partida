'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {createCanvas,Image}=require('@napi-rs/canvas');
const Remake=require('../skill-remake-runtime.js');

function rankA(bindings){
 const legacyRequests=[],newRequests=[],image=createCanvas(2,2),paint=image.getContext('2d');
 paint.fillStyle='#28a0dc';paint.fillRect(0,0,2,2);
 const old=createCanvas(2,2);old.getContext('2d').fillStyle='#dc2828';old.getContext('2d').fillRect(0,0,2,2);
 const bytes=old.toBuffer('image/png'),clips={},aliases={};
 for(const binding of bindings){const key=binding.replaceAll(':','-');aliases[binding]=key;clips[key]={image:key+'.webp',sheet:[2,2],canvas:[2,2],anchor:[1,1],frames:[{x:0,y:0,w:2,h:2,durationMs:1000}]};}
 const renderer=Remake.createRenderer({manifest:{version:1,clips,bindings:aliases},loadImage:async url=>{newRequests.push(url);return image;}});
 // Only the external image transport is replaced. Both loaders, adapters,
 // timeline sampling and Canvas painting run their production implementations.
 const env=vm.createContext({console,MareSkillRemake:renderer,Image:class extends Image{set src(url){legacyRequests.push(url);super.src=bytes;}}});
 for(const file of ['fruit-art-cache.js','paramecia-rework-manifest.js','paramecia-rework-data.js','rank-a-data.js','rank-a-expansion.js','rank-a-system.js'])
  vm.runInContext(fs.readFileSync(require.resolve('../'+file),'utf8'),env,{filename:file});
 return {api:env.MareRankA,renderer,legacyRequests,newRequests};
}

for(const [fruit,bindings]of [
 ['akuma_doku_doku',['paramecia:doku:hydra','paramecia:doku:gasBomb','paramecia:doku:redPoison','paramecia:doku:poison']],
 ['akuma_ito_ito',['paramecia:ito:tamaito','paramecia:ito:tamaito-impact','paramecia:ito:parasite-back','paramecia:ito:parasite-front','paramecia:ito:parasite-pulse','paramecia:ito:overheat']]
])test(fruit+' warms every selected WebP without requesting superseded PNG effects',async()=>{
 const f=rankA(bindings);
 try{
  assert.equal(await f.api.preload(fruit),true);
  assert.deepEqual(f.legacyRequests,[],'The active replacement must be selected before either legacy preloader runs.');
  assert.equal(f.newRequests.length,bindings.length,'Every distinct presentation layer must be available before the fight.');
 }finally{f.renderer.dispose();}
});

for(const [label,layer,extra,y]of [
 ['ground poison','back',{fields:[{started:0,until:4,tiles:[{x:160,y:160}]}]},148],
 ['poison on a target','front',{dots:[{kind:'poison',targetId:'target'}]},132]
])test(label+' uses the new Doku pixels without changing the confirmed effect state',async()=>{
 const f=rankA(['paramecia:doku:poison']);
 try{
  await f.renderer.preload(['paramecia:doku:poison']);
  const state={room:null,jobs:[],trails:[],expansion:{jobs:[],fields:[],dots:[],dome:null,...extra}},targets=[{id:'target',x:160,y:160,hp:100,alive:true}];
  const before=JSON.stringify({state,targets}),ctx=createCanvas(320,240).getContext('2d');
  f.api.draw(ctx,state,.5,targets,layer,{x:40,y:160});
  const pixel=[...ctx.getImageData(160,y,1,1).data];
  assert.ok(pixel[3]>0,'The new poison must remain visible on its existing layer.');
  assert.ok(pixel.slice(0,3).every((value,index)=>Math.abs(value-[40,160,220][index])<=1),'The ground and DoT consumers must route to the authored poison atlas.');
  assert.deepEqual(f.legacyRequests,[]);
  assert.equal(JSON.stringify({state,targets}),before);
 }finally{f.renderer.dispose();}
});

test('Doku can still load its approved legacy effects when no replacements are registered',async()=>{
 const f=rankA([]);
 try{
  assert.equal(await f.api.preload('akuma_doku_doku'),true);
  assert.deepEqual([...f.legacyRequests].sort(),[
   'assets/akuma/reworks/doku/gasBomb.png','assets/akuma/reworks/doku/hydra.png',
   'assets/akuma/reworks/doku/poison.png','assets/akuma/reworks/doku/redPoison.png'
  ]);
  assert.deepEqual(f.newRequests,[]);
 }finally{f.renderer.dispose();}
});
