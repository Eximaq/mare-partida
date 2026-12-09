const assert=require('node:assert/strict');
const {test}=require('node:test');
const {isOnlineMotionOnly, createHudListWriter}=require('../apps/account-client/game-ui.js');
const {applyWireFrame}=require('../apps/account-client/game-session.js');

test('movement stays on the lightweight path, including visual combat updates',()=>{
  const character={id:'dawn-player'}, online={state:{version:1},originalInventory:{},lobby:null,world:{mapId:'dawn'},battle:{area:'beach',hp:80}};
  const baseline={character,online};
  const motion={character,online:{...online,world:{mapId:'dawn',position:{x:12,y:30}},battle:{area:'beach',hp:77},lobby:null}};
  assert.equal(isOnlineMotionOnly(baseline,motion),true);
  assert.equal(isOnlineMotionOnly(baseline,{...motion,online:{...motion.online,state:{version:2}}}),false);
  assert.equal(isOnlineMotionOnly(baseline,{...motion,online:{...motion.online,originalInventory:{}}}),false);
  assert.equal(isOnlineMotionOnly(baseline,{...motion,online:{...motion.online,world:{mapId:'lobby'}}}),false);
  assert.equal(isOnlineMotionOnly(baseline,{...motion,online:{...motion.online,battle:{area:'beach',partyInstanceId:'new-room'}}}),false);
});

test('the same loot or quest display keeps its nodes and only builds changed markup',()=>{
  const write=createHudListWriter();
  let builds=0,writes=0;
  const element={set innerHTML(value){this.content=value;writes++;}};
  const paint=value=>write(element,value,()=>{builds++;return String(value);});
  for(let i=0;i<100;i++)paint('same loot');
  paint('new loot');
  assert.deepEqual({builds,writes,content:element.content},{builds:2,writes:2,content:'new loot'});
});

test('a socket patch can clear fields and replace battle sections without keeping stale state',()=>{
  const base={world:{x:1},partyMotion:{group:null},battle:{hp:80,mobs:[{x:10}],temporary:true}};
  const patch={type:'frame_delta',frame:{set:{world:{x:2}},remove:['partyMotion']},battle:{set:{hp:72},remove:['temporary']}};
  assert.deepEqual(applyWireFrame(base,patch),{world:{x:2},battle:{hp:72,mobs:[{x:10}]}});
  assert.throws(()=>applyWireFrame(null,patch));
  assert.deepEqual(applyWireFrame(base,{type:'frame_delta',frame:{set:{battle:null},remove:[]}}),{world:{x:1},partyMotion:{group:null},battle:null});
});
