'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const {classifyRoute,coveringLoadouts,visibleEquipmentFor}=require('../tools/audit-online-animation-routes.cjs');
test('expected visible slots obey the actual headgear policy while retaining the equipped identity',()=>{
 const male={appearance96:{gender:'masculino'},equipment:{weapon:{def:4},head:{def:18},boots:{def:8}}};
 const saved=JSON.stringify(male);
 assert.deepEqual(visibleEquipmentFor(male,{weaponless:true}),{head:18,boots:8});
 assert.deepEqual(visibleEquipmentFor({...male,preferences:{hideHeadgear:true}},{weaponless:true}),{boots:8});
 const female={...male,appearance96:{gender:'feminino'}};
 assert.deepEqual(visibleEquipmentFor(female,{weaponless:true}),{head:18,boots:8});
 assert.deepEqual(visibleEquipmentFor({...female,preferences:{hideHeadgear:true}},{weaponless:false}),{weapon:4,boots:8});
 assert.equal(JSON.stringify(male),saved);
});
test('an omitted item cannot be counted as a complete declared route',()=>{
 const row={id:'rifle',slotRoutes:{weapon:{item:4,quality:'hd',source:'rifle-source'}},omitted:['coat']};
 assert.equal(classifyRoute(row,{weapon:4,coat:151}).status,'partial-or-adapted');
 assert.equal(classifyRoute(row,{weapon:4,coat:151}).allRequestedSlotsDeclared,false);
});
test('missing routes and undeclared equipment remain distinguishable from selected explicit routes',()=>{
 assert.equal(classifyRoute(null,{weapon:4}).status,'no-hd');
 const unknown=classifyRoute({id:'source'},{weapon:4});
 assert.equal(unknown.status,'route-selected');assert.equal(unknown.allRequestedSlotsDeclared,false);
 const declared=classifyRoute({id:'source',equipmentContract:{weapon:4}},{weapon:4});
 assert.equal(declared.allRequestedSlotsDeclared,true);
});
test('the clothing sample covers every pair of ten catalog choices plus empty in every slot',()=>{
 const slots=['head','coat','legs','boots','gloves'];
 const groups=Object.fromEntries(slots.map(s=>[s,[0,1,2,3,4,5,6,7,8,9]]));
 const samples=coveringLoadouts(groups);
 assert.equal(samples.length,121);
 for(let a=0;a<5;a++)for(let b=a+1;b<5;b++){
  const pairs=new Set(samples.map(row=>JSON.stringify([row[slots[a]]??null,row[slots[b]]??null])));
  assert.equal(pairs.size,121,slots[a]+'/'+slots[b]);
 }
});
