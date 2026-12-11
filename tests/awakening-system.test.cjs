const test=require('node:test');
const assert=require('node:assert/strict');
let W;try{W=require('../awakening-system.js');}catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e;}
const defs=[{type:'akuma_no_mi',fruitId:'akuma_supa_supa'},{type:'akuma_no_mi',fruitId:'akuma_ushi_giraffe'},{id:'awakening-essence',kind:'awakening-essence',stackLimit:9999},{type:'akuma_no_mi',fruitId:'akuma_ope_ope'}];
const fruit=(id,def=0,extra={})=>({id,def,type:'akuma_no_mi',fruitId:defs[def].fruitId,level:1,plus:0,locked:false,obtainedAt:1,...extra});
const essence=(qty=10,extra={})=>({id:'essence',def:2,qty,level:1,plus:0,locked:false,obtainedAt:1,...extra});
const game=(count=3)=>({gold:'500000',inventory:[...Array.from({length:count},(_,i)=>fruit('supa-'+i)),essence()],equipment:{},fruitAwakening:{version:1,tiers:{},available:true}});
test('two extra copies are consumed while the equipped base and original state are preserved',()=>{
 assert.ok(W,'awakening rules are not implemented');
 const g=game(2);g.equipment.akuma_no_mi=fruit('equipped');const before=JSON.stringify(g);
 const result=W.plan(g,'akuma_supa_supa',defs,{expectedTier:1});
 assert.equal(result.ok,true);assert.equal(result.toTier,2);assert.equal(result.goldAfter,'475000');assert.deepEqual(result.consumedIds.sort(),['essence','supa-0','supa-1']);
 assert.deepEqual(result.inventory,[{...essence(),qty:9}]);assert.equal(JSON.stringify(g),before);
});
test('Tier1 to5 preserves one bag fruit and consumes exactly14 extras,375000Berry and10essences',()=>{
 assert.ok(W);let g=game(15);
 for(const expectedTier of [1,2,3,4]){const p=W.plan(g,'akuma_supa_supa',defs,{expectedTier});assert.equal(p.ok,true);g={...g,gold:p.goldAfter,inventory:p.inventory,fruitAwakening:p.awakening};}
 assert.equal(g.gold,'125000');assert.equal(g.inventory.length,1);assert.equal(g.inventory[0].id,'supa-0');assert.equal(W.tier(g,'akuma_supa_supa'),5);assert.equal(W.requirements(g,'akuma_supa_supa',defs).ready,false);
});
test('locked,reserved,listed copies and other fruit models never satisfy extra-copy requirements',()=>{
 assert.ok(W);const g=game(1);g.inventory.push(fruit('locked',0,{locked:true}),fruit('reserved'),fruit('listed',0,{listed:true}),fruit('giraffe',1));
 const q=W.requirements(g,'akuma_supa_supa',defs,{reservedIds:new Set(['reserved'])});
 assert.equal(q.available.copies,1);assert.equal(q.missing.copies,1);assert.equal(q.ready,false);
 assert.equal(W.plan(g,'akuma_supa_supa',defs,{expectedTier:1,reservedIds:new Set(['reserved'])}).ok,false);
});
test('all deficits are derived from eligible balances and a missing essence blocks evolution',()=>{
 assert.ok(W);const g=game(2);g.gold='15000';g.inventory=g.inventory.filter(i=>i.def!==2);
 const q=W.requirements(g,'akuma_supa_supa',defs);assert.deepEqual(q.missing,{copies:1,berry:10000,essence:1});assert.equal(q.ready,false);
 const p=W.plan(g,'akuma_supa_supa',defs,{expectedTier:1});assert.equal(p.ok,false);assert.deepEqual(p.missing,q.missing);
});
test('stale tier,rankA,maximumTier and unavailable server state cannot charge resources',()=>{
 assert.ok(W);const g=game();assert.equal(W.plan(g,'akuma_supa_supa',defs,{expectedTier:2}).ok,false);
 g.inventory.push(fruit('ope',3));assert.equal(W.requirements(g,'akuma_ope_ope',defs).cost,null);assert.equal(W.plan(g,'akuma_ope_ope',defs,{expectedTier:1}).ok,false);
 g.fruitAwakening.tiers.akuma_supa_supa=5;assert.equal(W.requirements(g,'akuma_supa_supa',defs).cost,null);
 g.fruitAwakening={version:1,tiers:{},available:false};assert.equal(W.requirements(g,'akuma_supa_supa',defs).ready,false);
});
test('large Berry balances remain exact through the pure plan',()=>{
 assert.ok(W);const g=game();g.gold='9223372036854775807';const p=W.plan(g,'akuma_supa_supa',defs,{expectedTier:1});
 assert.equal(p.ok,true);assert.equal(p.goldAfter,'9223372036854750807');assert.equal(W.requirements(g,'akuma_supa_supa',defs).available.berry,'9223372036854775807');
});
test('duplicate inventory identities and malformed fruit quantities do not create consumable copies',()=>{
 assert.ok(W);const g=game();g.inventory[1].id=g.inventory[0].id;assert.equal(W.plan(g,'akuma_supa_supa',defs,{expectedTier:1}).ok,false);
 const h=game(2);h.inventory[1].qty=20;assert.equal(W.requirements(h,'akuma_supa_supa',defs).ready,false);
});
test('tier comparisons scale from the base and retain fixed values and unsupported ranks',()=>{
 assert.ok(W);const rows=W.comparison('akuma_supa_supa',2,3);const damage=rows.find(r=>r.label.includes('coeficiente'));assert.ok(Math.abs(damage.from-143)<1e-9);assert.equal(damage.to,156);
 const duration=rows.find(r=>r.label.includes('duração'));assert.equal(duration.from,5);assert.equal(duration.to,5);
 assert.equal(W.damageMultiplier(5,'akuma_supa_supa'),1.4);assert.equal(W.utilityMultiplier(5,'akuma_supa_supa'),1.2);assert.equal(W.damageMultiplier(5,'akuma_ope_ope'),1);
});

test('foreign and incomplete bindings never provide a base or consumable copies',()=>{
 const owner='11111111-1111-4111-8111-111111111111',foreign='22222222-2222-4222-8222-222222222222';
 for(const binding of [{binding:'character',boundToCharacter:foreign},{binding:'character'},{boundToCharacter:owner},{binding:'account'}]){
  const g=game(2);g.characterId=owner;g.equipment.akuma_no_mi=fruit('foreign-base',0,binding);
  assert.equal(W.requirements(g,'akuma_supa_supa',defs).available.copies,1,'an invalid equipped fruit cannot replace the preserved bag base');
  assert.equal(W.plan(g,'akuma_supa_supa',defs,{expectedTier:1}).ok,false);
  const h=game(1);h.characterId=owner;h.inventory.push(fruit('bound-copy-1',0,binding),fruit('bound-copy-2',0,binding));
  assert.equal(W.requirements(h,'akuma_supa_supa',defs).available.copies,0);assert.equal(W.plan(h,'akuma_supa_supa',defs,{expectedTier:1}).ok,false);
 }
});
test('valid character-bound fruit copies and the equipped base remain eligible for their owner',()=>{
 const owner='11111111-1111-4111-8111-111111111111',g=game(2);g.characterId=owner;
 g.equipment.akuma_no_mi=fruit('bound-base',0,{binding:'character',boundToCharacter:owner});
 g.inventory=g.inventory.map(i=>i.def===0?{...i,binding:'character',boundToCharacter:owner}:i);
 const plan=W.plan(g,'akuma_supa_supa',defs,{expectedTier:1});assert.equal(plan.ok,true);assert.equal(plan.baseId,'bound-base');assert.deepEqual(plan.consumedIds.sort(),['essence','supa-0','supa-1']);assert.equal(g.equipment.akuma_no_mi.boundToCharacter,owner);
});
test('bound essences cannot satisfy the schema requirement for tradeable awakening material',()=>{
 const owner='11111111-1111-4111-8111-111111111111';
 for(const binding of [{binding:'character',boundToCharacter:owner},{binding:'character',boundToCharacter:'22222222-2222-4222-8222-222222222222'},{binding:'account'}]){
  const g=game();g.characterId=owner;Object.assign(g.inventory.find(i=>i.def===2),binding);
  const q=W.requirements(g,'akuma_supa_supa',defs);assert.equal(q.available.essence,0);assert.equal(q.missing.essence,1);assert.equal(W.plan(g,'akuma_supa_supa',defs,{expectedTier:1}).ok,false);
 }
});
test('duplicate identities across equipment and warehouse fail without consuming or retaining a duplicate resource',()=>{
 for(const destination of ['warehouse','equipment']){
  const g=game(),copy={...g.inventory[1]};if(destination==='warehouse')g.warehouse=[copy];else g.equipment.akuma_no_mi=copy;
  const before=JSON.stringify(g),result=W.plan(g,'akuma_supa_supa',defs,{expectedTier:1});assert.equal(result.ok,false,destination);assert.equal(JSON.stringify(g),before);
 }
});
