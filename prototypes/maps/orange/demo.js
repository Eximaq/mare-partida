'use strict';
/* Navegação e interações locais da prévia. Nenhum acesso à conta ou save do jogo. */
(() => {
  const $ = id => document.getElementById(id);
  const canvas = $('world'), ctx = canvas.getContext('2d', { alpha: false });
  const mini = $('minimap'), miniCtx = mini.getContext('2d');
  const data = window.OrangeMap, world = window.OrangeWorld, cameraProfile = window.OrangeCameraProfile;
  const state = { ready: false, overview: false, debug: false, dialog: null, dialogStep: null, path: [], fish: 0, rested: false, water: 0, activeObjects: {}, error: null };
  const player = { x: data?.spawn?.x ?? 1536, y: data?.spawn?.y ?? 1808, dir: 'south', walking: false, t: 0, interaction: null };
  const camera = { x: 0, y: 0, width: innerWidth, height: innerHeight, zoom: 1 };
  const keys = new Set(), movementKeys = new Set(['w', 'a', 's', 'd', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  let viewportW = 1, viewportH = 1, dpr = 1, zoom = 1;
  let previous = 0, nearest = null, targetMarker = null, toastTimer = 0, actionTimer = 0, dialogVersion = 0, lastMini = 0, lastDistrict = '', previousFocus = null;
  const miniBase = document.createElement('canvas');
  miniBase.width = mini.width; miniBase.height = mini.height;
  const icons = {
    bar: '<path d="M5 4h11v14H5ZM16 7h3a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-3M8 7v8M12 7v8M4 20h14"/>',
    fish: '<path d="M18 5c-6-1-10 1-12 7 2 6 6 8 12 7 3-5 3-9 0-14ZM6 12 2 8v8ZM12 7l2 3M12 17l2-3"/><circle cx="17" cy="11" r=".7"/>',
    well: '<path d="M12 3c-3 5-7 8-7 12a7 7 0 0 0 14 0c0-4-4-7-7-12ZM9 18c-2-1-2-3-2-4"/>',
    supplies: '<path d="M3 7h18v14H3ZM2 3h20v4H2ZM9 7v14M15 7v14M7 3v4M17 3v4"/>',
    sign: '<path d="M11 2v20M3 4h14l4 4-4 4H3ZM3 15h15v4H3"/>',
    lantern: '<path d="M9 4V3a3 3 0 0 1 6 0v1M6 7l2-3h8l2 3ZM7 7 5 19h14L17 7M4 22h16M9 19l3-8 3 8"/>',
    return: '<path d="M12 3v15M6 9h12M3 15c0 5 4 7 9 7s9-2 9-7M3 15l-1 4M3 15l4 2M21 15l1 4M21 15l-4 2"/><circle cx="12" cy="4" r="2"/>',
    default: '<circle cx="12" cy="12" r="9"/><path d="m12 6 2 4 4 2-4 2-2 4-2-4-4-2 4-2Z"/>'
  };
  const kindOf = item => ({ tavern: 'bar', fishing: 'fish', water: 'well', crate: 'supplies', chest: 'supplies', signpost: 'sign', light: 'lantern', portal: 'return' }[item.kind] || item.kind || 'default');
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
    $('overview-toggle').title = state.overview ? 'Acompanhar o personagem' : 'Ver a cidade inteira';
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
    toast('De volta ao porto de Orange Town.');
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
  function interactionText(item, kind) {
    if (item.text) return item.text;
    return {
      bar: 'O aroma de pão quente chega à rua. O bar é um bom lugar para tomar fôlego antes de explorar a cidade.',
      fish: 'As águas calmas junto ao cais escondem pequenos cardumes. Escolha um lugar e lance sua linha.',
      well: 'A água corre pela fonte de pedra. Um lugar tranquilo para fazer uma pausa entre as ruas da cidade.',
      supplies: 'Mantimentos e suprimentos para a próxima travessia. Você pode examinar o que está disponível.',
      sign: 'A Pet Food fica na rua de Chouchou. A praça liga o Drinker Pub ao terraço do Buggy. O cais fica ao sul.',
      lantern: 'Uma lanterna de vidro âmbar em um poste de ferro. Sua luz ajuda a encontrar o caminho de volta.',
      return: 'O cais conecta a cidade aos outros destinos do East Blue. Nesta prévia você pode voltar ao ponto de chegada.'
    }[kind] || 'Observe os detalhes deste canto de Orange Town.';
  }
  function showFeedback(message) { $('dialog-feedback').textContent = message; $('dialog-feedback').hidden = false; }
  function interact(id) {
    if (!state.ready) return false;
    const item = id ? (data.interactions || []).find(o => o.id === id) : nearestInteraction();
    if (!item || Math.hypot(player.x - item.x, player.y - item.y) > (item.radius || 90) + 5) return false;
    if (state.dialog) closeDialog();
    clearMovement(); targetMarker = null; state.dialog = item; state.dialogStep = null; dialogVersion++;
    const kind = kindOf(item); player.interaction = { id: item.id, kind };
    previousFocus = document.activeElement; $('dialog-backdrop').hidden = false;
    $('dialog-title').textContent = item.title || 'Orange Town'; $('dialog-text').textContent = interactionText(item, kind);
    $('dialog-icon').innerHTML = `<svg viewBox="0 0 24 24">${icons[kind] || icons.default}</svg>`;
    $('dialog-eyebrow').textContent = kind === 'fish' ? 'Porto de Orange Town' : 'Pelas ruas da cidade';
    $('dialog-feedback').hidden = true; $('dialog-action').disabled = false;
    const defaults = { bar: 'Descansar', fish: 'Lançar a linha', well: 'Beber água', supplies: 'Inspecionar provisões', sign: 'Continuar', lantern: item.active ? 'Apagar lanterna' : 'Acender lanterna', return: 'Voltar ao cais' };
    $('dialog-action').textContent = ['supplies', 'lantern'].includes(kind) ? defaults[kind] : item.actionLabel || defaults[kind] || 'Continuar';
    $('dialog-action').focus(); $('interaction-prompt').hidden = true;
    return true;
  }
  function closeDialog() {
    const wasOpen = !!state.dialog;
    if (state.dialog && kindOf(state.dialog) === 'supplies') {
      state.dialog.active = false; state.activeObjects[state.dialog.id] = false;
    }
    clearTimeout(actionTimer); dialogVersion++; state.dialog = null; state.dialogStep = null; player.interaction = null;
    $('dialog-backdrop').hidden = true; $('dialog-action').disabled = false; clearMovement();
    if (wasOpen && previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus({ preventScroll: true });
  }
  function performAction() {
    const item = state.dialog; if (!item) return;
    if (state.dialogStep === 'done') { closeDialog(); return; }
    const kind = kindOf(item), button = $('dialog-action');
    if (kind === 'fish') {
      const version = dialogVersion;
      button.disabled = true; button.textContent = 'Pescando…'; showFeedback('A linha acompanha o balanço da água…');
      player.interaction = { id: item.id, kind, active: true, started: performance.now() };
      actionTimer = setTimeout(() => {
        if (version !== dialogVersion || !state.dialog) return;
        state.fish++; button.disabled = false; button.textContent = 'Pescar outra vez';
        showFeedback(`Uma sardinha! ${state.fish === 1 ? 'Primeira pesca' : `${state.fish} peixes`} nesta visita.`);
        player.interaction = { id: item.id, kind, active: false };
      }, 1800);
    } else if (kind === 'bar') {
      state.rested = true; state.dialogStep = 'done'; showFeedback('Você descansa por um instante no Drinker Pub. Lá fora, os toldos acompanham a brisa do mar.'); button.textContent = 'Voltar à cidade';
    } else if (kind === 'well') {
      state.water++; state.dialogStep = 'done'; showFeedback('Você faz uma pausa junto à fonte. A água desenha pequenos círculos na bacia de pedra.'); button.textContent = 'Voltar à cidade';
    } else if (kind === 'supplies') {
      state.activeObjects[item.id] = true; item.active = true; state.dialogStep = 'done';
      showFeedback(item.id === 'cargo' ? 'Cordas bem enroladas, tecido de vela e barris protegidos para a próxima viagem.' : 'Frutas frescas, verduras e cestos de mantimentos abastecem a banca. Tudo está pronto para a próxima travessia.');
      button.textContent = 'Encerrar inspeção';
    } else if (kind === 'lantern') {
      item.active = !item.active; state.activeObjects[item.id] = item.active;
      showFeedback(item.active ? 'A chama ganha vida e espalha uma luz quente pelo caminho.' : 'A lanterna se apaga suavemente.');
      button.textContent = item.active ? 'Apagar lanterna' : 'Acender lanterna';
    } else if (kind === 'return') reset(); else closeDialog();
  }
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
    const name = district?.name || district?.title || 'Orange Town';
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
    $('water-toggle').title = enabled ? 'Pausar vento e mar' : 'Ativar vento e mar';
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
  window.OrangeDemo = { player, camera, state, teleport, interact, reset, goTo, setOverview, closeDialog };
  resize();
  if (innerWidth < 600) { $('minimap-panel').classList.add('collapsed'); $('minimap-toggle').textContent = '+'; $('minimap-toggle').setAttribute('aria-expanded', 'false'); }
  (async () => {
    try {
      if (!data || !world) throw new Error('Os arquivos de mapa não foram encontrados. Abra a prévia junto de map-data.js, world.js e da pasta assets.');
      await world.init();
      world.renderOverview(miniBase); fillLayers(); state.ready = true; $('loading').hidden = true; setOverview(false);
      toast('Explore com WASD, setas ou o direcional. Visão geral mostra a cidade inteira.', 4500);
      requestAnimationFrame(frame);
    } catch (error) { state.error = String(error?.message || error); $('loading-text').textContent = state.error; document.querySelector('.spinner').hidden = true; console.error(error); }
  })();
})();
