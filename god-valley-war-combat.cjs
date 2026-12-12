'use strict';
const E = require('./world-battle.cjs');
const Balance = require('./combat-balance.js');
const maps = require('./world-catalog.cjs');
const geometry = require('./good-valley-map-data.js');
const R = require('./god-valley-war-rules.cjs');
const actionPolicy = require('./combat-action-policy.js');
const H = require('./haki-system.js');
const fruitRules = require('./fruit-runtime.cjs').R;
const {randomInt} = require('node:crypto');
const stepMs = 50;
const random = () => randomInt(0, 0x100000000) / 0x100000000;
const positive = n => Number.isFinite(n) ? Math.max(0, n) : 0;
const effects = /^(?:rank[A-Z]|mato|hasMatoMark$|hakiDebuff$|kobuDebuff|partyTaunt$|talent(?:Control|Poison|Slow|Wear)$|clonePoison$|ultimateBurn$|assassinMarks$|empRemaining$|slow$|stunRemaining$|doro|awa|choki|noro|doru|betaRoot|bisonStun|ryuStun|zoan|wolfBleed$|hanaStun|petrifiedUntil$|(?:stun|frozen|root)Until$|is(?:Rooted|Stunned|Frozen|Immobilized)$|debuffs$|(?:poison|bleed|bleeding|stun|freeze|frozen|root)$)/;
const ownedDots = new Set(['talentPoison', 'clonePoison', 'ultimateBurn', 'wolfBleed']);
const targetTimers = new Set(['talentWear', 'talentControl', 'talentSlow']);
const navCache = new WeakMap();
function crossesExpanded(a, b, collider, padding) {
  let lo = 0, hi = 1;
  for (const [value, delta, min, max] of [[a.x, b.x - a.x, collider.x - padding, collider.x + collider.w + padding], [a.y, b.y - a.y, collider.y - padding, collider.y + collider.h + padding]]) {
    if (Math.abs(delta) < 1e-12) { if (value < min || value > max) return false; }
    else {
      let enter = (min - value) / delta, leave = (max - value) / delta;
      if (enter > leave) [enter, leave] = [leave, enter];
      lo = Math.max(lo, enter); hi = Math.min(hi, leave);
      if (lo > hi) return false;
    }
  }
  return true;
}
function navigation(provided) {
  const nav = provided || maps.load().navigation(R.policy.mapId);
  if (navCache.has(nav)) return navCache.get(nav);
  // The broad central rectangle contains no shoreline segment. This is a
  // positive proof only: obstacles and every point outside it keep the original
  // exact navigation predicates. No geometry is rounded or made walkable.
  const box = {x: 500, y: 560, right: 3340, bottom: 2510};
  const boundaryOutside = geometry.layout.land.every((a, index, polygon) => {
    const b = polygon[(index + 1) % polygon.length];
    return Math.max(a[0], b[0]) < box.x || Math.min(a[0], b[0]) > box.right || Math.max(a[1], b[1]) < box.y || Math.min(a[1], b[1]) > box.bottom;
  });
  if (!boundaryOutside || !geometry.inside(1920, 1536) || nav.map?.id !== geometry.id || nav.map.playerFootprint || nav.map.segmentBlocked) return nav;
  const within = (a, r) => Number.isFinite(a.x) && Number.isFinite(a.y) && Number.isFinite(r) && r >= 0 && a.x - r > box.x && a.x + r < box.right && a.y - r > box.y && a.y + r < box.bottom;
  const fast = Object.create(nav), originalTerrain = nav.map.terrainWalkable;
  fast.map = {...nav.map, terrainWalkable: (x, y, r) => within({x, y}, r) || originalTerrain(x, y, r)};
  fast.provenOpen = function(a, b, r) {
    const pad = r + 0.1;
    if (within(a, pad) && within(b, pad)) {
      const x0 = Math.min(a.x, b.x) - pad, y0 = Math.min(a.y, b.y) - pad;
      const x1 = Math.max(a.x, b.x) + pad, y1 = Math.max(a.y, b.y) + pad;
      if (!(this.full || nav.map.colliders).some(o => o.isSolid !== false && o.blocksMovement !== false && o.x <= x1 && o.x + o.w >= x0 && o.y <= y1 && o.y + o.h >= y0 && crossesExpanded(a, b, o, pad))) return true;
    }
    return nav.provenOpen?.call(this, a, b, r) || false;
  };
  // Moving targets invalidate pursuit every 20 pixels. Share only the exact
  // middle route between stable anchors; both live endpoints must connect via
  // the unchanged collision test. Returned arrays are never shared with follow.
  const routes = new Map(), anchorCell = 128;
  fast.path = function(start, requested) {
    const end = this.nearest(requested);
    if (!end || !this.walkable(start.x, start.y)) return [];
    if (this.clear(start, end)) return [end];
    const key = p => `${Math.floor(p.x / anchorCell)},${Math.floor(p.y / anchorCell)}`;
    const sourceKey = key(start), destinationKey = key(end);
    if (sourceKey === destinationKey) return nav.path.call(this, start, requested);
    const anchor = p => this.nearest({x: (Math.floor(p.x / anchorCell) + 0.5) * anchorCell, y: (Math.floor(p.y / anchorCell) + 0.5) * anchorCell});
    const first = anchor(start), last = anchor(end);
    if (!first || !last || !this.clear(start, first) || !this.clear(last, end)) return nav.path.call(this, start, requested);
    const routeKey = `${sourceKey}:${destinationKey}`;
    if (!routes.has(routeKey)) {
      if (routes.size >= 512) routes.delete(routes.keys().next().value);
      routes.set(routeKey, nav.path.call(this, first, last));
    }
    const route = routes.get(routeKey);
    if (!route.length) return nav.path.call(this, start, requested);
    const result = [{...first}, ...route.map(p => ({...p})), {...end}];
    while (result.length > 1 && this.clear(start, result[1])) result.shift();
    return result;
  };
  navCache.set(nav, fast);
  return fast;
}

function point(nav, factionId, index) {
  const p = geometry.spawnForFaction(factionId);
  if (!p) throw new Error('God Valley faction spawn missing');
  const result = nav.nearest({x: p.x + (index % 5 - 2) * 34, y: p.y + (Math.floor(index / 5) - 1.5) * 34});
  if (!result || !nav.walkable(result.x, result.y)) throw new Error('God Valley spawn is not walkable');
  return {...result, direction: p.y < geometry.height / 2 ? 'front' : 'back', moving: 0};
}
function combatStats(actor, now, initialize = false) {
  const stats = E.combatStats(actor.battle, {...actor, combatMode: 'pvp', now});
  if (initialize) {
    actor.battle.hp = stats.maxHP;
    actor.battle.energy = stats.maxEnergy;
  } else if (actor.combatProfile !== Balance.version) {
    const prior = actor.combatProfile && actor.maxHp > 0 ? actor.maxHp : E.combatStats(actor.battle, {...actor, combatMode: 'pve', now}).maxHP;
    const ratio = stats.maxHP / prior;
    actor.battle.hp = Math.min(stats.maxHP, positive(actor.battle.hp) * ratio);
    if (actor.metrics) actor.metrics.pvpWounds = Math.min(stats.maxHP, positive(actor.metrics.pvpWounds) * ratio);
  }
  actor.combatMode = 'pvp';
  actor.combatProfile = Balance.version;
  actor.hp = actor.battle.hp;
  actor.energy = actor.battle.energy;
  actor.maxHp = stats.maxHP;
  actor.maxEnergy = stats.maxEnergy;
  return stats;
}
function create(rows, now, inputs, options = {}) {
  const nav = navigation(options.nav), actors = {}, counts = {}, accounts = new Set();
  if (!Array.isArray(rows) || rows.length !== R.policy.capacityTotal) throw new Error('God Valley requires 20 participants');
  for (const row of rows) {
    const p = R.participant(row), input = inputs[p.id];
    if (actors[p.id] || accounts.has(p.accountId)) throw new Error('God Valley duplicate participant/account');
    accounts.add(p.accountId);
    const index = counts[p.factionId] || 0;
    counts[p.factionId] = index + 1;
    if (counts[p.factionId] > R.policy.capacityPerFaction) throw new Error('God Valley requires 5 participants per faction');
    if (!input?.stats || !Number.isFinite(input.stats.maxHP) || input.stats.maxHP <= 0 || !Number.isFinite(input.stats.maxEnergy) || input.stats.maxEnergy < 0 || !E.catalog.classes[input.classId]) throw new Error('God Valley character combat attributes missing');
    const battle = E.create(null, input.stats, now);
    battle.area = R.policy.mapId;
    battle.auto = true;
    if (input.haki) battle.haki = structuredClone(input.haki);
    actors[p.id] = {...structuredClone(input), ...p, id: p.id, factionId: p.factionId,
      battle, hero: point(nav, p.factionId, index), spawnIndex: index,
      hp: input.stats.maxHP, energy: input.stats.maxEnergy, maxHp: input.stats.maxHP, maxEnergy: input.stats.maxEnergy, control: {},
      connected: true, protectedUntil: now + R.policy.spawnProtectionSeconds * 1000,
      metrics: R.rewardStats(), consumedPotions: {health: 0, energy: 0}, potionsUsed: 0, manaPotionsUsed: 0};
    combatStats(actors[p.id], now, true);
  }
  if (R.policy.factions.some(f => counts[f] !== R.policy.capacityPerFaction)) throw new Error('God Valley requires 5 participants per faction');
  return actors;
}
function view(actor, now, stats = combatStats(actor, now)) {
  return {...actor.control, id: actor.id, ...actor.hero, factionId: actor.factionId,
    alive: actor.battle.hp > 0, hp: actor.battle.hp, maxHP: stats.maxHP,
    defense: stats.defense, magicDefense: stats.magicDefense, evasion: stats.evasion, accuracy: stats.accuracy,
    source: 'god-valley', hasHaki: actor.battle.hakiRuntime?.active === 'armament', akumaFruitId: actor.fruitId || null,
    type: ['gunner', 'strategist', 'healer', 'cyborg'].includes(actor.classId) ? 'spirit' : 'fighter',
    reach: stats.range, isInvulnerable: actor.protectedUntil > now};
}
function targets(room, actor, now) {
  if (!room.actors?.[actor.id] || room.actors[actor.id].factionId !== actor.factionId) return [];
  return Object.values(room.actors).filter(a => a.id !== actor.id && a.factionId !== actor.factionId && !a.leftAt && a.battle.hp > 0 && !(a.protectedUntil > now)).map(a => view(a, now));
}
function syncHeroEffects(actor) {
  for (const key of Object.keys(actor.hero)) if (effects.test(key) && !Object.hasOwn(actor.control, key)) delete actor.hero[key];
  for (const [key, value] of Object.entries(actor.control)) if (effects.test(key)) actor.hero[key] = structuredClone(value);
}
function controlled(actor, now) {
  const h = actor.hero, t = now / 1000;
  return h.talentControl?.remaining > 0 || h.stunRemaining > 0 || h.rankAStunUntil > t || h.petrifiedUntil > t || h.rankSFreezeUntil > t ||
    h.bisonStunUntil > t || h.ryuStunUntil > t || h.hanaStunFrom <= t && h.hanaStunUntil > t ||
    h.stunUntil > now || h.frozenUntil > now || h.isStunned || h.isFrozen;
}
function immobilized(actor, now) {
  const h = actor.hero;
  return controlled(actor, now) || fruitRules.dragged(h, now / 1000) || h.doruRootUntil > now / 1000 || h.betaRootUntil > now / 1000 || h.rootUntil > now || h.isRooted || h.isImmobilized;
}
const attackBlocked = (actor, now) => fruitRules.attackBlocked(actor.hero, now / 1000) || fruitRules.dragged(actor.hero, now / 1000);
function movementContext(context, actor, now) {
  const h = actor.hero, t = now / 1000, factor = fruitRules.slowFactor(h, t) * (h.zoanSlowUntil > t ? .7 : 1) *
    (h.slow > 0 ? .55 : 1) * (h.talentSlow?.remaining > 0 ? Math.max(0, 1 - h.talentSlow.percent) : 1);
  const huntFactor = h.slow > 0 || h.rankSIceSlowUntil > t ? .65 : 1;
  if (!(factor < 1) && huntFactor === 1) return context;
  const slowed = stats => ({...stats, moveSpeed: stats.moveSpeed * factor, huntSpeed: stats.huntSpeed * huntFactor});
  return {...context, stats: slowed(context.stats), ...(context.baseStats ? {baseStats: slowed(context.baseStats)} : {})};
}
// Presentation may consume only an already accepted route, for a short lease
// anchored to simulation time. Reading a stale room never renews that lease.
function motion(room, id) {
  const source = room?.actors?.[id], now = room?.tick, idle = {path: [], speed: 0, until: Number.isFinite(now) ? now : 0};
  if (!source || !Number.isFinite(now) || room.phase !== 'active' || now < room.startsAt || now >= room.endsAt ||
      source.battle.hp <= 0 || source.connected === false || source.leftAt != null || source.withdrawn || source.motionDiscontinuity) return idle;
  const actor = structuredClone(source), b = actor.battle;
  syncHeroEffects(actor);
  if (immobilized(actor, now) || b.weeklyFrozenUntil > now || b.fruit?.effects.genie || b.fruit?.effects.action || b.fruit?.effects.dash) return idle;
  const manual = actor.manualPath?.length > 0;
  if (manual && actor.manualStart > now) return idle;
  const auto = !manual && b.auto && b.autoRoute?.path?.length > 0 && !b.pending && !b.skillJob && !b.fruit?.job && !(b.actionLockUntil > now);
  combatStats(actor, now);
  const context = movementContext({...actor, now}, actor, now), stats = E.combatStats(b, context);
  const speed = Math.min(500, positive(auto ? stats.huntSpeed : stats.moveSpeed));
  if (!speed) return idle;
  const accepted = manual ? actor.manualPath : auto ? b.autoRoute.path : [];
  if (!accepted.length) return Number.isFinite(actor.manualStart) || actor.walkedAt === now ? {path: [], speed, until: now} : idle;
  const path = [], nav = navigation(); let from = actor.hero;
  for (const p of accepted.slice(0, 128)) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !nav.clear(from, p)) break;
    path.push({x: p.x, y: p.y}); from = p;
  }
  if (!path.length) return idle;
  let until = Math.min(now + 500, room.endsAt);
  if (b.fruit?.job) { if (!(b.fruit.job.impactAt > now)) return idle; until = Math.min(until, b.fruit.job.impactAt); }
  for (const deadline of [b.fruit?.effects.horuSpeedUntil, b.fruit?.effects.altitudeUntil,
    actor.hero.hanaStunUntil > actor.hero.hanaStunFrom ? actor.hero.hanaStunFrom : null])
    if (Number.isFinite(deadline) && deadline * 1000 > now) until = Math.min(until, deadline * 1000);
  return {path, speed, until};
}
function applyEffect(actor, key, value, prior, sourceId) {
  if (value === undefined) delete actor.control[key];
  else if (key === 'matoCharges' && Number.isFinite(prior) && value < prior) actor.control[key] = Math.max(0, positive(actor.control[key]) + value - prior);
  else {
    actor.control[key] = typeof value === 'number' && value > 0 && value >= positive(prior) ? Math.max(positive(actor.control[key]), value) : structuredClone(value);
    if (ownedDots.has(key) && actor.control[key] && !actor.control[key].sourceId && sourceId) actor.control[key].sourceId = sourceId;
  }
}
// Proxies are server-created targets. Transfer only effect fields, including
// charge consumption and deletions, never health, damage, stats or identity.
function persistTargetEffects(room, afterTargets, beforeTargets, _now, sourceId) {
  if (sourceId && !room.actors?.[sourceId]) return;
  const before = beforeTargets instanceof Map ? beforeTargets : new Map((beforeTargets || []).map(t => [t.id, t]));
  for (const target of afterTargets || []) {
    const actor = room.actors?.[target.id], prior = before.get(target.id);
    if (!actor || !prior || actor.leftAt != null || actor.withdrawn) continue;
    for (const key of new Set([...Object.keys(prior), ...Object.keys(target)])) {
      if (effects.test(key) && JSON.stringify(target[key]) !== JSON.stringify(prior[key])) applyEffect(actor, key, target[key], prior[key], sourceId);
    }
    syncHeroEffects(actor);
  }
}
function breakProtectionForAction(actor) {
  const b = actor.battle, skill = b.skillJob && E.catalog.classes[actor.classId]?.skills[b.skillJob.index];
  const attacking = !!b.pending || ['strike', 'area', 'taunt'].includes(skill?.type) ||
    b.fruit?.job && actionPolicy.fruitMeta(actor.fruitId, b.fruit.job.key).kind === 'damage' || b.hakiRuntime?.kingFX > 0;
  if (attacking) actor.protectedUntil = 0;
  return !!attacking;
}
function healCredit(healer, target, amount, maxHP, now, reason) {
  const restored = Math.min(positive(amount), positive(target.metrics.pvpWounds));
  target.metrics.pvpWounds = Math.max(0, positive(target.metrics.pvpWounds) - restored);
  if (!restored || reason === 'regen' || maxHP <= 0) return;
  healer.metrics.healingDone += restored;
  healer.metrics.healingNormalized += restored / maxHP;
  healer.metrics.lastActionAt = now;
}
function markDeath(actor, now) {
  if (actor.diedAt != null) return false;
  E.flushRecovery(actor.battle, now, {force: true});
  actor.diedAt = now;
  actor.metrics.deaths++;
  actor.metrics.pvpWounds = 0;
  actor.battle.respawn = R.policy.respawnSeconds;
  actor.hero.moving = 0;
  return true;
}
function recordDamage(room, victim, source, amount, now, maxHP) {
  const attacker = room.actors[source?.id];
  const actual = positive(amount);
  if (!attacker || attacker.id === victim.id || attacker.factionId === victim.factionId || !actual || maxHP <= 0) return;
  attacker.metrics.damageDealt += actual;
  attacker.metrics.damageNormalized += actual / maxHP;
  attacker.metrics.lastActionAt = now;
  victim.metrics.damageReceived += actual;
  victim.metrics.receivedNormalized += actual / maxHP;
  victim.metrics.lastActionAt = now;
  victim.metrics.pvpWounds = Math.min(maxHP, positive(victim.metrics.pvpWounds) + actual);
  if (victim.battle.hp > 0 || !markDeath(victim, now)) return;
  const last = attacker.metrics.lastKillAt[victim.id];
  if (last != null && now - last < R.policy.repeatedKillCooldownMs) return;
  attacker.metrics.lastKillAt[victim.id] = now;
  attacker.metrics.kills++;
  if (!attacker.metrics.uniqueVictims.includes(victim.id)) attacker.metrics.uniqueVictims.push(victim.id);
  room.scores[attacker.factionId] = positive(room.scores[attacker.factionId]) + 1;
}
function respawn(actor, nav, now) {
  const stats = combatStats(actor, now);
  actor.battle.hp = stats.maxHP;
  actor.battle.energy = stats.maxEnergy;
  actor.maxHp = stats.maxHP;
  actor.maxEnergy = stats.maxEnergy;
  actor.battle.respawn = 0;
  actor.battle.targetId = null;
  actor.battle.pending = null;
  actor.battle.skillJob = null;
  actor.battle.projectiles = [];
  actor.battle.autoRoute = null;
  actor.battle.warFormReady = false;
  actor.control = {};
  actor.manualPath = []; delete actor.manualStart; actor.motionDiscontinuity = true;
  actor.metrics.pvpWounds = 0;
  actor.diedAt = null;
  actor.protectedUntil = now + R.policy.spawnProtectionSeconds * 1000;
  Object.assign(actor.hero, point(nav, actor.factionId, actor.spawnIndex));
  actor.hp = actor.battle.hp;
  actor.energy = actor.battle.energy;
  actor.battle.events.push({type: 'respawn', seq: ++actor.battle.seq});
  actor.battle.events = actor.battle.events.slice(-24);
}
function tick(room, now, connected, nav, roll, elapsed = stepMs) {
  const dt = elapsed / 1000;
  const actors = Object.values(room.actors);
  for (const a of actors) {
    a.connected = !!connected(a.id) && !a.leftAt;
    a.hero.moving = 0;
    if (a.battle.hp <= 0 && a.diedAt != null) {
      a.battle.respawn = Math.max(0, (a.diedAt + R.policy.respawnSeconds * 1000 - now) / 1000);
      if (a.connected && !a.battle.respawn) respawn(a, nav, now);
    }
    for (const key of ['slow', 'hakiDebuff', 'empRemaining', 'stunRemaining']) if (a.control[key] > 0) a.control[key] = Math.max(0, a.control[key] - dt);
    for (const key of targetTimers) if (a.control[key]?.remaining > 0) a.control[key].remaining = Math.max(0, a.control[key].remaining - dt);
    syncHeroEffects(a);
    breakProtectionForAction(a);
  }
  const alive = actors.filter(a => a.battle.hp > 0 && !a.leftAt);
  const contextualStats = new Map(alive.map(a => [a.id, combatStats(a, now)]));
  const views = new Map(alive.map(a => [a.id, view(a, now, contextualStats.get(a.id))]));
  const nestedFields = new Map([...views].map(([id, value]) => [id, Object.keys(value).filter(key => value[key] && typeof value[key] === 'object')]));
  const copyView = id => {
    const copy = {...views.get(id)};
    for (const key of nestedFields.get(id)) copy[key] = structuredClone(copy[key]);
    return copy;
  };
  const impacts = new Map(), heals = [], pushes = new Map(), changedEffects = [];
  function enqueue(sourceActor, target, amount, physical, queue, meta) {
    const victim = room.actors[target?.id];
    if (!victim || victim.factionId === sourceActor.factionId || victim.leftAt || victim.battle.hp <= 0 || victim.protectedUntil > now || !Number.isFinite(amount) || amount <= 0) return 0;
    sourceActor.protectedUntil = 0;
    if (!queue.has(victim.id)) queue.set(victim.id, []);
    queue.get(victim.id).push({amount, source: views.get(sourceActor.id) || view(sourceActor, now), physical: physical ?? (sourceActor.classId !== 'healer' && sourceActor.classId !== 'strategist'), lifesteal: positive(meta?.lifesteal)});
    return Math.min(amount, victim.battle.hp);
  }
  const hooks = (a, queue) => ({
    spawn: point(nav, a.factionId, a.spawnIndex), respawnSeconds: R.policy.respawnSeconds,
    // The original talent ticker owns poison math. Target status timers already
    // advance once above; a temporary view hides just those timers while writes
    // to poison/freeze fields still reach the canonical target proxy.
    talentTargets(enemies) {
      return enemies.filter(m => m.talentPoison?.sourceId === a.id || m.clonePoison?.sourceId === a.id)
        .map(m => new Proxy(m, {get(target, key) { return targetTimers.has(key) ? undefined : Reflect.get(target, key); }}));
    },
    hit(target, amount, slow, physical, meta) {
      if (slow > 0) target.slow = Math.max(positive(target.slow), slow);
      return enqueue(a, target, amount, physical, queue, meta);
    },
    received(source, amount) { recordDamage(room, a, source, amount, now, views.get(a.id)?.maxHP || a.stats.maxHP); },
    // Allies are temporary views. Their actual restoration is credited only
    // after the shared queue clamps all simultaneous healers to current HP.
    healed(amount, details = {}) {
      if (details.targetId && details.targetId !== a.id) return;
      healCredit(a, a, amount, views.get(a.id)?.maxHP || a.maxHp, now, details.reason);
    },
  });
  for (const a of alive) {
    const b = a.battle;
    const priorHero = structuredClone(a.hero);
    b.mobs = alive.filter(other => other.factionId !== a.factionId && !(other.protectedUntil > now)).map(other => {
      const target = copyView(other.id);
      for (const key of ownedDots) if (target[key]?.sourceId !== a.id) delete target[key];
      return target;
    });
    if (!a.connected) continue;
    if (a.targetLocked && !b.mobs.some(m => m.id === b.targetId && room.actors[m.id]?.connected !== false)) {
      b.targetId = null; b.auto = false; b.autoRoute = null; a.autoEnabled = false;
    }
    const provoked = a.control.partyTaunt;
    if (provoked?.until > now && b.mobs.some(m => m.id === provoked.targetId)) b.targetId = provoked.targetId;
    const allies = alive.filter(other => other.factionId === a.factionId && other.id !== a.id).map(other => ({id: other.id, b: {hp: views.get(other.id).hp}, hero: {...other.hero}, stats: {...contextualStats.get(other.id)}}));
    const ownAuto = b.auto;
    const cannotMove = immobilized(a, now), manual = !!a.manualPath?.length;
    if (controlled(a, now) || attackBlocked(a, now)) {
      b.auto = false;
      const fruitJob = b.fruit?.job && !actionPolicy.cleansesControl(a.fruitId, String(b.fruit.job.key));
      if (b.pending || b.skillJob || fruitJob) b.peerPoseFloor = b.seq;
      b.pending = null; b.skillJob = null;
      if (fruitJob) { b.fruit.job = null; b.fruit.castVisual = null; }
    }
    const context = movementContext({...a, combatMode: 'pvp', stats: a.stats,
      now, dt, nav, rng: roll, allies, manualMovementDuringActions: true, manualPath: cannotMove ? [] : a.manualPath,
      shared: {actorId: a.id, owns: () => false}, pvp: {...hooks(a, impacts), lockTarget: !!a.targetLocked,
        // The manual route owns the whole tick, including arrival. Automatic
        // attacks stay enabled, but cannot add chase or kiting movement.
        position: () => manual || cannotMove}}, a, now);
    if (now >= (b.warHakiAt || 0)) {
      b.warHakiAt = now + 1000;
      if (b.haki?.unlocked) {
        if (b.haki.auto && b.hakiRuntime?.active !== b.haki.auto) E.hakiToggle(b, b.haki.auto);
        const cast = E.hakiCast(b, context);
        if (cast.ok) b.hakiRuntime.kingOrigin = {x: a.hero.x, y: a.hero.y, radius: H.progression.effects(E.hakiGame(b), 'conqueror').radius};
      }
    }
    if (!b.warFormReady) { b.warFormReady = true; if (a.fruitId) E.fruitTransform(b, true, context); }
    const ownedMotion = !!(b.fruit?.effects.genie || b.fruit?.effects.action || b.fruit?.effects.dash);
    let expectedWalk = null;
    if (b.fruit?.job && (b.fruit.job.impactAt ?? 0) <= now) {
      expectedWalk = {x: a.hero.x, y: a.hero.y};
      if (!ownedMotion && !(b.weeklyFrozenUntil > now) && context.manualPath?.length && now >= (a.manualStart || 0))
        nav.follow(expectedWalk, context.manualPath.map(p => ({...p})), E.combatStats(b, context).moveSpeed, Math.min(dt, (now - (a.manualStart || 0)) / 1000));
    }
    const result = E.step(b, context);
    const dx = a.hero.x - priorHero.x, dy = a.hero.y - priorHero.y;
    if (Math.hypot(dx, dy) > .01) {
      a.hero.moving = 1; a.walkedAt = now;
      if (ownedMotion || b.fruit?.effects.action || b.fruit?.effects.dash || expectedWalk && Math.hypot(a.hero.x - expectedWalk.x, a.hero.y - expectedWalk.y) > .01)
        a.motionDiscontinuity = true;
    }
    breakProtectionForAction(a);
    persistTargetEffects(room, [{...a.hero, id: a.id}], [{...priorHero, id: a.id}], now);
    b.auto = ownAuto;
    const hpUsed = result.potionsUsed || 0, enUsed = result.manaPotionsUsed || 0;
    a.potions = Math.max(0, positive(a.potions) - hpUsed);
    a.manaPotions = Math.max(0, positive(a.manaPotions) - enUsed);
    a.potionsUsed += hpUsed; a.manaPotionsUsed += enUsed;
    a.consumedPotions.health += hpUsed; a.consumedPotions.energy += enUsed;
    for (const ally of allies) {
      const amount = ally.b.hp - views.get(ally.id).hp;
      if (amount > 0) heals.push({sourceId: a.id, targetId: ally.id, amount});
    }
    for (const m of b.mobs) {
      const prior = views.get(m.id);
      if (m.x !== prior.x || m.y !== prior.y) {
        const push = pushes.get(m.id) || {x: 0, y: 0};
        pushes.set(m.id, {x: push.x + m.x - prior.x, y: push.y + m.y - prior.y});
      }
      for (const key of new Set([...Object.keys(prior), ...Object.keys(m)])) {
        // Hiding another player's DoT is not deletion. A newly applied effect
        // takes its actual caster as owner and replaces the old effect normally.
        const before = ownedDots.has(key) && prior[key]?.sourceId !== a.id ? undefined : prior[key];
        if (effects.test(key) && JSON.stringify(m[key]) !== JSON.stringify(before)) changedEffects.push({id: m.id, key, value: m[key], prior: before, sourceId: a.id});
      }
    }
    if (b.hp <= 0) markDeath(a, now);
  }
  for (const {id, key, value, prior, sourceId} of changedEffects) {
    applyEffect(room.actors[id], key, value, prior, sourceId);
    syncHeroEffects(room.actors[id]);
  }
  for (const heal of heals) {
    const target = room.actors[heal.targetId], source = room.actors[heal.sourceId];
    if (target.battle.hp <= 0 || target.factionId !== source.factionId) continue;
    const maxHP = combatStats(target, now).maxHP, amount = Math.min(heal.amount, Math.max(0, maxHP - target.battle.hp));
    target.battle.hp += amount;
    E.recordRecovery(target.battle, 'heal', amount, now);
    healCredit(source, target, amount, maxHP, now, 'skill');
  }
  // Incoming damage reuses fruit, Haki and talent defenses. A second bounded pass
  // resolves counters without allowing a reflection loop or duplicate health loss.
  let queue = impacts;
  for (let pass = 0; pass < 2 && queue.size; pass++) {
    const counters = new Map();
    for (const a of alive) {
      if (a.battle.hp <= 0 || a.protectedUntil > now) continue;
      for (const impact of queue.get(a.id) || []) {
        if (a.battle.hp <= 0) break;
        const pvp = hooks(a, counters);
        pvp.received = (source, amount) => {
          recordDamage(room, a, source, amount, now, views.get(a.id)?.maxHP || a.stats.maxHP);
          const attacker = room.actors[source?.id];
          if (attacker?.battle.hp > 0 && impact.lifesteal > 0) {
            const stats = combatStats(attacker, now), maxHP = stats.maxHP;
            const nominal = Balance.healingAmount(positive(amount) * impact.lifesteal, {...attacker, combatMode: 'pvp'}, stats, {kind: 'lifesteal', ignoreEfficiency: true});
            const restored = Math.min(nominal, Math.max(0, maxHP - attacker.battle.hp));
            attacker.battle.hp += restored;
            E.recordRecovery(attacker.battle, 'heal', restored, now);
            healCredit(attacker, attacker, restored, maxHP, now, 'fruit');
          }
        };
        if (pass) pvp.hit = () => 0;
        pvp.impacts = [impact];
        E.step(a.battle, {...a, combatMode: 'pvp', dt: 0, now, nav, rng: roll, shared: {actorId: a.id, owns: () => false}, pvp});
        if (a.battle.hp <= 0) markDeath(a, now);
      }
    }
    queue = counters;
  }
  for (const a of actors) {
    const push = pushes.get(a.id);
    if (push && a.battle.hp > 0) {
      const next = {x: a.hero.x + push.x, y: a.hero.y + push.y};
      if (nav.walkable(next.x, next.y) && nav.projectileClear(a.hero, next)) {
        if (Math.hypot(push.x, push.y) > .01) a.motionDiscontinuity = true;
        Object.assign(a.hero, next);
      }
    }
    combatStats(a, now);
    a.battle.mobs = [];
  }
}
function step(room, end, connected = () => true, options = {}) {
  if (room.phase !== 'active') return room;
  if (!Number.isFinite(end) || !Number.isFinite(room.tick) || end < room.tick) throw new RangeError('Invalid God Valley battle clock');
  const until = Math.min(end, room.endsAt);
  if (until - room.tick > 5000) throw new Error('God Valley simulation delayed more than five seconds');
  const nav = navigation(options.nav), roll = options.rng || random;
  for (const actor of Object.values(room.actors)) {
    if (actor.battle.rulesHash !== E.rulesHash) E.upgradeBalance(actor.battle);
    combatStats(actor, room.tick);
    if (until > room.tick) actor.motionDiscontinuity = false;
  }
  while (room.tick < until) { const elapsed = Math.min(stepMs, until - room.tick); room.tick += elapsed; tick(room, room.tick, connected, nav, roll, elapsed); }
  if (room.tick >= room.endsAt) for (const actor of Object.values(room.actors)) E.flushRecovery(actor.battle, room.tick, {force: true});
  return room;
}
module.exports = {create, step, targets, persistTargetEffects, breakProtectionForAction, combatStats, motion, controlled, immobilized, attackBlocked};
