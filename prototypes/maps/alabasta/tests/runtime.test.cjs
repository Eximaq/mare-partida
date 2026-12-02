'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
function optional(name){return fs.existsSync(path.join(root,name))?require(path.join(root,name)):{};}
const M=optional('map-data.js'),W=optional('world.js'),C=optional('camera-profile.js');
test('preview keeps the active Alabasta entry and return coordinates',()=>{
  assert.equal(M.width,3072);assert.equal(M.height,2304);assert.equal(M.step,16);
  assert.deepEqual(M.spawn,{x:1536,y:1728});assert.deepEqual(M.returnPoint,{id:'return',x:1840,y:1920,radius:48});
});
test('authoritative collision feet remain 45 and all are respected',()=>{
  assert.equal(M.feet?.length,45);assert.equal(typeof W.isWalkable,'function');
  for(const f of M.feet)assert.equal(W.isWalkable(f.x+f.w/2,f.y+f.h/2,0),false);
});
test('spawn, return and ten existing encounter slots remain accessible',()=>{
  assert.equal(typeof W.findPath,'function');assert.equal(Object.keys(M.slots||{}).length,10);
  assert(W.isWalkable(M.spawn.x,M.spawn.y,10));
  for(const p of [M.returnPoint,...Object.values(M.slots),...M.goals]){
    assert(W.isWalkable(p.x,p.y,10),JSON.stringify(p));
    assert(W.findPath(M.spawn.x,M.spawn.y,p.x,p.y,10).length,JSON.stringify(p));
  }
});
test('oasis water and map exterior are not traversable',()=>{
  assert.equal(typeof W.isWalkable,'function');
  assert.equal(W.isWalkable(650,1050),false);assert.equal(W.isWalkable(-1,600),false);
  assert.equal(W.isWalkable(3073,1600),false);
});
test('long movement cannot tunnel through water or a solid foot',()=>{
  assert.equal(typeof W.move,'function');
  const p=W.move(950,1063,-700,0,10);assert(W.isWalkable(p.x,p.y,10));assert(p.x>800);
});
test('camera defaults to 100 percent and stays bounded at desktop and mobile sizes',()=>{
  assert.equal(C.normalizeZoom(),1);assert.equal(C.changeZoom(.9,-1),.9);assert.equal(C.changeZoom(1.1,1),1.1);
  for(const viewport of [{width:1366,height:768},{width:390,height:844}]){
    const c=C.update({},M.spawn,M,viewport,{snap:true});assert.equal(c.zoom,1);
    assert(c.x>=0&&c.y>=0&&c.x+c.width<=M.width&&c.y+c.height<=M.height);
  }
});
test('every atlas object resolves and local interactions stay on reachable sand',()=>{
  assert(M.objects?.length>60);assert.equal(typeof W.isWalkable,'function');
  const ids=new Set();for(const p of M.objects){assert(!ids.has(p.id));ids.add(p.id);assert(M.atlas[p.kind]);assert(Number.isFinite(p.base)&&p.w>0&&p.h>0);}
  for(const i of M.interactions)assert(W.isWalkable(i.x,i.y,10),i.id);
});
