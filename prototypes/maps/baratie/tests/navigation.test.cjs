'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../../../..');
const exportsMap=require(path.join(root,'world-map-exports.js'));
require(path.join(root,'world-system.js'));
const controllerFile=path.join(__dirname,'../controller.js');
const api=fs.existsSync(controllerFile)?require(controllerFile):{};
const create=()=>{
  assert.equal(typeof api.create,'function','Baratie preview must expose its navigation controller');
  return api.create(exportsMap.build('baratie'),globalThis.MareWorld.Navigation);
};

test('preview reaches all four Baratie sectors using real collisions without crossing the sea',()=>{
  const p=create();
  for(const district of exportsMap.get('baratie').districts){
    p.reset();assert.equal(p.goTo(district.x,district.y).ok,true,district.id);
    for(let i=0;i<2000&&p.state.route.length;i++)p.advance(.1);
    assert.ok(Math.hypot(p.hero.x-district.x,p.hero.y-district.y)<24,district.id);
    assert.equal(p.navigation.walkable(p.hero.x,p.hero.y),true);
  }
  p.reset();for(let i=0;i<200;i++)p.advance(.1,{x:1,y:0});
  assert.equal(p.navigation.walkable(p.hero.x,p.hero.y),true);
  assert.ok(p.hero.x<1660,'cannot leave the narrow landing into water');
  assert.equal(p.goTo(NaN,Infinity).ok,false,'invalid input cannot corrupt the player position');
});

test('overview and zoom return to a finite camera following the navigator',()=>{
  const p=create();p.resize(390,844);p.overview(true);
  assert.ok(p.camera.width>=3072);assert.ok(p.camera.height>=2304);
  p.setZoom(10);assert.equal(p.state.zoom,1.1);assert.equal(p.state.overview,false);
  p.setZoom(-5);assert.equal(p.state.zoom,.9);
  p.setZoom(NaN);assert.equal(p.state.zoom,.9);
  for(const value of Object.values(p.camera))assert.equal(Number.isFinite(value),true);
  p.setZoom(1);p.resize(1366,768);
  assert.equal(p.camera.zoom,1);assert.equal(p.camera.width,1366);
});

test('manual direction cancels a route and reset restores the arrival and follow camera',()=>{
  const p=create();assert.equal(p.goTo(1536,1600).ok,true);
  p.advance(.1,{x:0,y:-1});assert.equal(p.state.route.length,0);assert.equal(p.state.destination,null);
  assert.ok(p.hero.y<1952);p.overview(true);p.reset();
  assert.equal(p.hero.x,1536);assert.equal(p.hero.y,1952);
  assert.equal(p.state.overview,false);assert.equal(p.state.route.length,0);
});
