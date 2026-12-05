'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

test('one compact HUD shows round-trip latency, FPS and the active lobby channel',()=>{
  const timers=[],elements=new Map();
  const element=()=>({children:[],attrs:{},dataset:{},textContent:'',append(...nodes){this.children.push(...nodes);for(const n of nodes)if(n.id)elements.set(n.id,n);},setAttribute(k,v){this.attrs[k]=v;}});
  const app=element();
  const client={available:true,data:{online:{}},network:{rttMs:92.7,ageMs:120,intervalMs:756.4},subscribe(){}};
  const context={
    document:{createElement:element,body:app,getElementById:id=>id==='app'?app:null,addEventListener(){}},
    setInterval:fn=>timers.push(fn),clearInterval(){},
    setTimeout(){return 1;},clearTimeout(){},addEventListener(){},
  };
  vm.runInNewContext(fs.readFileSync('apps/account-client/game-ui.js','utf8'),context);
  let opened=0;
  context.MareOnlineGameUI.mount(client,{sync(){},message(){},openLobbyChannels(){opened++;}});
  const tick=timers[0];tick();
  const meter=elements.get('onlinePerformance');
  assert.equal(meter.children[0].textContent,'93 ms');
  assert.match(meter.children[1].textContent,/FPS$/);
  assert.equal(meter.children.length,2);
  assert.equal(meter.attrs['aria-label'], '93 ms · — FPS');
  client.network.rttMs=36.8;
  tick();assert.equal(meter.children[0].textContent,'37 ms');
  assert.match(meter.children[0].title,/Resposta HTTP: 37 ms/);
  client.network.ageMs=5001;
  tick();assert.equal(meter.children[0].textContent,'— ms');
  assert.equal(meter.dataset.stale,'true');
  client.network.ageMs=120;
  tick();assert.equal(meter.children[0].textContent,'37 ms');
  client.data.online.lobby={channel:{id:2,occupancy:3,capacity:24}};
  tick();
  const channel=meter.children[2];
  assert.equal(channel?.textContent,'Canal 2');
  assert.equal(channel.id,'lobbyChannel');
  assert.equal(app.children.length,1);
  channel.onclick();
  assert.equal(opened,1);
  client.data.online.lobby.channel={id:4,occupancy:1,capacity:24};
  tick();
  assert.equal(channel.textContent,'Canal 4');
  assert.equal(meter.children.length,3);
  client.data.online.lobby=null;
  tick();
  assert.equal(channel.hidden,true);
  client.available=false;tick();assert.equal(meter.children[0].textContent,'— ms');
  assert.equal(meter.dataset.stale,'true');
});
