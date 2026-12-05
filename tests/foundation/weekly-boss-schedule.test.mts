import {test} from 'node:test';
import assert from 'node:assert/strict';
import {weeklyBossSchedule,publicWeeklyBossSchedule} from '../../apps/game-server/src/characters/weekly-boss-schedule.js';

for(const fixture of [
 {now:'2026-12-06T23:59:59.999Z',bossId:'akainu',start:'2026-11-30T00:00:00.000Z',next:'2026-12-07T00:00:00.000Z',key:'weekly:akainu:2026-11-29'},
 {now:'2026-12-07T00:00:00.000Z',bossId:'akainu',start:'2026-12-07T00:00:00.000Z',next:'2026-12-14T00:00:00.000Z',key:'weekly:akainu:2026-12-06'},
 {now:'2026-12-30T00:00:00.000Z',bossId:'aokiji',start:'2026-12-30T00:00:00.000Z',next:'2027-01-06T00:00:00.000Z',key:'weekly:aokiji:2026-12-29'},
 {now:'2024-03-01T00:00:00.000Z',bossId:'kizaru',start:'2024-03-01T00:00:00.000Z',next:'2024-03-08T00:00:00.000Z',key:'weekly:kizaru:2024-02-29'},
 {now:'2018-01-07T23:00:00.000Z',bossId:'akainu',start:'2018-01-07T23:00:00.000Z',next:'2018-01-14T23:00:00.000Z',key:'weekly:akainu:2018-01-07'},
])test(`the public calendar uses the Brasilia date across ${fixture.now}`,()=>{
 const occurrence=weeklyBossSchedule(Date.parse(fixture.now)).find(entry=>entry.bossId===fixture.bossId)!;
 assert.equal(new Date(occurrence.startsAt).toISOString(),fixture.start);
 assert.equal(new Date(occurrence.nextStartsAt).toISOString(),fixture.next);
 assert.equal(occurrence.occurrenceKey,fixture.key);
});

test('the public calendar exposes approved per-boss durations without promoting missing profiles',()=>{
 const view=publicWeeklyBossSchedule(Date.parse('2026-12-05T12:00:00Z'),{
  akainu:{balanceApproved:true,durationMinutes:45},
  aokiji:{balanceApproved:false,durationMinutes:60},
 });
 assert.deepEqual(view,{timezone:'America/Sao_Paulo',entries:[
  {bossId:'akainu',weekday:0,hour:21,configured:true,durationMinutes:45,nextStartsAt:'2026-12-07T00:00:00.000Z'},
  {bossId:'aokiji',weekday:2,hour:21,configured:false,durationMinutes:60,nextStartsAt:'2026-12-09T00:00:00.000Z'},
  {bossId:'kizaru',weekday:4,hour:21,configured:false,durationMinutes:null,nextStartsAt:'2026-12-11T00:00:00.000Z'},
 ]});
});

test('the calendar rejects an invalid server timestamp instead of producing a bogus occurrence',()=>{
 for(const time of [NaN,Infinity,1e20])assert.throws(()=>weeklyBossSchedule(time),/weekly_boss_clock_invalid/);
});
