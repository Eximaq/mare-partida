'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const UI=require('../apps/account-client/game-ui.js');

test('guardian arena presents only connected participants in the current instance and never creates PvP targets',()=>{
  const peer=(id,instanceId='run',mapId='santuario-poneglyphs',connected=true)=>({id,instanceId,connected,world:{mapId}});
  const online={battle:{chroniclesInstanceId:'run'},chronicles:{encounter:{id:'run',members:[{id:'self'},{id:'ally'},{id:'offline'},{id:'other-run'}]},players:[peer('self'),peer('ally'),peer('offline','run','santuario-poneglyphs',false),peer('intruder'),peer('other-run','elsewhere')]}};
  assert.deepEqual(UI.chroniclesPeers(online,'self').map(p=>p.id),['ally']);
  assert.deepEqual(UI.chroniclesPeers({...online,battle:{chroniclesInstanceId:'stale'}},'self'),[]);
});
