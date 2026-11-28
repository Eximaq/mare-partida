'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
function behavior(){const p=path.join(__dirname,'../monster-behavior.js');assert(fs.existsSync(p),'fixed neutral monster rules must exist');return require(p);}
test('neutral until struck, then pursues across the map and disengages without healing',()=>{const B=behavior(),a={x:100,y:100,hp:50,maxHP:100},b={...a},target={x:110,y:100};assert.equal(B.intent(a,target,true),'idle');B.hurt(a);assert.equal(B.intent(a,{x:900,y:100},true),'fight');assert.equal(B.intent(b,target,true),'idle');assert.equal(B.intent(a,target,false),'idle');assert.equal(a.hp,50);assert.equal(a.x,100);assert(!a.engaged);});
test('every live world region has fixed, unique spawn slots, with one occupant and a persistent delay',()=>{const B=behavior(),H=require('../hunt-system.js');for(const area of Object.keys(H.regions)){const slots=B.slots(area);assert(slots.length>=H.get(area).sectors.length);assert.equal(new Set(slots.map(s=>s.id)).size,slots.length);const ready=B.ready(area,[],{},1000);assert(ready.length>0);const first=ready[0],alive=[{alive:true,spawnId:first.id}];assert(!B.ready(area,alive,{},1000).some(s=>s.id===first.id));assert(!B.ready(area,[],{[first.id]:31000},30999).some(s=>s.id===first.id));assert(B.ready(area,[],{[first.id]:31000},31000).some(s=>s.id===first.id));assert.deepEqual(B.ready(area,[],{},1000),ready);}});
test('respawn timestamps survive migration, kill recording and reload without changing old progress',()=>{const H=require('../hunt-system.js'),g={hunts:{areas:{beach:{kills:7,respawns:{'beach-cais-0':31000,bad:-1}}}}};const m=H.migrate(g);assert.deepEqual(m.hunts.areas.beach.respawns,{'beach-cais-0':31000});assert.equal(m.hunts.areas.beach.kills,7);assert.deepEqual(H.migrate(m),m);assert.equal(H.recordKill(m,'beach','cesar').state.hunts.areas.beach.respawns['beach-cais-0'],31000);});
test('all fixed slots stay on navigable ground and cover the correct sectors',()=>{const B=behavior(),H=require('../hunt-system.js'),catalog=require('../world-catalog.cjs').load();for(const area of Object.keys(H.regions)){const nav=catalog.navigation(catalog.mapId(area)),map=nav.map;for(const slot of B.slots(area)){assert(nav.walkable(slot.x,slot.y),slot.id);assert(nav.path(map.spawn,slot).length,slot.id);assert.equal(H.sectorAt(area,slot).id,slot.sector);}}});

test('only Impel Down enemies proactively engage beyond the ordinary leash',()=>{const B=behavior(),m={x:1744,y:736,anchorX:1744,anchorY:736},hero={x:480,y:736};assert.equal(B.intent({...m},hero,true),'idle');assert.equal(B.intent(m,hero,true,true),'fight');assert.equal(m.engaged,true);assert.equal(B.intent(m,hero,false,true),'idle');});

test('idle monsters explore beyond their spawn, respect obstacles and stop roaming on a hit',()=>{
 const B=behavior();
 const m={source:'world',alive:true,engaged:false,x:50,y:50,anchorX:50,anchorY:50,patrolClock:0};
 const clear=(a,b)=>b.x>=10&&b.x<=610&&b.y>=10&&b.y<=90;
 const nav={clear,move(m,dx,dy){const p={x:m.x+dx,y:m.y+dy};if(clear(m,p))Object.assign(m,p);}};
 const directions=new Set();let resting=false;
 for(let i=0;i<200;i++){
  B.stepPatrol(m,nav,100,.1,()=>0);
  if(m.moving)directions.add(m.emberFacing);else resting=true;
  assert(clear(m,m));
 }
 assert(directions.has('east')&&directions.has('west')&&resting);
 assert(m.x>400,'the spawn is a respawn point, not a tether');
 B.hurt(m);const x=m.x;
 assert.equal(m.patrolTarget,null);
 B.stepPatrol(m,nav,100,.1,()=>0);
 assert.equal(m.x,x);
 for(const source of ['impel-down','boss-dungeon','weekly-boss']){
  const scripted={...m,source,engaged:false,patrolClock:0};
  B.stepPatrol(scripted,nav,100,.1,()=>0);
  assert.equal(scripted.x,x);
 }
});
