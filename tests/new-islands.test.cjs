'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
require('../new-islands-data.js');
const islands=require('../new-islands.js'),H=require('../hunt-system.js'),catalog=require('../monster-catalog.js');
require('../new-islands-art.js');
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
const shared=Object.fromEntries(Object.entries(catalog).filter(([,monster])=>!monster.worldOnly));
assert.deepEqual(shared,JSON.parse(python));
// Late regions are added by the online world catalog and have no local Python encounter.
const worldOnly=Object.values(catalog).filter(monster=>monster.worldOnly);
assert.equal(worldOnly.length,14);
for(const monster of worldOnly)assert.match(monster.area,/^(thriller-bark|sabaody|marineford)-0[1-6]$/);
for(const [id,area,level] of [['cocox','rare',18],['sham','syrup',23],['buchi','syrup',23],['pearl','baratie',28],['gin','baratie',28],['kuroobi','arlong',33],['chew','arlong',33],['mr3','orange',13],['cabaji','orange',13],['marinheiro','loguetown',40]]){
  const m=catalog[id],sector=H.get(area).sectors[0],p=H.profile(area,sector.id,id);
  assert.equal(p.level,level);assert(p.maxHP>m.max_hp);assert(p.attack>m.physical_attack);
  if(id!=='cocox')for(const action of ['idle','walk','attack']){
    const img=path.join(root,`assets/new-islands/${id}/${action}.png`);assert(fs.existsSync(img));
    const bytes=fs.readFileSync(img);assert(bytes.readUInt32BE(16)>=48);assert(bytes.readUInt32BE(20)>=192);
    const art=MareNewIslandArt.layout({type:id,y:500,emberFacing:'south',attackAnim:action==='attack'?.3:0,moving:action==='walk'?1:0});
    const normalized=['mr3','cabaji','marinheiro'].includes(id);
    assert.equal(art.width,normalized?80:Math.round(art.a.size*2.25));
    assert.equal(art.scale,normalized?80/art.a.size:2.25);
    assert(Math.abs(art.top+Math.round(art.a.feet[art.row]*art.scale)-503)<=1);
  }
}

assert.equal(MareNewIslandArt.DEFAULT_MONSTER_RENDER_SIZE,80);
MareNewIslandArt.meta.futureProbe={idle:{size:48,frames:1,feet:[48,48,48,48],fps:7}};
assert.equal(MareNewIslandArt.layout({type:'futureProbe',y:500}).width,80);
delete MareNewIslandArt.meta.futureProbe;
assert(catalog.sham.max_hp>catalog.cocox.max_hp);
assert(catalog.pearl.max_hp>catalog.buchi.max_hp);
assert(catalog.gin.physical_attack>catalog.sham.physical_attack);
for(const id of ['kuroobi','chew']){
  assert.equal(catalog[id].boss,false);
  assert(H.rewards('arlong',{type:id,district:H.get('arlong').sectors[0].id},33).gearChance<1);
}
console.log('Three maps: native exports, inferred spawns, reachable sectors, original animations and Python/JS balance passed.');
