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
