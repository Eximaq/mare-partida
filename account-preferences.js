'use strict';

((root) => {
  const legacyOwnerKey = 'mare-partida-preferences-owner-v1';
  const enums = {
    quality: ['high', 'low'], density: ['standard', 'compact'],
    fps: ['0', '30', '60', '120'],
    motion: ['normal', 'reduced'], chatExpanded: [null, false, true],
    tutorialStatus: ['', 'complete', 'dismissed']
  };
  let current = null;
  const listeners = new Set();

  function read(storage, key) {
    try { return JSON.parse(root[storage].getItem(key)); }
    catch { return null; }
  }
  function write(storage, key, value) {
    try {
      if (value === null) root[storage].removeItem(key);
      else root[storage].setItem(key, JSON.stringify(value));
    } catch { /* The in-memory queue still works if storage is blocked. */ }
  }
  function positions(value) {
    const entries = Object.entries(value ?? {}).filter(([key, point]) =>
      /^(desktop|portrait|landscape)\/(block|panel)\/[^\u0000-\u001f\u007f]{1,96}$/u.test(key) &&
      Number.isFinite(point?.x) && Math.abs(point.x) <= 16384 &&
      Number.isFinite(point?.y) && Math.abs(point.y) <= 16384);
    const kept = [];
    const encoder = new TextEncoder();
    // A request may carry both the old layout and new edits on the first save.
    let bytes = 0;
    for (const [key, {x, y}] of entries.slice(-192).reverse()) {
      const size = encoder.encode(JSON.stringify({[key]: {x, y}})).length;
      if (bytes + size > 24576) break;
      bytes += size;
      kept.push([key, {x, y}]);
    }
    return Object.fromEntries(kept.reverse());
  }
  function clean(value) {
    const result = {};
    for (const key of ['muted', 'effectsMuted', 'largerText', 'hudMinimized', 'skipWelcome']) {
      if (typeof value?.[key] === 'boolean') result[key] = value[key];
    }
    for (const key of ['volume', 'effectsVolume']) {
      if (Number.isFinite(value?.[key])) result[key] = Math.max(0, Math.min(1, value[key]));
    }
    for (const [key, choices] of Object.entries(enums)) {
      if (choices.includes(value?.[key])) result[key] = value[key];
    }
    if (value?.hudPositions && typeof value.hudPositions === 'object' && !Array.isArray(value.hudPositions)) {
      result.hudPositions = positions(value.hudPositions);
    }
    return result;
  }
  function snapshot() {
    return current ? {...current.preferences} : null;
  }
  function subscribe(listener) {
    listeners.add(listener);
    if (current) listener(snapshot());
  }
  function retain(state) {
    const pending = Object.keys(state.patch).length || state.initial;
    write('sessionStorage', state.key, pending ? {patch: state.patch, initial: state.initial} : null);
  }
  function schedule(state, delay) {
    clearTimeout(state.timer);
    state.timer = setTimeout(() => { if (current === state) void flush(); }, delay);
  }
  function flush() {
    const state = current;
    if (!state) return Promise.resolve();
    clearTimeout(state.timer);
    if (state.inFlight) return state.inFlight;
    if (!state.initial && !Object.keys(state.patch).length) return Promise.resolve();
    const {patch, initial} = state;
    // Clear only the exact patch that was acknowledged. Later edits stay queued.
    state.inFlight = state.api('/v1/me/preferences', {
      accountId: state.id, patch, ...(initial && {initial})
    }).then(() => {
      const remaining = {...state.patch};
      for (const key of Object.keys(patch)) {
        if (Object.is(remaining[key], patch[key])) delete remaining[key];
      }
      state.patch = remaining;
      state.initial = null;
      state.delay = 1500;
      retain(state);
      if (current === state && Object.keys(remaining).length) schedule(state, 0);
    }).catch(error => {
      const canRetry = !error.status || error.status >= 500 || error.status === 429 || error.code === 'csrf_rejected';
      if (current !== state || !canRetry) return;
      schedule(state, state.delay);
      state.delay = Math.min(state.delay * 2, 30000);
    }).finally(() => { state.inFlight = null; });
    return state.inFlight;
  }
  async function flushBeforeLogout() {
    await flush();
    const state = current;
    if (state && state.delay === 1500 && Object.keys(state.patch).length) await flush();
  }
  function disconnect() {
    clearTimeout(current?.timer);
    current = null;
  }
  function load(id, preferences, characterId, api) {
    if (!id || preferences === undefined || current?.id === id) return;
    disconnect();
    const key = 'mare-partida-preferences-pending-v1:' + id;
    const pending = read('sessionStorage', key);
    const patch = clean(pending?.patch);
    const owner = read('localStorage', legacyOwnerKey);
    let initial = pending?.initial ? clean(pending.initial) : null;
    if (!owner || owner === id) {
      if (preferences === null && !initial) {
        const journal = characterId && read('localStorage', 'kaizoku-jornal-entrada:' + characterId) === 1;
        initial = clean({
          ...read('localStorage', 'mare-partida-audio-v1'),
          ...read('localStorage', 'mare-partida-player-ui-v1'),
          ...(journal && {skipWelcome: true})
        });
        if (!Object.keys(initial).length) initial = null;
      }
      if (!owner) write('localStorage', legacyOwnerKey, id);
    }
    current = {id, key, api, patch, initial, delay: 1500, preferences: {...(preferences ?? initial), ...patch}};
    for (const listener of listeners) listener(snapshot());
    retain(current);
    if (initial || Object.keys(patch).length) schedule(current, 0);
  }
  function save(patch) {
    if (!current) return false;
    const changes = clean(patch);
    current.preferences = {...current.preferences, ...changes};
    current.patch = {...current.patch, ...changes};
    retain(current);
    schedule(current, 200);
    return true;
  }

  root.addEventListener('online', () => { void flush(); });
  root.document.addEventListener('visibilitychange', () => {
    if (root.document.hidden) void flush();
  });
  root.MareAccountPreferences = Object.freeze({load, save, snapshot, subscribe, disconnect, flush, flushBeforeLogout});
})(globalThis);
