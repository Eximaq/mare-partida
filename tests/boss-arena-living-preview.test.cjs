'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
global.MareMapExportData={};require('../boss-arena-map-data.js');
require('../prototypes/maps/boss-arena/preview-data.js');
global.MareBossArenaLiving={};require('../prototypes/maps/boss-arena/world.js');
const map=BossPreviewMap,world=BossPreviewWorld;
test('preview walks the original arrival, boss and reward approaches without changing physical data',()=>{
  const snapshot=JSON.stringify(MareBossArenaLayout.source);
  for(const target of map.goals){
    assert(world.isWalkable(target.x,target.y,10),target.id+' is valid original floor');
    const route=world.findPath(map.spawn.x,map.spawn.y,target.x,target.y,10);assert(route.length,target.id+' has a route');
    let p={...map.spawn};for(const end of route){
      const n=Math.max(1,Math.ceil(Math.hypot(end.x-p.x,end.y-p.y)/4)),dx=(end.x-p.x)/n,dy=(end.y-p.y)/n;
      for(let i=0;i<n;i++){p=world.move(p.x,p.y,dx,dy,10);assert(world.isWalkable(p.x,p.y,10));}
    }
    assert(Math.hypot(p.x-target.x,p.y-target.y)<2,target.id+' arrival');
  }
  assert.equal(JSON.stringify(MareBossArenaLayout.source),snapshot);
});
test('preview floor excludes sea and original solid feet',()=>{
  assert.equal(world.isWalkable(50,1152,10),false);
  for(const p of map.objects)for(const f of p.feet)assert.equal(world.isWalkable(f.x+f.w/2,f.y+f.h/2,10),false,p.id);
  assert(world.isWalkable(map.overviewPoint.x,map.overviewPoint.y,10));
});
