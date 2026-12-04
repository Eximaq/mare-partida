'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const W=require('./kingdom-war.js');

const times=W.calendar(Date.parse('2026-12-05T16:50:00Z'));
const person=(id,crew=id,leader=crew)=>({id,crew,leader,crewName:crew,tag:crew,faction:'pirate',level:30,
  online:true,available:true,joined:'before'});
function fixture(rows){
  const people=Object.fromEntries(rows.map(p=>[p.id,p])),war=W.create(times);
  const combat={outcome:'survive',checkArena(){},
    create(a,d){return Object.fromEntries(a.concat(d).map(id=>[id,{hp:1}]));},
    step(b){
      if(this.outcome==='technical')throw Error('unavailable arena');
      if(this.outcome==='attack'||this.outcome==='wipe')for(const id of b.defenders)b.actors[id].hp=0;
      if(this.outcome==='defend'||this.outcome==='wipe')for(const id of b.attackers)b.actors[id].hp=0;
    }};
  const run=(id,op,p={},at=times.start)=>W.execute(war,at,people[id],{op,...p});
  for(const p of rows){if(p.leader===p.id)run(p.id,'register',{},times.prepare);run(p.id,'presence',{},times.prepare);}
  return {war,people,combat,run,tick:now=>W.advance(war,now,people,combat)};
}
function take(f,leader,territory,at,defender=leader){
  f.run(leader,'attack',{territory,members:[defender]},at);f.tick(at);
  f.tick(at+=W.rules.travel);f.run(leader,'garrison',{territory,members:[defender]},at);
  f.tick(at+=W.rules.travel);f.run(leader,'confirm',{territory},at);f.tick(at);
  return at;
}
function readyFight(f,territory,now,ready){
  f.tick(now);
  const b=f.war.islands[territory].battle;
  for(const id of ready)f.run(id,'ready',{target:b.id},now+1);
  f.tick(b.until);f.tick(b.until);
  return b;
}
const events=(f,kind)=>(f.war.elo?.events??[]).filter(e=>e.kind===kind);

test('conquest points require a confirmed garrison and are emitted once after recapture',()=>{
  const f=fixture([person('a')]);f.tick(times.start);
  f.run('a','attack',{territory:'dawn',members:['a']});f.tick(times.start);
  assert.equal(events(f,'conquest').length,0);
  let now=times.start+15000;f.tick(now);f.run('a','garrison',{territory:'dawn',members:['a']},now);
  f.tick(now+=15000);assert.equal(events(f,'conquest').length,0);
  f.run('a','confirm',{territory:'dawn'},now);
  assert.deepEqual(events(f,'conquest').map(e=>[e.crewId,e.sourceId,e.editionId]),[['a','dawn','2026-12-05']]);
  f.run('a','withdraw',{territory:'dawn',members:['a']},now);f.tick(now);
  f.tick(now+=W.rules.garrison);assert.equal(f.war.islands.dawn.owner,null);
  take(f,'a','dawn',now);
  assert.equal(events(f,'conquest').length,1);
});

test('all twelve simultaneous attackers participate but victory belongs only to the principal crew',()=>{
  const attackers=Array.from({length:12},(_,i)=>i===0?'b':'b'+i);
  const f=fixture([person('a'),...attackers.map(id=>person(id,'b'))]);f.tick(times.start);
  const now=take(f,'a','dawn',times.start);f.combat.outcome='attack';
  f.run('b','attack',{territory:'dawn',members:attackers},now);
  const b=readyFight(f,'dawn',now,attackers.concat('a'));
  assert.equal(Object.keys(b.actors).length,13);
  assert.deepEqual(events(f,'participation').map(e=>e.crewId).sort(),['a','b']);
  assert.deepEqual(events(f,'victory').map(e=>[e.crewId,e.opponentId,e.sourceId]),[['b','a',b.id]]);
  assert.equal(events(f,'conquest').filter(e=>e.crewId==='b').length,0,'winner still needs a garrison');
});

test('allied combat support earns its own participation without duplicating victory or conquest',()=>{
  const f=fixture(['a','b','c'].map(id=>person(id)));
  f.run('a','ally-offer',{target:'b'},times.prepare);f.run('b','ally-accept',{target:'a'},times.prepare);
  f.tick(times.start);const now=take(f,'c','dawn',times.start);f.combat.outcome='attack';
  f.run('a','attack',{territory:'dawn',members:['a'],support:true},now);
  const request=Object.values(f.war.support)[0];f.run('b','support-accept',{target:request.id,members:['b']},now);
  readyFight(f,'dawn',now,['a','b','c']);
  assert.deepEqual(events(f,'participation').map(e=>e.crewId).sort(),['a','b','c']);
  assert.deepEqual(events(f,'victory').map(e=>e.crewId),['a']);
  assert.equal(events(f,'conquest').filter(e=>e.crewId==='b').length,0);
});

test('unopposed capture, technical cancellation and simultaneous wipe cannot earn PvP victory',()=>{
  for(const outcome of ['unopposed','technical','wipe']){
    const f=fixture(['a','b'].map(id=>person(id)));f.tick(times.start);
    const now=take(f,'a','dawn',times.start);f.combat.outcome=outcome;
    f.run('b','attack',{territory:'dawn',members:['b']},now);
    readyFight(f,'dawn',now,outcome==='unopposed'?['b']:['a','b']);
    assert.equal(events(f,'victory').length,0,outcome);
    assert.equal(events(f,'participation').length,outcome==='wipe'?2:0,outcome);
  }
});

test('defending until timeout is a real victory and serializing never reissues its points',()=>{
  const f=fixture(['a','b'].map(id=>person(id)));f.tick(times.start);
  const now=take(f,'a','dawn',times.start);
  f.run('b','attack',{territory:'dawn',members:['b']},now);
  const b=readyFight(f,'dawn',now,['a','b']);
  f.tick(b.until);
  assert.deepEqual(events(f,'victory').map(e=>[e.crewId,e.opponentId]),[['a','b']]);
  const restarted=JSON.parse(JSON.stringify(f.war));
  W.advance(restarted,b.until+1,f.people,f.combat);
  assert.equal(restarted.elo.events.filter(e=>e.kind==='victory').length,1);
});

test('garrison participation counts 180 observed seconds once, without multiplying islands or members',()=>{
  const f=fixture([person('a'),person('p','a')]);f.tick(times.start);
  let now=take(f,'a','dawn',times.start);now=take(f,'a','orange',now,'p');
  const began=times.start+30000;
  for(let at=now+1000;at<began+180000;at+=1000)f.tick(at);
  assert.equal(events(f,'participation').length,0);
  f.tick(began+180000);
  assert.deepEqual(events(f,'participation').map(e=>e.crewId),['a']);
  f.tick(began+181000);assert.equal(events(f,'participation').length,1);
});

test('installed allied defenders qualify for participation of their own crew',()=>{
  const f=fixture([person('a'),person('p','a'),person('b')]);
  f.run('a','ally-offer',{target:'b'},times.prepare);f.run('b','ally-accept',{target:'a'},times.prepare);
  f.tick(times.start);let now=take(f,'a','dawn',times.start);
  f.run('a','garrison',{territory:'dawn',members:['p'],support:true},now);
  const request=Object.values(f.war.support)[0];f.run('b','support-accept',{target:request.id,members:['b']},now);
  f.tick(now+=W.rules.travel);
  for(let i=0;i<179;i++)f.tick(now+=1000);
  assert.deepEqual(events(f,'participation').map(e=>e.crewId),['a']);
  f.tick(now+1000);
  assert.deepEqual(events(f,'participation').map(e=>e.crewId).sort(),['a','b']);
  assert.deepEqual(events(f,'conquest').map(e=>e.crewId),['a']);
});

test('disconnects, provisional ownership and long unobserved restart gaps do not fabricate attendance',()=>{
  const f=fixture([person('a')]);f.tick(times.start);
  let now=take(f,'a','dawn',times.start);
  for(let i=0;i<60;i++)f.tick(now+=1000);
  f.people.a.online=false;f.people.a.onlineUntil=now;
  for(let i=0;i<20;i++)f.tick(now+=1000);
  f.people.a.online=true;f.tick(now);
  f.tick(now+=120000);
  assert.equal(events(f,'participation').length,0);
  const legacy=JSON.parse(JSON.stringify(f.war));delete legacy.elo;
  W.advance(legacy,now+1000,f.people,f.combat);
  assert.deepEqual(legacy.elo?.events,[],'legacy ownership is not converted to new conquest or past attendance');
});

test('only final confirmed islands generate final-control receipts and finalize replay is harmless',()=>{
  const f=fixture([person('a'),person('p','a')]);f.tick(times.start);
  const now=take(f,'a','dawn',times.start);
  f.run('a','attack',{territory:'orange',members:['p']},now);f.tick(now);
  f.tick(times.finish);
  assert.deepEqual(events(f,'final_control').map(e=>[e.crewId,e.sourceId]),[['a','dawn']]);
  f.tick(times.finish+1000);
  assert.equal(events(f,'final_control').length,1);
});
