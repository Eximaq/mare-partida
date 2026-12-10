'use strict';
const installGamePvp=require('./helpers/game-pvp-context.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const source=readFileSync(require('node:path').join(__dirname,'../game.js'),'utf8');

test('the real fruit hotkey dispatches inside a God Valley fight but not a map visit',async()=>{
 const fn=source.match(/  async function useFruitSkill\([^]*?\n  }\r?\n/)?.[0];
 assert.ok(fn,'the real fruit dispatcher must be present');
 const sent=[];
 const scope={scene:'battlefield',game:{hp:100,equipment:{}},session:{respawn:0},world:{hero:{}},itemDefs:[],
  ONLINE_GAME:{data:{online:{battle:{godValleyInstanceId:'valley'}}}},mapKey:()=> 'good-valley',actionLocked:()=>false,
  MareAkuma:{...require('../akuma-system.js'),itemData:()=>({id:'akuma_mera_mera'})},combatArtReady:()=>true,MareRankC:{controlled:()=>false},
  currentFruitSkill:()=>({key:'1'}),performFruitSkill:(manual,key)=>{sent.push({manual,key});return true;}};
 installGamePvp(scope);runInNewContext(fn+';globalThis.dispatch=useFruitSkill;',scope);
 assert.equal(await scope.dispatch(true,'1'),true);
 assert.deepEqual(sent,[{manual:true,key:'1'}]);
 delete scope.ONLINE_GAME.data.online.battle.godValleyInstanceId;
 assert.equal(await scope.dispatch(true,'1'),false);
 assert.equal(sent.length,1);
 scope.scene='hunt';
 assert.equal(await scope.dispatch(true,'1'),true);
 assert.equal(sent.length,2);
});

test('God Valley fruit visuals use the battle area independently of the last hunting map',()=>{
 const fn=source.split('\n').find(line=>line.startsWith('  function fruitPunchPose()'));
 const scope={session:{fruitAction:{online:true,started:4,until:6,area:'good-valley',fruit:'akuma_mera_mera',direction:'back'}},
  world:{time:4.2},game:{hp:100,area:'beach',equipment:{}},itemDefs:[],scene:'battlefield',mapKey:()=> 'good-valley',
  ONLINE_GAME:{data:{online:{battle:{godValleyInstanceId:'valley'}}}},
  MareAkuma:{itemData:()=>({id:'akuma_mera_mera'})},MareCombatPolicy:{punch:{duration:.5}}};
 installGamePvp(scope);runInNewContext(fn+';globalThis.pose=fruitPunchPose;',scope);
 assert.equal(scope.pose().action,'attack-unarmed');
 assert.equal(scope.pose().direction,'back');
 scope.world.time=6;
 assert.equal(scope.pose(),null);
});

test('the real fruit hotkey enforces duel Akuma terms and the preparation phase',async()=>{
 const fn=source.match(/  async function useFruitSkill\([^]*?\n  }\r?\n/)?.[0];assert.ok(fn);
 const sent=[],arena={id:'duel',mapId:'dressrosa-colosseum',phase:'active',rules:{allowAkuma:false,allowPotions:true}};
 const scope={scene:'battlefield',game:{hp:100,equipment:{}},session:{respawn:0},world:{hero:{}},itemDefs:[],
  ONLINE_GAME:{data:{online:{battle:{duelInstanceId:'duel'},duel:{arena}}}},mapKey:()=> 'dressrosa-colosseum',
  actionLocked:()=>false,toast(){},MareAkuma:{...require('../akuma-system.js'),itemData:()=>({id:'akuma_mera_mera'})},
  combatArtReady:()=>true,MareRankC:{controlled:()=>false},currentFruitSkill:()=>({key:'1'}),
  performFruitSkill:(manual,key)=>{sent.push({manual,key});return true;}};
 installGamePvp(scope);runInNewContext(fn+';globalThis.dispatch=useFruitSkill;',scope);
 assert.equal(await scope.dispatch(true,'1'),false);assert.equal(sent.length,0);
 arena.rules.allowAkuma=true;
 assert.equal(await scope.dispatch(true,'1'),true);assert.deepEqual(sent,[{manual:true,key:'1'}]);
 arena.phase='countdown';
 assert.equal(await scope.dispatch(true,'1'),false);assert.equal(sent.length,1);
});
