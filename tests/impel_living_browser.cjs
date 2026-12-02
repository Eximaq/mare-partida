'use strict';
// Renderer smoke test, independent of login/backend. Browser mode uses real
// Chromium; --canvas exports the same camera views with the native decoder.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const http = require('node:http');
const {createHash} = require('node:crypto');
const {ROOT, SCRIPTS, loadLiving} = require('./helpers/impel-living-harness.cjs');
const OUTPUT = process.env.MARE_QA_DIR || path.join(ROOT, 'tmp/impel-living');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

// This exact harness runs with either the browser Canvas or native Canvas.
// It calls production Navigation/Camera and the complete presentation API.
function makeHarness(canvas) {
  const renderer = globalThis.MareImpelLiving;
  const map = globalThis.MareImpel.map;
  const nav = new globalThis.MareWorld.Navigation(map, 32);
  const camera = new globalThis.MareWorld.Camera();
  const actor = {...map.spawn};
  const before = JSON.stringify({spawn: map.spawn, colliders: map.colliders, width: map.width, height: map.height});
  const ctx = canvas.getContext('2d');
  function draw(seconds = 0, paused = false, overview = false) {
    camera.width = canvas.width; camera.height = canvas.height;
    if (overview) { camera.x = 0; camera.y = 0; }
    else camera.update(actor, map, 0, true, actor);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save(); ctx.translate(-camera.x, -camera.y);
    renderer.ground(ctx, camera, canvas.width, canvas.height, seconds, paused);
    const ordered = globalThis.MareWorld.sortDepth(renderer.props().map(prop => ({y: prop.base, obj: prop})));
    for (const item of ordered) renderer.prop(ctx, item.obj, seconds, paused);
    renderer.foreground(ctx, camera, canvas.width, canvas.height, seconds, paused);
    ctx.restore();
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let transparent = 0, colored = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] !== 255) transparent++;
      if (pixels[i] !== pixels[i + 1] || pixels[i + 1] !== pixels[i + 2]) colored++;
    }
    return {width: canvas.width, height: canvas.height, transparent, colored,
      camera: {x: camera.x, y: camera.y}, diagnostics: renderer.diagnostics?.() || null};
  }
  function walk(goal) {
    const start = {x: actor.x, y: actor.y};
    const route = nav.path(actor, goal), pathFound = route.length > 0;
    let steps = 0, valid = true, maxStep = 0, distance = 0;
    while (route.length && steps < 2200) {
      const x = actor.x, y = actor.y;
      nav.follow(actor, route, 200, .05);
      const d = Math.hypot(actor.x - x, actor.y - y);
      distance += d; maxStep = Math.max(maxStep, d);
      valid = valid && nav.walkable(actor.x, actor.y);
      steps++;
    }
    return {start, goal, actor: {x: actor.x, y: actor.y}, pathFound, steps, valid, maxStep, distance,
      reached: Math.hypot(actor.x - goal.x, actor.y - goal.y) < 2};
  }
  return {draw, walk, actor, canvas,
    resize(width, height) { canvas.width = width; canvas.height = height; },
    reset() { Object.assign(actor, map.spawn); },
    stable() { return before === JSON.stringify({spawn: map.spawn, colliders: map.colliders, width: map.width, height: map.height}); },
    blocked: () => [[200, 736], [2000, 736], [1088, 420], [1088, 1200]].map(([x, y]) => nav.walkable(x, y)),
    projectileClear: () => nav.projectileClear({x: 500, y: 600}, {x: 1700, y: 600}),
    state: () => renderer.state()
  };
}

const GOALS = [
  ['enemy', {x: 1744, y: 736}],
  ['north', {x: 1088, y: 496}],
  ['south', {x: 1088, y: 1088}],
  ['west', {x: 304, y: 736}],
  ['east', {x: 1872, y: 736}],
  ['entry', {x: 480, y: 736}]
];
function verifyFrame(frame) {
  assert.equal(frame.transparent, 0, 'the complete camera view has painted ground');
  assert(frame.colored > frame.width * frame.height * .2, 'the scene contains decoded art, not an empty frame');
}
function verifyRoute(route) {
  assert(route.pathFound && route.reached && route.valid && route.steps < 2200, 'walk reaches goal through solid-world navigation');
  assert(route.maxStep <= 10.0001, 'walking uses the speed budget without teleports');
  assert(route.distance + 2 >= Math.hypot(route.start.x - route.goal.x, route.start.y - route.goal.y));
}

async function native() {
  const {context, renderer, createCanvas} = await loadLiving();
  assert.equal(renderer.state(), 'ready', 'all production atlases decode');
  context.qaCanvas = createCanvas(2176, 1344);
  vm.runInContext('globalThis.qa = (' + makeHarness.toString() + ')(qaCanvas)', context);
  const qa = context.qa, result = {engine: 'native-canvas', routes: [], views: []};
  const capture = (name, width, height, overview = false) => {
    qa.resize(width, height); const frame = qa.draw(1.25, false, overview); verifyFrame(frame);
    fs.writeFileSync(path.join(OUTPUT, name + '.png'), qa.canvas.toBuffer('image/png'));
    result.views.push({name, ...frame});
  };
  capture('impel-living-overview', 2176, 1344, true);
  capture('impel-living-desktop-canvas', 1366, 768);
  const first = hash(qa.canvas.getContext('2d').getImageData(0, 0, 1366, 768).data);
  qa.draw(2.25); const moving = hash(qa.canvas.getContext('2d').getImageData(0, 0, 1366, 768).data);
  assert.notEqual(first, moving, 'authored effects animate at the entry camera');
  qa.draw(3.25, true); const paused = hash(qa.canvas.getContext('2d').getImageData(0, 0, 1366, 768).data);
  qa.draw(45, true);
  assert.equal(hash(qa.canvas.getContext('2d').getImageData(0, 0, 1366, 768).data), paused, 'paused visual time stays still');
  for (const [label, goal] of GOALS) { const route = qa.walk(goal); verifyRoute(route); result.routes.push({label, ...route}); }
  capture('impel-living-mobile-canvas', 393, 852);
  assert.deepEqual(Array.from(qa.blocked()), [false, false, false, false]);
  assert(qa.projectileClear()); assert(qa.stable());
  result.animation = true; result.paused = true; result.geometryPreserved = true;
  return result;
}

async function browser() {
  const {chromium} = require('playwright');
  const executablePath = process.env.CHROME_PATH || chromium.executablePath();
  const browser = await chromium.launch({headless: true, executablePath, args: ['--no-sandbox']});
  const scripts = SCRIPTS.map(file => '<script src="/' + file + '"></script>').join('');
  const html = '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<style>html,body{margin:0;background:#101923;overflow:hidden}canvas{display:block;width:100vw;height:100vh}</style><canvas id="scene"></canvas>' + scripts;
  const server = http.createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    if (pathname === '/') { res.writeHead(200, {'content-type': 'text/html'}); res.end(html); return; }
    const filename = path.resolve(ROOT, '.' + pathname);
    if (!filename.startsWith(ROOT + path.sep) || !fs.existsSync(filename) || !fs.statSync(filename).isFile()) { res.writeHead(404); res.end(); return; }
    const types = {'.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp'};
    res.writeHead(200, {'content-type': types[path.extname(filename)] || 'application/octet-stream'});
    fs.createReadStream(filename).pipe(res);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port;
  const result = {engine: 'chromium', views: [], routes: [], errors: [], missing: []};
  try {
    for (const view of [{name: 'desktop', width: 1366, height: 768, dpr: 1}, {name: 'mobile', width: 393, height: 852, dpr: 2}]) {
      const context = await browser.newContext({viewport: {width: view.width, height: view.height}, deviceScaleFactor: view.dpr, isMobile: view.name === 'mobile', hasTouch: view.name === 'mobile'});
      const page = await context.newPage();
      page.on('pageerror', error => result.errors.push(error.message));
      page.on('response', response => { if (response.status() >= 400 && !response.url().endsWith('/favicon.ico')) result.missing.push(response.url()); });
      await page.goto(url, {waitUntil: 'load'});
      await page.evaluate(async () => { await MareImpelLiving.prepare(); });
      await page.waitForFunction(() => MareImpelLiving.state() === 'ready', null, {timeout: 20000});
      await page.evaluate('globalThis.qa = (' + makeHarness.toString() + ')(document.querySelector("canvas"))');
      const frame = await page.evaluate(view => { qa.resize(view.width, view.height); return qa.draw(1.25); }, view); verifyFrame(frame);
      await page.screenshot({path: path.join(OUTPUT, 'impel-living-' + view.name + '-browser.png')});
      result.views.push({...view, ...frame});
      for (const [label, goal] of GOALS) { const route = await page.evaluate(goal => qa.walk(goal), goal); verifyRoute(route); result.routes.push({view: view.name, label, ...route}); }
      assert.deepEqual(await page.evaluate(() => qa.blocked()), [false, false, false, false]);
      assert(await page.evaluate(() => qa.projectileClear() && qa.stable()));
      await context.close();
    }
    assert.deepEqual(result.errors, []); assert.deepEqual(result.missing, []);
    return result;
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
}

(async () => {
  fs.mkdirSync(OUTPUT, {recursive: true});
  const result = process.argv.includes('--canvas') ? await native() : await browser();
  fs.writeFileSync(path.join(OUTPUT, 'impel-living-' + result.engine + '-results.json'), JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify({engine: result.engine, views: result.views.map(x => x.name), routes: result.routes.length, errors: result.errors || []}));
})().catch(error => { console.error(error.message); process.exitCode = 1; });
