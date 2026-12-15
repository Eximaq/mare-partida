'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vessel=require('../crew-vessel.js');

const group=()=>({shipAppearance:'classic',facilities:{hull:2,infirmary:1,galley:3,command:2,workshop:4,navigation:1,warehouse:2}});

test('an installation preview changes only its own displayed level and preserves the saved ship',()=>{
  const saved=group();
  const before=JSON.stringify(saved);
  const scene=vessel.describe(saved,{activeFacility:'workshop',preview:true});
  assert.deepEqual(scene.levels,{hull:2,infirmary:1,galley:3,command:2,workshop:5,navigation:1,warehouse:2});
  assert.equal(scene.stage,2);
  assert.equal(scene.capacity,16);
  assert.equal(JSON.stringify(saved),before);
  assert.equal(vessel.describe(saved).levels.workshop,4);
});

test('hull previews grow to the correct capacity and never exceed the final stage',()=>{
  const saved=group();
  let scene=vessel.describe(saved,{activeFacility:'hull',preview:true});
  assert.equal(scene.stage,3);
  assert.equal(scene.capacity,20);
  assert.equal(scene.hullSrc,'assets/ui/crew/hull-3.png');
  saved.facilities.hull=5;
  scene=vessel.describe(saved,{activeFacility:'hull',preview:true});
  assert.equal(scene.stage,5);
  assert.equal(scene.capacity,30);
  assert.equal(scene.isPreview,false);
});

test('crew trim follows the displayed hull while retaining the flag and independent deck levels',()=>{
  const saved=group(),flagUrl='data:image/png;base64,iVBORw0KGgo=';
  for(let stage=1;stage<=5;stage++){
    saved.facilities.hull=stage;
    const current=vessel.render(saved,{crewTrim:true,flagUrl});
    const next=vessel.render(saved,{crewTrim:true,flagUrl,activeFacility:'hull',preview:true});
    assert.equal((current.match(/class="crew-porthole"/g)||[]).length,stage+2);
    assert.equal((next.match(/class="crew-porthole"/g)||[]).length,Math.min(7,stage+3));
    assert.ok(next.includes('data-vessel-layer="workshop" data-level="4"'));
    assert.ok(next.includes('class="crew-ship-sail-design" src="'+flagUrl+'"'));
    assert.equal(saved.facilities.hull,stage);
    assert.ok(!vessel.render(saved).includes('crew-hull-trim'),'Shared war renderer stays unchanged');
  }
});

test('appearance previews retain all facility levels, capacity and the saved model',()=>{
  const saved=group();
  const scene=vessel.describe(saved,{appearance:'naval'});
  assert.equal(scene.appearance,'naval');
  assert.deepEqual(scene.levels,saved.facilities);
  assert.equal(scene.capacity,16);
  assert.equal(saved.shipAppearance,'classic');
  assert.equal(vessel.describe({...saved,shipAppearance:'corsair'}).appearance,'corsair');
  assert.equal(vessel.describe(saved,{appearance:'invalid'}).appearance,'classic');
});

test('every hull includes six independent visible installations with valid art at all five levels',()=>{
  for(let level=1;level<=5;level++){
    const saved=group();
    for(const id of Object.keys(saved.facilities))saved.facilities[id]=level;
    const scene=vessel.describe(saved,{activeFacility:'galley'});
    assert.equal(scene.layers.length,6);
    assert.equal(new Set(scene.layers.map(layer=>layer.id)).size,6);
    for(const layer of scene.layers){
      assert.equal(layer.level,level);
      assert.ok(layer.width>0&&layer.x>=0&&layer.x<=100&&layer.y>=0&&layer.y<=100);
      assert.ok(fs.existsSync(path.join(__dirname,'..',layer.src)),layer.src);
    }
    const html=vessel.render(saved,{activeFacility:'galley'});
    assert.equal((html.match(/data-vessel-layer="/g)||[]).length,6);
    assert.equal((html.match(/data-vessel-selected="true"/g)||[]).length,1);
  }
});

test('missing data is renderable and only the game-generated PNG flag can become an image source',()=>{
  const scene=vessel.describe({facilities:{hull:NaN,galley:0,workshop:99}});
  assert.equal(scene.stage,1);
  assert.equal(scene.levels.galley,1);
  assert.equal(scene.levels.workshop,5);
  const safe='data:image/png;base64,iVBORw0KGgo=';
  const html=vessel.render(group(),{flagUrl:safe});
  assert.ok(html.includes(safe));
  assert.ok(!vessel.render(group(),{flagUrl:'javascript:alert(1)'}).includes('javascript:'));
  assert.ok(!vessel.render(group(),{flagUrl:'x" onerror="alert(1)'}).includes('onerror'));
  assert.ok(vessel.render(null).includes('crew-ship-scene'));
});
