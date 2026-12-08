'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {existsSync}=require('node:fs');
const path=require('node:path');
const source=path.join(__dirname,'../daily-login-system.js');
const login=existsSync(source)?require(source):null;
const ready=()=>assert.equal(typeof login?.snapshot,'function','The weekly login rules must be available');
const monday=Date.parse('2026-12-07T03:00:00.000Z');

test('a weekly reward changes at Brasília midnight and the week begins on Monday',()=>{
  ready();
  const before=login.calendar(monday-1),after=login.calendar(monday);
  assert.equal(before.day,7);assert.equal(before.dayKey,'2026-12-06');assert.equal(before.weekStart,'2026-11-30');
  assert.equal(after.day,1);assert.equal(after.dayKey,'2026-12-07');assert.equal(after.weekStart,'2026-12-07');
  assert.equal(after.nextResetAt,Date.parse('2026-12-08T03:00:00Z'));
  assert.equal(after.weekEndsAt,Date.parse('2026-12-14T03:00:00Z'));
});

test('only three confirmed hours today unlock today’s reward',()=>{
  ready();
  const at=monday+14_400_000;
  assert.equal(login.snapshot(at,[{dayKey:'2026-12-07',playedMs:10_799_999}]).canClaim,false);
  const current=login.snapshot(at,[{dayKey:'2026-12-07',playedMs:10_800_000}]);
  assert.equal(current.canClaim,true);assert.equal(current.playedSeconds,10800);
  assert.equal(login.snapshot(at,[{dayKey:'2026-12-06',playedMs:10_800_000}]).canClaim,false);
  assert.equal(login.snapshot(at,[{dayKey:'2026-12-07',playedMs:10_800_000,claimed:true}]).canClaim,false);
});

test('a claimed reward stays claimed through reload but the following week starts empty',()=>{
  ready();
  const rows=JSON.parse(JSON.stringify([{dayKey:'2026-12-07',playedMs:10800000,claimed:true}]));
  assert.deepEqual(login.snapshot(monday+1000,rows).claimedDays,[1]);
  const next=login.snapshot(monday+7*86400000,rows);
  assert.deepEqual(next.claimedDays,[]);assert.equal(next.playedSeconds,0);assert.equal(next.canClaim,false);
});

test('confirmed intervals never credit offline time, repeated pings or another controller',()=>{
  ready();
  const previous={epoch:4,at:monday+1000};
  assert.deepEqual(login.creditInterval(previous,{epoch:4,at:monday+31000}),[{dayKey:'2026-12-07',ms:30000}]);
  assert.deepEqual(login.creditInterval(previous,{epoch:4,at:monday+1000}),[]);
  assert.deepEqual(login.creditInterval(previous,{epoch:5,at:monday+31000}),[]);
  assert.deepEqual(login.creditInterval(previous,{epoch:4,at:monday+121001}),[]);
  assert.deepEqual(login.creditInterval(previous,{epoch:4,at:monday}),[]);
});

test('the same confirmed interval is divided between days at midnight',()=>{
  ready();
  const at=Date.parse('2026-12-08T03:00:00Z');
  assert.deepEqual(login.creditInterval({epoch:2,at:at-10000},{epoch:2,at:at+20000}),[
    {dayKey:'2026-12-07',ms:10000},{dayKey:'2026-12-08',ms:20000},
  ]);
});

test('rewards use stable catalog IDs and bind only the requested forge consumables',()=>{
  ready();
  const ids=['laugh-tale-star','kairoseki-anchor','berry-box-small','berry-box-large','daily-equipment-box','daily-equipment-box','daily-epic-equipment-box'];
  const defs=[...new Set(ids)].map((id,i)=>({id,rarity:i<2?'legendary':'rare'}));
  for(let day=1;day<=7;day++){
    const item=login.rewardItem(day,'owner-id',defs,monday,()=>`reward-${day}`);
    assert.equal(defs[item.def].id,ids[day-1]);assert.equal(item.qty,1);assert.equal(item.id,`reward-${day}`);
    assert.equal(item.binding,day<=2?'character':undefined);assert.equal(item.boundToCharacter,day<=2?'owner-id':undefined);
  }
  assert.throws(()=>login.rewardItem(0,'owner-id',defs,monday,()=>''));
  assert.throws(()=>login.rewardItem(1,'owner-id',[],monday,()=>''));
});
