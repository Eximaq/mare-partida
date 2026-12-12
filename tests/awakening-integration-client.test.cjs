const test=require('node:test');
const assert=require('node:assert/strict');
const W=require('../awakening-system.js');
const ui=require('../apps/account-client/game-ui.js');
const art=require('../item-art.js');
const notifications=require('../notification-system.js');
let C;try{C=require('../awakening-client.js');}catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e;}
const defs=[{type:'akuma_no_mi',fruitId:'akuma_supa_supa'},{id:'awakening-essence',kind:'awakening-essence',stackLimit:9999}];
const fixture=()=>({characterId:'p',gold:25000,equipment:{},inventory:[0,1,2].map(n=>({id:'fruit-'+n,def:0,fruitId:'akuma_supa_supa'})).concat({id:'essence',def:1,qty:1}),fruitAwakening:{version:1,tiers:{}}});
test('official item art resolves the WebP essence by catalog index, identity and legacy URL',()=>{
 assert.equal(art.path(282),'assets/ui/awakening/essence.webp');assert.equal(art.path('awakening-essence'),'assets/ui/awakening/essence.webp');assert.equal(art.isApprovedPath(art.path(282)),true);
 assert.equal(art.pathForLegacy('assets/ui/awakening/essence.svg'),'assets/ui/awakening/essence.webp');
});
test('online projection replaces stale local progress and preserves precise Berry and reservations',()=>{
 const base={...fixture(),stats:{},fruitAwakening:{version:1,tiers:{akuma_supa_supa:5}}};
 const data={character:{id:'p',name:'Hunter',classId:'sword',factionId:'pirate'},online:{state:{level:1,gold:'9223372036854775807'},progression:{xpIntoLevel:'0'},combatPreview:{maxHp:200},attributes:{allocated:{},available:0},fruits:{registered:[],awakening:{version:1,tiers:{akuma_supa_supa:2},available:true}},reservedItemIds:['fruit-2']}};
 const g=ui.project(base,data);assert.equal(W.tier(g,'akuma_supa_supa'),2);assert.equal(g.fruitAwakeningBerry,'9223372036854775807');assert.deepEqual(g.reservedItemIds,['fruit-2']);
 const noMigration=ui.project(base,{...data,online:{...data.online,fruits:{registered:[]}}});assert.equal(noMigration.fruitAwakening.available,false);assert.equal(W.tier(noMigration,'akuma_supa_supa'),1);
});
test('readiness uses precise server balances and reserved copies',()=>{
 const g=fixture();g.gold=0;g.fruitAwakeningBerry='9223372036854775807';assert.equal(W.requirements(g,'akuma_supa_supa',defs).ready,true);
 g.reservedItemIds=['fruit-1','fruit-2'];assert.equal(W.requirements(g,'akuma_supa_supa',defs).missing.copies,1);
});
test('HUD notifications react to money, essence, reservations and Tier without counting copies',()=>{
 globalThis.MareAkuma={catalog:W.catalog,itemData:item=>item?.fruitId?{id:item.fruitId}:null,byId:id=>({id})};
 globalThis.MareCompendium={registration:()=>({possessed:true,eligible:false})};
 const n=notifications.createProgression(),g=fixture();g.gold=0;
 assert.equal(n.update(g,defs).akuma,0);g.gold=25000;assert.equal(n.update(g,defs).akuma,1);
 g.reservedItemIds=['fruit-1','fruit-2'];assert.equal(n.update(g,defs).akuma,0);g.reservedItemIds=[];assert.equal(n.update(g,defs).akuma,1);
 g.inventory.find(i=>i.id==='essence').qty=0;assert.equal(n.update(g,defs).akuma,0);
 g.inventory.find(i=>i.id==='essence').qty=20;g.fruitAwakening.tiers.akuma_supa_supa=5;assert.equal(n.update(g,defs).akuma,0);
});
test('offline confirmation writes before publishing state and storage failure consumes nothing',async()=>{
 assert.ok(C,'awakening client missing');let g=fixture(),persisted;
 const client=C.create({getGame:()=>g,setGame:next=>{assert.equal(persisted,next);g=next;},getOnline:()=>null,canWrite:()=>true,defs,persist:next=>{persisted=next;}});
 await client.awaken('akuma_supa_supa',1);assert.equal(g.gold,0);assert.equal(W.tier(g,'akuma_supa_supa'),2);assert.equal(g.inventory.length,1);
 g=fixture();const original=g;const broken=C.create({getGame:()=>g,setGame:next=>{g=next;},getOnline:()=>null,canWrite:()=>true,defs,persist:()=>{throw Error('storage_full');}});
 await assert.rejects(broken.awaken('akuma_supa_supa',1),/storage_full/);assert.equal(g,original);assert.equal(g.inventory.length,4);
});
test('online confirmation sends exactly one command and never falls back to local progression',async()=>{
 assert.ok(C);let g=fixture(),calls=0,release;const pending=new Promise(r=>{release=r;});
 const online={available:true,controlled:true,busy:false,pending:false,command:async(action,payload)=>{calls++;assert.equal(action,'fruit.awaken');assert.deepEqual(payload,{fruitId:'akuma_supa_supa',expectedTier:1});await pending;throw Object.assign(Error('lost_control'),{code:'control_required'});}};
 const client=C.create({getGame:()=>g,setGame:()=>assert.fail('must not publish local state'),getOnline:()=>online,canWrite:()=>true,defs,persist:()=>assert.fail('must not write offline'),sync:()=>{}});
 const result=client.awaken('akuma_supa_supa',1);await assert.rejects(client.awaken('akuma_supa_supa',1),/pending_command/);release();await assert.rejects(result,/lost_control/);assert.equal(calls,1);assert.equal(W.tier(g,'akuma_supa_supa'),1);
});
