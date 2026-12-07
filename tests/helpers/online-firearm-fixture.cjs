'use strict';

// Executed in Chromium. All body/weapon/wardrobe pixels and animation clocks
// come from production modules. Only the transport and game state are fixtures.
function installFirearmFixture(role) {
  const qa = window.firearmQA = {role, trace: [], captures: [], longTasks: [], gate: null};
  const event = (kind, detail = {}) => qa.trace.push({at: performance.now(), kind, ...detail});
  new PerformanceObserver(list => {
    for (const task of list.getEntries()) qa.longTasks.push({at: task.startTime, duration: task.duration});
  }).observe({type: 'longtask'});
  performance.setResourceTimingBufferSize(4000);
  const createNative = MareReworkNativeHD.create;
  MareReworkNativeHD.create = options => {
    const native = createNative(options), prepare = native.prepareConfiguration;
    native.prepareConfiguration = async (...args) => {
      const poses = args[0].map(({player, options: pose}) => ({weapon: player.equipment.weapon?.def,
        coat: player.equipment.coat?.def, gender: player.appearance96.gender, action: pose.action, direction: pose.direction}));
      const start = performance.now();
      event('prepare-start', {poses});
      try {
        const bundle = await prepare.apply(native, args);
        const gate = qa.gate;
        if (gate && !gate.hit && poses.some(p => p.weapon === gate.weapon && p.direction === gate.direction && p.action === 'attack')) {
          gate.hit = true;
          event('held-real-bundle', {poses});
          await gate.promise;
          event('released-real-bundle', {poses});
        }
        event('prepare-end', {poses, duration: performance.now() - start, coverage: bundle.coverage});
        return bundle;
      } catch (error) {
        event('prepare-error', {poses, duration: performance.now() - start, message: error.message});
        throw error;
      }
    };
    return native;
  };
  let core;
  const makeCore = async () => {
    core?.retainPeers(new Set());
    core?.clearWorldVisual();
    core = MarePaperDoll96Lobby.create({baseURL: location.href, sharedLobby: role === 'observer'});
    await core.ready;
    if (core.snapshot().state !== 'ready') throw Error('Native release failed: ' + JSON.stringify(core.snapshot().errors));
    return core;
  };
  qa.ready = makeCore();
  const player = spec => ({id: 'confirmed-firearm-owner', name: 'Personagem observado', classId: spec.classId || 'gunner',
    factionId: 'pirate', level: 100, hp: 1000, maxHP: 1000, energy: 100, maxEnergy: 100,
    appearance96: MareCharacterAppearance.normalize({gender: spec.gender, skinColor: spec.skinColor || 'light', hairColor: 'black'}),
    equipment: Object.fromEntries(Object.entries({weapon: spec.weapon, ...spec.outfit,
      ...(spec.skin ? {visual_completo: spec.skin} : {})}).map(([key, def]) => [key, {def}]))});
  const options = (spec, action = spec.action || 'attack') => ({action, direction: spec.direction || 'north', weaponless: !!spec.weaponless, consumer: 'world'});
  const bounded = async promise => {
    let timer;
    try {return await Promise.race([promise, new Promise((_, reject) => {timer = setTimeout(() => reject(Error('Real pose preparation exceeded 90 seconds')), 90000);})]);}
    finally {clearTimeout(timer);}
  };
  qa.prepare = async (spec, action = spec.action || 'attack') => {
    await qa.ready;
    const actor = player(spec), pose = options(spec, action), started = performance.now();
    // game.js registers the local player's directional plan before drawing.
    // This also owns the class-skin warmup and its pending-action indicator.
    if (role === 'owner') core.primeWorldVisual(actor, {direction: pose.direction, actions: [{action: pose.action, weaponless: pose.weaponless}]});
    if (spec.skin) {
      await bounded((async () => {
        const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
        const ctx = canvas.getContext('2d');
        for (;;) {
          const loaded = await MareVisualCompletoRenderer.prepare(actor, pose);
          if (role === 'owner') core.draw(ctx, actor, {...pose, action: 'idle', x: 128, y: 194});
          if (loaded && (role !== 'owner' || (spec.skin === 187 || MareVisualCompletoRenderer.worldReady(actor)) && MareVisualCompletoRenderer.combatReady(actor, pose))) break;
          await new Promise(requestAnimationFrame);
        }
      })());
      return {state: 'ready', duration: performance.now() - started, skin: spec.skin, skinState: MareVisualCompletoRenderer.snapshot()};
    }
    const entry = core.requestWorldVisual(actor, pose, {publish: role === 'owner', peer: role === 'observer'});
    await bounded(entry.promise);
    const result = {state: entry.state, error: entry.error, reason: entry.reason,
      duration: performance.now() - started, coverage: entry.bundle?.coverage || []};
    event('pose-ready', {spec, action, ...result});
    return result;
  };
  function frame(spec, action, progress, timing, clipStartedAt) {
    const actor = player(spec), canvas = document.querySelector('#worldCanvas'), ctx = canvas.getContext('2d', {willReadFrequently: true});
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const pose = {...options(spec, action), x: 128, y: 194, time: progress, progress: action === 'walk' ? null : progress,
      timing, clipStartedAt, scene: 'battlefield'};
    const begin = performance.now(), drawn = role === 'owner' ? core.draw(ctx, actor, pose) : core.drawPeer(ctx, actor, pose);
    const drawMs = performance.now() - begin;
    const displayed = spec.skin ? MareVisualCompletoRenderer.snapshot().last : role === 'owner'
      ? {...core.worldVisual()?.displayed, coverage: core.worldVisual()?.coverage}
      : core.peerVisual().displayed.find(p => p.id === actor.id);
    const bytes = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0, minX = canvas.width, minY = canvas.height, maxX = -1, maxY = -1;
    for (let p = 3; p < bytes.length; p += 4) if (bytes[p]) {
      count++; const i = (p - 3) / 4, x = i % canvas.width, y = Math.floor(i / canvas.width);
      minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
    }
    const captured = {spec, action, progress, drawn, drawMs, displayed, pixelCount: count,
      bounds: [minX, minY, maxX, maxY], png: canvas.toDataURL('image/png')};
    qa.captures.push({...captured, png: undefined});
    document.querySelector('#label').textContent = role + ' | ' + spec.gender + ' | W' + spec.weapon +
      ' | ' + (spec.direction || 'north') + ' | ' + action + ' ' + progress.toFixed(2) +
      ' | ' + JSON.stringify(spec.outfit) + (spec.skin ? ' | skin ' + spec.skin : '');
    return captured;
  }
  qa.frame = (spec, action, progress) => frame(spec, action, progress, null, 1234);
  qa.shots = async (spec, repeats = 2) => {
    const epoch = Date.parse('2026-12-05T17:10:00Z'), delay = 850, duration = 1;
    const remote = MareOnlineGameUI.createPeerAttackPresentation(delay), captures = [], clocks = [];
    remote.update([], new Date(epoch).toISOString(), 0);
    let impacts = 0;
    for (let shot = 0; shot < repeats; shot++) {
      const started = 100 + shot * 1200;
      const attack = {startedAt: epoch + started, duration, direction: spec.direction || 'north', weaponless: !!spec.weaponless};
      if (spec.weaponless) {
        const directions = {north: 'back', south: 'front', east: 'right', west: 'left'};
        const cast = MareOnlineGameUI.fruitCastPose({hp: 1000, respawn: 0, area: 'fixture', fruit: {id: 'akuma_mera_mera'},
          events: [{...attack, seq: shot + 1, type: 'fruitPose', area: 'fixture', fruitId: 'akuma_mera_mera', direction: directions[attack.direction]}]}, attack.startedAt + 50);
        if (!cast?.weaponless || cast.startedAt !== attack.startedAt || cast.duration !== duration) throw Error('Confirmed fruit cast did not project its weaponless body pose');
      }
      const animation = MareCombatAnimation.create({attack: {frames: 48, fps: 24, hitFrameRatio: .45}});
      if (!animation.play('attack', {direction: attack.direction, attackDuration: duration, onImpact: () => impacts++})) throw Error('Gameplay one-shot refused fixture attack');
      const impact = {seq: shot + 1, at: attack.startedAt + 450, type: 'damage'};
      remote.update([attack], new Date(attack.startedAt + 50).toISOString(), started + 50, [impact]);
      let previous = 0, taken = 0;
      for (const phase of [.08, .42, .8]) {
        const local = animation.step((phase - previous) * duration);
        previous = phase;
        const sampleAt = started + delay + phase * duration * 1000;
        const observed = remote.sample(sampleAt);
        const timing = MareOnlineGameUI.attackVisualTiming(attack, attack.startedAt + phase * duration * 1000, duration);
        if (!observed || !timing || Math.abs(local.progress - observed.elapsed / duration) > 1e-9 || Math.abs(timing.elapsed - observed.elapsed) > 1e-9) throw Error('Owner and observer confirmed clocks diverged');
        const pose = role === 'owner' ? local : {...local, progress: observed.elapsed / duration};
        captures.push(frame(spec, spec.action || 'attack', pose.progress, pose, attack.startedAt));
        taken += remote.takeImpacts(sampleAt).length;
        if (remote.takeImpacts(sampleAt).length) throw Error('Impact presented twice');
      }
      animation.step(.21);
      const expiredAt = started + delay + 1001;
      if (remote.sample(expiredAt)) throw Error('Expired peer attack remains active');
      remote.update([attack], new Date(attack.startedAt + 1002).toISOString(), started + 1002, [impact]);
      if (remote.sample(expiredAt + 1)) throw Error('Duplicate confirmed attack restarted');
      // A late packet cannot move this peer clock back or resurrect its shot.
      remote.update([attack], new Date(attack.startedAt + 10).toISOString(), started + 10, [impact]);
      if (remote.sample(expiredAt + 2)) throw Error('Out-of-order snapshot restarted an expired attack');
      clocks.push({shot, duration, impactCount: taken, expired: true, duplicateSuppressed: true, oldSnapshotSuppressed: true});
    }
    if (impacts !== repeats || clocks.some(s => s.impactCount !== 1)) throw Error('Gameplay/observed impact counts are not exactly once');
    return {captures, clocks};
  };
  qa.armRace = async spec => {
    await qa.ready;
    await makeCore();
    let release;
    qa.gate = {weapon: spec.weapon, direction: spec.direction || 'north', hit: false,
      promise: new Promise(resolve => {release = resolve;}), release: () => release()};
    if (role === 'owner') core.primeWorldVisual(player(spec), {direction: spec.direction || 'north', actions: ['attack']});
    qa.raceOld = core.requestWorldVisual(player(spec), options(spec), {publish: role === 'owner', peer: role === 'observer'});
    return true;
  };
  qa.releaseRace = async () => {
    qa.gate.release();
    await qa.raceOld.promise;
    qa.gate = null;
  };
  qa.benchmarkPopulation = async count => {
    await qa.ready;
    const canvas = document.querySelector('#worldCanvas'), ctx = canvas.getContext('2d');
    canvas.width = 1280; canvas.height = Math.max(256, Math.ceil(count / 10) * 118 + 40);
    canvas.style.width = canvas.width + 'px'; canvas.style.height = canvas.height + 'px';
    document.querySelector('#label').textContent = count + ' entidades sintéticas · dois visuais · compositor real · um cliente';
    const actors = Array.from({length: count}, (_, index) => ({...player({gender: index % 2 ? 'feminino' : 'masculino',
      skinColor: index % 2 ? 'ebony' : 'light', weapon: 4, outfit: {coat: 151, legs: 21, boots: 9, gloves: 25}}), id: 'synthetic-' + index}));
    const start = performance.now(), samples = [], cold = [], warm = [];
    let firstAllExact = null, warmStart = null, last = start;
    const stats = rows => {
      // Chromium may deliver a queued RAF timestamp from before `start`.
      // Keep the raw sample for audit, but it is not a measured frame interval.
      const excludedNonPositiveIntervals = rows.filter(row => !(row.interval > 0)).length;
      rows = rows.filter(row => row.interval > 0);
      if (!rows.length) throw Error('No positive RAF intervals were measured');
      const quantile = (values, fraction) => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.ceil(values.length * fraction) - 1)] || 0;
      const gaps = rows.map(row => row.interval), cpu = rows.map(row => row.drawMs);
      return {frames: rows.length, excludedNonPositiveIntervals, elapsedMs: gaps.reduce((sum, value) => sum + value, 0),
        fps: rows.length * 1000 / gaps.reduce((sum, value) => sum + value, 0),
        rafP50Ms: quantile(gaps, .5), rafP95Ms: quantile(gaps, .95), rafP99Ms: quantile(gaps, .99), rafMaxMs: Math.max(...gaps),
        drawP50Ms: quantile(cpu, .5), drawP95Ms: quantile(cpu, .95), drawMaxMs: Math.max(...cpu),
        framesOver33Ms: gaps.filter(value => value > 33.34).length, framesOver50Ms: gaps.filter(value => value > 50).length,
        minDrawn: Math.min(...rows.map(row => row.drawn)), maxDrawn: Math.max(...rows.map(row => row.drawn))};
    };
    await new Promise((resolve, reject) => {
      function tick(at) {
        try {
          const started = performance.now();
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          let drawn = 0;
          for (let index = 0; index < actors.length; index++) {
            const progress = (at / 1000 + index * .037) % 1;
            drawn += Number(core.drawPeer(ctx, actors[index], {action: 'attack', direction: 'north', weaponless: false,
              x: 64 + (index % 10) * 126, y: 130 + Math.floor(index / 10) * 118, time: at / 1000, progress,
              timing: {locked: true, duration: 1, hitFrameRatio: .45, progress}, clipStartedAt: Math.floor(at / 1000), scene: 'battlefield'}));
          }
          const drawMs = performance.now() - started;
          const exact = core.peerVisual().displayed.filter(row => row.exact).length;
          const row = {at: at - start, interval: at - last, drawMs, drawn, exact}; last = at; samples.push(row);
          if (row.at <= 2000) cold.push(row);
          if (drawn === count && exact === count) firstAllExact ??= row.at;
          const pending = qa.trace.filter(row => row.kind === 'prepare-start').length - qa.trace.filter(row => row.kind === 'prepare-end' || row.kind === 'prepare-error').length;
          if (row.at > 2000 && drawn === count && exact === count && pending === 0) warmStart ??= at;
          if (warmStart !== null) warm.push(row);
          if (warmStart !== null && at - warmStart >= 2000) {resolve(); return;}
          if (at - start > 60000) throw Error('Synthetic population did not finish actual native prewarm within 60 seconds');
          requestAnimationFrame(tick);
        } catch (error) {reject(error);}
      }
      requestAnimationFrame(tick);
    });
    if (warm.some(row => row.drawn !== count || row.exact !== count)) throw Error('Warm synthetic population lost a native pose');
    return {count, distinctAppearances: Math.min(2, count), firstAllExactMs: firstAllExact,
      warmStartMs: warmStart - start, cold: stats(cold), warm: stats(warm), samples,
      longTasks: qa.longTasks.filter(task => task.at >= start)};
  };
  qa.summary = () => ({role, trace: qa.trace, longTasks: qa.longTasks, captures: qa.captures,
    core: {state: core.snapshot().state, assetRevision: core.snapshot().assetRevision, errors: core.snapshot().errors, world: core.worldVisual(), peers: core.peerVisual()},
    resources: performance.getEntriesByType('resource').filter(r => /\.(zip|png|webp|json)(?:\?|$)/.test(r.name))
      .map(r => ({path: new URL(r.name).pathname, start: r.startTime, duration: r.duration, bytes: r.transferSize}))});
}

module.exports = {installFirearmFixture};
