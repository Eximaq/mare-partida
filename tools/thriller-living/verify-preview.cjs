#!/usr/bin/env node
/* Real preview scripts, navigation, atlases and Canvas; explicit DOM/event adapter.
 * This does not verify CSS layout, browser gestures, networking or deployment. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {fileURLToPath, pathToFileURL} = require('node:url');
const {createCanvas, Image} = require('@napi-rs/canvas');
const root = path.resolve(__dirname, '../..');
const directory = path.join(root, 'prototypes/maps/thriller');
const html = fs.readFileSync(path.join(directory, 'index.html'), 'utf8');
const attrs = source => Object.fromEntries([...source.matchAll(/([\w-]+)="([^"]*)"/g)].map(match => [match[1], match[2]]));

async function check(width, height) {
  const listeners = {}, elements = {}, all = [], requests = [];
  let nextFrame = null, raf = 0, storageTouches = 0;
  function element(tag, attributes = {}) {
    const classes = new Set((attributes.class || '').split(/\s+/).filter(Boolean));
    const item = {
      id: attributes.id || '', tagName: tag.toUpperCase(), dataset: {}, hidden: false, open: tag === 'details', style: {}, textContent: '', disabled: false, value: '', _listeners: {},
      setAttribute(key, value) {this[key] = String(value);},
      addEventListener(type, fn) {(this._listeners[type] ??= []).push(fn);},
      focus() {document.activeElement = this;}, setPointerCapture(id) {this.pointerId = id;},
      closest(selector) {return selector.split(',').includes(tag) ? this : null;},
      getBoundingClientRect() {
        return this.id === 'minimap' ? {left: width-180, top: 112, width: 154, height: 200.52} : {left: 23, top: 17, width, height};
      },
      classList: {add: (...values) => values.forEach(value => classes.add(value)), remove: (...values) => values.forEach(value => classes.delete(value)), contains: value => classes.has(value)}
    };
    for (const [key, value] of Object.entries(attributes)) if (key.startsWith('data-')) item.dataset[key.slice(5)] = value;
    return item;
  }
  function canvas(attributes = {}) {
    const target = createCanvas(Number(attributes.width) || width, Number(attributes.height) || height);
    Object.assign(target, element('canvas', attributes)); return target;
  }
  for (const match of html.matchAll(/<(canvas|button|select|output|div|details|span|p|aside)\b([^>]*)>/g)) {
    const attributes = attrs(match[2]);
    const item = match[1] === 'canvas' ? canvas(attributes) : element(match[1], attributes);
    all.push(item); if (item.id) elements[item.id] = item;
  }
  const document = {
    hidden: false, currentScript: null, activeElement: null, title: '',
    getElementById(id) {assert(elements[id], 'Missing HTML control: ' + id); return elements[id];},
    createElement(tag) {assert.equal(tag, 'canvas'); return canvas();},
    querySelector(selector) {return this.querySelectorAll(selector)[0] || null;},
    querySelectorAll(selector) {
      if (selector[0] === '.') return all.filter(item => item.classList.contains(selector.slice(1)));
      const data = /^\[data-(\w+)\]$/.exec(selector); return data ? all.filter(item => item.dataset[data[1]]) : [];
    },
    addEventListener(type, fn) {(listeners['document:'+type] ??= []).push(fn);}
  };
  class LocalImage extends Image {
    get complete() {return !this._loading && super.complete;}
    set src(value) {
      this._loading = true; const previous = this.onload;
      this.onload = (...args) => {this._loading = false; previous?.(...args);};
      const filename = String(value).startsWith('file:') ? fileURLToPath(value) : path.resolve(directory, value);
      requests.push(path.relative(root, filename).split(path.sep).join('/'));
      super.src = filename;
      this.decode().then(() => {this._loading = false; this.onload?.();}).catch(error => this.onerror?.(error));
    }
    get src() {return super.src;}
    addEventListener(type, fn) {const key = 'on'+type, previous = this[key]; this[key] = (...args) => {previous?.(...args); fn(...args);};}
  }
  const mediaListeners = [];
  const media = {matches: false, addEventListener(type, fn) {if (type === 'change') mediaListeners.push(fn);}};
  const storage = new Proxy({}, {get() {storageTouches++; throw new Error('Preview attempted to access a save store.');}, set() {storageTouches++; throw new Error('Preview attempted to write a save store.');}});
  const context = vm.createContext({
    console, document, Image: LocalImage, URL, performance, innerWidth: width, innerHeight: height, devicePixelRatio: 1,
    matchMedia: () => media, localStorage: storage, sessionStorage: storage,
    setTimeout(fn, ms) {const timer = setTimeout(fn, ms); timer.unref(); return timer;}, clearTimeout,
    requestAnimationFrame(fn) {nextFrame = fn; return ++raf;}, cancelAnimationFrame() {nextFrame = null;},
    addEventListener(type, fn) {(listeners[type] ??= []).push(fn);},
    fetch() {throw new Error('Preview made an unexpected network request.');}
  });
  for (const [, src] of html.matchAll(/<script src="([^"]+)"/g)) {
    const filename = path.resolve(directory, src);
    assert(fs.existsSync(filename), 'Missing preview script: ' + path.relative(root, filename));
    document.currentScript = {src: pathToFileURL(filename).href};
    vm.runInContext(fs.readFileSync(filename, 'utf8'), context, {filename});
  }
  const q = context.__thrillerPreview;
  assert(q?.ready, 'Preview should expose its readiness promise'); await q.ready;
  assert.equal(q.state.error, null); assert.equal(q.state.ready, true); assert.equal(elements.loading.hidden, true);
  assert.equal(q.hero.x, 1896); assert.equal(q.hero.y, 4822); assert.equal(q.camera.zoom, 1);
  assert(q.navigation.walkable(q.hero.x, q.hero.y));
  const emit = (item, type, event = {}) => (item._listeners[type] || []).forEach(fn => fn({target:item, button:0, pointerId:1, preventDefault(){}, ...event}));
  const emitWindow = (type, event = {}) => (listeners[type] || []).forEach(fn => fn({target:elements['world-canvas'], preventDefault(){}, ...event}));
  const click = id => emit(elements[id], 'click');
  const stats = () => typeof q.renderer.terrain?.stats === 'function' ? q.renderer.terrain.stats() : q.renderer.terrain?.stats;

  click('zoom-out'); assert.equal(q.camera.zoom, .95); click('zoom-out'); click('zoom-out'); assert.equal(q.camera.zoom, .9);
  q.setZoom(1.1); assert.equal(elements['zoom-in'].disabled, true); q.setZoom(1);
  click('overview'); assert.equal(q.state.overview, true); q.render();
  assert(q.camera.width >= 3840 && q.camera.height >= 4992);
  const beforeCache = stats()?.builtChunks;
  for (let i = 0; i < 3; i++) q.render();
  if (beforeCache !== undefined) assert.equal(stats().builtChunks, beforeCache, 'Overview rebuilt the native terrain cache');
  const overviewChunkRebuilds = beforeCache === undefined ? null : stats().builtChunks-beforeCache;
  click('overview'); assert.equal(q.camera.zoom, 1);

  const point = {x:1896,y:4728}, rect = elements['world-canvas'].getBoundingClientRect();
  emit(elements['world-canvas'], 'pointerdown', {pointerType:'touch', clientX:rect.left+(point.x-q.camera.x)*q.camera.zoom, clientY:rect.top+(point.y-q.camera.y)*q.camera.zoom});
  assert.equal(q.state.lastRouteResult.ok, true); assert(Math.abs(q.state.destination.y-4728) < 1);
  for (let i = 0; i < 30 && q.state.route.length; i++) q.step(.05);
  assert(Math.hypot(q.hero.x-point.x, q.hero.y-point.y) < 2);

  q.visit('entrada');
  emitWindow('keydown', {code:'KeyW'}); q.step(.1); emitWindow('keyup', {code:'KeyW'});
  assert(q.hero.y < 4822); const keyboardY = q.hero.y; q.step(.1); assert.equal(q.hero.y, keyboardY);
  const up = all.find(item => item.dataset.key === 'ArrowUp');
  emit(up, 'pointerdown'); q.step(.1); assert(q.hero.y < keyboardY); emit(up, 'pointercancel');
  const touchY = q.hero.y; q.step(.1); assert.equal(q.hero.y, touchY); assert.equal(up.classList.contains('held'), false);
  emitWindow('keydown', {code:'KeyW'}); emitWindow('blur'); q.step(.1); assert.equal(q.hero.y, touchY);

  const visitButton = all.find(item => item.dataset.visit === 'cemiterio'); emit(visitButton, 'click');
  assert(Math.hypot(q.hero.x-932, q.hero.y-3279) < 2);
  const original = JSON.stringify(context.MareLateArchipelago.specs), position = {x:q.hero.x,y:q.hero.y}, selection = [];
  for (const [id, monster] of [['thriller-bark-02','Perona'],['thriller-bark-03','Ryuma'],['thriller-bark-04','Oars'],['thriller-bark-01','Absalom']]) {
    elements.destination.value = id; emit(elements.destination, 'change');
    assert.equal(q.spec.monster, monster); assert.equal(q.encounters.length, 6);
    assert(q.encounters.every(point => point.type === q.spec.type && point.id.startsWith(id+'-')));
    assert.equal(elements['encounter-summary'].textContent, '6 encontros de '+monster);
    assert.deepEqual({x:q.hero.x,y:q.hero.y}, position); selection.push({id, monster, levels:[q.spec.min,q.spec.max]});
  }
  assert.equal(JSON.stringify(context.MareLateArchipelago.specs), original);
  emitWindow('keydown', {code:'ArrowUp', target:elements.destination}); q.step(.1); assert.deepEqual({x:q.hero.x,y:q.hero.y}, position);

  assert.equal(elements['minimap-panel'].hidden, width <= 600); q.setMinimap(true); assert.equal(elements['minimap-panel'].hidden, false);
  const miniRect = elements.minimap.getBoundingClientRect();
  emit(elements.minimap, 'pointerdown', {clientX:miniRect.left+1889/3840*miniRect.width, clientY:miniRect.top+2852/4992*miniRect.height});
  assert.equal(q.state.lastRouteResult.ok, true); assert(Math.abs(q.state.lastRouteResult.requested.x-1889) < .001);
  assert(Math.abs(q.state.lastRouteResult.requested.y-2852) < .001); q.visit('entrada');
  click('minimap-toggle'); assert.equal(elements['minimap-panel'].hidden, true);

  q.render(); click('ambient'); q.render(); const frozen = q.renderer.time;
  for (let i = 0; i < 4; i++) {q.step(.1); q.render();}
  assert.equal(q.renderer.time, frozen); assert.equal(elements.ambient['aria-pressed'], 'false');
  click('ambient'); for (let i = 0; i < 3; i++) {q.step(.1); q.render();} assert(q.renderer.time > frozen);
  media.matches = true; mediaListeners.forEach(fn => fn({matches:true})); click('ambient');
  assert.equal(q.state.ambient, false); media.matches = false; mediaListeners.forEach(fn => fn({matches:false})); click('ambient');
  assert.equal(q.state.ambient, true);
  document.hidden = true; (listeners['document:visibilitychange'] || []).forEach(fn => fn());
  const hiddenTime = q.renderer.time; nextFrame?.(1000); nextFrame?.(1100); assert.equal(q.renderer.time, hiddenTime);
  document.hidden = false; (listeners['document:visibilitychange'] || []).forEach(fn => fn()); nextFrame?.(1200); nextFrame?.(1250);

  const pixels = elements['world-canvas'].getContext('2d').getImageData(0, 0, width, height).data, colors = new Set();
  for (let i = 0; i < pixels.length; i += 1684) colors.add([pixels[i], pixels[i+1], pixels[i+2]].join(','));
  assert(colors.size > 40, 'The real scene should contain more than a flat loading screen');
  assert.equal(storageTouches, 0);
  assert(requests.length >= 11);
  assert(requests.every(file => file.startsWith('assets/thriller-bark/living-island/') || file.startsWith('prototypes/maps/dawn/assets/luffy/')), 'The preview requested scenery from another map');
  return {viewport:[width,height], ready:true, objects:q.objects.length, loadedAssets:[...new Set(requests)], destinations:selection,
    sourceGeometryUnchanged:true, saveStoreAccesses:storageTouches, keyboard:true, pointerRoute:true, minimapRoute:true,
    touchDirectionalHandlers:true, inputRelease:true, zoomRange:[.9,1.1], initialZoom:1, overview:true,
    overviewChunkRebuilds,
    ambientPause:true, ambientResume:true, reducedMotion:true, hiddenDocumentPause:true, variedCanvasColors:colors.size};
}
async function main() {
  const started = performance.now();
  const report = {kind:'Node DOM adapter with real Canvas, art, scripts and navigation', browserVerified:false,
    cssLayoutVerified:false, realTouchGesturesVerified:false, results:[await check(1366,900), await check(390,844)], elapsedMs:Math.round(performance.now()-started)};
  if (process.argv[2] === '--output' && process.argv[3]) {
    const file = path.resolve(process.argv[3]); fs.mkdirSync(path.dirname(file), {recursive:true}); fs.writeFileSync(file, JSON.stringify(report,null,2)+'\n');
  } else if (process.argv.length > 2) throw new Error('Usage: node tools/thriller-living/verify-preview.cjs [--output file.json]');
  process.stdout.write(JSON.stringify(report,null,2)+'\n');
}
main().catch(error => {console.error(error); process.exitCode = 1;});
