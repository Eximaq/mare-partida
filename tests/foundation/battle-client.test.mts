import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),ui=require('../../apps/account-client/game-ui.js');
test('original HUD projects server battle HP, energy and hunt counters over old pilot history',()=>{
 const b={hp:42,energy:37,hunts:{areas:{beach:{kills:9,bosses:0}}}},base={equipment:{weapon:null},stats:{kills:0,boss:0},hunts:{areas:{}}};
 const data={character:{name:'Hunter',classId:'sword',factionId:'pirate'},online:{battle:b,state:{level:1,experience:'0',gold:'0'},progression:{xpIntoLevel:'0'},combat:{status:'lost',encounterId:'old',playerHp:0},combatPreview:{maxHp:200},attributes:{allocated:{},available:0}}};
 const projected=ui.project(base,data);assert.equal(projected.hp,42);assert.equal(projected.energy,37);assert.deepEqual(projected.hunts,b.hunts);assert.equal(projected.stats.kills,9);
 b.hp=1;assert.equal(projected.hp,42,'projection does not mutate authoritative snapshot');
});

test('motion-only frames reuse validated inventory until authoritative equipment changes',()=>{
 const item={id:'coat',def:6,durability:100000};
 const data={character:{id:'fixture',name:'Hunter',classId:'sword',factionId:'pirate'},
  online:{state:{level:1,gold:'0'},progression:{xpIntoLevel:'0'},combatPreview:{maxHp:200},
   attributes:{allocated:{},available:0},originalInventory:{inventory:[],equipment:{coat:item},potions:1,materials:2}}};
 const first=ui.project({equipment:{},stats:{}},data);
 const frame={...data,online:{...data.online,battle:{hp:62,hunts:{areas:{}}}}};
 const motion=ui.project(first,frame,data);
 assert.equal(motion.equipment,first.equipment);
 assert.equal(motion.inventory,first.inventory);
 assert.equal(motion.hp,62);
 const changed={...frame,online:{...frame.online,originalInventory:{...frame.online.originalInventory,
  equipment:{coat:{...item,durability:99000}}}}};
 const update=ui.project(motion,changed,frame);
 assert.notEqual(update.equipment,motion.equipment);
 assert.equal(update.equipment.coat.durability,99000);
});

test('timed swings start at their server age and expired swings stay expired', () => {
  assert.deepEqual(ui.attackVisualTiming({startedAt:10000,duration:.68},10250,.5),{duration:.68,elapsed:.25});
  assert.equal(ui.attackVisualTiming({startedAt:10000,duration:.68},10680,.5),null);
  assert.deepEqual(ui.attackVisualTiming({},10250,.5),{duration:.5,elapsed:0});
});

test('synced damage only presents once at the confirmed impact time across frame rates',()=>{
 const hit={seq:5,attackSeq:4,id:'enemy',type:'damage',at:10250,hpBefore:120,hpAfter:85,amount:35};
 for(const fps of [30,60,120]){
  const timeline=ui.createImpactTimeline();
  timeline.remember(4,10120,3);
  assert(timeline.schedule(hit,3));
  assert(timeline.schedule(hit,3));
  assert.equal(timeline.hp('enemy',85),120);
  for(let i=0;i<Math.ceil(.13*fps);i++)assert.deepEqual(timeline.take(3+i/fps),[]);
  const at=3+Math.ceil(.13*fps)/fps;
  assert.deepEqual(timeline.take(at),[hit]);
  assert.equal(timeline.hp('enemy',85),85);
  assert.deepEqual(timeline.take(at+1),[]);
 }
});

test('a buffered peer swing and its impact use a shared clock and suppress replay on join',()=>{
 const peer=ui.createPeerAttackPresentation();
 const date=(n:number)=>new Date(n).toISOString();
 const pose={startedAt:10050,duration:.5,direction:'front'};
 const first={seq:8,attackSeq:7,id:'enemy',type:'damage',at:10300,amount:35};
 peer.update([],date(10000),100);
 peer.update([pose],date(10500),600,[first]);
 assert.equal(peer.sample(1049)?.startedAt,pose.startedAt);
 assert.deepEqual(peer.takeImpacts(1249),[]);
 assert.deepEqual(peer.takeImpacts(1250),[first]);
 peer.update([pose],date(10800),900,[first]);
 assert.deepEqual(peer.takeImpacts(1600),[]);
 const joined=ui.createPeerAttackPresentation();
 joined.update([pose],date(10500),600,[first]);
 assert.deepEqual(joined.takeImpacts(2000),[]);
});

test('Hana control begins and ends on the same presentation timeline',()=>{
 const epoch=1720000000000;
 const view=ui.fruitTimeline({hanaStunFrom:epoch/1000+1,hanaStunUntil:epoch/1000+6},epoch,20);
 assert.deepEqual(view,{hanaStunFrom:21,hanaStunUntil:26});
});
