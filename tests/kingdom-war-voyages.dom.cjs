'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const fs=require('node:fs'),path=require('node:path');
const {createCanvas}=require('@napi-rs/canvas');
const V=require('../kingdom-war-voyages.js');
test('polling preserves moving DOM nodes, names remain text, and returning from a hidden tab cannot replay arrivals',()=>{
  const dom=new JSDOM('<div class="war-map"></div>',{pretendToBeVisual:true}),win=dom.window;
  const pending=new Map();let id=0,time=2000;
  win.requestAnimationFrame=fn=>{pending.set(++id,fn);return id;};win.cancelAnimationFrame=id=>pending.delete(id);
  const host=win.document.querySelector('.war-map'),controller=V.create({host,now:()=>time});
  const snapshot={times:{id:'week-1'},voyages:[{id:'a',name:'<img src=x onerror=alert(1)>',journey:{from:'port',to:'dawn',kind:'attack',startedAt:1000,arrivesAt:6000}}]};
  controller.update(snapshot);assert.equal(host.querySelectorAll('.war-voyage').length,0);
  controller.resume();const boat=host.querySelector('.war-voyage');
  assert.equal(boat.querySelector('.war-voyage-name').textContent,'<img src=x onerror=alert(1)>');
  assert.equal(boat.querySelector('img'),null,'a character name must never become markup');
  time=3000;controller.update(structuredClone(snapshot));
  assert.equal(host.querySelector('.war-voyage'),boat,'polls cannot replace an in-flight ship');
  assert.equal(pending.size,1,'only one animation loop may be alive');
  controller.pause();assert.equal(pending.size,0);
  time=9000;controller.resume();assert.equal(host.querySelectorAll('.war-voyage').length,0);
  assert.equal(pending.size,0,'expired voyages cannot keep a background loop alive');
  controller.destroy();assert.equal(host.children.length,0);dom.window.close();
});

test('a return order replaces its outbound ship, and session cleanup removes every passenger',()=>{
  const dom=new JSDOM('<div class="war-map"></div>',{pretendToBeVisual:true}),win=dom.window;
  win.requestAnimationFrame=()=>1;win.cancelAnimationFrame=()=>{};
  const host=win.document.querySelector('.war-map');let time=2000;
  const controller=V.create({host,now:()=>time});
  const data={times:{id:'week-1'},voyages:[{id:'a',name:'Ana',journey:{from:'port',to:'dawn',kind:'attack',startedAt:1000,arrivesAt:6000}}]};
  controller.update(data);controller.resume();const old=host.querySelector('.war-voyage');
  time=8000;data.voyages[0].journey={from:'dawn',to:'port',kind:'return',startedAt:7000,arrivesAt:12000};
  controller.update(data);
  assert.equal(old.isConnected,false);assert.equal(host.querySelectorAll('.war-voyage').length,1);
  assert.match(host.querySelector('.war-voyage').getAttribute('aria-label'),/Ana · Voltando · Porto/);
  controller.clear();assert.equal(host.querySelectorAll('.war-voyage').length,0);
  controller.destroy();dom.window.close();
});

test('sailing uses the crew vessel appearance and flag while public identity updates retain the moving ship',()=>{
  const dom=new JSDOM('<div class="war-map"></div>',{pretendToBeVisual:true,runScripts:'outside-only'}),win=dom.window;
  const surfaces=new WeakMap(),surface=canvas=>{if(!surfaces.has(canvas))surfaces.set(canvas,createCanvas(canvas.width,canvas.height));return surfaces.get(canvas);};
  win.HTMLCanvasElement.prototype.getContext=function(){return surface(this).getContext('2d');};
  win.HTMLCanvasElement.prototype.toDataURL=function(){return surface(this).toDataURL('image/png');};
  for(const file of ['crew-flag.js','crew-vessel.js'])win.eval(fs.readFileSync(path.join(__dirname,'..',file),'utf8'));
  win.requestAnimationFrame=()=>1;win.cancelAnimationFrame=()=>{};
  const host=win.document.querySelector('.war-map'),controller=V.create({host,now:()=>2000});
  const snapshot={times:{id:'week-1'},crews:[{id:'straw',name:'Piratas do Sol',tag:'SOL',faction:'pirate',flag:'3'.repeat(1024),
    facilities:{hull:4,command:2},shipAppearance:'naval'}],voyages:[{id:'a',name:'Ana',crew:'straw',journey:{from:'port',to:'dawn',kind:'attack',startedAt:1000,arrivesAt:6000}}]};
  controller.update(snapshot);controller.resume();
  const boat=host.querySelector('.war-voyage');
  assert.equal(boat.querySelector('.crew-ship-scene')?.dataset.stage,'4','the fleet must display its real hull level');
  assert.equal(boat.querySelector('.crew-ship-scene')?.dataset.appearance,'naval');
  assert.ok(boat.querySelector('.crew-ship-flag img')?.src.startsWith('data:image/png;base64,'),'the shared mast carries the crew flag');
  assert.match(boat.querySelector('.war-voyage-crew').textContent,/Piratas do Sol/);
  assert.equal(boat.querySelector('.war-voyage-faction')?.textContent,'Pirata');
  assert.match(boat.getAttribute('aria-label'),/Pirata/);
  snapshot.crews[0].shipAppearance='corsair';
  controller.update(snapshot);
  assert.equal(host.querySelector('.war-voyage'),boat,'an appearance refresh must not restart the journey');
  assert.equal(boat.querySelector('.crew-ship-scene')?.dataset.appearance,'corsair');
  assert.equal(host.querySelectorAll('.war-voyage-route').length,1);
  controller.destroy();dom.window.close();
});

test('leaving the viewport suspends sailing work and returning never replays a finished voyage',()=>{
  const dom=new JSDOM('<div class="war-map"></div>',{pretendToBeVisual:true}),win=dom.window;
  const frames=new Map();let next=0,time=2000,visibility;
  win.requestAnimationFrame=fn=>{frames.set(++next,fn);return next;};win.cancelAnimationFrame=id=>frames.delete(id);
  win.IntersectionObserver=class{constructor(callback){visibility=callback;}observe(){}disconnect(){}};
  const host=win.document.querySelector('.war-map'),controller=V.create({host,now:()=>time});
  controller.update({times:{id:'week-1'},voyages:[{id:'a',name:'Ana',journey:{from:'port',to:'dawn',kind:'attack',startedAt:1000,arrivesAt:6000}}]});
  controller.resume();assert.equal(frames.size,1);
  assert.equal(typeof visibility,'function','the sailing layer must observe whether its map is visible');
  visibility([{isIntersecting:false}]);assert.equal(frames.size,0,'a hidden map must not consume animation frames');
  time=9000;visibility([{isIntersecting:true}]);
  assert.equal(host.querySelectorAll('.war-voyage').length,0);assert.equal(frames.size,0);
  controller.destroy();dom.window.close();
});
