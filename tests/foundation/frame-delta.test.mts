import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import {createFrameEncoder} from '../../apps/game-server/src/frame-delta.js';
const require=createRequire(import.meta.url);
const {applyWireFrame}=require('../../apps/account-client/game-session.js');

test('wire patches conserve full snapshots and omit unchanged combat, quests and peers',()=>{
  const encode=createFrameEncoder();
  const initial={protocol:2,characterId:'one',version:1,world:{x:1},battle:{hp:80,area:'beach',mobs:[1,2,3],hunts:{kills:1}},
    partyMotion:{group:null},lobby:null,eventAnnouncements:{items:[]}};
  const moved={...initial,world:{x:2},battle:{...initial.battle,hp:72}};
  const left={...moved,version:2,battle:null,lobby:{channel:1}};
  const first=encode(initial);
  assert.equal(first.type,'frame');
  const second=JSON.parse(JSON.stringify(encode(moved)));
  assert.equal(second.type,'frame_delta');
  assert.deepEqual(second.frame,{set:{world:{x:2}},remove:[]});
  assert.deepEqual(second.battle,{set:{hp:72},remove:[]});
  assert.deepEqual(applyWireFrame(initial,second),moved);
  assert.deepEqual(applyWireFrame(moved,encode(left)),left);
  assert.equal(createFrameEncoder()(left).type,'frame','each new connection starts with a complete frame');
});
