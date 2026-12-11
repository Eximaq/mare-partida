'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const Remake=require('../skill-remake-runtime.js');

const bisonBindings=['zoan:bison-back','zoan:bison-front'];
const otherBindings=['breath','bomb','revolution','deposition'].map(kind=>'rank-c-expansion:'+kind);
const legacyShell='assets/akuma/bison/heal-pillar-take-1.png';
const atlasPath=binding=>binding.replaceAll(':','-')+'.webp';

function expansion({missing=[],failed=[]}={}){
 const newRequests=[],legacyRequests=[],clips={},bindings={};
 for(const binding of [...bisonBindings,...otherBindings]){
  if(missing.includes(binding))continue;
  bindings[binding]=binding;
  clips[binding]={image:atlasPath(binding),sheet:[2,2],canvas:[2,2],anchor:[1,2],frames:[{x:0,y:0,w:2,h:2,durationMs:100}]};
 }
 // Replace only the image transport. The production renderer, shared legacy
 // cache, manifest adapters and preload selection run without stubs.
 const renderer=Remake.createRenderer({manifest:{version:1,clips,bindings},loadImage:async path=>{
  newRequests.push(path);
  if(failed.some(binding=>atlasPath(binding)===path))throw Error('Atlas unavailable');
  return {width:2,height:2};
 }});
 class LegacyImage{
  constructor(){this.complete=false;this.naturalWidth=2;this.naturalHeight=2;}
  set src(path){legacyRequests.push(path);this.complete=true;queueMicrotask(()=>this.onload?.());}
  decode(){return Promise.resolve();}
 }
 const env=vm.createContext({MareSkillRemake:renderer,Image:LegacyImage});
 for(const file of ['fruit-art-cache.js','paramecia-rework-manifest.js','paramecia-rework-data.js','rank-c-expansion-data.js','rank-c-expansion.js'])
  vm.runInContext(fs.readFileSync(require.resolve('../'+file),'utf8'),env,{filename:file});
 return {api:env.MareRankCExpansion,renderer,newRequests,legacyRequests};
}

test('Bison preparation loads both current body layers and does not request its superseded PNG',async()=>{
 const f=expansion();
 try{
  await f.api.preload({actors:false});
  assert.deepEqual(f.legacyRequests,[],'The old healing pillar is not the active Bison shell.');
  assert.deepEqual([...f.newRequests].sort(),[...bisonBindings,...otherBindings].map(atlasPath).sort());
  assert.ok(bisonBindings.every(binding=>f.renderer.ready(binding)));
  await f.api.preload({actors:false});
  assert.equal(f.newRequests.length,6,'Already decoded layers must be reused.');
  assert.deepEqual(f.legacyRequests,[],'Ready replacements must not warm a parallel PNG.');
 }finally{f.renderer.dispose();}
});

for(const missing of [bisonBindings,['zoan:bison-front']])test('Bison preparation retains its legacy fallback when '+missing.join(' and ')+' is absent',async()=>{
 const f=expansion({missing});
 try{
  await f.api.preload({actors:false});
  await f.api.preload({actors:false});
  assert.deepEqual(f.legacyRequests,[legacyShell],'The fallback must remain available and share its existing image cache.');
  assert.deepEqual([...f.newRequests].sort(),otherBindings.map(atlasPath).sort());
 }finally{f.renderer.dispose();}
});

test('Bison preparation falls back after a current layer fails to decode',async()=>{
 const f=expansion({failed:['zoan:bison-front']});
 try{
  await f.api.preload({actors:false});
  assert.deepEqual([...f.newRequests].sort(),[...bisonBindings,...otherBindings].map(atlasPath).sort());
  assert.equal(f.renderer.ready('zoan:bison-back'),true);
  assert.equal(f.renderer.shouldFallback('zoan:bison-front'),true);
  assert.deepEqual(f.legacyRequests,[legacyShell]);
  await f.api.preload({actors:false});
  assert.equal(f.newRequests.length,6);
  assert.deepEqual(f.legacyRequests,[legacyShell]);
 }finally{f.renderer.dispose();}
});
