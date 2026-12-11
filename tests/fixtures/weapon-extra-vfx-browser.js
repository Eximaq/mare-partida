'use strict';
// Browser-only fixture. Production consumers and their real WebP decoders are
// exercised directly; the fixture never advances combat or fabricates hits.
(() => {
  const weaponStyles = [
    'wind-shot', 'corsair-shot', 'horizon-shot', 'celestial-shot',
    'iron-impact', 'pacifista-shot', 'hydraulic-impact', 'seraphim-shot',
    'monsoon-shot', 'thunder-shot', 'crimson-shot', 'calamity-shot',
    'drum-shot', 'sakura-shot', 'tides-shot', 'miracle-shot',
  ];
  const extraCases = [
    ['talent:meteor', 'Cataclismo · meteoro'],
    ['talent:lightning', 'Cataclismo · relâmpago'],
    ['talent:ice', 'Cataclismo · gelo'],
    ['talent:emp', 'Pulso EMP'],
    ['talent:guardianAngel', 'Anjo Guardião'],
    ['talent:immortal', 'Imortal'],
    ['talent:energyShield', 'Escudo de Energia'],
    ['talent:gravity', 'Singularidade · campo'],
    ['talent:burnLine', 'Canhão Orbital · fogo residual'],
    ['weekly:kizaru:light-flight', 'Kizaru · chuva de luz'],
    ['weekly:kizaru:chain-light', 'Kizaru · salto luminoso'],
    ['weekly:aokiji:frozen-shell', 'Aokiji · congelamento'],
  ];
  const probe = document.querySelector('#probe');
  const ctx = probe.getContext('2d', { willReadFrequently: true });
  const quality = innerWidth < 720 ? 'mobile' : 'desktop';
  const freeze = value => {
    if (value && typeof value === 'object') {
      Object.freeze(value);
      Object.values(value).forEach(freeze);
    }
    return value;
  };
  function measure(context = ctx) {
    const { width, height } = context.canvas;
    const pixels = context.getImageData(0, 0, width, height).data;
    let visible = 0, core = 0, hash = 2166136261;
    let minX = width, minY = height, maxX = -1, maxY = -1;
    for (let i = 0; i < pixels.length; i++) {
      hash = Math.imul(hash ^ pixels[i], 16777619) >>> 0;
      if (i % 4 !== 3 || pixels[i] === 0) continue;
      visible++;
      if (pixels[i] <= 16) continue;
      core++;
      const p = (i - 3) / 4, x = p % width, y = Math.floor(p / width);
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
    return { visible, core, hash, bounds: core ? { minX, minY, maxX, maxY } : null };
  }
  const clear = () => ctx.clearRect(0, 0, probe.width, probe.height);
  const begin = (value = quality) => MareSkillRemake.beginFrame({ quality: value });
  function weapon(style, angle = 0, age = .225, phase = 'flight') {
    const definition = MareWeaponProjectileData.styles[style];
    return freeze({
      kind: definition.kind, weaponStyle: style, mode: definition.mode,
      phase, x: 210, y: 210, origin: { x: 17, y: 19 },
      angle, age, elapsed: age * 1000, attackSeq: 71, targetId: 'confirmed-target',
      damage: 987, cooldown: 1.4,
    });
  }
  function origin(angle) {
    return freeze({ x: 210 - Math.cos(angle) * 140, y: 210 - Math.sin(angle) * 140 });
  }
  function paintWeapon(style, { angle = 0, age = .225, phase = 'flight', repeat = 1 } = {}) {
    const shot = weapon(style, angle, age, phase), from = origin(angle);
    const before = JSON.stringify({ shot, from });
    begin(); clear();
    let accepted;
    for (let i = 0; i < repeat; i++) accepted = MareClassWeaponVfx.projectile(ctx, shot, { origin: from });
    return { accepted, ...measure(), statePreserved: before === JSON.stringify({ shot, from }), stats: MareSkillRemake.stats() };
  }
  function caseState(binding) {
    if (binding === 'talent:gravity') return freeze({ fields: [{ kind: 'gravity', x: 210, y: 270, radius: 180, remaining: 1.8, damage: 987 }] });
    if (binding === 'talent:burnLine') return freeze({ fields: [{ kind: 'burnLine', from: { x: 75, y: 280 }, to: { x: 345, y: 280 }, remaining: 3.7, damage: 987 }] });
    if (binding === 'weekly:aokiji:frozen-shell') return freeze({ x: 210, y: 290, hp: 1420, frozenUntil: 1000 });
    if (binding.startsWith('weekly:kizaru:')) return freeze({
      id: 'kizaru', source: 'weekly-boss', weeklyAdmiralVersion: 1,
      weeklyBossId: 'kizaru', alive: true, x: 80, y: 270, hp: 300000,
      action: { startedAt: -750, impactAt: 0, origin: { x: 210, y: 270 },
        geometry: binding.endsWith('chain-light') ? { kind: 'chain' } : { kind: 'circle', center: { x: 210, y: 270 }, radius: 58 },
        hops: [{ from: { x: 75, y: 270 }, to: { x: 345, y: 270 } }],
      },
    });
    return freeze({ kind: binding.split(':')[1], x: 210, y: 290, damage: 987, sequence: 19 });
  }
  function drawCase(context, binding, state, elapsed, value = quality) {
    if (binding === 'talent:gravity' || binding === 'talent:burnLine') return MareExtraCombatVfx.drawFields(context, state, { elapsedMs: elapsed, quality: value });
    if (binding === 'weekly:aokiji:frozen-shell') return MareWeeklyAdmiralArt.frozen(context, state, 105, state.frozenUntil, elapsed);
    if (binding.startsWith('weekly:kizaru:')) return MareWeeklyAdmiralArt.vfx(context, state, 'front', elapsed, false);
    return MareExtraCombatVfx.drawTrigger(context, state, { elapsedMs: elapsed, durationMs: 550 });
  }
  function paintExtra(binding, { elapsed = 175, repeat = 1, value = quality } = {}) {
    const state = caseState(binding), before = JSON.stringify(state);
    begin(value); clear();
    for (let i = 0; i < repeat; i++) drawCase(ctx, binding, state, elapsed, value);
    return { ...measure(), statePreserved: before === JSON.stringify(state), stats: MareSkillRemake.stats() };
  }
  function guard(result, label, failures, authored = true) {
    if (!result.visible) failures.push(label + ': no visible pixels');
    if (!result.statePreserved) failures.push(label + ': changed confirmed combat state');
    if (authored && !result.stats.draws) failures.push(label + ': authored atlas was not painted');
    if (result.stats.decodedBytes + result.stats.reservedBytes > result.stats.maxDecodedBytes) failures.push(label + ': exceeded decoded memory budget');
  }
  async function runWeapons() {
    const failures = [], samples = [];
    for (const style of weaponStyles) {
      begin();
      if (!(await MareWeaponProjectileArt.preload([style]))[0]) { failures.push(style + ': decode'); continue; }
      const first = paintWeapon(style, { age: .025 }), second = paintWeapon(style, { age: .325 });
      guard(first, style + ': first frame', failures); guard(second, style + ': second frame', failures);
      if (first.hash === second.hash) failures.push(style + ': frozen animation');
      const rotations = [];
      for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        const result = paintWeapon(style, { angle }), from = origin(angle), b = result.bounds;
        guard(result, style + ': angle ' + angle, failures);
        if (MareWeaponProjectileData.styles[style].kind === 'cyborg' && b) {
          const horizontal = Math.abs(Math.cos(angle)) > .5;
          if (horizontal && (b.minX < Math.min(from.x, 210) - 2 || b.maxX > Math.max(from.x, 210) + 2 || b.minY < 199 || b.maxY > 221)) failures.push(style + ': beam outside its horizontal origin-endpoint segment');
          if (!horizontal && (b.minY < Math.min(from.y, 210) - 2 || b.maxY > Math.max(from.y, 210) + 2 || b.minX < 199 || b.maxX > 221)) failures.push(style + ': beam outside its vertical origin-endpoint segment');
        }
        rotations.push({ angle, bounds: b });
      }
      const waiting = paintWeapon(style, { phase: 'waiting', age: .325 });
      guard(waiting, style + ': waiting', failures);
      if (waiting.hash !== second.hash) failures.push(style + ': waiting changed the existing projectile clock');
      const done = paintWeapon(style, { phase: 'done' });
      if (done.visible || done.stats.draws) failures.push(style + ': completed projectile remained visible');
      samples.push({ style, frames: [first.hash, second.hash], rotations, statePreserved: true });
    }
    return { failures, samples };
  }
  async function runExtras() {
    const failures = [], samples = [];
    for (const [binding, label] of extraCases) {
      begin();
      if (!(await MareSkillRemake.preload([binding]))[0]) { failures.push(binding + ': decode'); continue; }
      const times = binding.endsWith('light-flight') ? [-140, -80] : binding.endsWith('chain-light') ? [32, 96] : binding.endsWith('frozen-shell') ? [500, 525] : [175, 350];
      const first = paintExtra(binding, { elapsed: times[0] }), second = paintExtra(binding, { elapsed: times[1] });
      guard(first, binding + ': first frame', failures); guard(second, binding + ': second frame', failures);
      if (first.hash === second.hash) failures.push(binding + ': frozen animation');
      if (binding.startsWith('talent:') && !['talent:gravity', 'talent:burnLine'].includes(binding)) {
        const expired = paintExtra(binding, { elapsed: 550 });
        if (expired.visible || expired.stats.draws) failures.push(binding + ': expired activation remained visible');
      }
      if (binding.endsWith('frozen-shell')) {
        const expired = paintExtra(binding, { elapsed: 1000 });
        if (expired.visible || expired.stats.draws) failures.push(binding + ': thawed actor still has ice');
      }
      if (binding === 'talent:gravity' || binding === 'talent:burnLine') {
        const expired = paintExtra(binding, { elapsed: 4000 });
        if (expired.visible || expired.stats.draws) failures.push(binding + ': expired field remained visible');
      }
      samples.push({ binding, label, frames: [first.hash, second.hash], bounds: second.bounds, statePreserved: true });
    }
    // The chain must follow all four authoritative hop directions.
    begin(); await MareSkillRemake.preload(['weekly:kizaru:chain-light']);
    for (const endpoint of [{ x: 350, y: 250 }, { x: 70, y: 250 }, { x: 210, y: 110 }, { x: 210, y: 390 }]) {
      const state = structuredClone(caseState('weekly:kizaru:chain-light'));
      state.action.hops = [{ from: { x: 210, y: 250 }, to: endpoint }]; freeze(state);
      const before = JSON.stringify(state); begin(); clear();
      MareWeeklyAdmiralArt.vfx(ctx, state, 'front', 96, false);
      const result = { ...measure(), stats: MareSkillRemake.stats(), statePreserved: before === JSON.stringify(state) };
      guard(result, 'Kizaru hop ' + JSON.stringify(endpoint), failures);
      if (result.bounds) {
        const b = result.bounds;
        if (b.minX < Math.min(210, endpoint.x) - 10 || b.maxX > Math.max(210, endpoint.x) + 10 || b.minY < Math.min(211, endpoint.y - 39) - 10 || b.maxY > Math.max(211, endpoint.y - 39) + 10) failures.push('Kizaru hop escaped its confirmed segment');
      }
    }
    begin(); clear();
    MareWeeklyAdmiralArt.vfx(ctx, caseState('weekly:kizaru:chain-light'), 'back', -100, true);
    if (!measure().visible || MareSkillRemake.stats().draws) failures.push('reduced effects must preserve chain warnings without the ray texture');
    return { failures, samples };
  }
  async function runBudget() {
    const failures = [], swaps = [];
    for (const style of weaponStyles) {
      begin('economico'); await MareWeaponProjectileArt.preload([style]);
      const shot = weapon(style), from = origin(0); clear();
      MareClassWeaponVfx.projectile(ctx, shot, { origin: from });
      const stats = MareSkillRemake.stats();
      if (stats.decodedBytes + stats.reservedBytes > stats.maxDecodedBytes) failures.push(style + ': economic cache overflow');
      if (!stats.draws) failures.push(style + ': economic weapon replacement did not paint');
      swaps.push({ style, decodedBytes: stats.decodedBytes, maxDecodedBytes: stats.maxDecodedBytes, evictions: stats.evictions });
    }
    if (!MareSkillRemake.stats().evictions) failures.push('weapon swaps never exercised cache eviction');
    begin('economico'); await MareSkillRemake.preload(['talent:burnLine']); clear();
    const state = freeze({ fields: [{ kind: 'burnLine', from: { x: 35, y: 260 }, to: { x: 385, y: 260 }, remaining: 3.5 }] });
    MareExtraCombatVfx.drawFields(ctx, state, { quality: 'economico' });
    if (!measure().visible || MareSkillRemake.stats().draws > 5) failures.push('economic burn trail must remain visible with at most five instances');
    return { failures, swaps, final: MareSkillRemake.stats() };
  }
  function publicState(binding, offset = 0) {
    const kind = binding.split(':')[1], startedAt = offset + 1000;
    const state = { version: 1, at: offset + 1200, events: [], fields: [] };
    if (kind === 'gravity') state.fields.push({ id: 'gravity:17', kind, x: 210, y: 270, startedAt, until: startedAt + 2000 });
    else if (kind === 'burnLine') state.fields.push({ id: 'burnLine:17', kind, from: { x: 75, y: 280 }, to: { x: 345, y: 280 }, startedAt, until: startedAt + 4000 });
    else state.events.push({ seq: 17, kind, x: 210, y: 290, at: startedAt, durationMs: 500 });
    return freeze(state);
  }
  function paintPublic(binding, age, offset = 0, layer) {
    const state = publicState(binding, offset), before = JSON.stringify(state);
    const field = binding === 'talent:gravity' || binding === 'talent:burnLine';
    begin(); clear();
    const drawn = MareExtraCombatVfx.drawPresentation(ctx, state, offset + 1000 + age, { layer: layer || (field ? 'back' : 'front'), quality });
    return { drawn, ...measure(), statePreserved: before === JSON.stringify(state), stats: MareSkillRemake.stats() };
  }
  async function runPublicTalents() {
    const failures = [], samples = [], epoch = Date.parse('2026-12-11T12:00:00Z');
    for (const [binding, label] of extraCases.filter(([id]) => id.startsWith('talent:'))) {
      begin(); await MareSkillRemake.preload([binding]);
      const field = binding.endsWith(':gravity') || binding.endsWith(':burnLine'), age = field ? 700 : 325;
      const first = paintPublic(binding, 150, epoch), live = paintPublic(binding, age, epoch), replay = paintPublic(binding, age);
      guard(first, binding + ': public birth', failures); guard(live, binding + ': public live clock', failures); guard(replay, binding + ': recorded replay clock', failures);
      if (live.hash !== replay.hash) failures.push(binding + ': epoch and relative clocks disagree');
      if (first.hash === live.hash) failures.push(binding + ': public effect stopped animating');
      if (paintPublic(binding, age).hash !== replay.hash) failures.push(binding + ': paused replay advanced');
      if (paintPublic(binding, 150).hash !== first.hash) failures.push(binding + ': rewind restarted at another phase');
      const expired = paintPublic(binding, binding.endsWith(':gravity') ? 2000 : binding.endsWith(':burnLine') ? 4000 : 500);
      const future = paintPublic(binding, -1), wrongLayer = paintPublic(binding, age, 0, field ? 'front' : 'back');
      for (const [name, result] of [['expired', expired], ['future', future], ['wrong layer', wrongLayer]])
        if (result.visible || result.stats.draws || result.drawn) failures.push(binding + ': ' + name + ' painted');
      samples.push({ binding, label, liveHash: live.hash, replayHash: replay.hash, birthHash: first.hash, statePreserved: true,
        pausedAndRewound: true, expired: !expired.visible, bounds: live.bounds });
    }
    return { failures, samples, liveEpochMs: epoch, authenticatedCombatVerified: false };
  }
  function card(section, title, subtitle) {
    const article = document.createElement('article'), heading = document.createElement('h3'), detail = document.createElement('p'), canvas = document.createElement('canvas');
    heading.textContent = title; detail.textContent = subtitle; canvas.width = 420; canvas.height = 320;
    article.append(heading, detail, canvas); document.querySelector(section).append(article);
    return canvas.getContext('2d');
  }
  async function gallery() {
    document.querySelector('#weapons').replaceChildren(); document.querySelector('#extras').replaceChildren(); document.querySelector('#public-talents').replaceChildren();
    for (const style of weaponStyles) {
      begin(); await MareWeaponProjectileArt.preload([style]);
      const d = MareWeaponProjectileData.styles[style], c = card('#weapons', d.name, 'Item ' + d.itemId + ' · 32 quadros · ampliação 2×');
      c.save(); c.translate(210, 175); c.scale(2, 2); c.translate(-210, -210);
      const shot = weapon(style); const from = d.kind === 'cyborg' ? { x: 135, y: 210 } : origin(0);
      MareClassWeaponVfx.projectile(c, shot, { origin: from }); c.restore();
    }
    for (const [binding, label] of extraCases) {
      begin(); await MareSkillRemake.preload([binding]);
      const c = card('#extras', label, binding.startsWith('weekly:') ? 'Chefe semanal · consumidor real' : 'Talento · consumidor real');
      const t = binding.endsWith('light-flight') ? -100 : binding.endsWith('chain-light') ? 96 : binding.endsWith('frozen-shell') ? 525 : 280;
      c.save(); c.translate(0, -60);
      drawCase(c, binding, caseState(binding), t); c.restore();
    }
    for (const [binding, label] of extraCases.filter(([id]) => id.startsWith('talent:'))) {
      begin(); await MareSkillRemake.preload([binding]);
      const field = binding.endsWith(':gravity') || binding.endsWith(':burnLine'), c = card('#public-talents', label, 'Projeção pública · clocks de peers e replay');
      c.save(); c.translate(0, -60);
      MareExtraCombatVfx.drawPresentation(c, publicState(binding), field ? 1700 : 1325, { layer: field ? 'back' : 'front', quality });
      c.restore();
    }
    return { horizontalOverflow: document.documentElement.scrollWidth > innerWidth, cards: document.querySelectorAll('article').length };
  }
  window.VfxBrowserQA = { weaponStyles, extraCases, paintWeapon, paintExtra, paintPublic, runWeapons, runExtras, runBudget, runPublicTalents, gallery };
})();
