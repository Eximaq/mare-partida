'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const tool=path.resolve(__dirname,'../tools/index_creature_clips.cjs');
const collect=fs.existsSync(tool)?require(tool).collectClips:null;
const image='assets/sprites-combat-v2/probe/walk-south.png';

test('one shared image retains every consumer without doubling its source pixels',()=>{
 assert.equal(typeof collect,'function','the build needs a creature clip collector');
 const a={clips:{walk:{south:{image,size:8,frames:2,fps:4,loop:true}}}};
 const result=collect({first:a,alias:a});
 assert.equal(result.actors,2);assert.equal(result.clips,2);
 assert.equal(Object.keys(result.images).length,1);
 assert.deepEqual(result.images[image],{size:8,frames:2,consumers:[
  {id:'first',action:'walk',direction:'south',fps:4,loop:true},
  {id:'alias',action:'walk',direction:'south',fps:4,loop:true}
 ]});
});

test('conflicting cell geometry for one image stops packing instead of cropping the wrong frames',()=>{
 assert.equal(typeof collect,'function','the build needs a creature clip collector');
 const entry=(size,frames)=>({clips:{walk:{south:{image,size,frames,fps:4,loop:true}}}});
 assert.throws(()=>collect({first:entry(8,2),alias:entry(8,3)}),/Conflicting.*walk-south\.png/);
 assert.throws(()=>collect({first:entry(8,2),alias:entry(16,2)}),/Conflicting.*walk-south\.png/);
});

test('production inventory reads all catalog families and runtime-injected Phoenix Hurt',()=>{
 const run=spawnSync(process.execPath,[tool,path.resolve(__dirname,'..')],{encoding:'utf8'});
 assert.equal(run.status,0,run.stderr);
 const report=JSON.parse(run.stdout);
 const consumers=Object.values(report.images).flatMap(x=>x.consumers);
 for(const id of ['tori','hoya','kaku','kaku-zoan','absalom','x-drake-zoan','little-oars-jr','dungeon-alvida','dungeon-rob-lucci','dungeon-kuma','dungeon-hancock','daily-shiki'])
  assert(consumers.some(c=>c.id===id),'missing catalog consumer '+id);
 assert.deepEqual(report.images['assets/sprites-combat-v2/phoenix/hurt-south.png'].consumers.map(c=>[c.id,c.action,c.playback_seconds]),[['phoenix','hurt',.18]]);
 assert.equal(report.clips,consumers.length);
});
