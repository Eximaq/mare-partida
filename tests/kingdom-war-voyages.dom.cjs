'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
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
