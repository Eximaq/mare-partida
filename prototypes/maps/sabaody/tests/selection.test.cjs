'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const repo=path.resolve(__dirname,'../../../..');
require(path.join(repo,'world-map-exports.js'));
require(path.join(repo,'late-archipelago-world.js'));
require(path.join(repo,'world-system.js'));
const createPreview=require('../preview-state.js');

test('inspection switches the four real instances and clears the previous walk',()=>{
  const preview=createPreview(globalThis.MareWorld,globalThis.MareLateArchipelago);
  const original=JSON.stringify(globalThis.MareLateArchipelagoData.sabaody);
  const expected=[['sabaody-01','pacifista',131,135],['sabaody-02','urouge',136,140],['sabaody-03','hawkins',141,145],['sabaody-04','x-drake',146,150]];
  for(const [id,type,min,max]of expected){
    assert.equal(preview.select(id),true);
    assert.equal(preview.map,globalThis.MareWorld.maps[id]);
    assert.equal(preview.spec,globalThis.MareLateArchipelago.worlds[id].spec);
    assert.deepEqual([preview.spec.type,preview.spec.min,preview.spec.max],[type,min,max]);
    assert.deepEqual([preview.hero.x,preview.hero.y],[2531,2788]);
    assert.equal(preview.navigation.map,preview.map);
    assert.equal(preview.state.route.length,0);
    assert.equal(preview.state.destination,null);
    assert.equal(preview.goTo({x:2242,y:1019}).ok,true);
    assert.ok(preview.state.route.length>0);
  }
  assert.equal(JSON.stringify(globalThis.MareLateArchipelagoData.sabaody),original,'preview must preserve the original floor and physical objects');
});

test('invalid instance and viewpoint leave an active route untouched',()=>{
  const preview=createPreview(globalThis.MareWorld,globalThis.MareLateArchipelago);
  preview.goTo({x:735,y:936});
  const route=preview.state.route,map=preview.map,hero={...preview.hero};
  for(const id of ['sabaody','sabaody-00','sabaody-05','marineford-01',null])assert.equal(preview.select(id),false);
  assert.equal(preview.visit('unknown'),false);
  assert.equal(preview.map,map);
  assert.equal(preview.state.route,route);
  assert.deepEqual(preview.hero,hero);
});

test('all observation points use a real reachable floor and movement follows it',()=>{
  const preview=createPreview(globalThis.MareWorld,globalThis.MareLateArchipelago);
  for(const id of ['bar','park','shop','workshop','grove41','south_plaza','pier']){
    preview.visit('arrival');
    const goal=preview.map.navigationGoals.find(point=>point.id===id);
    const result=preview.goTo(goal);
    assert.equal(result.ok,true,id+' must be reachable from arrival');
    let previous={...preview.hero};
    for(const next of preview.state.route){
      assert.equal(preview.navigation.clear(previous,next),true,id+' route must respect real collision geometry');
      previous=next;
    }
    for(let frame=0;preview.state.route.length&&frame<1200;frame++)preview.navigation.follow(preview.hero,preview.state.route,190,.05);
    assert.equal(preview.state.route.length,0,id+' must complete its route');
    assert.ok(Math.hypot(preview.hero.x-result.target.x,preview.hero.y-result.target.y)<.2,id+' must reach the requested point');
    assert.equal(preview.visit(id),true);
    assert.equal(preview.navigation.walkable(preview.hero.x,preview.hero.y),true);
    assert.equal(preview.state.destination,null);
  }
});
