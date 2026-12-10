'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const World=require('../chronicles-world.js');
const manifest=require('../assets/regional-guardians-arena/manifest.json');
require('../world-system.js');

test('the approved sanctuary is registered and every entry can reach the guardian without crossing the sea',()=>{
  assert.equal(globalThis.MareWorld.maps['santuario-poneglyphs'],World.map);
  assert.equal(manifest.runtimeMapId,World.MAP_ID);
  assert.deepEqual(manifest.layoutProposal.combatFloorPolygon,World.polygon);
  assert.deepEqual(manifest.layoutProposal.partyFeet,World.partySpawns);
  const nav=new globalThis.MareWorld.Navigation(World.map,16,14);
  for(const start of [...World.partySpawns,World.map.spawn,World.exit]){
    assert.equal(nav.walkable(start.x,start.y),true);
    const path=nav.path(start,World.guardianSpawn);
    assert.ok(path.length>0);
    let previous=start;
    for(const point of path){assert.ok(nav.clear(previous,point));previous=point;}
    assert.deepEqual(path.at(-1),World.guardianSpawn);
  }
  for(const point of [{x:40,y:500},{x:768,y:160},{x:1000,y:1060},{x:1500,y:500}]){
    assert.equal(nav.walkable(point.x,point.y),false);
  }
  const actor={x:140,y:500};nav.move(actor,-200,0);
  assert.ok(actor.x>=126,'actor feet cannot cross the western edge');
});

test('twelve approved texture tiles load lazily, share pending work and stay cached between encounters',async()=>{
  const requests=[];
  const renderer=World.createRenderer({loadImage:async path=>{requests.push(path);return {path,naturalWidth:362,naturalHeight:362};}});
  assert.equal(requests.length,0);
  await Promise.all([renderer.prepare(),renderer.prepare()]);
  assert.equal(renderer.state(),'ready');assert.equal(requests.length,12);
  assert.equal(new Set(requests).size,12);
  await renderer.prepare();assert.equal(requests.length,12);
  const draws=[];const ctx={save(){},restore(){},drawImage(...args){draws.push(args);}};
  renderer.ground(ctx,{x:0,y:0},1536,1152);
  assert.equal(draws.length,12);
  assert.deepEqual(draws[0].slice(1),[0,0,384,384]);
  assert.deepEqual(draws.at(-1).slice(1),[1152,768,384,384]);
});

test('failed loading does not issue a download every frame and can be retried explicitly',async()=>{
  let calls=0,fail=true;
  const renderer=World.createRenderer({loadImage:async()=>{calls++;if(fail)throw Error('offline');return {};}});
  await assert.rejects(renderer.prepare(),/offline/);
  assert.equal(renderer.state(),'failed');
  const initial=calls;await assert.rejects(renderer.prepare());assert.equal(calls,initial);
  fail=false;await renderer.retry();assert.equal(renderer.state(),'ready');
});
