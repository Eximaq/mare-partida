'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const F=require('../forge-system.js');
const P=require('../prison-system.js');
const defs=[
 {name:'Mosquete dos Faróis',slot:'weapon',type:'pistol',attack:10,defense:2,hp:20,rarity:'rare'},
 {id:'laugh-tale-star',name:'Estrela de Laugh Tale',kind:'forge-booster',forgeEffect:'success',slot:'consumable',rarity:'legendary'},
 {id:'kairoseki-anchor',name:'Âncora de Kairoseki',kind:'forge-booster',forgeEffect:'protection',slot:'consumable',rarity:'epic'},
 ...F.pearls.map(p=>({name:p.name,slot:'pearl',kind:'pearl',pearlId:p.id,rarity:p.rarity})),
];
const owner='a73fbe3b-0cb5-4ee2-95f0-dcebc7e8e389';
const make=()=>F.migrate({characterId:owner,level:20,classId:'pistol',gold:1000000,materials:1000,forgeSeq:0,equipment:{weapon:{id:'gear',def:0,level:20,plus:5,locked:false}},inventory:[{id:'star',def:1,qty:2,level:1,plus:0,locked:false,binding:'character',boundToCharacter:owner},{id:'anchor',def:2,quantity:2,level:1,plus:0,locked:false,binding:'character',boundToCharacter:owner}]},defs);
const run=(g,extra={},rng=()=>.999999)=>F.execute(g,{type:'upgrade',itemId:'gear',expectedSeq:g.forgeSeq,...extra},defs,rng,1000);

test('the star guarantees a real +6 upgrade and consumes exactly one selected unit',()=>{
 const g=make(),snapshot=structuredClone(g),out=run(g,{successItemId:'star'});
 assert.equal(out.ok,true);assert.equal(out.result.success,true);assert.equal(out.state.equipment.weapon.plus,6);
 assert.equal(out.state.inventory.find(i=>i.id==='star').qty,1);assert.equal(out.state.inventory.find(i=>i.id==='anchor').quantity,2);
 assert.equal(out.state.gold,936640);assert.equal(out.state.materials,965);assert.deepEqual(g,snapshot);
});
test('the anchor preserves +5 on failure and costs one unit while normal forge costs still apply',()=>{
 const g=make(),out=run(g,{protectionItemId:'anchor'});
 assert.equal(out.ok,true);assert.equal(out.result.success,false);assert.equal(out.state.equipment.weapon.plus,5);
 const anchor=out.state.inventory.find(i=>i.id==='anchor');assert.equal(anchor.qty,1);assert.equal(anchor.quantity,undefined);
 assert.equal(out.state.gold,936640);assert.equal(out.state.materials,965);
});
test('the selected anchor is consumed on a successful risky attempt as well',()=>{
 const out=run(make(),{protectionItemId:'anchor'},()=>0);
 assert.equal(out.state.equipment.weapon.plus,6);assert.equal(out.state.inventory.find(i=>i.id==='anchor').qty,1);
});
test('using the star preserves the anchor because failure is impossible',()=>{
 const out=run(make(),{successItemId:'star',protectionItemId:'anchor'});
 assert.equal(out.result.success,true);assert.equal(out.state.inventory.find(i=>i.id==='star').qty,1);
 assert.equal(out.state.inventory.find(i=>i.id==='anchor').quantity,2);
});
test('an anchor selected below +5 is preserved because a failure already keeps the refinement',()=>{
 const g=make();g.equipment.weapon.plus=4;const out=run(g,{protectionItemId:'anchor'});
 assert.equal(out.result.success,false);assert.equal(out.state.equipment.weapon.plus,4);assert.equal(out.state.inventory.find(i=>i.id==='anchor').quantity,2);
});
test('the last selected star leaves the inventory and a replay cannot charge or upgrade twice',()=>{
 const g=make();g.inventory[0].qty=1;const out=run(g,{successItemId:'star'});
 assert.equal(out.ok,true);assert.equal(out.state.inventory.some(i=>i.id==='star'),false);
 assert.equal(F.execute(out.state,{type:'upgrade',itemId:'gear',expectedSeq:0,successItemId:'star'},defs).ok,false);
 assert.equal(run(out.state,{successItemId:'star'}).ok,false);
});
test('invalid boosters fail atomically before charging any currency or item',()=>{
 for(const mutate of [g=>g.inventory[0].locked=true,g=>g.inventory[0].boundToCharacter='another-character',g=>delete g.inventory[0].boundToCharacter,g=>g.inventory[0].qty=0,g=>g.inventory[0].qty=1.5,g=>g.inventory[0].reserved=true,g=>g.reservedItemIds=['star'],g=>g.inventory[0].def=2,g=>g.inventory=[]]){
  const g=make();mutate(g);const before=structuredClone(g),out=run(g,{successItemId:'star'});
  assert.equal(out.ok,false);assert.deepEqual(g,before);assert.equal(out.state,undefined);
 }
});
test('insufficient resources, locked gear, and maximum refinement preserve every booster',()=>{
 for(const mutate of [g=>g.gold=0,g=>g.materials=0,g=>g.equipment.weapon.locked=true,g=>g.equipment.weapon.plus=20]){
  const g=make();mutate(g);const before=structuredClone(g);assert.equal(run(g,{successItemId:'star',protectionItemId:'anchor'}).ok,false);assert.deepEqual(g,before);
 }
});
test('an ordinary attempt still loses one level from +5 with no booster selected',()=>{
 const g=make(),out=run(g);assert.equal(out.result.success,false);assert.equal(out.state.equipment.weapon.plus,4);assert.deepEqual(out.state.inventory,g.inventory);
});
const pearl=(id='pearl',bound=owner)=>({id,def:defs.findIndex(d=>d.pearlId==='pearl_for_1'),pearlId:'pearl_for_1',level:1,plus:0,locked:false,...(bound?{binding:'character',boundToCharacter:bound}:{})});
const forge=(g,command)=>F.execute(g,{expectedSeq:g.forgeSeq,...command},defs,()=>0,1000);
test('installing and removing a bound pearl preserves its owner without permanently binding the equipment',()=>{
 const g=make();g.inventory=[pearl()];
 const installed=forge(g,{type:'imbue',itemId:'gear',pearlItemId:'pearl',socket:0});
 assert.equal(installed.ok,true);assert.equal(installed.state.equipment.weapon.socketBindings?.[0],owner);
 assert.equal(installed.state.equipment.weapon.boundToCharacter,undefined);assert.equal(installed.state.equipment.weapon.binding,undefined);
 const removed=forge(installed.state,{type:'remove',itemId:'gear',socket:0});
 assert.equal(removed.ok,true);assert.equal(removed.state.inventory[0].binding,'character');assert.equal(removed.state.inventory[0].boundToCharacter,owner);
 assert.equal(removed.state.equipment.weapon.socketBindings[0],null);assert.equal(removed.state.equipment.weapon.sockets[0],null);
});
test('an unbound event pearl remains unbound after installation, a saved reload and removal',()=>{
 const g=make();g.inventory=[{...pearl('event-pearl',null),origin:'Evento'}];
 const installed=forge(g,{type:'imbue',itemId:'gear',pearlItemId:'event-pearl',socket:0});
 assert.equal(installed.ok,true);
 const loaded=P.migrate(F.migrate(JSON.parse(JSON.stringify(installed.state)),defs),defs);
 loaded.equipment.weapon=P.bindPrisonItems([loaded.equipment.weapon],owner,defs)[0];
 const removed=forge(loaded,{type:'remove',itemId:'gear',socket:0});
 assert.equal(removed.ok,true);
 const returned=P.bindPrisonItems(removed.state.inventory,owner,defs)[0];
 assert.equal(returned.binding,undefined);assert.equal(returned.boundToCharacter,undefined);
 assert.equal(removed.state.equipment.weapon.socketBindings[0],null);
});
test('recording a new socket preserves the owner of pearls already installed in legacy sockets',()=>{
 for(const bound of [null,owner]){
  const g=make();g.equipment.weapon.sockets[1]='pearl_des_1';g.inventory=[{...pearl('new-pearl',bound),origin:'Evento'}];
  const installed=forge(g,{type:'imbue',itemId:'gear',pearlItemId:'new-pearl',socket:0});
  assert.equal(installed.ok,true);
  assert.equal(installed.state.equipment.weapon.socketBindings?.[1],owner);
  const loaded=P.migrate(JSON.parse(JSON.stringify(installed.state)),defs);
  const removed=forge(loaded,{type:'remove',itemId:'gear',socket:1});
  assert.equal(removed.ok,true);assert.equal(removed.state.inventory[0].binding,'character');assert.equal(removed.state.inventory[0].boundToCharacter,owner);
 }
});
test('fusion keeps the owner of bound pearls in the resulting higher-level pearl',()=>{
 const g=make();g.inventory=Array.from({length:5},(_,n)=>pearl('pearl-'+n,n===0?owner:null));
 const out=forge(g,{type:'fuse',itemIds:g.inventory.map(i=>i.id)});
 assert.equal(out.ok,true);assert.equal(out.state.inventory.length,1);assert.equal(out.state.inventory[0].pearlId,'pearl_for_2');
 assert.equal(out.state.inventory[0].binding,'character');assert.equal(out.state.inventory[0].boundToCharacter,owner);
});
test('another character cannot install or fuse a pearl owned by someone else',()=>{
 const g=make();g.inventory=Array.from({length:5},(_,n)=>pearl('pearl-'+n,n===0?'another-character':owner));const before=structuredClone(g);
 assert.equal(forge(g,{type:'imbue',itemId:'gear',pearlItemId:'pearl-0',socket:0}).ok,false);
 assert.equal(forge(g,{type:'fuse',itemIds:g.inventory.map(i=>i.id)}).ok,false);assert.deepEqual(g,before);
});
test('confirmation explains the guaranteed chance and charges only the star when both slots are filled',()=>{
 const summary=require('../operation-summary.js'),g=make(),view=summary.forge(g,{type:'upgrade',itemId:'gear',expectedSeq:0,successItemId:'star',protectionItemId:'anchor'},defs);
 assert.equal(view.error,'');assert.equal(view.chance,1);
 const costs=view.costs.filter(i=>i.id==='star'||i.id==='anchor');assert.equal(costs.length,1);assert.equal(costs[0].id,'star');assert.equal(costs[0].needed,1);assert.equal(costs[0].remaining,1);
 assert.match(view.notice,/Âncora.*preservada/);assert.equal(view.failure,undefined);
});
test('confirmation shows anchor protection without advertising guaranteed success',()=>{
 const summary=require('../operation-summary.js'),g=make(),view=summary.forge(g,{type:'upgrade',itemId:'gear',expectedSeq:0,protectionItemId:'anchor'},defs);
 assert.equal(view.chance,.62);assert.match(view.failure,/permanece em \+5/);assert.equal(view.costs.find(i=>i.id==='anchor')?.needed,1);
});
