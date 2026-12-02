'use strict';
/* Navegação e interações locais da prévia. Nenhum acesso à conta ou save do jogo. */
(() => {
  const $ = id => document.getElementById(id);
  const canvas = $('world'), ctx = canvas.getContext('2d', { alpha: false });
  const mini = $('minimap'), miniCtx = mini.getContext('2d');
  const data = window.BossPreviewMap, world = window.BossPreviewWorld, cameraProfile = window.BossPreviewCameraProfile;
  const state = { ready: false, overview: false, debug: false, dialog: null, path: [], error: null };
  const player = { x: data?.spawn?.x ?? 1536, y: data?.spawn?.y ?? 1808, dir: 'south', walking: false, t: 0, interaction: null };
  const camera = { x: 0, y: 0, width: innerWidth, height: innerHeight, zoom: 1 };
  const keys = new Set(), movementKeys = new Set(['w', 'a', 's', 'd', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  let viewportW = 1, viewportH = 1, dpr = 1, zoom = 1;
  let previous = 0, nearest = null, targetMarker = null, toastTimer = 0, lastMini = 0, lastDistrict = '', previousFocus = null;
  const miniBase = document.createElement('canvas');
  miniBase.width = mini.width; miniBase.height = mini.height;
  const icons = {
    reward: '<path d="M3 10V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v3ZM3 10h18v11H3ZM7 3v7M17 3v7M10 10v5h4v-5"/>',
    default: '<circle cx="12" cy="12" r="9"/><path d="m12 6 2 4 4 2-4 2-2 4-2-4-4-2 4-2Z"/>'
  };
  const kindOf = item => item.kind || 'default';
  function toast(message, duration = 3000) {
    $('toast').textContent = message; $('toast').classList.add('visible');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('visible'), duration);
  }
  function resize() {
    viewportW = innerWidth; viewportH = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(viewportW * dpr); canvas.height = Math.round(viewportH * dpr);
    canvas.style.width = `${viewportW}px`; canvas.style.height = `${viewportH}px`;
    updateCamera(true);
  }
  function updateCamera(immediate = false, dt = .016) {
    if (!data) return;
    const viewport = { width: viewportW, height: viewportH };
    const next = state.overview ? cameraProfile.fitOverview(data, viewport)
      : cameraProfile.update(camera, player, data, viewport, { zoom, dt, snap: immediate });
    Object.assign(camera, next);
    $('zoom-value').textContent = `${Math.round(camera.zoom * 100)}%`;
  }
  function setOverview(value) {
    state.overview = !!value;
    $('overview-toggle').setAttribute('aria-pressed', String(state.overview));
    $('overview-toggle').title = state.overview ? 'Acompanhar o personagem' : 'Ver a arena inteira';
    $('overview-note').hidden = !state.overview;
    updateCamera(true);
  }
  function setZoom(value) {
    zoom = cameraProfile.normalizeZoom(value);
    if (state.overview) setOverview(false); else updateCamera(true);
  }
  function clearMovement() { keys.clear(); state.path = []; player.walking = false; document.querySelectorAll('.touch-button.held').forEach(b => b.classList.remove('held')); }
  function reset() {
    closeDialog(); clearMovement(); player.x = data.spawn.x; player.y = data.spawn.y; player.dir = 'south'; targetMarker = null; updateCamera(true);
    toast('De volta ao pórtico de entrada.');
  }
  function teleport(x, y) {
    if (!world.isWalkable(x, y, 10)) return false;
    closeDialog(); clearMovement(); player.x = x; player.y = y; targetMarker = null; updateCamera(true); return true;
  }
  function goTo(x, y) {
    if (!state.ready || state.dialog) return false;
    const route = world.findPath(player.x, player.y, x, y, 10);
    if (!Array.isArray(route) || !route.length) { toast('Escolha um caminho livre perto desse ponto.', 1800); return false; }
    state.path = route.filter(p => Number.isFinite(p.x) && Number.isFinite(p.y));
    if (!state.path.length) return false;
    targetMarker = { ...state.path[state.path.length - 1], until: performance.now() + 4500 };
    return true;
  }
  function toWorld(event, el = canvas) {
    const rect = el.getBoundingClientRect();
    if (el === mini) return { x: (event.clientX - rect.left) / rect.width * data.width, y: (event.clientY - rect.top) / rect.height * data.height };
    return { x: camera.x + (event.clientX - rect.left) / camera.zoom, y: camera.y + (event.clientY - rect.top) / camera.zoom };
  }
  function nearestInteraction() {
    let result = null, distance = Infinity;
    for (const item of data.interactions || []) {
      const d = Math.hypot(item.x - player.x, item.y - player.y);
      if (d <= (item.radius || 90) && d < distance) { result = item; distance = d; }
    }
    return result;
  }
  function interactionText(item) { return item.text || 'Explore o cenário da Masmorra dos Chefes.'; }
  function interact(id) {
    if (!state.ready) return false;
    const item = id ? (data.interactions || []).find(o => o.id === id) : nearestInteraction();
    if (!item || Math.hypot(player.x - item.x, player.y - item.y) > (item.radius || 90) + 5) return false;
    if (state.dialog) closeDialog();
    clearMovement(); targetMarker = null; state.dialog = item;
    const kind = kindOf(item); player.interaction = { id: item.id, kind };
    previousFocus = document.activeElement; $('dialog-backdrop').hidden = false;
    $('dialog-title').textContent = item.title || 'Masmorra dos Chefes'; $('dialog-text').textContent = interactionText(item, kind);
    $('dialog-icon').innerHTML = `<svg viewBox="0 0 24 24">${icons[kind] || icons.default}</svg>`;
    $('dialog-eyebrow').textContent = 'Masmorra dos Chefes';
    $('dialog-feedback').hidden = true; $('dialog-action').disabled = false;
    $('dialog-action').textContent = item.actionLabel || 'Voltar à arena';
    $('dialog-action').focus(); $('interaction-prompt').hidden = true;
    return true;
  }
  function closeDialog() {
    const wasOpen = !!state.dialog;
    state.dialog = null; player.interaction = null;
    $('dialog-backdrop').hidden = true; $('dialog-action').disabled = false; clearMovement();
    if (wasOpen && previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus({ preventScroll: true });
  }
  function performAction() { closeDialog(); }
  function updateInteraction() {
    nearest = nearestInteraction(); const button = $('interaction-prompt');
    button.hidden = !nearest || !!state.dialog || state.overview;
    if (nearest) $('interaction-label').textContent = nearest.title || 'Interagir';
    $('touch-action').disabled = !nearest || !!state.dialog;
  }
  function updateDistrict() {
    if (!data.districts?.length) return;
    let district = null, distance = Infinity;
    for (const d of data.districts) { const dist = Math.hypot(d.x - player.x, d.y - player.y); if (dist < distance) { distance = dist; district = d; } }
    const name = district?.name || district?.title || 'Masmorra dos Chefes';
    if (name === lastDistrict) return;
    lastDistrict = name; $('district-name').textContent = name; $('minimap-caption').textContent = name;
  }
  function updateMovement(dt, time) {
    if (state.dialog) { player.walking = false; return; }
    let dx = 0, dy = 0;
    if (keys.has('w') || keys.has('ArrowUp')) dy--;
    if (keys.has('s') || keys.has('ArrowDown')) dy++;
    if (keys.has('a') || keys.has('ArrowLeft')) dx--;
    if (keys.has('d') || keys.has('ArrowRight')) dx++;
    const speed = 200;
    if (dx || dy) {
      if (state.overview) setOverview(false);
      state.path = []; targetMarker = null; const len = Math.hypot(dx, dy); dx = dx / len * speed * dt; dy = dy / len * speed * dt;
    } else if (state.path.length) {
      let p = state.path[0], dist = Math.hypot(p.x - player.x, p.y - player.y);
      while (dist < 4 && state.path.length > 1) { state.path.shift(); p = state.path[0]; dist = Math.hypot(p.x - player.x, p.y - player.y); }
      if (dist < 2) { state.path.shift(); dx = 0; dy = 0; }
      else { const amount = Math.min(speed * dt, dist); dx = (p.x - player.x) / dist * amount; dy = (p.y - player.y) / dist * amount; }
    }
    if (dx || dy) {
      const next = world.move(player.x, player.y, dx, dy, 10);
      const moved = Math.hypot(next.x - player.x, next.y - player.y);
      player.walking = moved > .02;
      if (Math.abs(dx) > Math.abs(dy)) player.dir = dx > 0 ? 'east' : 'west'; else player.dir = dy > 0 ? 'south' : 'north';
      player.x = next.x; player.y = next.y;
      if (moved < .02 && state.path.length) state.path = [];
    } else player.walking = false;
    player.t = time;
  }
  function drawTarget(time) {
    if (!targetMarker || time > targetMarker.until || state.dialog) return;
    const p = targetMarker, x = (p.x - camera.x) * camera.zoom, y = (p.y - camera.y) * camera.zoom;
    const radius = (10 + Math.sin(time / 180) * 2) * camera.zoom;
    ctx.save(); ctx.strokeStyle = '#fff2b3'; ctx.fillStyle = '#f5d47d20'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(x, y, radius, radius * .65, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  function drawMini(time) {
    if (time - lastMini < 120 || $('minimap-panel').classList.contains('collapsed')) return; lastMini = time;
    miniCtx.clearRect(0, 0, mini.width, mini.height); miniCtx.drawImage(miniBase, 0, 0);
    const sx = mini.width / data.width, sy = mini.height / data.height;
    miniCtx.strokeStyle = '#fff2bc77'; miniCtx.lineWidth = 1; miniCtx.strokeRect(camera.x * sx, camera.y * sy, camera.width * sx, camera.height * sy);
    miniCtx.fillStyle = '#fff2b1'; miniCtx.strokeStyle = '#20382c'; miniCtx.lineWidth = 2;
    miniCtx.beginPath(); miniCtx.arc(player.x * sx, player.y * sy, 4.2, 0, Math.PI * 2); miniCtx.fill(); miniCtx.stroke();
  }
  function fillLayers() {
    const counts = world.getLayerCounts?.() || {};
    const labels = { ground: 'Terreno', terrain: 'Terreno', objects: 'Objetos independentes', props: 'Objetos independentes', colliders: 'Bases com colisão', collisions: 'Bases com colisão', interactions: 'Pontos de interação', animated: 'Elementos animados', shadows: 'Sombras de contato', trees: 'Árvores', vegetation: 'Plantas', buildings: 'Construções', details: 'Detalhes de chão', flags: 'Bandeiras', clothPanels: 'Tecidos ao vento', fires: 'Fogueiras', chimneys: 'Chaminés', fountains: 'Fontes', lanterns: 'Lanternas', characters: 'Personagens do cenário', vessels: 'Embarcações' };
    const entries = Object.entries(counts);
    const fallback = [['objects', data.objects?.length || 0], ['interactions', data.interactions?.length || 0]];
    $('layer-counts').replaceChildren();
    for (const [i, [key, value]] of (entries.length ? entries : fallback).entries()) {
      const li = document.createElement('li'), label = document.createElement('span'), swatch = document.createElement('i'), count = document.createElement('b');
      label.className = 'layer-key'; swatch.className = 'swatch'; swatch.style.background = ['#b5ca7b', '#dcb973', '#6bc9c3', '#df8b6f', '#9ca9d4'][i % 5];
      label.append(swatch, document.createTextNode(labels[key] || key)); count.textContent = typeof value === 'object' ? JSON.stringify(value) : String(value); li.append(label, count); $('layer-counts').append(li);
    }
  }
  function frame(time) {
    const dt = previous ? Math.min((time - previous) / 1000, .05) : .016; previous = time;
    if (state.ready) {
      updateMovement(dt, time); updateCamera(false, dt);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, viewportW, viewportH);
      world.draw(ctx, camera, time, player, { debug: state.debug, overview: state.overview });
      drawTarget(time); updateInteraction(); updateDistrict(); drawMini(time);
    }
    requestAnimationFrame(frame);
  }
  function normalizedKey(e) { return e.key.length === 1 ? e.key.toLowerCase() : e.key; }
  window.addEventListener('keydown', e => {
    const key = normalizedKey(e);
    if (state.dialog) {
      if (key === 'Escape') { e.preventDefault(); closeDialog(); }
      if (key === 'Tab') {
        const focusables = [$('dialog-close'), $('dialog-action')].filter(el => !el.disabled);
        const index = focusables.indexOf(document.activeElement), next = (index + (e.shiftKey ? -1 : 1) + focusables.length) % focusables.length;
        e.preventDefault(); focusables[next].focus();
      }
      if (movementKeys.has(key)) e.preventDefault();
      return;
    }
    if (movementKeys.has(key)) { e.preventDefault(); keys.add(key); }
    if (e.repeat) return;
    if (key === 'e') { e.preventDefault(); interact(); }
    if (key === 'r') { e.preventDefault(); reset(); }
    if (key === 'm') { e.preventDefault(); setOverview(!state.overview); }
    if (key === 'Escape' && state.overview) setOverview(false);
  });
  window.addEventListener('keyup', e => keys.delete(normalizedKey(e)));
  window.addEventListener('blur', clearMovement);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { clearMovement(); previous = 0; } });
  window.addEventListener('resize', resize);
  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0 || state.dialog) return;
    canvas.focus({ preventScroll: true }); const target = toWorld(e); goTo(target.x, target.y);
  });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => { e.preventDefault(); if (!state.dialog && e.deltaY !== 0) setZoom(cameraProfile.changeZoom(zoom, e.deltaY < 0 ? 1 : -1)); }, { passive: false });
  mini.addEventListener('pointerdown', e => { if (state.dialog) return; const target = toWorld(e, mini); goTo(target.x, target.y); });
  $('zoom-in').addEventListener('click', () => setZoom(cameraProfile.changeZoom(zoom, 1)));
  $('zoom-out').addEventListener('click', () => setZoom(cameraProfile.changeZoom(zoom, -1)));
  $('overview-toggle').addEventListener('click', () => setOverview(!state.overview));
  $('water-toggle').setAttribute('aria-pressed', String(world.waterMotion));
  $('water-toggle').addEventListener('click', () => {
    const enabled = world.setWaterMotion(!world.waterMotion);
    $('water-toggle').setAttribute('aria-pressed', String(enabled));
    $('water-toggle').title = enabled ? 'Pausar as animações do ambiente' : 'Ativar as animações do ambiente';
  });
  $('layers-toggle').addEventListener('click', () => { state.debug = !state.debug; $('layers-toggle').setAttribute('aria-pressed', String(state.debug)); $('layer-panel').hidden = !state.debug; });
  $('minimap-toggle').addEventListener('click', () => {
    const collapsed = $('minimap-panel').classList.toggle('collapsed'); $('minimap-toggle').textContent = collapsed ? '+' : '−'; $('minimap-toggle').setAttribute('aria-expanded', String(!collapsed)); $('minimap-toggle').setAttribute('aria-label', collapsed ? 'Expandir minimapa' : 'Recolher minimapa'); lastMini = 0;
  });
  $('reset').addEventListener('click', reset);
  $('interaction-prompt').addEventListener('click', () => interact());
  $('touch-action').addEventListener('click', () => interact());
  $('dialog-close').addEventListener('click', closeDialog);
  $('dialog-backdrop').addEventListener('pointerdown', e => { if (e.target === $('dialog-backdrop')) closeDialog(); });
  $('dialog-action').addEventListener('click', performAction);
  for (const button of document.querySelectorAll('[data-key]')) {
    const release = () => { keys.delete(button.dataset.key); button.classList.remove('held'); };
    button.addEventListener('pointerdown', e => { e.preventDefault(); if (state.dialog) return; keys.add(button.dataset.key); button.classList.add('held'); button.setPointerCapture(e.pointerId); });
    button.addEventListener('pointerup', release); button.addEventListener('pointercancel', release); button.addEventListener('lostpointercapture', release);
  }
  window.BossPreviewDemo = { player, camera, state, teleport, interact, reset, goTo, setOverview, closeDialog };
  resize();
  if (innerWidth < 600) { $('minimap-panel').classList.add('collapsed'); $('minimap-toggle').textContent = '+'; $('minimap-toggle').setAttribute('aria-expanded', 'false'); }
  (async () => {
    try {
      if (!data || !world) throw new Error('Não foi possível abrir o cenário. Reabra a prévia completa da Masmorra dos Chefes.');
      await world.init();
      world.renderOverview(miniBase); fillLayers(); state.ready = true; $('loading').hidden = true; setOverview(false);
      toast('Explore com WASD, setas ou o direcional. Visão geral mostra a arena inteira.', 4500);
      requestAnimationFrame(frame);
    } catch (error) { state.error = String(error?.message || error); $('loading-text').textContent = state.error; document.querySelector('.spinner').hidden = true; console.error(error); }
  })();
})();
