'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

test('HUD shows only game round-trip latency and FPS, including when the measurement is unavailable',()=>{
  const timers=[],elements=new Map();
  const element=()=>({children:[],attrs:{},dataset:{},textContent:'',append(...nodes){this.children.push(...nodes);for(const n of nodes)if(n.id)elements.set(n.id,n);},setAttribute(k,v){this.attrs[k]=v;}});
  const app=element();
  const client={available:true,data:{online:{}},network:{rttMs:92.7,ageMs:120,intervalMs:756.4},subscribe(){}};
  const context={document:{createElement:element,body:app,getElementById:id=>id==='app'?app:null,addEventListener(){}},setInterval:fn=>timers.push(fn),clearInterval(){},addEventListener(){}};
  vm.runInNewContext(fs.readFileSync('apps/account-client/game-ui.js','utf8'),context);
  context.MareOnlineGameUI.mount(client,{sync(){},message(){}});
  const tick=timers[0];tick();
  const meter=elements.get('onlinePerformance');
  assert.equal(meter.children[0].textContent,'93 ms');
  assert.match(meter.children[1].textContent,/FPS$/);
  assert.equal(meter.children.length,2);
  assert.equal(meter.attrs['aria-label'], '93 ms · — FPS');
  client.realtime={connected:true,rttMs:36.8,ageMs:80,intervalMs:756};
  tick();assert.equal(meter.children[0].textContent,'37 ms');
  client.realtime.rttMs=null; tick();assert.equal(meter.children[0].textContent,'— ms');
  client.realtime.connected=false;tick();assert.equal(meter.children[0].textContent,'93 ms');
  client.available=false;tick();assert.equal(meter.children[0].textContent,'— ms');
  assert.equal(meter.dataset.stale,'true');
});
