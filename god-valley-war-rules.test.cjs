'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
function rules() {
  let value;
  try { value = require('./god-valley-war-rules.cjs'); } catch (error) { if (error.code !== 'MODULE_NOT_FOUND') throw error; }
  assert.ok(value, 'God Valley needs authoritative schedule and reward rules');
  return value;
}
function roster() {
  return ['pirate', 'marine', 'revolutionary', 'government'].flatMap((factionId, fi) =>
    Array.from({length: 5}, (_, i) => ({id: `${factionId}-${i}`, accountId: `account-${fi}-${i}`, factionId, level: [50, 100, 100, 150][fi], registeredAt: i})));
}
function roomFixture(R) {
  const room = R.create(R.calendar(Date.parse('2026-12-03T20:45:00Z')));
  room.participants = Object.fromEntries(roster().map(p => [p.id, p]));
  R.start(room, Date.parse('2026-12-03T21:00:00Z'));
  room.actors = Object.fromEntries(roster().map(p => [p.id, {...p, connected: true, battle: {hp: 100}, metrics: R.rewardStats()}]));
  return room;
}
test('the daily registration, battle and end use Brasília dates, including UTC midnight', () => {
  const R = rules();
  const waiting = R.calendar(Date.parse('2026-12-03T20:29:59Z'));
  assert.equal(waiting.phase, 'scheduled');
  const registration = R.calendar(Date.parse('2026-12-03T20:30:00Z'));
  assert.equal(registration.phase, 'registration');
  assert.equal(registration.startsAt, Date.parse('2026-12-03T21:00:00Z'));
  assert.equal(registration.endsAt, Date.parse('2026-12-03T21:20:00Z'));
  assert.equal(R.calendar(Date.parse('2026-12-03T21:00:00Z')).phase, 'active');
  assert.equal(R.calendar(Date.parse('2026-12-03T21:20:00Z')).phase, 'finished');
  assert.equal(R.calendar(Date.parse('2026-12-04T02:59:00Z')).id, registration.id);
  assert.notEqual(R.calendar(Date.parse('2026-12-04T03:00:00Z')).id, registration.id);
});
test('starting freezes each room of 20 levels and refuses missing or duplicate accounts', () => {
  const R = rules(), room = roomFixture(R);
  assert.equal(room.globalAverage, 100);
  assert.deepEqual(room.averages, {pirate: 50, marine: 100, revolutionary: 100, government: 150});
  assert.equal(room.bonuses.pirate, 2);
  assert.equal(room.bonuses.marine, 0);
  room.participants['pirate-0'].level = 999;
  R.start(room, room.startsAt + 100);
  assert.equal(room.globalAverage, 100, 'a replay cannot change the locked average');
  for (const invalid of ['missing', 'duplicate']) {
    const next = R.create(R.calendar(Date.parse('2026-12-03T20:45:00Z')));
    next.participants = Object.fromEntries(roster().map(p => [p.id, p]));
    if (invalid === 'missing') delete next.participants['pirate-0'];
    else next.participants['pirate-0'].accountId = next.participants['marine-0'].accountId;
    assert.throws(() => R.start(next, next.startsAt), /20|5|account|conta/i);
    assert.notEqual(next.phase, 'active');
  }
});
test('parallel rooms preserve their edition identity and calculate only their own averages', () => {
  const R = rules(), times = R.calendar(Date.parse('2026-12-03T20:45:00Z'));
  const rooms = [1, 2].map(roomIndex => {
    const room = R.create({...times, id: `${times.id}:room:${roomIndex}`, editionId: times.id, roomIndex});
    room.participants = Object.fromEntries(roster().map(p => [p.id, {...p, level: p.level * roomIndex}]));
    return R.start(room, times.startsAt);
  });
  assert.equal(R.policy.capacityTotal, 20);
  assert.equal(R.policy.capacityPerFaction, 5);
  assert.equal(rooms[0].editionId, rooms[1].editionId);
  assert.notEqual(rooms[0].id, rooms[1].id);
  assert.deepEqual(rooms.map(r => r.roomIndex), [1, 2]);
  assert.deepEqual(rooms.map(r => r.globalAverage), [100, 200]);
});
test('participation gates survival, victory and the underdog bonus; capped rewards settle once', () => {
  const R = rules(), room = roomFixture(R);
  room.scores.pirate = 7;
  const active = room.actors['pirate-0'];
  Object.assign(active.metrics, {kills: 5, uniqueVictims: ['a', 'b', 'c', 'd', 'e'], damageDealt: 300, damageNormalized: 3, damageReceived: 500, receivedNormalized: 5, healingDone: 300, healingNormalized: 3});
  assert.equal(R.reward(room, 'pirate-1').coins, 0, 'idle presence cannot earn survival or compensation');
  assert.throws(() => R.settle(room, room.endsAt - 1), /termin|end/i);
  const settled = R.settle(room, room.endsAt);
  assert.equal(settled.rewards['pirate-0'].coins, 10);
  assert.equal(settled.rewards['pirate-0'].baseCoins, 10);
  assert.equal(settled.rewards['pirate-0'].underdogBonus, 2);
  assert.deepEqual(settled.winnerFactions, ['pirate']);
  const saved = JSON.stringify(settled);
  R.settle(room, room.endsAt + 5000);
  assert.equal(JSON.stringify(room), saved, 'repeated settlement does not change credited rewards');
});
test('only effective metrics count and a disconnected participant cannot receive survival', () => {
  const R = rules(), room = roomFixture(R), actor = room.actors['marine-0'];
  Object.assign(actor.metrics, {kills: 5, uniqueVictims: ['same'], damageNormalized: 0.6, damageDealt: 60});
  actor.connected = false;
  assert.equal(R.reward(room, actor.id).coins, 0, 'repeat kills and disconnect do not earn the milestones');
  actor.connected = true;
  assert.equal(R.reward(room, actor.id).coins, 3);
  actor.metrics.healingNormalized = 1;
  assert.equal(R.reward(room, actor.id).coins, 4);
  actor.metrics.healingNormalized = 3;
  assert.equal(R.reward(room, actor.id).coins, 5);
});
test('voluntarily leaving the war cannot retain participation or underdog rewards', () => {
  const R = rules(), room = roomFixture(R), actor = room.actors['pirate-0'];
  Object.assign(actor.metrics, {kills: 5, uniqueVictims: ['a', 'b', 'c', 'd', 'e'], damageNormalized: 3});
  room.scores.pirate = 5;
  actor.withdrawn = true;
  actor.leftAt = room.startsAt + 1000;
  const result = R.reward(room, actor.id);
  assert.equal(result.eligible, false);
  assert.equal(result.coins, 0);
});
