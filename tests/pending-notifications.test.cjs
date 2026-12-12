'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const N=require('../notification-system.js'),F=require('../forge-system.js'),A=require('../akuma-system.js'),H=require('../haki-system.js'),P=require('../haki-progression.js'),D=require('../boss-dungeon-system.js'),S=require('../sword-compendium.js');
require('../compendium-ui.js');
const defs=require('../item-catalog.js').create({forge:F,prison:require('../prison-system.js'),haki:H,akuma:A,hakiProgression:P,bossDungeons:D}).items;
const zero={akuma:0,haki:0,swords:0,inventory:0};
const game=()=>({characterId:'captain',level:50,inventory:[],equipment:{akuma_no_mi:null},onlineFruits:true,akumaCompendium:[],swords:{},has_haki_unlocked:false,haki:{mastery:P.empty()},bossDungeons:{seq:0,reveal:null}});
let sequence=0;
function item(find,properties={}){const def=defs.findIndex(find);assert(def>=0);return {id:'item-'+ ++sequence,def,locked:false,...properties};}
const fruit=f=>item(d=>d.fruitId===f.id,{type:'akuma_no_mi',fruitId:f.id});
const fragment=(rank,quantity,properties={})=>item(d=>d.id==='akuma_fragment_'+rank.toLowerCase(),{materialId:'akuma_fragment_'+rank.toLowerCase(),quantity,...properties});
const weapon=(quantity,properties={})=>item(d=>d.id==='epic_weapon_fragment',{materialId:'epic_weapon_fragment',quantity,...properties});
const fill=(g,size=250)=>{while(g.inventory.length<size)g.inventory.push({id:'filler-'+ ++sequence,def:0});return g;};

test('new progression notices aggregate in their destination and disappear when the action is resolved',()=>{
 const notices=N.create();notices.update({akuma:2,haki:1,swords:1,inventory:2,professionDaily:{available:true,completed:false}});
 assert.equal(notices.state.character,5);assert.equal(notices.state.inventory,2);assert.equal(notices.focus(),'akuma');
 notices.update({professionDaily:{available:true,completed:true}});assert.equal(notices.state.character,0);assert.equal(notices.state.inventory,0);assert.equal(notices.focus(),null);
});

test('only unique possessed and unregistered fruits are pending, including the equipped fruit',()=>{
 const g=game(),[a,b]=A.catalog.filter(f=>defs.some(d=>d.fruitId===f.id));
 g.inventory=[fruit(a),fruit(a)];g.equipment.akuma_no_mi=fruit(b);const before=structuredClone(g);
 assert.deepEqual(N.progression(g,defs),{...zero,akuma:2});assert.deepEqual(g,before,'reading notices cannot register or consume a fruit');
 g.akumaCompendium=[a.id];assert.equal(N.progression(g,defs).akuma,1);
 g.akumaCompendium.push(b.id);assert.equal(N.progression(g,defs).akuma,0);
 assert.equal(N.progression({...game(),onlineFruits:false},defs).akuma,0,'offline catalog grants must not mark every unowned fruit');
});

test('fruit fragment notices require a complete usable recipe and enough output space',()=>{
 const g=game();g.gold=15000;g.inventory=[fragment('D',19),fragment('D',20,{locked:true}),fragment('D',20,{binding:'character',boundToCharacter:'other'})];
 assert.equal(N.progression(g,defs).inventory,0);g.inventory[0].quantity=20;assert.equal(N.progression(g,defs).inventory,1);
 g.bossDungeons.reveal={itemId:'previous-fruit'};assert.equal(N.progression(g,defs).inventory,0);g.bossDungeons.reveal=null;
 g.inventory=[fragment('D',21)];fill(g);assert.equal(N.progression(g,defs).inventory,0,'a partial stack cannot free the output slot');
 g.inventory[0].quantity=20;assert.equal(N.progression(g,defs).inventory,1,'consuming a full stack frees the output slot');
});

test('weapon fragment notices exclude locked and foreign stacks and use the actual synthesis pool',()=>{
 const g=game();g.inventory=[weapon(19),weapon(20,{locked:true}),weapon(20,{boundToCharacter:'other'})];
 assert.equal(N.progression(g,defs).inventory,0);g.inventory[0].quantity=20;assert.equal(N.progression(g,defs).inventory,1);
 const unavailable=defs.map(d=>d.slot==='weapon'&&d.rarity==='epic'?{...d,unavailable:true}:d);assert.equal(N.progression(g,unavailable).inventory,0);
 g.inventory=[weapon(21)];fill(g);assert.equal(N.progression(g,defs).inventory,0);g.inventory[0].quantity=20;assert.equal(N.progression(g,defs).inventory,1);
});

test('Haki awakening points to the inventory only when a usable book and the required level are present',()=>{
 const g=game();g.inventory=[item(d=>d.kind==='haki-book',{qty:2})];g.level=49;assert.deepEqual(N.progression(g,defs),zero);
 g.level=50;assert.deepEqual(N.progression(g,defs),{...zero,inventory:1});g.inventory[0].locked=true;assert.deepEqual(N.progression(g,defs),zero);
 g.inventory[0].locked=false;g.has_haki_unlocked=true;assert.deepEqual(N.progression(g,defs),zero);
});

test('Haki mastery notices honor the real costs, branch dependencies, Conqueror gate and legacy holds',()=>{
 const g=game();g.gold=40000;g.has_haki_unlocked=true;g.inventory=[item(d=>d.id==='haki-fragment-armament',{qty:1}),item(d=>d.id==='haki-fragment-conqueror',{qty:50})];
 assert.equal(N.progression(g,defs).haki,1);const result=P.invest(g,'coating',0,defs,()=>true);assert.equal(result.ok,true);assert.equal(N.progression(result.state,defs).haki,0);
 g.inventory.push(item(d=>d.id==='haki-fragment-observation',{qty:1}));assert.equal(N.progression(g,defs).haki,2);
 g.haki.mastery.migration={status:'pending-owner-policy'};assert.equal(N.progression(g,defs).haki,0);
});

test('sword notices count real activation opportunities once, including online fragment counters',()=>{
 const g=game(),collected=S.catalog.find(s=>s.rank==='E'),complete=S.catalog.find(s=>s.rank==='B');
 g.swords[collected.id]={active:false,fragments:collected.required-1};g.inventory=[item(d=>d.kind==='sword-collection'&&d.swordId===complete.id)];
 assert.equal(N.progression(g,defs,{online:true}).swords,1);g.swords[collected.id].fragments++;assert.equal(N.progression(g,defs,{online:true}).swords,2);
 g.swords[complete.id]={active:true,fragments:0};assert.equal(N.progression(g,defs,{online:true}).swords,1);
 assert.equal(N.progression(g,defs,{online:false}).swords,0,'offline counter activation has no action in the current compendium');
 fill(g);g.swords[collected.id].fragments+=1;assert.equal(N.progression(g,defs,{online:true}).swords,1,'online excess is safely delivered through mail');
});

test('read-only and unavailable online systems do not advertise actions, and cache invalidates on relevant state changes',()=>{
 const g=game();g.gold=5000;g.inventory=[fragment('E',9)];const cache=N.createProgression();
 const first=cache.update(g,defs);g.hp=1;assert.strictEqual(cache.update(g,defs),first,'combat frames must reuse the calculated progression notices');
 g.inventory[0].quantity=10;assert.equal(cache.update(g,defs).inventory,1);g.inventory[0].locked=true;assert.equal(cache.update(g,defs).inventory,0);
 g.inventory[0].locked=false;assert.deepEqual(cache.update(g,defs,{writable:false}),zero);assert.deepEqual(cache.update(g,defs,{online:true,dungeons:false}),zero);
 assert.equal(cache.update(g,defs,{online:true,dungeons:true}).inventory,1);
});

test('fragment notices refresh when the wallet crosses the formation cost',()=>{
 const g=game(),cache=N.createProgression();g.inventory=[fragment('E',10)];g.gold=4999;
 assert.equal(cache.update(g,defs).inventory,0);
 g.gold=5000;assert.equal(cache.update(g,defs).inventory,1);
 g.gold=0;assert.equal(cache.update(g,defs).inventory,0);
});
