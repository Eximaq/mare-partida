'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
require('../new-islands-data.js');
const islands=require('../new-islands.js'),H=require('../hunt-system.js'),catalog=require('../monster-catalog.js');
require('../new-islands-art.js');require('../sprite-combat-v2-data.js');require('../sprite-combat-v2.js');
require('../world-system.js');
const root=path.join(__dirname,'..');
for(const [id,allowed,min] of [['rare','ei',16],['syrup','u',21],['baratie','c',26],['arlong','c',31]]){
  const island=islands[id],nav=new MareWorld.Navigation(island.map,island.map.navigationCell||32);
  assert.equal(MareWorld.maps[id],island.map);
  const exported=MareMapExports.get(id),spawn=island.map.spawn;
  assert.equal(island.map.width,exported?.width??island.data.width*64);
  assert.equal(island.map.height,exported?.height??island.data.height*64);
  if(exported)assert.deepEqual(spawn,exported.spawn);
  else assert(allowed.includes(island.at(Math.floor(spawn.x/64),Math.floor(spawn.y/64))));
  assert(nav.walkable(spawn.x,spawn.y));
  if(exported?.spriteMode==='painted'){
    // Painted maps author their own footprints and bake those feet into the
    // navigation mask. The old sprite-count threshold is not their contract.
    const landmarks={
      rare:['treasure-rock','ancient-tree','south-palm'],
      syrup:['kaya-mansion','village-tavern','village-well'],
      arlong:['shark-palace','south-gate-west','south-gate-east'],
      baratie:['restaurant-house','west-mooring-post','east-mooring-post']
    };
    assert(landmarks[id],`${id}: painted map has independently selected solid landmarks`);
    for(const name of landmarks[id]){
      const foot=island.map.colliders.find(o=>o.id===id+'-'+name);
      assert(foot,`${id}/${name}: the visible structure retains a solid base`);
      assert(!nav.walkable(foot.x+foot.w/2,foot.y+foot.h/2),`${id}/${name}: actors cannot stand inside the structure`);
    }
    assert(island.map.colliders.every(o=>!nav.walkable(o.x+o.w/2,o.y+o.h/2)),`${id}: every authored footprint stops movement`);
  }else{
    assert(island.map.colliders.length>=(id==='arlong'?25:30),`${id}: visible object footprints are solid`);
    assert(island.map.colliders.some(o=>{
      const x=o.x+o.w/2,y=o.y+o.h/2;
      return island.map.terrainWalkable(x,y)&&!nav.walkable(x,y);
    }),`${id}: objects stop movement on otherwise walkable terrain`);
  }
  for(const sector of island.districts){assert(nav.walkable(sector.x,sector.y));assert(nav.path(spawn,sector).length,`${id}/${sector.id}`);}
  assert.equal(H.get(id).min,min);
  const art=exported?.groundUrl||(exported?`assets/exported-maps/${id}/map.png`:`assets/new-islands/${id}-map.png`);
  const png=fs.readFileSync(path.join(root,art));
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[exported?.imageWidth??island.map.width,exported?.imageHeight??island.map.height]);
}
assert(islands.syrup.map.spawn.y>islands.syrup.districts[0].y);
assert(islands.baratie.map.spawn.y>islands.baratie.districts.at(-1).y);
const python=cp.execFileSync('python',['-X','utf8','-c','import json; from server.monsters import CATALOG; print(json.dumps(CATALOG))'],{cwd:root,encoding:'utf8'});
for(const [id,area,level] of [['cocox','rare',18],['sham','syrup',23],['buchi','syrup',23],['pearl','baratie',28],['gin','baratie',28],['kuroobi','arlong',33],['chew','arlong',33],['mr3','orange',13],['cabaji','orange',13],['marinheiro','loguetown',40]]){
  const m=catalog[id],sector=H.get(area).sectors[0],p=H.profile(area,sector.id,id);
  assert.equal(p.level,level);assert(p.maxHP>m.max_hp);assert(p.attack>m.physical_attack);
  for(const action of ['idle','walk','attack'])for(const direction of ['south','north','west','east']){
    const {clip}=MareSpriteCombatV2.resolve(id,action,direction);
    assert(clip, id+'/'+action+'/'+direction);
    const bytes=fs.readFileSync(path.join(root,clip.image));
    assert.equal(bytes.readUInt32BE(16),clip.size*clip.frames);
    assert.equal(bytes.readUInt32BE(20),clip.size);
  }
}

assert(catalog.sham.max_hp>catalog.cocox.max_hp);
assert(catalog.pearl.max_hp>catalog.buchi.max_hp);
assert(catalog.gin.physical_attack>catalog.sham.physical_attack);
for(const id of ['kuroobi','chew']){
  assert.equal(catalog[id].boss,false);
  assert(H.rewards('arlong',{type:id,district:H.get('arlong').sectors[0].id},33).gearChance<1);
}
assert.deepEqual(catalog,JSON.parse(python));
console.log('Three maps: native exports, inferred spawns, reachable sectors, original animations and Python/JS balance passed.');
