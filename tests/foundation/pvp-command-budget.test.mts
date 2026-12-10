import {test} from 'node:test';
import assert from 'node:assert/strict';
import {commandRatePolicy} from '../../apps/game-server/src/characters/commands.js';

const ordinary={limit:60,duel:false,godValley:false};
const valley={limit:360,duel:false,godValley:true};
const duel={limit:360,duel:true,godValley:false};

for(const action of ['world.move','world.stop','battle.auto','battle.target','battle.skill','fruit.cast','fruit.transform','fruit.move','haki.toggle','haki.cast']){
 test(`active God Valley gives ${action} its isolated combat budget`,()=>{
  assert.deepEqual(commandRatePolicy(action,false,null,'valley-room'),valley);
  assert.deepEqual(commandRatePolicy(action,false,null,null),ordinary,'leaving the arena removes the combat budget');
 });
}

for(const action of ['state.sync','profile.preferences','profile.title','godValley.execute','items.buy-coby','inventory.buy','attributes.allocate','equipment.equip','coliseu.execute',
 'fruit.register','haki.configure','battle.start','battle.reward','world.initialize','world.travel','world.return']){
 test(`${action} keeps the ordinary budget even with a God Valley membership`,()=>{
  assert.deepEqual(commandRatePolicy(action,false,null,'valley-room'),ordinary);
 });
}

test('social commands keep their separate ordinary budget inside God Valley',()=>{
 for(const action of ['friend.invite','contact.block','message.send','mail.claim','trade.open','market.execute']){
  assert.deepEqual(commandRatePolicy(action,true,null,'valley-room'),ordinary);
 }
 assert.deepEqual(commandRatePolicy('world.move',true,null,'valley-room'),ordinary,'the social bucket never receives combat capacity');
});

test('only exact combat namespaces qualify for the God Valley budget',()=>{
 for(const action of ['worldmove','worldish.move','battlefield.target','fruitshop.buy','hakiBook.open','World.move','']){
  assert.deepEqual(commandRatePolicy(action,false,null,'valley-room'),ordinary);
 }
 assert.deepEqual(commandRatePolicy('world.move',false,null,''),ordinary,'an empty room id is not active membership');
});

test('manual Duelo preserves its existing invitation and active-room budgets',()=>{
 assert.deepEqual(commandRatePolicy('duel.execute',false,null,null),duel);
 for(const action of ['world.move','battle.skill','fruit.cast','state.sync','profile.preferences']){
  assert.deepEqual(commandRatePolicy(action,false,'duel-room',null),duel);
 }
 assert.deepEqual(commandRatePolicy('message.send',true,'duel-room',null),duel,'the existing Duelo social bucket remains unchanged');
 assert.deepEqual(commandRatePolicy('world.move',false,'duel-room','valley-room'),duel,'inconsistent memberships cannot classify one receipt into both PvP buckets');
});
