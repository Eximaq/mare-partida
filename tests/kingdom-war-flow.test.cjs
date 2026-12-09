'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const W=require('../kingdom-war.js');

const times=W.calendar(Date.parse('2026-12-05T16:50:00Z'));
function fixture(){
  const people=Object.fromEntries([
    ['a','a','Capitã Aurora'],['p','a','Pedro'],['b','b','Bruno'],
  ].map(([id,crew,name])=>[id,{id,crew,name,leader:crew,crewName:crew,tag:crew,faction:'pirate',classId:'sword',level:30,
    online:true,available:true,joined:'before'}]));
  const war=W.create(times);
  const combat={checkArena(){},create(a,d){return Object.fromEntries([...a,...d].map(id=>[id,{hp:1}]));},step(){}};
  const run=(id,op,payload={},now=times.start)=>W.execute(war,now,people[id],{op,...payload});
  const tick=now=>W.advance(war,now,people,combat);
  for(const p of Object.values(people)){
    if(p.id===p.leader)run(p.id,'register',{},times.prepare);
    run(p.id,'presence',{},times.prepare);
  }
  tick(times.start);
  const view=(id,now)=>W.project(war,now,people[id],people,{view:b=>({id:b.id})});
  const occupied=()=>{
    Object.assign(war.islands.dawn,{owner:'a',confirmed:'a',controlSince:times.start});
    Object.assign(war.players.a,{state:'garrison',at:'dawn'});
    run('b','attack',{territory:'dawn',members:['b']},times.start+6000);tick(times.start+6000);
    return war.islands.dawn.battle;
  };
  return {war,people,combat,run,tick,view,occupied};
}

test('occupying a free island installs its selected defenders on arrival without a return or another order',()=>{
  const f=fixture(),now=times.start;
  f.run('a','attack',{territory:'dawn',members:['a']});f.tick(now);
  assert.equal(f.war.players.a.state,'travel');
  assert.equal(f.war.players.a.at,'dawn');
  assert.equal(f.war.islands.dawn.confirmed,null);
  f.run('a','garrison',{territory:'dawn',members:['p']},now);
  f.tick(now+4999);
  assert.equal(f.war.islands.dawn.confirmed,null);
  f.tick(now+5000);
  assert.deepEqual(f.view('a',now+5000).islands.find(i=>i.id==='dawn').garrison.map(p=>p.id),['a','p']);
  assert.equal(f.war.islands.dawn.confirmed,'a');
  assert.equal(f.war.islands.dawn.window,null);
  assert.equal(f.war.players.a.state,'garrison');
  assert.ok(f.war.players.a.participation.includes('defense'));
  assert.throws(()=>f.run('a','attack',{territory:'orange',members:['a']},now+5000),{code:'war_member_unavailable'});
});

test('an occupied island starts combat five seconds after sending when both sides are ready',()=>{
  const f=fixture(),b=f.occupied(),sent=times.start+6000;
  assert.ok(b,'the occupied island must receive the attack');
  f.run('a','ready',{target:b.id},sent+100);
  f.run('b','ready',{target:b.id},sent+200);
  f.tick(sent+4999);assert.equal(b.phase,'loading');
  f.tick(sent+5000);
  assert.equal(b.phase,'fighting');
  assert.equal(b.tick,sent+5000);
  assert.equal(b.until,sent+125000);
});

test('a slow participant keeps the safe loading window but the last ready starts combat immediately',()=>{
  const f=fixture(),b=f.occupied(),sent=times.start+6000;
  assert.ok(b);
  f.run('b','ready',{target:b.id},sent+100);
  f.tick(sent+5000);
  assert.equal(b.phase,'loading');
  assert.equal(f.war.islands.dawn.owner,'a','a slow defender must not lose the island after five seconds');
  f.run('a','ready',{target:b.id},sent+9000);
  f.tick(sent+9000);
  assert.equal(b.phase,'fighting');
  assert.equal(b.tick,sent+9000,'combat must not simulate time before the last participant loaded');
});

test('missing participants still resolve at the established loading timeout',()=>{
  const f=fixture(),b=f.occupied(),sent=times.start+6000;
  assert.ok(b);
  f.run('b','ready',{target:b.id},sent+100);
  f.tick(sent+19999);assert.equal(f.war.islands.dawn.owner,'a');
  f.tick(sent+20000);assert.equal(f.war.islands.dawn.owner,'b');
  assert.equal(f.war.players.b.state,'returning');
});

test('public voyages retain names and return origins across serialization without exposing private player fields',()=>{
  const f=fixture(),now=times.start;
  f.people.a.privateInventory={secret:true};
  f.run('a','attack',{territory:'dawn',members:['a']});f.tick(now);
  const outbound=f.view('b',now+1000).voyages;
  assert.ok(Array.isArray(outbound),'the public projection must include observed voyages');
  let voyage=outbound.find(v=>v.id==='a');
  assert.deepEqual(voyage,{id:'a',name:'Capitã Aurora',crew:'a',journey:{from:'port',to:'dawn',startedAt:now,arrivesAt:now+5000,kind:'occupy'}});
  f.tick(now+5000);
  const guard=f.view('b',now+5000).islands.find(i=>i.id==='dawn').garrison[0];
  assert.equal(guard.name,'Capitã Aurora');assert.equal(guard.classId,'sword');assert.equal(guard.level,30);
  assert.equal(guard.privateInventory,undefined);
  f.run('a','withdraw',{territory:'dawn',members:['a']},now+6000);
  const restored=JSON.parse(JSON.stringify(f.war));
  W.advance(restored,now+11000,f.people,f.combat);
  const projected=W.project(restored,now+11000,f.people.b,f.people,{});
  voyage=projected.voyages.find(v=>v.id==='a');
  assert.equal(restored.players.a.state,'available');
  assert.deepEqual(voyage.journey,{from:'dawn',to:'port',startedAt:now+6000,arrivesAt:now+11000,kind:'return'});
  assert.equal(voyage.privateInventory,undefined);
  assert.equal(W.project(restored,now+16001,f.people.b,f.people,{}).voyages.length,0);
});

test('cancelling a queued attack releases people at port without fabricating an island return',()=>{
  const f=fixture(),now=times.start;
  f.run('a','attack',{territory:'dawn',members:['a']});
  f.run('a','cancel',{territory:'dawn'},now);
  assert.equal(f.war.players.a.state,'available');
  assert.deepEqual(f.view('a',now).voyages,[]);
});

test('an older client may confirm already established defense without repeating conquest credit',()=>{
  const f=fixture(),now=times.start;
  f.run('a','attack',{territory:'dawn',members:['a']});f.tick(now);f.tick(now+5000);
  const before=JSON.stringify(f.war.elo);
  assert.doesNotThrow(()=>f.run('a','confirm',{territory:'dawn'},now+5100));
  assert.equal(JSON.stringify(f.war.elo),before);
});
