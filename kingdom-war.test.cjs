'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const W=require('./kingdom-war.js'),Arena=require('./kingdom-war-combat.cjs'),E=require('./world-battle.cjs');
const characters=require('./character-system.js'),forge=require('./forge-system.js');

const times=W.calendar(Date.parse('2026-12-05T16:50:00Z'));
const person=(id,crew,leader=id,faction='pirate')=>({id,crew,leader,crewName:crew,tag:crew,faction,level:30,online:true,available:true,joined:'before'});
function fixture(rows){
  const people=Object.fromEntries(rows.map(p=>[p.id,p])),war=W.create(times);
  const combat={checkArena(){},create(a,d){return Object.fromEntries(a.concat(d).map(id=>[id,{hp:1}]));},step(){}};
  const prep=times.start-60000,run=(id,op,p={},at=times.start)=>W.execute(war,at,people[id],{op,...p});
  for(const p of rows){if(p.leader===p.id)run(p.id,'register',{},prep);run(p.id,'presence',{},prep);}
  return {war,people,combat,run,tick:(now)=>W.advance(war,now,people,combat)};
}
function take(f,id,territory,now){
  f.run(id,'attack',{territory,members:[id]},now);f.tick(now);
  f.tick(now+=W.rules.travel);f.run(id,'garrison',{territory,members:[id]},now);
  f.tick(now+=W.rules.travel);f.run(id,'confirm',{territory},now);
  return now;
}
test('Saturday boundaries are evaluated in Brasília and all nine territories open neutral',()=>{
  assert.equal(times.id,'2026-12-05');
  assert.equal(new Date(times.prepare).toISOString(),'2026-12-05T16:45:00.000Z');
  assert.equal(new Date(times.cutoff).toISOString(),'2026-12-05T17:30:00.000Z');
  assert.equal(new Date(times.finish).toISOString(),'2026-12-05T17:34:00.000Z');
  assert.equal(W.calendar(times.prepare-1).id,'2026-11-28');
  assert.deepEqual(Object.values(W.create(times).islands).map(t=>t.owner),Array(9).fill(null));
});
test('freeze limits authority and participation and locks a bilateral pact',()=>{
  const f=fixture([person('a','a'),person('p','a','a','marine'),person('late','a','a'),person('b','b'),person('c','c'),person('m','m','m','marine')]);
  f.people.late.online=false;
  f.run('a','roster',{members:['a','p','late']},times.prepare);
  assert.throws(()=>f.run('p','register',{},times.prepare),{code:'war_leader_required'});
  assert.throws(()=>f.run('a','ally-offer',{target:'m'},times.prepare),{code:'war_ally_forbidden'});
  f.run('a','ally-offer',{target:'b'},times.prepare);f.run('b','ally-accept',{target:'a'},times.prepare);
  assert.throws(()=>f.run('c','ally-offer',{target:'a'},times.prepare),{code:'war_ally_forbidden'});
  f.tick(times.start);
  assert.deepEqual(f.war.crews.a.roster,['a','p']);
  assert.equal(f.war.crews.a.eligible.late,'before');
  assert.equal(f.war.crews.a.ally,'b');
  assert.throws(()=>f.run('a','ally-break'),{code:'war_territory_locked'});
  f.people.late.online=true;f.tick(times.start+1);
  assert.equal(f.war.players.late,undefined);
});
test('a crew cannot use the same actor twice and rival queues survive captures',()=>{
  const f=fixture(['a','b','c','d'].map(id=>person(id,id)));
  f.tick(times.start);let now=take(f,'a','dawn',times.start);
  f.run('b','attack',{territory:'dawn',members:['b']},now);
  assert.throws(()=>f.run('b','attack',{territory:'orange',members:['b']},now),{code:'war_member_unavailable'});
  f.run('c','attack',{territory:'dawn',members:['c']},now);
  f.run('d','attack',{territory:'dawn',members:['d']},now);
  f.tick(now);
  assert.deepEqual(f.war.islands.dawn.queue.map(q=>q.crew),['c','d']);
  const match=f.war.islands.dawn.battle;
  assert.equal(match.defenders[0],'a');
  f.run('b','ready',{target:match.id},now+1);
  f.tick(now=match.until);
  assert.equal(f.war.islands.dawn.owner,'b');
  assert.deepEqual(f.war.islands.dawn.queue.map(q=>q.crew),['c','d']);
  f.tick(now+=15000);f.run('b','garrison',{territory:'dawn',members:['b']},now);
  f.tick(now+=15000);f.run('b','confirm',{territory:'dawn'},now);f.tick(now);
  assert.equal(f.war.islands.dawn.battle.crew,'c');
  assert.deepEqual(f.war.islands.dawn.queue.map(q=>q.crew),['d']);
});
test('neutralization, separate islands and cutoff respect deadlines across serialization',()=>{
  const f=fixture([person('a','a'),person('p','a','a'),person('b','b')]);f.tick(times.start);
  const now=take(f,'a','dawn',times.start);
  f.run('a','attack',{territory:'orange',members:['p']},now);f.tick(now);
  f.people.a.online=false;f.people.a.onlineUntil=now+1;
  f.tick(now+1);
  assert.equal(f.war.islands.dawn.window.until,now+1+W.rules.garrison);
  f.run('b','attack',{territory:'dawn',members:['b']},now+1);
  f.tick(now+1+W.rules.garrison);
  assert.equal(f.war.islands.dawn.owner,'b');
  assert.equal(f.war.islands.dawn.confirmed,null);
  const restarted=JSON.parse(JSON.stringify(f.war));
  W.advance(restarted,times.cutoff,f.people,f.combat);
  assert.ok(Object.values(restarted.islands).every(t=>t.queue.length===0));
  W.advance(restarted,times.finish,f.people,f.combat);
  assert.deepEqual(restarted.ranking.map(r=>[r.id,r.rank,r.islands.length]),[['a',1,0],['b',2,0]]);
});
test('allied reservations enter a single queue only after both leaders accept',()=>{
  const f=fixture(['a','b','c'].map(id=>person(id,id)));
  f.run('a','ally-offer',{target:'b'},times.prepare);f.run('b','ally-accept',{target:'a'},times.prepare);f.tick(times.start);
  const now=take(f,'c','dawn',times.start);
  f.run('a','attack',{territory:'dawn',members:['a'],support:true},now);
  const reservation=Object.values(f.war.support)[0];
  assert.equal(f.war.islands.dawn.queue.length,0);
  assert.throws(()=>f.run('c','support-accept',{target:reservation.id,members:['c']},now),{code:'war_support_forbidden'});
  f.run('b','support-accept',{target:reservation.id,members:['b']},now+1);
  f.tick(now+1);
  assert.deepEqual(f.war.islands.dawn.battle.attackers,['a','b']);
});
test('real Impel Down navigation and combat support concurrent 12 vs 1 without affecting another arena',()=>{
  const arena='impel-down',now=times.start+1000;
  Arena.checkArena(arena);
  const names=Array.from({length:12},(_,i)=>'a'+(i+1)),classes=['sword','brawler','gunner','rogue','cyborg','strategist','healer'];
  const inputs=Object.fromEntries([...names,'b','c','d'].map((id,i)=>{
    const classId=classes[i%classes.length],level=id==='b'?185:30,factionId='pirate';
    const stats=characters.derive({classId,level},E.catalog.classes[classId],E.catalog.factions[factionId],forge.aggregate({},[]));
    return [id,{id,classId,level,factionId,stats,haki:{unlocked:false}}];
  }));
  const match={arena,tick:now,actors:Arena.create(names,['b'],now,arena,inputs)};
  const other={arena,tick:now,actors:Arena.create(['c'],['d'],now,arena,inputs)};
  const before=JSON.stringify(other);
  let seed=104729;
  const roll=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/0x100000000);
  for(let i=1;i<=140&&match.actors.b.hp>0&&names.some(id=>match.actors[id].hp>0);i++)Arena.step(match,now+i*250,()=>Infinity,roll);
  assert.equal(Object.keys(match.actors).length,13);
  assert.ok(names.filter(id=>match.actors[id].battle.events.some(e=>e.type==='attack'||e.type==='skill')).length>=8);
  assert.ok(match.actors.b.hp<inputs.b.stats.maxHP);
  assert.ok(names.some(id=>match.participation[id]?.includes('damage')));
  assert.equal(JSON.stringify(other),before);
  Arena.step(other,now+250,id=>id==='c'?now+50:Infinity);
  assert.equal(other.actors.c.hp,0);
  assert.equal(other.actors.d.hp,inputs.d.stats.maxHP);
});

test('a crew may hold three islands including provisional occupations',()=>{
  const f=fixture([person('a','a'),...['p1','p2','p3','p4'].map(id=>person(id,'a','a'))]);
  const now=times.start;f.tick(now);
  for(const [i,territory] of ['dawn','shells','orange','syrup'].entries())f.run('a','attack',{territory,members:['p'+(i+1)]},now);
  f.tick(now);
  assert.deepEqual(Object.values(f.war.islands).filter(t=>t.owner==='a').map(t=>t.id),['dawn','shells','orange']);
  assert.equal(f.war.islands.syrup.owner,null);
  assert.equal(f.war.players.p4.state,'returning');
  assert.equal(f.war.notes.at(-1).reason,'island-limit');
  assert.throws(()=>f.run('a','attack',{territory:'loguetown',members:['a']},now),{code:'war_island_limit'});
});
test('parallel attacks make a single reservation when two islands are already held',()=>{
  const f=fixture([person('a','a'),...['p1','p2','p3','p4'].map(id=>person(id,'a','a')),person('b','b'),person('c','c')]);
  const start=times.start;f.tick(start);
  for(const [pid,territory] of [['p1','dawn'],['p2','shells']])f.run('a','attack',{territory,members:[pid]},start);
  f.tick(start);
  f.tick(start+15000);
  for(const [pid,territory] of [['p1','dawn'],['p2','shells']])f.run('a','garrison',{territory,members:[pid]},start+15000);
  f.tick(start+30000);
  f.run('a','confirm',{territory:'dawn'},start+30000);
  f.run('a','confirm',{territory:'shells'},start+30000);
  let now=take(f,'b','syrup',start+30000);now=take(f,'c','rare-animals',now);
  f.run('a','attack',{territory:'syrup',members:['p3']},now);
  f.run('a','attack',{territory:'rare-animals',members:['p4']},now);
  f.tick(now);
  const called=f.war.islands.syrup.battle;
  assert.equal(called.crew,'a');
  assert.equal(f.war.islands['rare-animals'].queue[0].crew,'a');
  assert.equal(f.war.islands['rare-animals'].battle,null);
  const failed=structuredClone(f.war);
  W.advance(failed,called.until,f.people,f.combat);
  assert.equal(failed.islands['rare-animals'].battle.crew,'a','failure frees the reserved territory slot');
  f.run('p3','ready',{target:called.id},now+1);
  f.tick(called.until);
  assert.equal(f.war.islands.syrup.owner,'a');
  assert.equal(f.war.islands['rare-animals'].battle,null);
  assert.equal(f.war.islands['rare-animals'].queue.length,0);
  assert.equal(Object.values(f.war.islands).filter(t=>t.owner==='a').length,3);
});

test('só atos válidos dão direito à moeda e permanecem após a retirada',()=>{
  const w=W.create(W.calendar(Date.parse('2026-12-05T17:00:00Z')));
  w.players.active={id:'active'};w.players.waiting={id:'waiting'};w.players.support={id:'support'};
  W.participate(w,'active','damage');W.participate(w,'active','damage');
  W.participate(w,'support','support');W.participate(w,'waiting','presence');
  w.players.active.withdrawn=true;
  assert.deepEqual(W.rewardRecipients(w).sort(),['active','support']);
});
