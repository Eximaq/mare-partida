'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const candidate = path.join(__dirname, '..', 'game-loading.js');
const source = fs.existsSync(candidate) ? fs.readFileSync(candidate, 'utf8') : '';

// The real shipped bundle runs here; only browser/worker boundaries are supplied.
function boot({ remote = false, worker = true, failImages = false } = {}) {
  class Element extends EventTarget {
    constructor() { super();this.attrs = new Map();this.dataset = {};this.hidden = false;this.textContent = '';this.isConnected = true; }
    setAttribute(k, v) { this.attrs.set(k, String(v)); }
    getAttribute(k) { return this.attrs.get(k) ?? null; }
    hasAttribute(k) { return this.attrs.has(k); }
    removeAttribute(k) { this.attrs.delete(k); }
    focus() { this.focused = true; }
  }
  const screen = new Element(), app = new Element(), meter = new Element(), output = new Element(), phase = new Element(), retry = new Element(), title = new Element();
  const character = new Element(), decoy = new Element(), canvas = new Element();
  const start = { classList: { contains: () => false } };
  const nodes = { progress: meter, output, '[role="status"]': phase, '[role=status]': phase, '[data-loading-retry]': retry, button: decoy, h1: title };
  screen.querySelector = key => nodes[key] ?? null;
  const doc = new EventTarget();doc.hidden = false;doc.baseURI = 'https://game.test/demo/index.html';
  doc.documentElement = new Element();doc.documentElement.dataset.gameContent = 'game-content-demo.json';
  if (remote) doc.documentElement.setAttribute('data-remote-game-assets', '');
  doc.getElementById = key => ({ gameLoading: screen, app, characterName: character, startOverlay: start, 'loading-background': canvas }[key] ?? null);
  doc.defaultView = { MutationObserver: class { observe() {} disconnect() {} } };
  screen.ownerDocument = doc;meter.setAttribute('value', '0');
  let reloads = 0, syncs = 0, registrations = 0;
  const messages = [], imageURLs = [];
  const serviceWorker = worker ? {
    controller: { scriptURL: 'https://game.test/demo/game-content-worker.js?on-demand=1', postMessage: m => messages.push(m) },
    async register(url, options) { registrations++;assert.equal(String(url), this.controller.scriptURL);assert.equal(options.scope, 'https://game.test/demo/'); },
    addEventListener() {}, removeEventListener() {}
  } : undefined;
  class Image {
    set src(url) { imageURLs.push(url);if (failImages) queueMicrotask(() => this.onerror?.(new Error('art unavailable'))); }
  }
  const box = { document: doc, navigator: { serviceWorker }, caches: {}, URL, Image,
    console: { warn() {} }, setTimeout, clearTimeout, queueMicrotask,
    location: { reload() { reloads++; } }, MareUI: { syncModals() { syncs++; } } };
  box.window = box;vm.createContext(box);vm.runInContext(source, box);
  assert.equal(typeof box.MareGameLoading?.prepare, 'function', 'loading screen must expose the existing boot contract');
  return { box, screen, app, meter, output, phase, retry, decoy, character, messages, imageURLs,
    reloads: () => reloads, syncs: () => syncs, registrations: () => registrations };
}

test('worker binding remains on demand and completion never waits for decorative images', async () => {
  const f = boot(), ready = f.box.MareGameLoading.prepare();
  assert.equal(await ready, true);
  assert.equal(await f.box.MareGameLoading.prepare(), true);
  assert.equal(f.registrations(), 1);
  assert.equal(f.messages.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(f.messages[0])), { type: 'bind', catalog: 'game-content-demo.json', onDemand: true });
  assert.equal(f.meter.getAttribute('value'), null, 'no invented intermediate percentage');
  f.box.MareGameLoading.finish();
  assert.equal(f.screen.hidden, true);assert.equal(f.app.inert, false);assert.equal(f.app.getAttribute('aria-busy'), null);
  assert.equal(f.syncs(), 1);assert.equal(f.character.focused, true);
});

test('failure keeps the app blocked and retry usable despite a late completion', () => {
  const f = boot();f.box.MareGameLoading.fail('Sem conexão com os arquivos.');
  assert.equal(f.phase.textContent, 'Sem conexão com os arquivos.');assert.equal(f.screen.hidden, false);
  assert.equal(f.app.inert, true);assert.equal(f.app.getAttribute('aria-busy'), 'true');
  assert.equal(f.retry.hidden, false);assert.equal(f.retry.focused, true);assert.notEqual(f.decoy.focused, true);
  f.retry.dispatchEvent(new Event('click'));assert.equal(f.reloads(), 1);
  f.box.MareGameLoading.finish();assert.equal(f.screen.hidden, false);assert.equal(f.app.inert, true);assert.equal(f.syncs(), 0);
});

test('unavailable artwork and optional worker do not prevent finishing the original app flow', async () => {
  const f = boot({ worker: false, failImages: true });
  assert.equal(await f.box.MareGameLoading.prepare(), false);
  await new Promise(resolve => setImmediate(resolve));
  f.box.MareGameLoading.finish();
  assert.equal(f.screen.hidden, true);assert.equal(f.app.inert, false);assert.equal(f.syncs(), 1);
  assert.equal(f.box.MareGameLoading.remoteAssets, false);
  const remote = boot({ remote: true, worker: false });
  assert.equal(remote.box.MareGameLoading.remoteAssets, true);assert.equal(await remote.box.MareGameLoading.prepare(), false);
});

const decorationEnd = source.indexOf("})(typeof globalThis");
const decorationSource = source.slice(0, source.indexOf("\n", decorationEnd));

async function setup({reduced=false}={}){
 const frames=new Map();let next=0,draws=0;
 const ctx=new Proxy({createLinearGradient(){return {addColorStop(){}}},createRadialGradient(){return {addColorStop(){}}},drawImage(){draws++;}},
  {get(obj,key){return obj[key]||(()=>{});}});
 const canvas={width:300,height:150,isConnected:true,getContext:()=>ctx};
 const box={Image:class{width=1440;height=810;set src(v){queueMicrotask(()=>this.onload());}},document:{hidden:false},
  innerWidth:1868,innerHeight:920,devicePixelRatio:1.25,matchMedia:()=>({matches:reduced,addEventListener(){},removeEventListener(){}}),
  addEventListener(){},removeEventListener(){},requestAnimationFrame(fn){frames.set(++next,fn);return next;},cancelAnimationFrame(id){frames.delete(id);}};
 vm.runInNewContext(decorationSource,box);
 const art=await box.KaizokuLoadingBackground.create({canvas,assets:{ocean:'ocean.webp',ship:'ship.webp'}});
 return {art,canvas,frames,draws:()=>draws,paint(){
  assert.equal(frames.size,1);
  const [[id,fn]]=frames;frames.delete(id);fn(100);
 }};
}
test('decorative artwork does not paint before the loader starts',async()=>{
 const f=await setup();
 assert.equal(f.draws(),0);
 f.art.start();f.paint();assert(f.draws()>0);
});
test('loading canvas has a bounded backing store and releases it on completion',async()=>{
 const f=await setup();f.art.start();f.paint();
 assert(f.canvas.width*f.canvas.height<=1440*810);
 const at=f.draws();f.art.destroy();
 assert.equal(f.canvas.width*f.canvas.height,1);assert.equal(f.frames.size,0);assert.equal(f.draws(),at);
});
test('reduced motion paints once and schedules no animation loop',async()=>{
 const f=await setup({reduced:true});f.art.start();f.paint();
 assert(f.draws()>0);assert.equal(f.frames.size,0);
});
