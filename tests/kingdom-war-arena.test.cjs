'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const W=require('../kingdom-war.js'),Arena=require('../kingdom-war-combat.cjs');
const E=require('../world-battle.cjs'),characters=require('../character-system.js'),forge=require('../forge-system.js');
const catalog=require('../world-catalog.cjs');
const id='kingdom-war-bastion';
function feature(file){
  const filename=path.join(root,file);
  assert.ok(fs.existsSync(filename),'The isolated kingdom-war arena must be available: '+file);
  return require(filename);
}
function inputs(ids){
  const classes=['sword','brawler','gunner','rogue','cyborg','strategist','healer'];
  return Object.fromEntries(ids.map((id,index)=>{
    const classId=classes[index%classes.length],level=60,factionId='pirate';
    const stats=characters.derive({classId,level},E.catalog.classes[classId],E.catalog.factions[factionId],forge.aggregate({},[]));
    return [id,{id,classId,level,factionId,stats,haki:{unlocked:false}}];
  }));
}
function seeded(){let seed=104729;return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/0x100000000);}
function calledBattle(){
  const times=W.calendar(Date.parse('2026-12-05T16:50:00Z')),war=W.create(times);
  const person=id=>({id,crew:id,leader:id,crewName:id,tag:id,faction:'pirate',level:60,online:true,available:true,joined:'2026-12-01'});
  const people={attack:person('attack'),defend:person('defend')},allInputs=inputs(Object.keys(people));
  const combat={...Arena,create:(a,d,n,map)=>Arena.create(a,d,n,map,allInputs)};
  const run=(who,op,p={},at=times.start)=>W.execute(war,at,people[who],{op,...p});
  for(const who of Object.keys(people)){run(who,'register',{},times.prepare);run(who,'presence',{},times.prepare);}
  W.advance(war,times.start,people,combat);
  run('defend','attack',{territory:'dawn',members:['defend']});
  W.advance(war,times.start,people,combat);
  let now=times.start+15000;W.advance(war,now,people,combat);
  run('defend','garrison',{territory:'dawn',members:['defend']},now);
  now+=15000;W.advance(war,now,people,combat);
  run('defend','confirm',{territory:'dawn'},now);
  run('attack','attack',{territory:'dawn',members:['attack']},now);
  W.advance(war,now,people,combat);
  return {war,people,combat,run,now,battle:war.islands.dawn.battle};
}

test('new territorial confrontations use the dedicated arena without creating a normal travel destination',()=>{
  const f=calledBattle();
  assert.equal(f.battle.arena,id);
  assert.equal(f.battle.phase,'loading');
  assert.equal(catalog.load().destination(id),null);
  assert.equal(catalog.load().maps[id],undefined);
});

test('twenty-four entry slots fit the floor and provide mirrored approaches without overlapping teammates',()=>{
  const data=feature('kingdom-war-map-data.js'),nav=feature('kingdom-war-navigation.cjs').navigation();
  const slots=[];
  for(let index=0;index<12;index++){
    const attack=data.spawnFor('attack',index),defend=data.spawnFor('defend',index);
    assert.equal(attack.x+defend.x,2304);assert.equal(attack.y,defend.y);
    assert.equal(attack.direction,'right');assert.equal(defend.direction,'left');
    for(const p of [attack,defend]){assert.ok(nav.walkable(p.x,p.y));assert.ok(nav.path(p,{x:1152,y:896}).length);slots.push(p);}
  }
  assert.equal(new Set(slots.map(p=>p.x+':'+p.y)).size,24);
  for(let i=0;i<slots.length;i++)for(let j=i+1;j<slots.length;j++)assert.ok(Math.hypot(slots[i].x-slots[j].x,slots[i].y-slots[j].y)>=64);
  assert.deepEqual(data.spawnFor('attack',0),{x:448,y:800,direction:'right',moving:0});
  assert.deepEqual(data.spawnFor('defend',11),{x:1728,y:992,direction:'left',moving:0});
  assert.throws(()=>data.spawnFor('attack',12),RangeError);
  assert.throws(()=>data.spawnFor('attack',-1),RangeError);
  assert.throws(()=>data.spawnFor('attack',.5),RangeError);
  assert.throws(()=>data.spawnFor('spectator',0),TypeError);
});

test('the full player footprint stays on dry stone while the arena centre remains unobstructed',()=>{
  const nav=feature('kingdom-war-navigation.cjs').navigation();
  for(const [x,y,want] of [[272,500,true],[271,500,false],[2032,500,true],[2033,500,false],[1152,499,false],[1152,500,true],[1152,1238,true],[1152,1239,false],[1152,896,true],[256,896,false],[2048,896,false],[1152,480,false],[1152,1248,false],[NaN,896,false],[1152,Infinity,false]])assert.equal(nav.walkable(x,y),want,`walkability ${x},${y}`);
  const a={x:448,y:800},b={x:1856,y:992};
  assert.ok(nav.clear(a,b));assert.ok(nav.projectileClear(a,b));
  for(const p of [{x:100,y:896},{x:2200,y:896},{x:1152,y:200},{x:1152,y:1400}])assert.equal(nav.projectileClear({x:1152,y:896},p),false);
  const hero={x:272,y:500};nav.move(hero,-200,-200);assert.ok(nav.walkable(hero.x,hero.y));
});

test('browser and server navigation agree on every cell and both use the same isolated map',()=>{
  const data=feature('kingdom-war-map-data.js'),server=feature('kingdom-war-navigation.cjs').navigation();
  const c=vm.createContext({Math});
  vm.runInContext(fs.readFileSync(path.join(root,'kingdom-war-map-data.js'),'utf8'),c);
  vm.runInContext(fs.readFileSync(path.join(root,'world-system.js'),'utf8'),c);
  const client=new c.MareWorld.Navigation({...c.MareKingdomWarMapData.map},32,10);
  assert.equal(client.map.id,id);assert.equal(server.map.id,id);assert.equal(data.name,'Bastião dos Reinos');
  let open=0;
  for(let y=16;y<1536;y+=32)for(let x=16;x<2304;x+=32){
    const expected=client.walkable(x,y);assert.equal(server.walkable(x,y),expected,`${x},${y}`);
    assert.equal(server.walkable(2304-x,y),expected,`horizontal fairness ${x},${y}`);if(expected)open++;
  }
  assert.equal(open,1288);
  assert.equal(c.MareWorld.maps[id],undefined);
});

test('both full teams engage through the real combat engine without affecting a concurrent legacy battle',()=>{
  const attackers=Array.from({length:12},(_,i)=>'a'+i),defenders=Array.from({length:12},(_,i)=>'d'+i),now=1000;
  const all=inputs([...attackers,...defenders,'legacy-a','legacy-d']);
  Arena.checkArena(id);
  const match={arena:id,tick:now,actors:Arena.create(attackers,defenders,now,id,all)};
  const legacy={arena:'impel-down',tick:now,actors:Arena.create(['legacy-a'],['legacy-d'],now,'impel-down',all)},before=JSON.stringify(legacy),roll=seeded();
  let ticks=0;
  for(let i=1;i<=160;i++){
    if(!attackers.some(id=>match.actors[id].hp>0)||!defenders.some(id=>match.actors[id].hp>0))break;
    Arena.step(match,now+i*250,()=>Infinity,roll);ticks++;
  }
  assert.ok(ticks>0);assert.equal(Object.keys(match.actors).length,24);
  for(const team of [attackers,defenders]){
    assert.ok(team.filter(id=>match.actors[id].battle.events.some(e=>e.type==='attack'||e.type==='skill')).length>=8);
    assert.ok(team.some(id=>match.actors[id].hp<all[id].stats.maxHP));
  }
  assert.ok(Object.values(match.participation??{}).some(actions=>actions.includes('damage')));
  assert.equal(JSON.stringify(legacy),before);
});

test('the new arena also resolves asymmetric twelve-versus-one combat with the original disconnect rule',()=>{
  const attackers=Array.from({length:12},(_,i)=>'a'+i),now=1000,all=inputs([...attackers,'defend']);
  const match={arena:id,tick:now,actors:Arena.create(attackers,['defend'],now,id,all)},roll=seeded();
  for(let i=1;i<=140&&match.actors.defend.hp>0&&attackers.some(id=>match.actors[id].hp>0);i++)Arena.step(match,now+i*250,()=>Infinity,roll);
  assert.ok(match.actors.defend.hp<all.defend.stats.maxHP);
  const detached={arena:id,tick:now,actors:Arena.create(['a0'],['defend'],now,id,all)};
  Arena.step(detached,now+250,who=>who==='a0'?now+50:Infinity,roll);
  assert.equal(detached.actors.a0.hp,0);assert.equal(detached.actors.defend.hp,all.defend.stats.maxHP);
});

test('an Impel Down loading snapshot keeps its legacy geometry after the default arena changes',()=>{
  const f=calledBattle();f.battle.arena='impel-down';
  for(const who of ['attack','defend'])f.run(who,'ready',{target:f.battle.id},f.now+1);
  const restored=JSON.parse(JSON.stringify(f.war));
  W.advance(restored,f.battle.until,f.people,f.combat);
  const b=restored.islands.dawn.battle;
  assert.equal(b.arena,'impel-down');assert.equal(b.phase,'countdown');
  assert.equal(b.actors.attack.hero.x,442);assert.equal(b.actors.defend.hero.x,1706);
  assert.equal(b.actors.attack.hero.y,679);assert.equal(b.actors.defend.hero.y,679);
  const fightStart=b.until;W.advance(restored,fightStart+250,f.people,f.combat);
  assert.equal(b.phase,'fighting');assert.equal(b.arena,'impel-down');
  assert.ok(b.actors.attack.hero.x>=442);
});

test('unregistered arena IDs cannot run combat or silently select a fallback',()=>{
  assert.throws(()=>Arena.checkArena('good-valley'),/Arena não registrada/);
  assert.throws(()=>Arena.create(['a'],['b'],1000,'unknown',inputs(['a','b'])),/Arena não registrada/);
});

test('persisted PvP actors upgrade the audited live signature without resetting the match',()=>{
 const all=inputs(['attack','defend']),match={arena:id,tick:1000,actors:Arena.create(['attack'],['defend'],1000,id,all)};
 for(const actor of Object.values(match.actors)){
  actor.battle.rulesHash='7c488c5157959ffdfa0aec67e9c3ed8bc8512f947c123b15033fde6f17092d24';
  actor.hp=actor.battle.hp=123;actor.energy=actor.battle.energy=47;actor.battle.cooldowns=[2,4];
 }
 const before=structuredClone(match.actors);
 Arena.step(match,1000,()=>Infinity,seeded());
 for(const [key,actor]of Object.entries(match.actors))assert.deepEqual(actor,{...before[key],battle:{...before[key].battle,rulesHash:E.rulesHash}});
 assert.doesNotThrow(()=>Arena.step(match,1050,()=>Infinity,seeded()),'an in-progress match can continue after deployment');
 const unknown=structuredClone(match);unknown.actors.attack.battle.rulesHash='unknown';
 assert.throws(()=>Arena.step(unknown,1100,()=>Infinity,seeded()),/battle_rules_changed/);
});
