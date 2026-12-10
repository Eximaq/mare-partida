'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../world-battle.cjs'),R=require('../chronicles-rules.cjs'),S=require('../chronicles-battle.cjs');
const F=require('../tools/class-balance/fixtures.cjs'),World=require('../chronicles-world.js');
const nav={map:World.map,walkable:World.isWalkable,projectileClear:(a,b)=>{
  const n=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.y-b.y)/4));
  for(let i=0;i<=n;i++)if(!World.isWalkable(a.x+(b.x-a.x)*i/n,a.y+(b.y-a.y)*i/n))return false;
  return true;
}};
function setup(){
  const f=F.fighter('sword','a',{level:40}),b=E.create(null,f.stats,1000,()=>.5),room=R.createRoom('benn-beckman','encounter',1,1000);
  b.area='santuario-poneglyphs';b.chroniclesInstanceId=room.id;b.mobs=room.mobs;
  const a={...f,b,hero:{x:768,y:600},connected:true,preferences:{autoHealthPotion:false,autoManaPotion:false}};
  return {room,b,a,c:{...a,nav,now:1000,dt:0,rng:()=>.5,shared:{actorId:a.id,owns:()=>true}}};
}
test('chronicles uses 15s potions while normal world cooldown stays unchanged',()=>{
  const {a,b}=setup();b.hp=1;
  assert.equal(E.applyBattlePotion(b,'health',a.stats.maxHP,1000).error,undefined);
  assert.equal(b.potionReadyAt,16000);
  delete b.chroniclesInstanceId;b.potionReadyAt=0;b.hp=1;
  E.applyBattlePotion(b,'health',a.stats.maxHP,1000);assert.equal(b.potionReadyAt,10000);
});
test('death in a sanctuary cannot trigger the world respawn loop',()=>{
  const {a,b,c}=setup();b.hp=0;b.respawn=.01;
  for(let i=0;i<8;i++)E.step(b,{...c,now:2000+i*1000,dt:1});assert.equal(b.hp,0);assert.equal(b.events.some(e=>e.type==='respawn'),false);
});
test('worker-issued guardian hit uses the real incoming pipeline once; injected IDs are rejected',()=>{
  const {a,b,c,room}=setup(),m=room.mobs[0];
  S.beginAction(m,[a],R.getGuardian('benn-beckman').skills[0],1000,nav);
  const hits=S.advanceGuardian(m,[a],{nav,now:1700,dt:.05});assert.equal(hits.length,1);
  const hp=b.hp;
  E.step(b,{...c,now:1700,chroniclesDamage:[{...hits[0],pulseId:'forged'}]});assert.equal(b.hp,hp);
  E.step(b,{...c,now:1700,chroniclesDamage:hits});assert.ok(b.hp<hp);
  const after=b.hp;E.step(b,{...c,now:1700,chroniclesDamage:hits});assert.equal(b.hp,after);
});
test('legacy live battles upgrade without replacing identities, HP, cooldowns or receipts',()=>{
  const {b}=setup();delete b.chroniclesInstanceId;
  b.rulesHash='778bb6aea40d37b9cd3740786fa3f64701ee1a757f676adbb04683486c1362eb';b.hp=731;b.potionReadyAt=123456;
  b.rewardReceipts=['old'];const snapshot=structuredClone(b);E.upgradeBalance(b);
  assert.equal(b.rulesHash,E.rulesHash);delete snapshot.rulesHash;const next={...b};delete next.rulesHash;assert.deepEqual(next,snapshot);
});
test('support credit requires a new effect, not the decay of another player’s debuff',()=>{
  const {room}=setup(),m=room.mobs[0];m.hakiDebuff=4;
  const before=S.supportSnapshot(m,[],'a');m.hakiDebuff=3.95;
  assert.equal(S.supportIncreased(before,S.supportSnapshot(m,[],'a')),false);
  m.hakiDebuff=8;assert.equal(S.supportIncreased(before,S.supportSnapshot(m,[],'a')),true);
});
