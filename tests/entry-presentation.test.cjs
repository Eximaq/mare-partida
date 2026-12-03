const { test } = require('node:test');
const assert = require('node:assert/strict');
const { existsSync, readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { runInNewContext } = require('node:vm');

const app = resolve(__dirname, '../apps/account-client');
const settle = async () => {
  for (let i = 0; i < 10; i++) await new Promise(resolve => setImmediate(resolve));
};

// Execute the real account and presentation scripts. Only browser DOM/network
// boundaries are represented here; browser layout is verified separately.
function page({ recovery = false, deferRequest = false, reducedMotion = false, artwork = false } = {}) {
  const elements = new Map(), requests = [], redirects = [], changes = [];
  const modes = [];
  function element(id, dataset = {}) {
    const handlers = new Map(), attributes = new Map();
    let hidden = false;
    return {
      id, dataset, value: '', textContent: '', type: 'password', disabled: false,
      get hidden() { return hidden; },
      set hidden(value) {
        const changed = hidden !== value;
        hidden = value;
        if (changed) queueMicrotask(() => changes.forEach(o => {
          if (o.target === this) o.callback();
        }));
      },
      addEventListener(name, fn) {
        const list = handlers.get(name) || [];
        list.push(fn); handlers.set(name, list);
      },
      emit(name, extra = {}) {
        for (const fn of handlers.get(name) || []) fn({ preventDefault() {}, ...extra });
      },
      setAttribute(name, value) { attributes.set(name, String(value)); },
      getAttribute(name) { return attributes.get(name) ?? null; },
      querySelector(selector) { return get(id + selector); },
    };
  }
  function get(id) {
    if (!elements.has(id)) elements.set(id, element(id));
    return elements.get(id);
  }
  for (const [id, mode] of [['login-tab', 'login'], ['signup-tab', 'signup'], ['recover', 'recover'], ['recover-back', 'login']]) {
    const button = element(id, { mode });
    button.setAttribute('aria-pressed', id === 'login-tab');
    elements.set(id, button); modes.push(button);
  }
  get('panel-title').textContent = 'Bem-vindo a bordo';
  get('panel-description').textContent = 'Seu próximo destino espera por você.';
  get('recover-back').hidden = true;
  get('password-hint').hidden = true;
  get('reset-form').hidden = true;
  let authenticated = false, releaseRequest;
  const pending = deferRequest ? new Promise(resolve => { releaseRequest = resolve; }) : Promise.resolve();
  const documentEvents = new EventTarget(), windowEvents = new EventTarget();
  const document = {
    hidden: false,
    getElementById: get,
    querySelectorAll: () => modes,
    addEventListener: documentEvents.addEventListener.bind(documentEvents),
  };
  const window = { addEventListener: windowEvents.addEventListener.bind(windowEvents) };
  const rafs = new Map(), width = 2560, height = 1440;
  let nextRaf = 0, draws = 0;
  const noOp = () => {};
  const ctx = new Proxy({drawImage() { draws++; }, createRadialGradient: () => ({addColorStop: noOp}), createLinearGradient: () => ({addColorStop: noOp})}, {
    get(target, key) { return target[key] ?? noOp; },
  });
  const canvas = get('world-bg');
  canvas.width = 1;
  canvas.height = 1;
  canvas.getContext = () => ctx;
  const context = {
    window, document, URL, AbortSignal,
    innerWidth: width, innerHeight: height, devicePixelRatio: 3,
    addEventListener: window.addEventListener,
    Image: class { set src(value) { this.height = 810; this.width = 1440; queueMicrotask(() => this.onload()); } },
    requestAnimationFrame(fn) { rafs.set(++nextRaf, fn); return nextRaf; },
    cancelAnimationFrame(id) { rafs.delete(id); },
    MutationObserver: class {
      constructor(callback) { this.callback = callback; }
      observe(target) { changes.push({ callback: this.callback, target }); }
      disconnect() {}
    },
    matchMedia: () => ({ matches: reducedMotion, addEventListener() {} }),
    location: {
      href: 'https://game.example/online/' + (recovery ? '?recovery=1' : ''),
      replace: path => redirects.push(path),
    },
    history: { replaceState() {} },
    fetch: async (path, options = {}) => {
      requests.push({ path, ...options });
      if (path === '/v1/me') return authenticated
        ? Response.json({ character: { id: 'test-character' } })
        : Response.json({ error: 'authentication_required' }, { status: 401 });
      if (path === '/v1/auth/csrf') return Response.json({ csrfToken: 'test-csrf' });
      await pending;
      if (path === '/v1/auth/login') {
        authenticated = true;
        return Response.json({ authenticated: true });
      }
      if (path === '/v1/auth/recover' || path === '/v1/auth/signup') return Response.json({ message: 'Confira seu e-mail.' });
      if (path === '/v1/auth/reset') return Response.json({});
      throw Error('Unexpected request: ' + path);
    },
  };
  runInNewContext(readFileSync(resolve(app, 'login.js'), 'utf8'), context);
  if (artwork) {
    runInNewContext(readFileSync(resolve(app, 'entry-background.js'), 'utf8'), context);
    window.KaizokuBackground = context.KaizokuBackground;
  }
  const presentation = resolve(app, 'entry-presentation.js');
  if (existsSync(presentation)) runInNewContext(readFileSync(presentation, 'utf8'), context);
  return {
    get, requests, redirects, releaseRequest, document, canvas, rafs,
    windowEvent: type => windowEvents.dispatchEvent(new Event(type)),
    visibility: hidden => { document.hidden = hidden; documentEvents.dispatchEvent(new Event('visibilitychange')); },
    paint: time => { const batch = [...rafs.values()]; rafs.clear(); batch.forEach(fn => fn(time)); },
    draws: () => draws,
  };
}

test('approved account modes expose recovery and signup without intercepting real authentication', async () => {
  const p = page();
  await settle();
  p.get('signup-tab').emit('click');
  assert.equal(p.get('panel-title').textContent, 'Comece sua jornada');
  assert.equal(p.get('password-hint').hidden, false);
  p.get('recover').emit('click');
  assert.equal(p.get('panel-title').textContent, 'Recupere o acesso');
  assert.equal(p.get('password-field').hidden, true);
  assert.equal(p.get('recover-back').hidden, false);
  p.get('email').value = ' sailor@example.invalid ';
  p.get('login-form').emit('submit', { submitter: p.get('login-submit') });
  await settle();
  const recovery = p.requests.find(r => r.path === '/v1/auth/recover');
  assert.deepEqual(JSON.parse(recovery.body), { email: 'sailor@example.invalid' });
  assert.equal(recovery.headers['x-csrf-token'], 'test-csrf');
  assert.equal(p.get('status').textContent, 'Confira seu e-mail.');
  p.get('recover-back').emit('click');
  assert.equal(p.get('panel-title').textContent, 'Bem-vindo a bordo');
  assert.equal(p.get('password-field').hidden, false);
  assert.equal(p.get('recover-back').hidden, true);
  p.get('password').value = 'a real test password';
  p.get('login-form').emit('submit', { submitter: p.get('login-submit') });
  await settle();
  assert.deepEqual(p.redirects, ['/game']);
  assert.equal(p.get('password').value, '');
  assert.equal(p.requests.filter(r => r.path === '/v1/auth/login').length, 1);
});

test('presentation cannot switch mode while the real account request is pending', async () => {
  const p = page({ deferRequest: true });
  await settle();
  p.get('email').value = 'sailor@example.invalid';
  p.get('password').value = 'a real test password';
  p.get('login-form').emit('submit', { submitter: p.get('login-submit') });
  await settle();
  p.get('signup-tab').emit('click');
  assert.equal(p.get('panel-title').textContent, 'Bem-vindo a bordo');
  assert.equal(p.get('password-hint').hidden, true);
  p.releaseRequest();
  await settle();
  assert.deepEqual(p.redirects, ['/game']);
});

test('password visibility and motion controls are local and preserve the field value', async () => {
  const p = page({ reducedMotion: true });
  await settle();
  p.get('password').value = 'private input';
  p.get('show-password').emit('click');
  assert.equal(p.get('password').type, 'text');
  assert.equal(p.get('password').value, 'private input');
  assert.equal(p.get('show-password').getAttribute('aria-pressed'), 'true');
  p.get('show-password').emit('click');
  assert.equal(p.get('password').type, 'password');
  assert.equal(p.get('motion-toggle').getAttribute('aria-pressed'), 'true');
  p.get('motion-toggle').emit('click');
  assert.equal(p.get('motion-toggle').getAttribute('aria-pressed'), 'false');
  assert.deepEqual(p.requests.map(r => r.path), ['/v1/me']);
});

test('password reset retains the native reset flow and returns to the approved login view', async () => {
  const p = page({ recovery: true });
  assert.equal(p.get('panel-title').textContent, 'Definir nova senha');
  assert.equal(p.get('login-view').hidden, true);
  p.get('new-password').value = 'new test password';
  p.get('reset-form').emit('submit', { submitter: p.get('reset-submit') });
  await settle();
  assert.equal(p.get('reset-form').hidden, true);
  assert.equal(p.get('login-view').hidden, false);
  assert.equal(p.get('new-password').value, '');
  assert.equal(p.get('status').textContent, 'Senha alterada. Entre novamente.');
  assert.equal(p.get('panel-title').textContent, 'Bem-vindo a bordo');
});

test('login canvas has one bounded backing store and stops when the document leaves view', async () => {
  const p = page({ artwork: true });
  await settle();
  assert.equal(p.draws(), 0, 'first paint is deferred to one animation callback');
  assert.equal(p.rafs.size, 1);
  assert(p.canvas.width * p.canvas.height <= 1440 * 810);
  p.paint(50);
  assert.equal(p.draws(), 152);
  p.windowEvent('resize');
  assert.equal(p.draws(), 152, 'unchanged dimensions cause no duplicate draw');
  p.visibility(true);
  assert.equal(p.rafs.size, 0);
  assert.deepEqual([p.canvas.width, p.canvas.height], [1, 1]);
  p.windowEvent('resize');
  assert.equal(p.draws(), 152);
  p.visibility(false);
  assert.equal(p.rafs.size, 1);
  p.windowEvent('pagehide');
  assert.equal(p.rafs.size, 0);
  assert.deepEqual([p.canvas.width, p.canvas.height], [1, 1]);
  p.windowEvent('pageshow');
  assert.equal(p.rafs.size, 1);
  p.paint(100);
  assert.equal(p.draws(), 304);
  assert.deepEqual(p.requests.map(r => r.path), ['/v1/me']);
});

test('reduced motion paints the login artwork once with no animation loop', async () => {
  const p = page({ artwork: true, reducedMotion: true });
  await settle();
  assert.equal(p.rafs.size, 0);
  assert.equal(p.draws(), 152);
  p.windowEvent('resize');
  assert.equal(p.draws(), 152);
  p.get('motion-toggle').emit('click');
  assert.equal(p.rafs.size, 1);
});