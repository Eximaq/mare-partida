'use strict';

// Server-owned defaults. Currency is awarded only by the final event ledger.
const policy = Object.freeze({
  id: 'god-valley', name: 'God Valley', mapId: 'good-valley', timeZone: 'America/Sao_Paulo',
  factions: Object.freeze(['pirate', 'marine', 'revolutionary', 'government']),
  capacityPerFaction: 5, capacityTotal: 20, startHour: 18, registrationMinutes: 30,
  durationMinutes: 20, respawnSeconds: 15, spawnProtectionSeconds: 5,
  maxCoins: 10, hakiPrice: 30, repeatedKillCooldownMs: 120000,
  participationNormalized: 0.5, disadvantagedRatio: 0.8,
});
const clock = new Intl.DateTimeFormat('en-CA', {
  timeZone: policy.timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
const finite = n => Number.isFinite(Number(n)) ? Number(n) : 0;
const positive = n => Math.max(0, finite(n));
function parts(now) {
  return Object.fromEntries(clock.formatToParts(new Date(now)).filter(p => p.type !== 'literal').map(p => [p.type, p.value]));
}
function localTime(year, month, day, hour, minute = 0) {
  const desired = Date.UTC(year, month - 1, day, hour, minute);
  let candidate = desired;
  for (let attempt = 0; attempt < 3; attempt++) {
    const p = parts(candidate);
    const represented = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
    const correction = desired - represented;
    candidate += correction;
    if (!correction) break;
  }
  return candidate;
}
function calendar(now) {
  if (!Number.isFinite(now)) throw new RangeError('Invalid God Valley clock');
  const p = parts(now), dateKey = `${p.year}-${p.month}-${p.day}`;
  const startsAt = localTime(+p.year, +p.month, +p.day, policy.startHour);
  const registrationOpensAt = startsAt - policy.registrationMinutes * 60000;
  const endsAt = startsAt + policy.durationMinutes * 60000;
  const nextDate = new Date(Date.UTC(+p.year, +p.month - 1, +p.day + 1));
  const nextStartsAt = now < startsAt ? startsAt : localTime(nextDate.getUTCFullYear(), nextDate.getUTCMonth() + 1, nextDate.getUTCDate(), policy.startHour);
  const phase = now < registrationOpensAt ? 'scheduled' : now < startsAt ? 'registration' : now < endsAt ? 'active' : 'finished';
  return {id: `god-valley:${dateKey}`, dateKey, registrationOpensAt, startsAt, endsAt, nextStartsAt, phase};
}
function create(times) {
  if (!times?.id || !Number.isFinite(times.startsAt) || !Number.isFinite(times.endsAt)) throw new Error('Invalid God Valley schedule');
  return {...times, phase: 'registration', participants: {}, actors: {}, scores: Object.fromEntries(policy.factions.map(f => [f, 0])), averages: {}, globalAverage: 0, bonuses: {}, rewards: {}, winnerFactions: []};
}
function participant(row) {
  const id = row.character_id ?? row.characterId ?? row.id;
  const accountId = row.account_id ?? row.accountId;
  const factionId = row.faction_id ?? row.factionId;
  const level = Number(row.level);
  if (typeof id !== 'string' || !id || typeof accountId !== 'string' || !accountId || !policy.factions.includes(factionId) || !Number.isFinite(level) || level < 1) throw new Error('Invalid God Valley participant/account');
  return {...row, id, accountId, factionId, level};
}
function start(room, now) {
  if (room.startedAt != null) return room;
  if (!Number.isFinite(now) || now < room.startsAt || now >= room.endsAt) throw new Error('God Valley start outside scheduled time');
  const players = Object.values(room.participants).map(participant);
  if (players.length !== policy.capacityTotal) throw new Error('God Valley requires 20 participants, 5 per faction');
  if (new Set(players.map(p => p.id)).size !== players.length || new Set(players.map(p => p.accountId)).size !== players.length) throw new Error('God Valley duplicate account');
  const averages = {};
  for (const faction of policy.factions) {
    const team = players.filter(p => p.factionId === faction);
    if (team.length !== policy.capacityPerFaction) throw new Error('God Valley requires 5 participants per faction');
    averages[faction] = team.reduce((sum, p) => sum + p.level, 0) / team.length;
  }
  const globalAverage = players.reduce((sum, p) => sum + p.level, 0) / players.length;
  room.participants = Object.fromEntries(players.map(p => [p.id, p]));
  room.averages = averages;
  room.globalAverage = globalAverage;
  room.bonuses = Object.fromEntries(policy.factions.map(f => [f, averages[f] < globalAverage * policy.disadvantagedRatio ? 2 : averages[f] < globalAverage ? 1 : 0]));
  room.phase = 'active';
  room.startedAt = now;
  room.tick = now;
  return room;
}
function rewardStats() {
  return {kills: 0, uniqueVictims: [], deaths: 0, damageDealt: 0, damageNormalized: 0,
    damageReceived: 0, receivedNormalized: 0, healingDone: 0, healingNormalized: 0,
    pvpWounds: 0, lastKillAt: {}, lastActionAt: 0};
}
function eligible(actor) {
  const m = actor?.metrics;
  return !!m && !actor.withdrawn && actor.leftAt == null && (positive(m.kills) >= 1 || positive(m.damageNormalized) + 1e-9 >= policy.participationNormalized ||
    positive(m.receivedNormalized) + 1e-9 >= policy.participationNormalized || positive(m.healingNormalized) + 1e-9 >= policy.participationNormalized);
}
function alive(actor) { return !!actor && actor.connected !== false && !actor.leftAt && positive(actor.battle?.hp) > 0; }
function winners(room) {
  const high = Math.max(0, ...policy.factions.map(f => positive(room.scores?.[f])));
  return high ? policy.factions.filter(f => positive(room.scores?.[f]) === high) : [];
}
function reward(room, id) {
  if (room.phase === 'finished' && Object.hasOwn(room.rewards || {}, id)) return room.rewards[id];
  const actor = room.actors?.[id], factionId = room.participants?.[id]?.factionId ?? actor?.factionId;
  const valid = eligible(actor), m = actor?.metrics || {};
  const tanks = Object.values(room.actors || {}).filter(a => eligible(a) && alive(a));
  const greatestReceived = Math.max(0, ...tanks.map(a => positive(a.metrics.damageReceived)));
  const survived = alive(actor), victory = winners(room).includes(factionId);
  const breakdown = {
    fiveOpponents: valid && new Set(m.uniqueVictims || []).size >= 5 ? 1 : 0,
    survived: valid && survived ? 3 : 0,
    victory: valid && victory ? 2 : 0,
    healing100: valid && positive(m.healingNormalized) + 1e-9 >= 1 ? 1 : 0,
    healing300: valid && positive(m.healingNormalized) + 1e-9 >= 3 ? 1 : 0,
    damage300: valid && positive(m.damageNormalized) + 1e-9 >= 3 ? 1 : 0,
    survivorTank: valid && survived && greatestReceived > 0 && positive(m.damageReceived) === greatestReceived ? 1 : 0,
  };
  const baseCoins = Object.values(breakdown).reduce((sum, n) => sum + n, 0);
  const underdogBonus = valid ? Math.min(2, positive(room.bonuses?.[factionId])) : 0;
  return {id, factionId, eligible: valid, coins: Math.min(policy.maxCoins, baseCoins + underdogBonus), baseCoins, underdogBonus, breakdown};
}
function settle(room, now) {
  if (room.phase === 'finished') return room;
  if (room.phase !== 'active' || !Number.isFinite(now) || now < room.endsAt) throw new Error('God Valley has not reached its end');
  const rewards = Object.fromEntries(Object.keys(room.participants).map(id => [id, reward(room, id)]));
  room.winnerFactions = winners(room);
  room.rewards = rewards;
  room.finishedAt = now;
  room.phase = 'finished';
  return room;
}
module.exports = {policy, calendar, create, participant, start, rewardStats, eligible, reward, settle};
