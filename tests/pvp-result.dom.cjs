'use strict';

// Execute the shipped overlay with a real DOM. jsdom is an isolated QA tool:
// NODE_PATH=/path/to/qa-tools/node_modules node --test tests/pvp-result.dom.cjs
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const modulePath=path.join(__dirname,'..','pvp-result.js');

function boot({reduced=false,saved={},assetBase,scriptUrl}={}){
  const dom=new JSDOM('<!doctype html><button id="origin">Combate</button><section id="stage"></section>',{url:'https://pvp-qa.invalid/',runScripts:'outside-only'});
  const w=dom.window,timers=new Map();let next=0;
  if(assetBase)w.document.documentElement.setAttribute('data-pvp-result-assets',assetBase);
  if(scriptUrl)Object.defineProperty(w.document,'currentScript',{value:{src:scriptUrl}});
  w.matchMedia=()=>({matches:reduced});
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
  w.setTimeout=(fn,ms)=>{const id=++next;timers.set(id,{fn,ms});return id;};
  w.clearTimeout=id=>timers.delete(id);
  for(const [key,value]of Object.entries(saved))w.sessionStorage.setItem(key,value);
  if(fs.existsSync(modulePath))w.eval(fs.readFileSync(modulePath,'utf8'));
  const data={key:'coliseu:player-one:match-one',outcome:'win',mode:'Liga do Coliseu',detail:'+10 pontos',host:w.document.querySelector('#stage')};
  return {w,doc:w.document,api:w.MarePvpResult,data,timers,dom,
    saved:()=>Object.fromEntries(Object.keys(w.sessionStorage).map(key=>[key,w.sessionStorage.getItem(key)]))};
}

test('confirmed result opens one accessible overlay and never treats server text as markup',t=>{
  const h=boot();t.after(()=>h.dom.window.close());
  assert.equal(typeof h.api?.show,'function','the shared PvP result presenter is available');
  assert.equal(h.api.show({...h.data,detail:'<img src=x onerror="alert(1)">'}),true);
  const dialog=h.doc.querySelector('[data-pvp-result]');
  assert.equal(dialog.open,true);
  assert.equal(dialog.dataset.outcome,'win');
  assert.equal(dialog.querySelector('h2').textContent,'VITÓRIA');
  assert.match(dialog.textContent,/<img src=x/);
  assert.equal(dialog.querySelectorAll('img').length,1,'detail stays text, not a second image');
  assert.equal(dialog.querySelector('button').textContent,'Continuar');
  assert.match(dialog.querySelector('img').getAttribute('src'),/victory\.gif(?:\?|$)/);
});

test('the same result is not replayed after polling or reconnecting; explicit replay is allowed',t=>{
  const h=boot();t.after(()=>h.dom.window.close());
  assert.equal(typeof h.api?.show,'function');
  h.api.show(h.data);h.api.dismiss();
  assert.equal(h.api.show(h.data),false);
  const reloaded=boot({saved:h.saved()});t.after(()=>reloaded.dom.window.close());
  assert.equal(reloaded.api.show(reloaded.data),false);
  assert.equal(reloaded.api.show({...reloaded.data,replay:true}),true);
  assert.equal(reloaded.doc.querySelectorAll('[data-pvp-result][open]').length,1);
});

test('reduced motion uses a static result and all exit paths remove modal input blocking',t=>{
  const h=boot({reduced:true});t.after(()=>h.dom.window.close());
  assert.equal(typeof h.api?.show,'function');
  h.doc.querySelector('#origin').focus();
  h.api.show({...h.data,outcome:'loss'});
  const dialog=h.doc.querySelector('[data-pvp-result]');
  assert.match(dialog.querySelector('img').getAttribute('src'),/defeat\.webp(?:\?|$)/);
  assert.equal(dialog.querySelector('h2').textContent,'DERROTA');
  h.api.dismiss({host:h.doc.createElement('div')});
  assert.equal(h.api.isOpen(),true,'another owner cannot dismiss this result');
  dialog.querySelector('button').click();
  assert.equal(h.api.isOpen(),false);
  assert.equal(h.doc.activeElement.id,'origin');
  assert.equal(h.timers.size,0);
  assert.equal(h.doc.querySelector('[data-pvp-result]'),null);
});

test('cancel, automatic completion and image failure retain an escape and a readable result',t=>{
  const h=boot();t.after(()=>h.dom.window.close());
  assert.equal(typeof h.api?.show,'function');
  h.api.show(h.data);
  let dialog=h.doc.querySelector('[data-pvp-result]');
  dialog.querySelector('img').dispatchEvent(new h.w.Event('error'));
  assert.equal(dialog.dataset.art,'fallback');
  assert.equal(dialog.querySelector('h2').textContent,'VITÓRIA');
  dialog.dispatchEvent(new h.w.Event('cancel',{cancelable:true}));
  assert.equal(h.api.isOpen(),false);
  h.api.show({...h.data,key:'coliseu:player-one:match-two'});
  dialog=h.doc.querySelector('[data-pvp-result]');
  dialog.querySelector('img').dispatchEvent(new h.w.Event('load'));
  const completion=[...h.timers.values()].find(x=>x.ms>=3000&&x.ms<=4500);
  assert.ok(completion,'the one-shot animation ends without requiring a click');
  completion.fn();
  assert.equal(h.api.isOpen(),false);
});

test('late image/timer callbacks cannot remove a newer result and hidden owners cancel cleanly',t=>{
  const h=boot();t.after(()=>h.dom.window.close());
  assert.equal(typeof h.api?.show,'function');
  h.api.show(h.data);
  const prior=h.doc.querySelector('[data-pvp-result]'),late=[...h.timers.values()].map(x=>x.fn);
  h.api.show({...h.data,key:'god-valley:player-one:edition-two',outcome:'loss',mode:'God Valley'});
  prior.querySelector('img').dispatchEvent(new h.w.Event('load'));
  late.forEach(fn=>fn());
  assert.equal(h.doc.querySelector('[data-pvp-result] h2').textContent,'DERROTA');
  h.api.dismiss({host:h.data.host});
  assert.equal(h.api.isOpen(),false);
});

test('unsupported and cancelled outcomes do not become a defeat; draw has a neutral title',t=>{
  const h=boot();t.after(()=>h.dom.window.close());
  assert.equal(typeof h.api?.show,'function');
  for(const outcome of [undefined,'technical','cancelled','no-attackers'])assert.equal(h.api.show({...h.data,outcome}),false);
  assert.equal(h.doc.querySelector('[data-pvp-result]'),null);
  assert.equal(h.api.show({...h.data,outcome:'draw'}),true);
  assert.equal(h.doc.querySelector('h2').textContent,'EMPATE');
  assert.equal(h.doc.querySelector('[data-pvp-result] img'),null,'draw does not borrow victory or defeat art');
});

test('result owns window shortcuts and clears held movement before opening',t=>{
  const h=boot();t.after(()=>h.dom.window.close());let blur=0,background=0;
  h.w.addEventListener('blur',()=>blur++);
  h.w.addEventListener('keydown',()=>background++,true);
  h.api.show(h.data);
  assert.equal(blur,1,'held world movement is released at the modal boundary');
  const button=h.doc.querySelector('[data-pvp-result] button');
  const shortcut=new h.w.KeyboardEvent('keydown',{key:'i',ctrlKey:true,bubbles:true,cancelable:true});
  button.dispatchEvent(shortcut);
  assert.equal(background,0,'modifier shortcuts never open a background HUD');
  assert.equal(shortcut.defaultPrevented,false,'browser-reserved actions keep their default');
  button.dispatchEvent(new h.w.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
  assert.equal(background,0,'Escape belongs to the result, not a background menu');
  assert.equal(h.api.isOpen(),false);
});

test('a background dropdown cannot swallow the first click on Continue',t=>{
  const h=boot();t.after(()=>h.dom.window.close());let swallowed=0;
  for(const type of ['pointerdown','click'])h.doc.addEventListener(type,event=>{swallowed++;event.preventDefault();event.stopImmediatePropagation();},true);
  h.api.show(h.data);
  const button=h.doc.querySelector('[data-pvp-result] button');
  button.dispatchEvent(new h.w.Event('pointerdown',{bubbles:true,cancelable:true}));button.click();
  assert.equal(h.api.isOpen(),false);
  assert.equal(swallowed,0,'all pointer capture belongs to the top result');
});

test('explicit repeat decodes a fresh GIF while reusing its downloaded bytes',async t=>{
  const h=boot();t.after(()=>h.dom.window.close());let requests=0,next=0;const revoked=[];
  h.w.fetch=async()=>{requests++;return {ok:true,blob:async()=>new h.w.Blob(['gif'],{type:'image/gif'})};};
  h.w.URL.createObjectURL=()=>`blob:result-${++next}`;
  h.w.URL.revokeObjectURL=url=>revoked.push(url);
  h.api.show(h.data);await new Promise(setImmediate);
  const first=h.doc.querySelector('img').src;assert.match(first,/^blob:/);
  h.api.dismiss();assert.deepEqual(revoked,[first]);
  h.api.show({...h.data,replay:true});await new Promise(setImmediate);
  const second=h.doc.querySelector('img').src;
  assert.notEqual(second,first,'a completed single-play GIF restarts from frame zero');
  assert.equal(requests,1,'replays do not download the same GIF again');
  h.api.dismiss();assert.deepEqual(revoked,[first,second]);
});

test('compact Pages loads both result variants from its immutable on-demand asset origin',t=>{
  const assetBase='https://raw.githubusercontent.com/Eximaq/mare-partida/'+ 'a'.repeat(40)+'/assets/ui/pvp-results/';
  for(const reduced of [false,true]){
    const h=boot({reduced,assetBase,scriptUrl:'https://pvp-qa.invalid/pvp-result.js?v=1234567890abcdef'});
    t.after(()=>h.dom.window.close());h.api.show({...h.data,outcome:'loss'});
    const image=h.doc.querySelector('.pvp-result-art');
    assert.equal(image.src,assetBase+'defeat'+(reduced?'.webp':'.gif')+'?v=1234567890abcdef');
  }
});

test('a cold remote image can arrive after six seconds and still present the complete result',t=>{
  const assetBase='https://raw.githubusercontent.com/Eximaq/mare-partida/'+'a'.repeat(40)+'/assets/ui/pvp-results/';
  for(const reduced of [false,true]){
    const h=boot({reduced,assetBase});t.after(()=>h.dom.window.close());h.api.show(h.data);
    assert([...h.timers.values()].every(timer=>timer.ms<=15000),'remote loading remains bounded');
    for(const [id,timer] of [...h.timers])if(timer.ms<=6000){h.timers.delete(id);timer.fn();}
    const dialog=h.doc.querySelector('[data-pvp-result]');
    assert(dialog?.open,'the result remains available while its remote art is arriving');
    dialog.querySelector('img').dispatchEvent(new h.w.Event('load'));
    assert.equal(dialog.dataset.art,'ready','a valid image is not discarded by a premature fallback');
    assert([...h.timers.values()].some(timer=>timer.ms>=3000&&timer.ms<=4500),'the complete presentation runs after the image loads');
    dialog.querySelector('button').click();assert.equal(h.api.isOpen(),false,'Continue stays immediate');
  }
});
