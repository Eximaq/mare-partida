'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const F=require('../forge-system.js');
const B=require('../inventory-batch.js');
const owner='a73fbe3b-0cb5-4ee2-95f0-dcebc7e8e389';
const defs=[
 {name:'Espada de origem',slot:'weapon',type:'sword',attack:10,defense:0,hp:0,rarity:'rare'},
 {name:'Espada de destino',slot:'weapon',type:'sword',attack:12,defense:0,hp:0,rarity:'epic'},
 {name:'Mosquete',slot:'weapon',type:'gunner',attack:12,defense:0,hp:0,rarity:'rare'},
 {name:'Peitoral',slot:'coat',attack:0,defense:12,hp:10,rarity:'epic'},
 {id:'transfer-medal',name:'Medalha de Transferência',kind:'forge-transfer',slot:'consumable',rarity:'rare',stackLimit:99999},
];
const make=()=>F.migrate({characterId:owner,level:30,classId:'sword',gold:1000000,materials:1000,forgeSeq:0,equipment:{weapon:{id:'source',def:0,level:1,plus:3,locked:false}},inventory:[{id:'target',def:1,level:30,plus:1,locked:false},{id:'medal',def:4,level:1,plus:0,locked:false,qty:2}]},defs);
const transfer=(g,extra={})=>F.execute(g,{type:'transfer',itemId:'source',targetItemId:'target',medalItemId:'medal',expectedSeq:g.forgeSeq,...extra},defs,()=>{throw Error('Transfer does not roll RNG');},1000);

test('transfer credits the destination refinement without adding levels and consumes one medal',()=>{
 const g=make(),before=structuredClone(g),out=transfer(g);
 assert.equal(out.ok,true);
 assert.equal(out.state.equipment.weapon.plus,0);
 assert.equal(out.state.inventory.find(i=>i.id==='target').plus,3);
 assert.equal(out.state.gold,993500); // Level 1, destination +1: 2,000 + 4,500.
 assert.equal(out.state.materials,1000);
 assert.equal(out.state.inventory.find(i=>i.id==='medal').qty,1);
 assert.equal(out.result.cost.gold,6500);
 assert.deepEqual(g,before);
 assert.equal(out.state.forgeSeq,1);
 assert.equal(F.execute(out.state,{type:'transfer',itemId:'source',targetItemId:'target',medalItemId:'medal',expectedSeq:0},defs).ok,false);
});

test('a +6 destination receives +10 for only the four missing successful steps',()=>{
 const g=make();g.equipment.weapon.plus=10;g.inventory[0].plus=6;g.gold=147000;
 const plan=F.transferPlan(g,'source','target',defs,'medal');
 assert.equal(plan.cost.gold,147000); // 500 × (7² + 8² + 9² + 10²).
 assert.equal(plan.fullCost.gold,192500);
 assert.equal(plan.discount.gold,45500);
 const before=structuredClone(g),out=transfer(g);
 assert.equal(out.ok,true);assert.equal(out.state.gold,0);
 assert.equal(out.state.equipment.weapon.plus,0);
 assert.equal(out.state.inventory.find(i=>i.id==='target').plus,10);
 assert.equal(out.state.inventory.find(i=>i.id==='medal').qty,1);
 assert.equal(out.result.cost.gold,147000);
 assert.deepEqual(g,before);
});

test('destination credit uses the source level scale even when equipment levels differ',()=>{
 for(const [sourceLevel,targetLevel,want]of [[1,1,147000],[1,180,147000],[26,1,294000]]){
  const g=make();Object.assign(g.equipment.weapon,{level:sourceLevel,plus:10});Object.assign(g.inventory[0],{level:targetLevel,plus:6});
  const out=transfer(g);assert.equal(out.ok,true);
  assert.equal(out.result.cost.gold,want);assert.equal(out.state.gold,1000000-want);
 }
});

test('transfer preserves each item identity, sockets, potential, level, and extras',()=>{
 const g=make();g.equipment.weapon.sockets=['pearl_for_1',null];g.equipment.weapon.socketBindings=[owner,null];
 const target=g.inventory[0];target.potential=80;target.durability=12345;
 const out=transfer(g);assert.equal(out.ok,true);
 const strip=item=>{const {plus,...rest}=item;return rest;};
 assert.deepEqual(strip(out.state.equipment.weapon),strip(g.equipment.weapon));
 assert.deepEqual(strip(out.state.inventory.find(i=>i.id==='target')),strip(target));
});

test('every failure leaves Berry, medals and both pieces untouched',()=>{
 const mutations=[
  g=>g.gold=6499,
  g=>g.inventory=g.inventory.filter(i=>i.id!=='medal'),
  g=>g.inventory[1].locked=true,
  g=>g.inventory[1].reserved=true,
  g=>g.reservedItemIds=['medal'],
  g=>g.inventory[1].qty=0,
  g=>g.inventory[1].qty=1.5,
  g=>g.inventory[1].boundToCharacter='another-character',
  g=>g.equipment.weapon.locked=true,
  g=>g.equipment.weapon.reserved=true,
  g=>g.reservedItemIds=['source'],
  g=>g.inventory[0].locked=true,
  g=>g.inventory[0].reserved=true,
  g=>g.reservedItemIds=['target'],
  g=>g.equipment.weapon.plus=0,
  g=>g.equipment.weapon.plus=21,
  g=>g.inventory[0].plus=3,
  g=>g.inventory[0].plus=4,
  g=>g.inventory[0].def=2,
  g=>g.inventory[0].def=3,
  g=>g.equipment.weapon.boundToCharacter='another-character',
  g=>g.inventory[0].boundToCharacter='another-character',
 ];
 for(const change of mutations){const g=make();change(g);const before=structuredClone(g);assert.equal(transfer(g).ok,false);assert.deepEqual(g,before);}
 const g=make();assert.equal(transfer(g,{targetItemId:'source'}).ok,false);assert.equal(transfer(g,{targetItemId:'missing'}).ok,false);
});

test('the last medal is consumed once and non-weapon families are matched by equipment slot',()=>{
 const g=make();g.equipment={};g.inventory.unshift({id:'source',def:3,level:1,plus:2,locked:false});g.inventory[1].def=3;g.inventory[2].qty=1;
 const out=transfer(g);assert.equal(out.ok,true);assert.equal(out.state.inventory.length,2);
 assert.equal(out.state.inventory.find(i=>i.id==='source').plus,0);assert.equal(out.state.inventory.find(i=>i.id==='target').plus,2);
 assert.equal(out.state.gold,998000);
});

test('transfer preserves character binding of the source, destination and consumed medal',()=>{
 for(const bound of ['source','target','medal']){
  const g=make(),item=bound==='source'?g.equipment.weapon:g.inventory.find(i=>i.id===bound);
  item.binding='character';item.boundToCharacter=owner;
  const out=transfer(g);assert.equal(out.ok,true);const target=out.state.inventory.find(i=>i.id==='target');
  assert.equal(target.binding,'character');assert.equal(target.boundToCharacter,owner);
 }
});

test('transfer charges only successful progression costs and ignores failed upgrade spending after a save reload',()=>{
 let g=make();g.equipment.weapon.plus=0;g.inventory[0].plus=0;
 for(const rng of [()=>0,()=>.999999,()=>0]){
  const out=F.execute(g,{type:'upgrade',itemId:'source',expectedSeq:g.forgeSeq},defs,rng,1000);assert.equal(out.ok,true);g=out.state;
 }
 assert.equal(g.equipment.weapon.plus,2);
 assert.equal(g.gold,995500); // One success, one failure, then one success cost 4,500.
 const loaded=F.migrate(JSON.parse(JSON.stringify(g)),defs),out=transfer(loaded);
 assert.equal(out.ok,true);assert.equal(out.result.cost.gold,2500); // Only +0 -> +1 -> +2.
 assert.equal(out.state.gold,993000);
});

test('old equipment and repeatedly transferred equipment use the same canonical progression cost',()=>{
 let g=make();g.inventory[0].level=1;
 const first=F.execute(g,{type:'upgrade',itemId:'source',expectedSeq:0},defs,()=>.999999,1000);
 assert.equal(first.ok,true);assert.equal(first.state.equipment.weapon.plus,3);
 const out=transfer(first.state);assert.equal(out.ok,true);assert.equal(out.result.cost.gold,6500);
 const back=F.execute(out.state,{type:'transfer',itemId:'target',targetItemId:'source',medalItemId:'medal',expectedSeq:out.state.forgeSeq},defs,()=>0,1000);
 assert.equal(back.ok,true);assert.equal(back.result.cost.gold,7000);assert.equal(back.state.equipment.weapon.plus,3);
 assert.equal(back.state.inventory.some(i=>i.id==='medal'),false);
});

test('medals stack without acquiring equipment stats and remain consumable only by the forge',()=>{
 const g=make(),medal=g.inventory.find(i=>i.id==='medal');
 assert.equal(medal.baseStats,undefined);assert.equal(medal.forgeVersion,undefined);
 assert.equal(B.isStackable(defs[4]),true);
 const compact=B.compact([medal,{...medal,id:'second',qty:3}],defs);
 assert.equal(compact.length,1);assert.equal(compact[0].qty,5);
 assert.notEqual(B.reason(medal,defs), '');
});

test('the official medal purchase charges 50,000 Berry once and stacks without needing another free slot',()=>{
 const g=make();g.inventory.push(...Array.from({length:248},(_,n)=>({id:'filler-'+n,def:3,level:1,plus:0,locked:false})));
 assert.equal(typeof F.buyTransferMedal,'function');
 const before=structuredClone(g),out=F.buyTransferMedal(g,defs,{now:1000});
 assert.equal(out.ok,true);assert.equal(out.state.gold,950000);assert.equal(out.state.inventory.length,250);
 assert.equal(out.state.inventory.find(i=>i.id==='medal').qty,3);assert.equal(out.state.forgeSeq,0);
 assert.deepEqual(g,before);
});

test('a full or reserved medal stack never makes purchase exceed inventory capacity',()=>{
 for(const reserved of [false,true]){
  const g=make();g.inventory[1].qty=reserved?2:99999;if(reserved)g.reservedItemIds=['medal'];
  g.inventory.push(...Array.from({length:248},(_,n)=>({id:'filler-'+n,def:3,level:1,plus:0,locked:false})));
  const before=structuredClone(g);assert.equal(typeof F.buyTransferMedal,'function');assert.equal(F.buyTransferMedal(g,defs).ok,false);assert.deepEqual(g,before);
 }
 const g=make();g.gold=49999;assert.equal(F.buyTransferMedal(g,defs).ok,false);
});

test('transfer refuses a missing medal choice and never substitutes a reserved choice with a bound medal',()=>{
 for(const extra of [{medalItemId:undefined},{medalItemId:''},{medalItemId:'missing'},{medalItemId:'medal'}]){
  const g=make();g.reservedItemIds=['medal'];
  g.inventory.push({id:'bound-medal',def:4,level:1,plus:0,locked:false,qty:1,binding:'character',boundToCharacter:owner});
  const before=structuredClone(g);
  assert.equal(transfer(g,extra).ok,false);
  assert.deepEqual(g,before);
 }
});

test('the exact confirmed medal is consumed even when another available medal appears first',()=>{
 const g=make();g.inventory.push({id:'bound-medal',def:4,level:1,plus:0,locked:false,qty:1,binding:'character',boundToCharacter:owner});
 const out=transfer(g,{medalItemId:'bound-medal'});
 assert.equal(out.ok,true);
 assert.equal(out.state.inventory.find(item=>item.id==='medal').qty,2);
 assert.equal(out.state.inventory.some(item=>item.id==='bound-medal'),false);
 assert.equal(out.state.inventory.find(item=>item.id==='target').boundToCharacter,owner);
 assert.equal(out.result.consumedMedal.itemId,'bound-medal');
});
