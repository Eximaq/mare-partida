'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
test('the original Impel Down map has solid cells and a traversable left-to-right duel lane',()=>{
 const file=path.join(__dirname,'../impel-down-world.js');assert.ok(fs.existsSync(file),'Impel Down world has not been integrated');
 const I=require(file);require('../world-system.js');const nav=new MareWorld.Navigation(I.map,32);
 assert.equal(I.map.width,2176);assert.equal(I.map.height,1344);assert.equal(I.map.spawn.y,I.enemySpawn.y);assert.ok(I.map.spawn.x<I.enemySpawn.x);
 assert.equal(nav.walkable(I.map.spawn.x,I.map.spawn.y),true);assert.equal(nav.walkable(I.enemySpawn.x,I.enemySpawn.y),true);assert.ok(nav.path(I.map.spawn,I.enemySpawn).length>0);
 for(let x=460;x<1780;x+=8)assert.equal(nav.walkable(x,420),false,'every top cell and bar must be solid');
 for(const start of [{x:1000,y:540},{x:1500,y:540}]){const hero={...start},enemy={...start};nav.move(hero,0,-400);nav.move(enemy,0,-400);assert.ok(hero.y>=470&&enemy.y>=470,'both actor types stop below the cell wall');}
 assert.ok(I.map.colliders.every(c=>c.isSolid===true&&c.blocksProjectiles===true));
 assert.equal(nav.walkable(100,600),false);assert.equal(nav.walkable(2000,700),false);
 assert.equal(nav.projectileClear({x:500,y:600},{x:1700,y:600}),true,'floor and low decorations never block attacks');
});
test('imported terrain contains no ghost cells and preserves the native map pixels',()=>{
 const I=require('../impel-down-world.js'),meta=require('../assets/impel-down/provenance.json');
 assert.equal(I.rows.length,21);assert(I.rows.every(r=>r.length===34&&/^[abcl.]+$/.test(r)));
 assert.equal(I.rows.join('').split('.').length-1,15);assert.equal(meta.placedObjects,45);
 const png=fs.readFileSync(path.join(__dirname,'../assets/impel-down/map.png'));
 assert.equal(png.readUInt32BE(16),2176);assert.equal(png.readUInt32BE(20),1344);
 assert.equal(require('node:crypto').createHash('sha256').update(png).digest('hex'),meta.sha256);
});

test('a port visit fetches no prison image and repeated prison entry reuses it',()=>{
 const urls=[],sandbox={Image:class {set src(url){urls.push(url);}}};
 require('node:vm').runInNewContext(fs.readFileSync(path.join(__dirname,'../impel-down-world.js'),'utf8'),sandbox);
 assert.deepEqual(urls,[]);
 sandbox.MareImpel.prepare();sandbox.MareImpel.prepare();
 assert.deepEqual(urls,['assets/impel-down/infinite-prison/scene-hd.png']);
});
test('the painted chamber has no invisible lava obstacles and keeps previous save positions usable',()=>{
 const I=require('../impel-down-world.js');require('../world-system.js');
 const nav=new MareWorld.Navigation(I.map,32);
 // Hand-checked old lava cells: the new painting shows continuous stone here.
 for(const [x,y]of [[800,544],[864,544],[1120,736],[1184,800],[1376,800],[1440,800],[1632,800],[608,864],[864,864],[928,864],[1376,864],[1632,864],[544,928],[608,928]]){
  assert.equal(nav.walkable(x,y),true,`open painted floor at ${x},${y}`);
  assert.ok(nav.path(I.map.spawn,{x,y}).length,`reachable floor at ${x},${y}`);
 }
 // Every old traversable point is inside this rectangle; these samples also
 // include the removed lava, so the new scene cannot strand old saves/paths.
 for(let y=480;y<=1008;y+=8)for(let x=480;x<=1760;x+=8){
  assert.equal(nav.walkable(x,y),true,`previous room position ${x},${y}`);
 }
 for(const point of [{x:304,y:736},{x:1872,y:736},{x:1088,y:1088}]){
  assert.equal(nav.walkable(point.x,point.y),true,'painted edge floor is usable');
  assert.ok(nav.path(I.map.spawn,point).length,'painted edge is connected');
 }
 assert.equal(nav.walkable(220,736),false,'west masonry is solid');
 assert.equal(nav.walkable(1952,736),false,'east masonry is solid');
 assert.equal(nav.walkable(1088,1180),false,'front parapet is solid');
 assert.equal(nav.projectileClear({x:1088,y:700},{x:1088,y:300}),false,'cell wall stops shots');
});
