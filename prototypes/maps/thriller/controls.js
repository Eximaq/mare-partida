/* Preview-only movement and camera. Uses the game's navigation and never saves. */
'use strict';
((root) => {
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const movement = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);

  function create({worlds = root.MareLateArchipelago?.worlds, Navigation = root.MareWorld?.Navigation, width = 1366, height = 900, reducedMotion = false} = {}) {
    const destinations = Object.values(worlds || {}).filter(world => world.spec.region === 'thriller-bark');
    if (destinations.length !== 4 || !Navigation) throw new Error('A navegação de Thriller Bark está indisponível.');
    let selected, map, navigation, encounters;
    const held = new Set(), navigationCache = new Map();
    const state = {time: 0, ambient: !reducedMotion, reducedMotion, zoom: 1, overview: false, minimap: width > 600, paused: false, destinationId: 'thriller-bark-01', route: [], destination: null, lastRouteResult: null};
    const hero = {...worlds['thriller-bark-01'].spec.spawn, dir: 'south', walking: false};
    const viewport = {width, height};
    const camera = {x: 0, y: 0, width, height, zoom: 1};
    const goals = worlds['thriller-bark-01'].map.navigationGoals;
    const goal = id => goals.find(point => point.id === id);
    const locations = {
      entrada: {...hero, title: 'Entrada de Thriller Bark'},
      cemiterio: {...goal('graveyard'), title: 'Cemitério'},
      mansao: {...goal('hogback'), title: 'Mansão de Hogback'},
      jardim: {...goal('garden'), title: 'Jardim de Perona'}
    };

    function updateCamera(dt = 0, snap = false) {
      if (state.overview) {
        camera.zoom = Math.min(Math.max(1, viewport.width - 28) / map.width, Math.max(1, viewport.height - 120) / map.height);
        camera.width = viewport.width / camera.zoom;
        camera.height = viewport.height / camera.zoom;
        camera.x = (map.width - camera.width) / 2;
        camera.y = (map.height - camera.height) / 2;
        return;
      }
      camera.zoom = state.zoom;
      camera.width = viewport.width / state.zoom;
      camera.height = viewport.height / state.zoom;
      const x = camera.width >= map.width ? (map.width - camera.width) / 2 : clamp(hero.x - camera.width * .5, 0, map.width - camera.width);
      const y = camera.height >= map.height ? (map.height - camera.height) / 2 : clamp(hero.y - camera.height * .58, 0, map.height - camera.height);
      const blend = snap ? 1 : 1 - Math.exp(-Math.max(0, dt) * 10);
      camera.x += (x - camera.x) * blend;
      camera.y += (y - camera.y) * blend;
    }
    function clearMovement() {
      held.clear(); state.route = []; state.destination = null; hero.walking = false;
    }
    function selectDestination(id) {
      const next = destinations.find(world => world.spec.id === id);
      if (!next) return false;
      clearMovement(); selected = next; state.destinationId = id;
      if (!navigationCache.has(id)) {
        const ownMap = {...next.map, colliders: next.map.colliders.map(p => ({...p}))};
        navigationCache.set(id, new Navigation(ownMap, 16));
      }
      navigation = navigationCache.get(id); map = navigation.map;
      encounters = next.slots.map(slot => ({...slot, monster: next.spec.monster, level: next.spec.level}));
      if (!navigation.walkable(hero.x, hero.y)) Object.assign(hero, next.spec.spawn);
      updateCamera(0, true);
      return true;
    }
    function resize(w, h) {
      if (![w, h].every(Number.isFinite) || w <= 0 || h <= 0) return false;
      viewport.width = w; viewport.height = h; updateCamera(0, true); return true;
    }
    function setZoom(value) {
      if (Number.isFinite(value)) state.zoom = clamp(Math.round(value * 20) / 20, .9, 1.1);
      state.overview = false; updateCamera(0, true); return state.zoom;
    }
    function overview(value = !state.overview) { state.overview = !!value; updateCamera(0, true); return state.overview; }
    function setMinimap(value = !state.minimap) { state.minimap = !!value; return state.minimap; }
    function setAmbient(value) { state.ambient = !!value && !state.reducedMotion; return state.ambient; }
    function setReducedMotion(value) { state.reducedMotion = !!value; if (value) state.ambient = false; }
    function setPaused(value) { state.paused = !!value; if (value) clearMovement(); }
    function hold(code, down) { if (!movement.has(code)) return false; if (down) held.add(code); else held.delete(code); return true; }
    function visit(id) {
      const requested = locations[id];
      if (!requested) return false;
      const point = navigation.nearest(requested);
      if (!point) return false;
      clearMovement(); Object.assign(hero, point, {dir: 'south'}); state.overview = false; updateCamera(0, true); return true;
    }
    function goTo(x, y) {
      const requested = x && typeof x === 'object' ? {x: Number(x.x), y: Number(x.y)} : {x: Number(x), y: Number(y)};
      if (![requested.x, requested.y].every(Number.isFinite)) return {ok: false, reason: 'invalid-point'};
      if (requested.x < 0 || requested.y < 0 || requested.x > map.width || requested.y > map.height) return {ok: false, reason: 'outside-map'};
      const route = navigation.path(hero, requested);
      if (!route.length) return state.lastRouteResult = {ok: false, requested, reason: 'no-path'};
      held.clear(); state.route = route; state.destination = {...route.at(-1)}; state.overview = false; updateCamera(0, true);
      return state.lastRouteResult = {ok: true, requested, target: {...state.destination}, steps: route.length};
    }
    function step(dt) {
      if (state.paused) return;
      dt = Number.isFinite(dt) ? clamp(dt, 0, .1) : 0;
      state.time += dt;
      const before = {x: hero.x, y: hero.y};
      const dx = Number(held.has('KeyD') || held.has('ArrowRight')) - Number(held.has('KeyA') || held.has('ArrowLeft'));
      const dy = Number(held.has('KeyS') || held.has('ArrowDown')) - Number(held.has('KeyW') || held.has('ArrowUp'));
      if (dx || dy) {
        state.route = []; state.destination = null; state.overview = false;
        const length = Math.hypot(dx, dy); navigation.move(hero, dx / length * 210 * dt, dy / length * 210 * dt);
      } else if (state.route.length) {
        navigation.follow(hero, state.route, 210, dt);
        if (!state.route.length) state.destination = null;
      }
      const mx = hero.x - before.x, my = hero.y - before.y;
      hero.walking = Math.hypot(mx, my) > .01;
      if (hero.walking) hero.dir = Math.abs(mx) > Math.abs(my) ? (mx < 0 ? 'west' : 'east') : (my < 0 ? 'north' : 'south');
      updateCamera(dt);
      return {x: hero.x, y: hero.y, walking: hero.walking};
    }
    function screenToWorld(x, y) { return {x: camera.x + x / camera.zoom, y: camera.y + y / camera.zoom}; }
    selectDestination(state.destinationId);
    return {state, hero, camera, viewport, locations, destinations: destinations.map(world => world.spec), resize, setZoom, overview, setMinimap, setAmbient, setReducedMotion, setPaused, hold, clearMovement, selectDestination, visit, goTo, step, screenToWorld,
      get map() {return map;}, get navigation() {return navigation;}, get spec() {return selected.spec;}, get encounters() {return encounters;}};
  }
  root.MareThrillerPreviewControls = {create};
  if (typeof module !== 'undefined') module.exports = root.MareThrillerPreviewControls;
})(globalThis);
