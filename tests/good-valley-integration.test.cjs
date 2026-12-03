'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const catalog=require('../world-catalog.cjs');

test('Good Valley is an accessible battlefield, without becoming a monster hunt',()=>{
  const rules=catalog.load();
  assert.ok(rules.maps['good-valley'],'the actual world registry must contain Good Valley');
  assert.equal(typeof rules.destination,'function','travel must resolve the battlefield');
  const destination=rules.destination('good-valley','pirate');
  assert.equal(destination.mapId,'good-valley');
  assert.equal(destination.area,null,'the battle engine must remain outside hunting areas');
  assert.equal(rules.islands.some(i=>i.id==='good-valley'),false);
  assert.equal(rules.destination('not-a-destination','pirate'),null);
});

test('travel selects four independent faction arrivals on dry navigable ground',()=>{
  const rules=catalog.load();
  assert.equal(typeof rules.destination,'function','server travel destination resolver must exist');
  const points=['pirate','marine','revolutionary','government'].map(f=>rules.destination('good-valley',f).spawn);
  assert.equal(new Set(points.map(p=>p.x+':'+p.y)).size,4);
  const nav=rules.navigation('good-valley');
  for(const point of points)assert(nav.walkable(point.x,point.y),'arrival must be outside scenery and water');
  assert(points[0].x<1920&&points[0].y<1536,'Pirates arrive in the northwest');
  assert(points[1].x>1920&&points[1].y<1536,'Marines arrive in the northeast');
  assert(points[2].x<1920&&points[2].y>1536,'Revolutionaries arrive in the southwest');
  assert(points[3].x>1920&&points[3].y>1536,'Government arrives in the southeast');
  const copy=rules.destination('good-valley','marine');copy.spawn.x=0;
  assert(rules.destination('good-valley','marine').spawn.x>1920,'a client destination cannot mutate the shared spawn');
});

test('adding the battlefield preserves ordinary island travel gates and original arrivals',()=>{
  const rules=catalog.load();
  assert.equal(typeof rules.destination,'function','server travel destination resolver must exist');
  const dawn=rules.destination('dawn','government'),conchas=rules.destination('conchas','pirate');
  assert.equal(dawn.area,'beach');assert.equal(dawn.minLevel,1);
  assert.deepEqual(dawn.spawn,{x:1536,y:1808});
  assert.equal(conchas.area,'swamp');assert.equal(conchas.minLevel,5);
  assert.deepEqual(conchas.spawn,{x:1536,y:1968});
  assert.equal(rules.destination('quest-dungeons','pirate'),null,'dungeons retain their separate entry contract');
});
