(function (root) {
  'use strict';
  // Review-only consumer of the production renderer and navigation. No mode,
  // catalogue entry, save, reward or combat rule is registered by this fixture.
  const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
  const files = Object.fromEntries(['idle', 'walk'].flatMap(kind =>
    ['north', 'south', 'east'].map(direction => [kind + '-' + direction,
      'prototypes/maps/boss-arena/assets/luffy/luffy-' + kind + '-' + direction + '.png'])));

  function cameraFor(layout, point, width, height, overview = false) {
    const zoom = overview ? Math.min(width / layout.width, height / layout.height) : 1;
    const w = width / zoom, h = height / zoom;
    return {
      x: overview ? (layout.width - w) / 2 : clamp(point.x - w / 2, 0, Math.max(0, layout.width - w)),
      y: overview ? (layout.height - h) / 2 : clamp(point.y - h / 2, 0, Math.max(0, layout.height - h)),
      width: w, height: h, zoom,
    };
  }

  async function createReview(bundle, options = {}) {
    const layout = bundle.layout;
    const metadata = options.metadata || root.DawnLuffyMetadata;
    const Navigation = options.Navigation || root.MareWorld.Navigation;
    const loadImage = options.loadImage || (url => new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Falha no sprite de revisão: ' + url));
      image.src = url;
    }));
    const baseUrl = options.baseUrl || new URL('../../', root.location.href).href;
    const renderer = bundle.createRenderer({ ...options, baseUrl });
    const images = Object.fromEntries(await Promise.all(Object.entries(files).map(async ([key, file]) =>
      [key, await loadImage(new URL(file, baseUrl).href)])));
    await renderer.prepare();
    const navigation = new Navigation(layout.toNavigationMap(), 16, 14);
    const player = { ...layout.spawn, dir:'north', walking:false };
    let path = [], ambientEnabled = true, overview = false, lastCamera = null;

    function playerFrame(actor, seconds) {
      const kind = actor.walking ? 'walk' : 'idle';
      const clip = metadata.clips[kind + '_brawler_bare'];
      const direction = ['north','south','east','west'].includes(actor.dir) ? actor.dir : 'south';
      const sourceDirection = direction === 'west' ? 'east' : direction;
      const frameIndex = Math.floor(Math.max(0, seconds) * clip.fps) % clip.framesPerDirection;
      const frame = clip.frames[sourceDirection][frameIndex];
      const scale = 105 / clip.directions[sourceDirection].bodyHeight;
      const offset = actor.walking ? metadata.worldPresentation.walkOffsets.walk_brawler_bare[direction][frameIndex] : 0;
      return { image:images[kind + '-' + sourceDirection], frame, scale, offset, mirror:direction === 'west' };
    }

    function drawPlayer(ctx, actor, seconds) {
      const f = playerFrame(actor, seconds);
      ctx.save();
      ctx.fillStyle = 'rgba(10,37,43,.3)';
      ctx.beginPath(); ctx.ellipse(actor.x, actor.y + 1, 17, 5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.translate(actor.x + f.offset * f.scale, actor.y);
      if (f.mirror) ctx.scale(-1, 1);
      ctx.drawImage(f.image, ...f.frame.rect, -f.frame.anchor[0] * f.scale,
        -f.frame.anchor[1] * f.scale, f.frame.rect[2] * f.scale, f.frame.rect[3] * f.scale);
      ctx.restore();
    }

    function draw(canvas, seconds, settings = {}) {
      const actor = settings.actor === null ? null : (settings.actor || player);
      const point = settings.point || actor || layout.spawn;
      const camera = settings.camera || cameraFor(layout, point, canvas.width, canvas.height, settings.overview ?? overview);
      const paused = settings.paused ?? (!ambientEnabled || !!root.document?.hidden || !!root.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
      const ctx = canvas.getContext('2d');
      ctx.save(); ctx.setTransform(1,0,0,1,0,0);
      ctx.fillStyle = '#123541'; ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.scale(camera.zoom, camera.zoom); ctx.translate(-camera.x, -camera.y);
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      renderer.ground(ctx, camera, camera.width, camera.height, seconds, paused);
      const items = renderer.props().map(prop => ({ base:prop.base ?? prop.y + prop.h, prop }));
      if (actor) items.push({ base:actor.y, actor });
      items.sort((a,b) => a.base - b.base);
      for (const item of items) {
        if (item.actor) drawPlayer(ctx,item.actor,seconds);
        else renderer.prop(ctx,item.prop,seconds,paused);
      }
      renderer.foreground(ctx,camera,camera.width,camera.height,seconds,paused);
      ctx.restore(); lastCamera = camera; return camera;
    }

    function goTo(point) {
      path = navigation.path(player, point);
      return path.length > 0;
    }

    function step(dt, keys = new Set()) {
      const dx = Number(keys.has('d') || keys.has('ArrowRight')) - Number(keys.has('a') || keys.has('ArrowLeft'));
      const dy = Number(keys.has('s') || keys.has('ArrowDown')) - Number(keys.has('w') || keys.has('ArrowUp'));
      const oldX = player.x, oldY = player.y;
      if (dx || dy) {
        path = [];
        const length = Math.hypot(dx,dy);
        navigation.move(player, dx / length * 300 * dt, dy / length * 300 * dt);
      } else if (path.length) navigation.follow(player,path,300,dt);
      const movedX = player.x-oldX, movedY = player.y-oldY;
      player.walking = Math.hypot(movedX,movedY) > .001;
      if (player.walking) player.dir = Math.abs(movedX)>Math.abs(movedY) ? (movedX<0?'west':'east') : (movedY<0?'north':'south');
      return Math.hypot(movedX,movedY);
    }

    return {
      layout, renderer, navigation, player, draw, goTo, step,
      setAmbient(value) { ambientEnabled = !!value; },
      setOverview(value) { overview = !!value; },
      snapshot() { return { player:{...player}, pathLength:path.length, ambientEnabled, overview,
        camera:lastCamera, renderer:renderer.snapshot(), navigationReady:navigation.ready }; },
    };
  }

  const api = { createReview, cameraFor };
  if (typeof module !== 'undefined') module.exports = api;
  root.DressrosaColosseumReview = api;

  if (!root.document?.querySelector || !root.document.querySelector('#scene')) return;
  const canvas = root.document.querySelector('#scene'), status = root.document.querySelector('#status');
  const loadButton = root.document.querySelector('#load'), overviewButton = root.document.querySelector('#overview');
  const ambientButton = root.document.querySelector('#ambient');
  let review = null, last = null;
  const keys = new Set();
  const resize = () => {
    const bounds = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.floor(bounds.width)); canvas.height = Math.max(1, Math.floor(bounds.height));
  };
  root.addEventListener('resize', resize); resize();
  loadButton.addEventListener('click', async () => {
    loadButton.disabled = true; status.textContent = 'Carregando...';
    try {
      const bundle = await root.MareDressrosaColosseum.load();
      review = await createReview(bundle, { baseUrl:new URL('../../',root.location.href).href });
      root.__dressrosaReview = review;
      overviewButton.disabled = false; ambientButton.disabled = false;
      status.textContent = 'Mapa pronto. Clique para andar; WASD ou setas.';
    } catch (error) {
      status.textContent = error.message; status.dataset.error = 'true'; loadButton.disabled = false;
      root.__dressrosaError = error.message;
    }
  });
  overviewButton.addEventListener('click', () => {
    const on = overviewButton.getAttribute('aria-pressed') !== 'true';
    overviewButton.setAttribute('aria-pressed',String(on)); review?.setOverview(on);
  });
  ambientButton.addEventListener('click', () => {
    const on = ambientButton.getAttribute('aria-pressed') !== 'true';
    ambientButton.setAttribute('aria-pressed',String(on)); review?.setAmbient(on);
  });
  canvas.addEventListener('pointerdown', event => {
    if (!review) return;
    const bounds = canvas.getBoundingClientRect(), camera = review.snapshot().camera;
    if (!camera) return;
    review.goTo({x:camera.x+(event.clientX-bounds.left)/camera.zoom,y:camera.y+(event.clientY-bounds.top)/camera.zoom});
    canvas.focus();
  });
  root.addEventListener('keydown', event => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (['w','a','s','d','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(key)) {
      event.preventDefault(); keys.add(key);
    }
  });
  root.addEventListener('keyup', event => keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key));
  root.addEventListener('blur', () => keys.clear());
  root.document.addEventListener('visibilitychange', () => { keys.clear(); last = null; });
  function frame(ms) {
    const dt = last === null ? 0 : Math.min(.05,Math.max(0,(ms-last)/1000)); last = ms;
    if (review) { if (!root.document.hidden) review.step(dt,keys); review.draw(canvas,ms/1000); }
    root.requestAnimationFrame(frame);
  }
  root.requestAnimationFrame(frame);
})(globalThis);
