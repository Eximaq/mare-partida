/* Navigable art preview. All coordinates, routes and encounter slots are real;
 * this entrypoint has no combat, save storage or game-session connection. */
'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const canvas = $('world-canvas'), ctx = canvas.getContext('2d');
  const mini = $('minimap'), miniCtx = mini.getContext('2d');
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const model = globalThis.MareThrillerPreviewControls.create({width: innerWidth, height: innerHeight, reducedMotion: media.matches});
  const {state, hero, camera, locations} = model;
  Object.assign(state, {ready: false, error: null});
  const source = globalThis.MareLateArchipelago.data['thriller-bark'];
  const meta = globalThis.DawnLuffyMetadata, actorImages = {};
  const miniBase = document.createElement('canvas');
  miniBase.width = mini.width; miniBase.height = mini.height;
  // The normal view uses native 512px terrain chunks. A small static snapshot
  // avoids repeatedly evicting those chunks when the complete tall island fits.
  const overviewTerrain = {create(images, createCanvas) {
    const terrain = globalThis.MareThrillerLivingTerrain.create(images, createCanvas);
    let snapshot;
    return {...terrain, draw(context, view, width, height) {
      if (width >= source.width && height >= source.height) {
        if (!snapshot) {
          snapshot = document.createElement('canvas'); snapshot.width = 1536; snapshot.height = 1997;
          const target = snapshot.getContext('2d'); target.scale(snapshot.width/source.width, snapshot.height/source.height);
          terrain.draw(target, {x: 0, y: 0}, source.width, source.height);
        }
        context.drawImage(snapshot, 0, 0, source.width, source.height); return true;
      }
      return terrain.draw(context, view, width, height);
    }};
  }};
  const renderer = globalThis.MareThrillerLiving?.create({terrainFactory: overviewTerrain});
  let objects = [], dpr = 1, lastTime = 0, lastMini = -1, timer = 0, raf = 0;

  function announce(message) {
    $('status').textContent = message; $('status').classList.add('visible'); clearTimeout(timer);
    timer = setTimeout(() => $('status').classList.remove('visible'), 3300);
  }
  function fail(error) {
    state.ready = false; state.error = String(error?.message || error);
    $('loading').hidden = false; $('loading').classList.add('error');
    $('loading-text').textContent = 'Não foi possível abrir Thriller Bark. Atualize a página para tentar novamente.';
    document.querySelector('.spinner').hidden = true; cancelAnimationFrame(raf); console.error(error);
  }
  function controls() {
    $('overview').setAttribute('aria-pressed', String(state.overview));
    $('overview').setAttribute('aria-label', state.overview ? 'Acompanhar o personagem' : 'Visão geral do mapa');
    $('overview-text').textContent = state.overview ? 'Acompanhar' : 'Visão geral';
    $('ambient').setAttribute('aria-pressed', String(state.ambient));
    $('ambient').setAttribute('aria-label', state.ambient ? 'Pausar animações do ambiente' : 'Ativar animações do ambiente');
    $('ambient').title = state.ambient ? 'Pausar ambiente (P)' : 'Ativar ambiente (P)';
    $('ambient-value').textContent = state.ambient ? 'ligado' : 'pausado';
    $('minimap-panel').hidden = !state.minimap;
    $('minimap-toggle').setAttribute('aria-expanded', String(state.minimap));
    $('zoom-value').textContent = state.overview ? 'Mapa' : Math.round(state.zoom*100) + '%';
    $('zoom-out').disabled = !state.overview && state.zoom <= .9;
    $('zoom-in').disabled = !state.overview && state.zoom >= 1.1;
    $('destination').value = state.destinationId;
    $('encounter-summary').textContent = model.encounters.length + ' encontros de ' + model.spec.monster;
  }
  function setZoom(value) { const result = model.setZoom(value); controls(); return result; }
  function overview(value) { const result = model.overview(value); controls(); return result; }
  function setMinimap(value) { const result = model.setMinimap(value); lastMini = -1; controls(); return result; }
  function setAmbient(value) {
    const result = model.setAmbient(value); renderer?.setPaused(!result || document.hidden); controls();
    if (value && media.matches) announce('O dispositivo está configurado para reduzir animações.');
    return result;
  }
  function clearMovement() {
    model.clearMovement(); document.querySelectorAll('.held').forEach(button => button.classList.remove('held'));
  }
  function selectDestination(id) {
    if (!model.selectDestination(id)) return false;
    lastMini = -1; controls();
    document.title = 'Thriller Bark — ' + model.spec.monster + ' — Kaizoku Idle';
    announce('Caçada de ' + model.spec.monster + ', níveis ' + model.spec.min + ' a ' + model.spec.max + '.');
    return true;
  }
  function visit(id) {
    if (!state.ready || !model.visit(id)) return false;
    clearMovement(); controls(); lastMini = -1;
    if (innerWidth <= 600) $('visits').open = false;
    canvas.focus({preventScroll: true}); announce('Visitando ' + locations[id].title + '.'); return true;
  }
  function goTo(x, y) {
    if (!state.ready) return {ok: false, reason: 'loading'};
    const result = model.goTo(x, y); controls();
    if (!result.ok) announce('Escolha um caminho livre perto desse ponto.');
    return result;
  }
  function resize() {
    const rect = canvas.getBoundingClientRect(); model.resize(Math.max(1, rect.width), Math.max(1, rect.height));
    dpr = Math.min(2, devicePixelRatio || 1); canvas.width = Math.round(model.viewport.width*dpr); canvas.height = Math.round(model.viewport.height*dpr);
    if (state.ready) render();
  }
  function drawHero(target, seconds) {
    const kind = hero.walking ? 'walk' : 'idle', dir = hero.dir === 'west' ? 'east' : hero.dir;
    const clip = meta.clips[kind + '_brawler_bare'], index = Math.floor(seconds*clip.fps) % clip.framesPerDirection;
    const frame = clip.frames[dir][index], scale = meta.runtimeWorldHeight / clip.directions[dir].bodyHeight;
    const offset = hero.walking ? (meta.worldPresentation.walkOffsets.walk_brawler_bare[hero.dir]?.[index] || 0) : 0;
    target.save(); target.translate(hero.x, hero.y);
    target.fillStyle = '#12102066'; target.beginPath(); target.ellipse(0, 1, 15, 5, 0, 0, Math.PI*2); target.fill();
    target.translate(offset*scale, 0); if (hero.dir === 'west') target.scale(-1, 1); target.imageSmoothingEnabled = false;
    target.drawImage(actorImages[kind+'-'+dir], ...frame.rect, -frame.anchor[0]*scale, -frame.anchor[1]*scale, 512*scale, 512*scale); target.restore();
  }
  function drawEncounters(target, view) {
    target.save(); target.textAlign = 'center'; target.font = '12px Georgia';
    for (const point of model.encounters) {
      if (point.x < view.x-120 || point.x > view.x+view.width+120 || point.y < view.y-60 || point.y > view.y+view.height+60) continue;
      target.strokeStyle = '#c2a5cfb3'; target.fillStyle = '#28203090'; target.lineWidth = 1;
      target.beginPath(); target.ellipse(point.x, point.y, 18, 8, 0, 0, Math.PI*2); target.fill(); target.stroke();
      target.fillStyle = '#ebdaec'; target.strokeStyle = '#191321'; target.lineWidth = 3;
      const label = point.monster + ' · Nv. ' + point.level;
      target.strokeText(label, point.x, point.y+26); target.fillText(label, point.x, point.y+26);
    }
    target.restore();
  }
  function drawWorld(target, view, seconds, actor = false, encounters = false) {
    renderer.ground(target, view, view.width, view.height, seconds, !state.ambient || document.hidden);
    if (encounters) drawEncounters(target, view);
    if (actor && state.destination) {
      target.save(); target.strokeStyle = '#e9d29b'; target.lineWidth = 1.5; target.beginPath(); target.ellipse(state.destination.x, state.destination.y, 12, 6, 0, 0, Math.PI*2); target.stroke(); target.restore();
    }
    let drawn = false;
    for (const prop of objects) {
      if (actor && !drawn && hero.y < prop.base) { drawHero(target, seconds); drawn = true; }
      renderer.drawProp(target, prop, seconds);
    }
    if (actor && !drawn) drawHero(target, seconds);
    renderer.foreground(target, view, view.width, view.height, seconds, !state.ambient || document.hidden);
  }
  function makeMini() {
    const target = miniBase.getContext('2d'); target.save(); target.scale(mini.width/source.width, mini.height/source.height);
    drawWorld(target, {x: 0, y: 0, width: source.width, height: source.height}, 0); target.restore();
  }
  function drawMini() {
    const point = source.goals.reduce((a,b) => Math.hypot(hero.x-a.x,hero.y-a.y) < Math.hypot(hero.x-b.x,hero.y-b.y) ? a : b);
    $('district').textContent = point.name;
    if (!state.minimap || lastMini >= 0 && state.time-lastMini < .12) return;
    lastMini = state.time; miniCtx.clearRect(0, 0, mini.width, mini.height); miniCtx.drawImage(miniBase, 0, 0);
    const sx = mini.width/source.width, sy = mini.height/source.height;
    miniCtx.fillStyle = '#c6a0d8';
    for (const encounter of model.encounters) { miniCtx.beginPath(); miniCtx.arc(encounter.x*sx, encounter.y*sy, 2.2, 0, Math.PI*2); miniCtx.fill(); }
    miniCtx.strokeStyle = '#e9d29b99'; miniCtx.lineWidth = 1; miniCtx.strokeRect(camera.x*sx, camera.y*sy, camera.width*sx, camera.height*sy);
    miniCtx.fillStyle = '#f0d694'; miniCtx.strokeStyle = '#191321'; miniCtx.lineWidth = 2;
    miniCtx.beginPath(); miniCtx.arc(hero.x*sx, hero.y*sy, 4, 0, Math.PI*2); miniCtx.fill(); miniCtx.stroke();
  }
  function render(seconds = state.time) {
    if (!state.ready) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = '#201c2e'; ctx.fillRect(0, 0, model.viewport.width, model.viewport.height);
    ctx.save(); ctx.scale(camera.zoom, camera.zoom); ctx.translate(-camera.x, -camera.y); drawWorld(ctx, camera, seconds, true, !state.overview); ctx.restore(); drawMini();
  }
  function frame(now) {
    try {
      const dt = lastTime ? Math.min(.05, (now-lastTime)/1000) : 0; lastTime = now;
      if (!document.hidden) { const wasOverview = state.overview; model.step(dt); if (wasOverview !== state.overview) controls(); render(); }
      raf = requestAnimationFrame(frame);
    } catch (error) { fail(error); }
  }
  function key(event, down) {
    if (!down) { model.hold(event.code, false); return; }
    if (event.ctrlKey || event.metaKey || event.altKey || event.target.closest?.('input,textarea,select') || !state.ready) return;
    if (model.hold(event.code, true)) event.preventDefault();
    else if (!event.repeat) {
      if (event.code === 'KeyM') overview(); if (event.code === 'KeyN') setMinimap(); if (event.code === 'KeyP') setAmbient(!state.ambient);
      if (event.code === 'Escape') { clearMovement(); overview(false); $('visits').open = false; }
    }
  }
  addEventListener('keydown', event => key(event, true)); addEventListener('keyup', event => key(event, false));
  addEventListener('blur', clearMovement); addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => {lastTime = 0; if (document.hidden) clearMovement(); renderer?.setPaused(!state.ambient || document.hidden);});
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0) return; event.preventDefault(); canvas.focus({preventScroll: true});
    const rect = canvas.getBoundingClientRect(); goTo(model.screenToWorld(event.clientX-rect.left, event.clientY-rect.top));
  });
  canvas.addEventListener('contextmenu', event => event.preventDefault());
  canvas.addEventListener('wheel', event => {event.preventDefault(); setZoom(state.zoom+(event.deltaY < 0 ? .05 : -.05));}, {passive: false});
  mini.addEventListener('pointerdown', event => {
    if (event.button !== 0) return; event.preventDefault(); const rect = mini.getBoundingClientRect();
    goTo((event.clientX-rect.left)/rect.width*source.width, (event.clientY-rect.top)/rect.height*source.height); canvas.focus({preventScroll: true});
  });
  $('overview').addEventListener('click', () => overview()); $('minimap-toggle').addEventListener('click', () => setMinimap());
  $('ambient').addEventListener('click', () => setAmbient(!state.ambient));
  $('zoom-in').addEventListener('click', () => setZoom(state.zoom+.05)); $('zoom-out').addEventListener('click', () => setZoom(state.zoom-.05));
  $('destination').addEventListener('change', event => selectDestination(event.target.value));
  for (const button of document.querySelectorAll('[data-visit]')) button.addEventListener('click', () => visit(button.dataset.visit));
  for (const button of document.querySelectorAll('[data-key]')) {
    const release = () => {model.hold(button.dataset.key, false); button.classList.remove('held');};
    button.addEventListener('pointerdown', event => {if (!state.ready) return; event.preventDefault(); button.setPointerCapture(event.pointerId); model.hold(button.dataset.key, true); button.classList.add('held');});
    button.addEventListener('pointerup', release); button.addEventListener('pointercancel', release); button.addEventListener('lostpointercapture', release);
  }
  media.addEventListener('change', event => {model.setReducedMotion(event.matches); setAmbient(state.ambient);});
  const api = Object.create(model);
  Object.assign(api, {renderer, render, resize, goTo, visit, selectDestination, setZoom, overview, setAmbient, setMinimap,
    renderAt(seconds) {model.setPaused(true); state.time = Math.max(0, Number(seconds) || 0); render(); return {time: state.time, hero: {...hero}, camera: {...camera}};},
    resume() {model.setPaused(false); lastTime = 0;}});
  Object.defineProperty(api, 'objects', {get: () => objects}); globalThis.__thrillerPreview = api;
  function loadImage(image, key) {
    return new Promise((resolve, reject) => {
      if (image.complete) {image.naturalWidth ? resolve(image) : reject(new Error('Imagem indisponível: '+key)); return;}
      image.addEventListener('load', () => resolve(image), {once: true}); image.addEventListener('error', () => reject(new Error('Imagem indisponível: '+key)), {once: true});
    });
  }
  async function start() {
    if (!renderer || !meta) throw new Error('Arquivos do cenário ou personagem não encontrados.');
    const sheets = renderer.prepare();
    await Promise.all([
      ...Object.entries(sheets).map(([key, image]) => loadImage(image, key)),
      ...['idle', 'walk'].flatMap(kind => ['south', 'north', 'east'].map(async dir => {
        const image = new Image(); image.src = '../dawn/assets/luffy/luffy-'+kind+'-'+dir+'.png'; actorImages[kind+'-'+dir] = await loadImage(image, kind+'/'+dir);
      }))
    ]);
    if (renderer.state() !== 'ready') throw new Error('O conjunto de arte de Thriller Bark está incompleto.');
    objects = renderer.props();
    if (!model.navigation.walkable(hero.x, hero.y)) throw new Error('A chegada de Thriller Bark não está acessível.');
    renderer.setPaused(!state.ambient); makeMini(); state.ready = true; resize(); controls(); $('loading').hidden = true;
    announce(innerWidth <= 600 ? 'Toque no chão ou use o direcional para explorar.' : 'Explore com WASD, setas ou clique no chão.');
    raf = requestAnimationFrame(frame); return api;
  }
  if (innerWidth <= 600) $('visits').open = false;
  resize(); controls(); api.ready = start().catch(fail);
})();
