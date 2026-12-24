/* Review candidate; base main 698e34a. No worker/cache behavior changed. */
/* Loading presentation only. Boot, account, cache and worker logic stay outside. */
(function (root) {
  'use strict';
  function mount({ screen, app, onRetry = () => root.location.reload() }) {
    if (!screen || !app) throw new TypeError('Loading screen and app are required');
    const meter = screen.querySelector('progress');
    const output = screen.querySelector('output');
    const phase = screen.querySelector('[role="status"]');
    const retry = screen.querySelector('[data-loading-retry]');
    const title = screen.querySelector('h1');
    if (!meter || !phase || !retry) throw new TypeError('Loading markup is incomplete');
    const doc = screen.ownerDocument, view = doc?.defaultView || root;
    let state = 'loading', background = null, observer = null;

    function closeAnimation(animation) {
      if (!animation) return;
      try { animation.stop?.(); } catch { /* Artwork cannot block loading. */ }
      try { animation.destroy?.(); } catch { /* Artwork cannot block loading. */ }
    }
    function stopBackground() { const old = background;background = null;closeAnimation(old); }
    function disconnectObserver() { observer?.disconnect();observer = null; }
    function visibility() {
      if (!screen.isConnected) { destroy();return; }
      if (state !== 'loading' || !background) return;
      if (doc.hidden) background.stop?.();else background.start?.();
    }
    function attachBackground(animation) {
      if (state !== 'loading' || !screen.isConnected) { closeAnimation(animation);return false; }
      stopBackground();background = animation;
      try { visibility(); } catch { stopBackground();return false; }
      return true;
    }
    function setStatus(message) {
      if (state !== 'loading' || !screen.isConnected || typeof message !== 'string' || !message.trim()) return false;
      phase.textContent = message;return true;
    }
    function finish() {
      if (state !== 'loading' || !screen.isConnected) return false;
      state = 'complete';screen.dataset.state = state;
      meter.value = 100;if (output) output.textContent = '100%';
      screen.hidden = true;app.inert = false;app.removeAttribute('aria-busy');
      stopBackground();disconnectObserver();doc?.removeEventListener('visibilitychange', visibility);
      return true;
    }
    function fail(message) {
      if (state === 'destroyed' || !screen.isConnected) return false;
      state = 'error';screen.dataset.state = state;
      screen.hidden = false;app.inert = true;app.setAttribute('aria-busy', 'true');
      phase.textContent = typeof message === 'string' && message.trim() ? message : 'Não foi possível carregar o jogo. Tente novamente.';
      if (title) title.textContent = 'Não foi possível carregar';
      meter.hidden = true;if (output) { output.textContent = '';output.hidden = true; }
      retry.hidden = false;retry.focus({ preventScroll: true });
      stopBackground();doc?.removeEventListener('visibilitychange', visibility);
      return true;
    }
    function retryClick() { if (state === 'error') onRetry(); }
    function destroy() {
      if (state === 'destroyed') return;
      state = 'destroyed';screen.dataset.state = state;
      stopBackground();disconnectObserver();
      doc?.removeEventListener('visibilitychange', visibility);retry.removeEventListener('click', retryClick);
    }
    screen.hidden = false;screen.dataset.state = state;
    app.inert = true;app.setAttribute('aria-busy', 'true');
    meter.removeAttribute('value');meter.hidden = false;
    if (output) { output.textContent = '';output.hidden = true; }
    retry.hidden = true;retry.addEventListener('click', retryClick);
    doc?.addEventListener('visibilitychange', visibility);
    if (view.MutationObserver && doc.documentElement) {
      observer = new view.MutationObserver(() => { if (!screen.isConnected) destroy(); });
      observer.observe(doc.documentElement, { childList: true, subtree: true });
    }
    return { attachBackground, setStatus, finish, fail, destroy };
  }
  const api = { mount };
  root.KaizokuLoadingUI = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);

;
/* Optional loading-screen atmosphere; assets never gate game readiness. */
(function (root) {
  'use strict';
  const TAU = Math.PI * 2;
  function createPainter({ ocean, ship }) {
    function draw(ctx, time, width, height) {
      const t = Number.isFinite(time) ? time : 0, p = t / 8 * TAU;
      const scale = Math.max(width / 1440, height / 810);
      ctx.save();
      ctx.translate((width - 1440 * scale) / 2, (height - 810 * scale) / 2);
      ctx.scale(scale, scale);
      ctx.drawImage(ocean, 0, 0, 1440, 810);
      // Only the sea moves; the coast, architecture and horizon stay planted.
      ctx.save();ctx.beginPath();
      ctx.moveTo(0, 443);ctx.lineTo(95, 429);ctx.lineTo(170, 409);
      ctx.lineTo(256, 383);ctx.lineTo(346, 364);ctx.lineTo(1440, 364);
      ctx.lineTo(1440, 810);ctx.lineTo(0, 810);ctx.closePath();ctx.clip();
      for (let y = 362; y < 812; y += 3) {
        const depth = (y - 362) / 448;
        const dx = Math.sin(p + depth * 9) * (1 + depth * 3.4);
        const dy = Math.sin(p * 2 - depth * 11) * (0.2 + depth * 1.3);
        const sy = Math.max(0, Math.min(ocean.height - 6, (y + dy) / 810 * ocean.height));
        ctx.drawImage(ocean, 0, sy, ocean.width, 4.6 / 810 * ocean.height,
          dx - 5, y, 1450, 4.5);
      }
      // Thin glints reinforce the sun path without covering the illustration.
      ctx.lineCap = 'round';
      for (let i = 0; i < 24; i++) {
        const d = i / 24, y = 407 + d * 365;
        const x = 957 + Math.sin(i * 5.79) * (11 + d * 101);
        ctx.globalAlpha = (0.12 + d * 0.1) * (0.5 + 0.5 * Math.sin(p * 2 + i * 1.7));
        ctx.strokeStyle = '#ffecd0';ctx.lineWidth = 0.8 + d;
        ctx.beginPath();ctx.moveTo(x - 4 - d * 11, y);
        ctx.quadraticCurveTo(x, y - 1, x + 6 + d * 18, y);ctx.stroke();
      }
      ctx.restore();
      // A small flock follows a closed route, so the exported animation loops.
      for (let i = 0; i < 6; i++) {
        const group = Math.floor(i / 3), member = i % 3, phase = p + group * 2.4;
        const x = 670 + group * 180 + Math.sin(phase) * 87 + member * 25;
        const y = 206 + group * 67 + Math.cos(phase) * 17 + member * 8;
        const wing = 2 + 4 * (0.5 + 0.5 * Math.sin(p * 4 + i * 0.8));
        ctx.save();ctx.translate(x, y);ctx.strokeStyle = group ? '#edf3e9' : '#173b50';
        ctx.globalAlpha = 0.8;ctx.lineWidth = 1.8;ctx.beginPath();
        ctx.moveTo(-9, -wing);ctx.quadraticCurveTo(-4, -wing - 2, 0, 1);
        ctx.quadraticCurveTo(4, -wing - 2, 9, -wing);ctx.stroke();ctx.restore();
      }
      const bob = Math.sin(p) * 3.2, drift = Math.cos(p) * 3;
      ctx.save();
      ctx.translate(720 + drift, 548 + bob);
      const shadow = ctx.createRadialGradient(0, 0, 8, 0, 0, 236);
      shadow.addColorStop(0, '#052a3d52');shadow.addColorStop(1, '#052a3d00');
      ctx.scale(1, 0.105);ctx.fillStyle = shadow;ctx.fillRect(-250, -250, 500, 500);ctx.restore();
      ctx.save();ctx.translate(720 + drift, 548 + bob);ctx.rotate(Math.sin(p) * 0.009);
      ctx.drawImage(ship, -240, -306, 480, 320);ctx.restore();
      // Wake stays attached to the hull and breaks into the surrounding waves.
      ctx.save();ctx.strokeStyle = '#caeee5';ctx.lineCap = 'round';
      for (let i = 0; i < 7; i++) {
        ctx.globalAlpha = 0.07 + (i % 3) * 0.025;ctx.lineWidth = 1 + i % 2;
        const y = 545 + i * 4 + bob * 0.5;
        ctx.beginPath();ctx.moveTo(552 - i * 9, y);
        ctx.bezierCurveTo(634, y + 4, 773, y + 17, 923 + i * 4, y - 7);ctx.stroke();
      }
      ctx.restore();
      // The loading view has a centered composition and a quiet lower third.
      let g = ctx.createRadialGradient(720, 320, 230, 720, 320, 940);
      g.addColorStop(0, '#041c2a00');g.addColorStop(.55, '#041c2a35');g.addColorStop(1, '#031525d9');
      ctx.fillStyle = g;ctx.fillRect(0, 0, 1440, 810);
      g = ctx.createLinearGradient(0, 0, 0, 810);
      g.addColorStop(0, '#03152566');g.addColorStop(.3, '#03152500');
      g.addColorStop(.57, '#03152510');g.addColorStop(.75, '#031525db');
      g.addColorStop(1, '#021320fc');ctx.fillStyle = g;ctx.fillRect(0, 0, 1440, 810);
      ctx.restore();
    }
    return { draw };
  }
  async function create({ canvas, assets }) {
    const load = src => new Promise((resolve, reject) => {
      const image = new Image();image.onload = () => resolve(image);image.onerror = reject;image.src = src;
    });
    const [ocean, ship] = await Promise.all([load(assets.ocean), load(assets.ship)]);
    const painter = createPainter({ ocean, ship }), ctx = canvas.getContext('2d');
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    let running = false, raf = 0, time = 0, last = null, lastDraw = -100;
    let needsResize = true, ownsCanvas = false;
    function fitCanvas() {
      const width = Math.max(1, innerWidth), height = Math.max(1, innerHeight);
      const scale = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(1440 * 810 / (width * height)));
      const w = Math.max(1, Math.floor(width * scale)), h = Math.max(1, Math.floor(height * scale));
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      ownsCanvas = true;
    }
    function schedule() {
      if (running && !raf) raf = requestAnimationFrame(frame);
    }
    function resize() { needsResize = true;schedule(); }
    function draw(t = 0) {
      ctx.imageSmoothingQuality = 'high';
      painter.draw(ctx, media.matches ? 0 : t, canvas.width, canvas.height);
    }
    function frame(stamp) {
      raf = 0;
      if (!running) return;
      if (!canvas.isConnected || document.hidden) { stop();return; }
      if (last !== null && !media.matches) time += Math.min(0.1, (stamp - last) / 1000);
      last = stamp;
      if (needsResize || stamp - lastDraw >= 32) {
        if (needsResize) fitCanvas();
        draw(time);needsResize = false;lastDraw = stamp;
      }
      if (!media.matches) schedule();
    }
    function start() { if (running) return;running = true;last = null;resize(); }
    function stop() { running = false;cancelAnimationFrame(raf);raf = 0;last = null; }
    function destroy() {
      stop();removeEventListener('resize', resize);media.removeEventListener('change', resize);
      if (ownsCanvas) { canvas.width = 1;canvas.height = 1;ownsCanvas = false; }
    }
    addEventListener('resize', resize);media.addEventListener('change', resize);
    return { start, stop, draw, resize, destroy };
  }
  const api = { createPainter, create };
  if (typeof module !== 'undefined') module.exports = api;
  root.KaizokuLoadingBackground = api;
})(typeof globalThis === 'undefined' ? window : globalThis);

;
/* Existing boot bridge, presentation replaced. */
(() => {
  'use strict';
  const screen = document.getElementById('gameLoading');
  const app = document.getElementById('app');
  const catalog = document.documentElement.dataset.gameContent;
  const remoteAssets = document.documentElement.hasAttribute('data-remote-game-assets');
  const scope = new URL('./', document.baseURI).href;
  let preparing;
  const loadingUI = window.KaizokuLoadingUI.mount({screen, app, onRetry: () => location.reload()});

  async function waitForController(worker, script) {
    if (worker.controller?.scriptURL === script) return worker.controller;
    return new Promise(resolve => {
      const done = () => {
        const controller = worker.controller;
        if (controller?.scriptURL === script) settle(controller);
      };
      const settle = controller => {
        clearTimeout(timer);
        worker.removeEventListener('controllerchange', done);
        resolve(controller);
      };
      const timer = setTimeout(() => settle(null), 5000);
      worker.addEventListener('controllerchange', done);
      done();
    });
  }
  async function bindRemote(controller) {
    if (!controller) return false;
    return new Promise(resolve => {
      const channel = new MessageChannel();
      const settle = ok => {
        clearTimeout(timer);
        channel.port1.close();
        resolve(ok);
      };
      const timer = setTimeout(() => settle(false), 15000);
      channel.port1.onmessage = event => settle(event.data === true);
      controller.postMessage({type: 'bind', catalog, onDemand: true}, [channel.port2]);
    });
  }
  async function bind() {
    const worker = navigator.serviceWorker;
    if (!catalog || !worker || !window.caches) return false;
    const url = new URL('game-content-worker.js', scope);
    url.searchParams.set('on-demand', '1');
    if (remoteAssets) url.searchParams.set('release', catalog);
    if (document.documentElement.hasAttribute('data-renderer-fixture')) url.searchParams.set('renderer', '1');
    await worker.register(url, {scope});
    const controller = await waitForController(worker, url.href);
    if (remoteAssets) return bindRemote(controller);
    if (controller) controller.postMessage({type: 'bind', catalog, onDemand: true});
    return Boolean(controller);
  }
  function prepare() {
    // Registration and the catalog are independent from boot. CacheStorage is optional.
    return preparing ??= bind().catch(error => {
      console.warn('[game] content_cache_unavailable', error);
      return false;
    });
  }
  function finish() {
    if (!loadingUI.finish()) return;
    window.MareUI?.syncModals();
    if (!document.getElementById('startOverlay')?.classList.contains('hidden')) document.getElementById('characterName')?.focus();
  }
  function fail(message) {
    loadingUI.fail(message);
  }
  window.MareGameLoading = {prepare, finish, fail, remoteAssets};
  // Decorative assets never enter preparing or block the game's ready signal.
  const canvas = document.getElementById('loading-background');
  if (canvas) void window.KaizokuLoadingBackground.create({
    canvas,
    assets: {
      ocean: new URL('assets/ui/loading/ocean-sunset.webp', scope).href,
      ship: new URL('assets/ui/loading/sunny-ship.webp', scope).href
    }
  }).then(art => loadingUI.attachBackground(art)).catch(() => {
    // Keep the HTML status and CSS backdrop if decorative art is unavailable.
  });
})();
