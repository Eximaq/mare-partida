'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../../../..');
const world=require(path.join(root,'enies-lobby-world.js'));
require(path.join(root,'world-system.js'));
const controllerFile=path.join(__dirname,'../controller.js');
const api=fs.existsSync(controllerFile)?require(controllerFile):{};
function create(){assert.equal(typeof api.create,'function','Enies review navigation is available');return api.create(world.worlds,globalThis.MareWorld.Navigation);}

test('review reaches the established Enies route landmarks through the real collision map',()=>{
  const p=create();
  for(const id of ['entrada','portao_interno','praca_central','tribunal','ponte_levadica','torre_justica','ponte_hesitacao','portoes_justica']){
    const goal=world.data.goals.find(g=>g.id===id);
    assert.equal(p.goTo(goal.x,goal.y).ok,true,id);
    for(let n=0;n<3000&&p.state.route.length;n++)p.advance(.1);
    assert.ok(Math.hypot(p.hero.x-goal.x,p.hero.y-goal.y)<24,id+' reachable');
    assert.ok(p.navigation.walkable(p.hero.x,p.hero.y));
  }
  assert.equal(p.navigation.walkable(100,1500),false,'abyss cannot be walked');
  assert.equal(p.goTo(NaN,Infinity).ok,false);
});

test('changing among the five encounters retains position and rejects an unknown destination',()=>{
  const p=create();p.advance(.1,{x:0,y:-1});const before={x:p.hero.x,y:p.hero.y};
  for(const [id,name]of [['enies-lobby-01','Fukurou'],['enies-lobby-02','Kalifa'],['enies-lobby-03','Jabra'],['enies-lobby-04','Blueno'],['enies-lobby-05','Kaku']]){
    assert.equal(p.setEncounter(id),true);assert.equal(p.encounter.monster,name);assert.equal(p.map.id,id);
    assert.equal(p.hero.x,before.x);assert.equal(p.hero.y,before.y);assert.ok(p.navigation.walkable(p.hero.x,p.hero.y));
  }
  assert.equal(p.setEncounter('unknown-map'),false);assert.equal(p.map.id,'enies-lobby-05');
});

test('vertical overview, finite zoom and reset work in a narrow viewport',()=>{
  const p=create();p.resize(390,844);p.overview(true);
  assert.ok(p.camera.width>=3072);assert.ok(p.camera.height>=4736);
  p.setZoom(9);assert.equal(p.state.zoom,1.1);p.setZoom(-2);assert.equal(p.state.zoom,.9);p.setZoom(NaN);assert.equal(p.state.zoom,.9);
  for(const v of Object.values(p.camera))assert.equal(Number.isFinite(v),true);
  p.goTo(1533,4468);p.advance(.1,{x:0,y:-1});assert.equal(p.state.route.length,0);
  p.reset();assert.equal(p.hero.x,1533);assert.equal(p.hero.y,4590);assert.equal(p.state.overview,false);
});
