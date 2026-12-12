'use strict';
// UI contract test only. Transactions/authorization are exercised by
// server-talents.test.mts. This fixture never contacts Supabase.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const forge=require('../forge-system.js'),catalog=require('../item-catalog.js').create({forge,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')});
const chars=require('../character-system.js'),birth=require('../character-catalog.js').create({characters:chars});
const make=(def,id)=>forge.normalizeItem({def,id,level:1,plus:0,rarity:'common',locked:false,obtainedAt:1},catalog.items,()=>0);
const character={id:'11111111-1111-4111-8111-111111111111',name:'Navegante',classId:'sword',factionId:'pirate'};
const allocated={strength:0,dexterity:0,vitality:0,intelligence:0,spirit:0};
const original={catalogId:'original-game-v1',inventory:[make(8,'server-boots')],equipment:Object.fromEntries([...catalog.inventorySlotsLeft,...catalog.inventorySlotsRight].map(k=>[k,null])),potions:4,materials:3,forgeVersion:4,forgeSeq:0,forgeHistory:[]};
original.equipment.weapon=make(0,'server-weapon');original.equipment.coat=make(6,'server-coat');
const wire={state:{characterId:character.id,version:1,level:2,experience:'80',gold:'21620'},originalInventory:original,inventory:{items:[],equipped:{weapon:null,armor:null}},itemCatalog:[],attributes:{allocated,available:5},progression:{xpIntoLevel:'0',xpForNextLevel:'80'},journey:{started:false},hunt:{status:'locked'},combat:{status:'locked',playerHp:65,playerMaxHp:65},combatPreview:{maxHp:65,attackMin:19,armor:4,cooldownMs:1860,total:{strength:15,dexterity:14,vitality:9,intelligence:6,spirit:6}}};
function refreshFighter(){
 const stats=chars.derive({classId:'sword',level:wire.state.level,attributes:wire.attributes.allocated},birth.classes.sword,birth.factions.pirate,forge.aggregate(wire.originalInventory.equipment,catalog.items));
 wire.combatPreview={rulesetId:'original-character-v1',stats,maxHp:stats.maxHP};
}
refreshFighter();
const maps=require('../world-catalog.cjs').load();
function arrive(mapId,area){wire.world={rulesetId:'original-world-v1',rulesHash:maps.rulesHash,mapId,area,position:{...maps.maps[mapId].spawn},path:[],speed:162.2,direction:'front',serverNow:new Date().toISOString(),motionUntil:new Date().toISOString()};}
arrive('lobby',null);
const engine=require('../world-battle.cjs');wire.battle=engine.create(null,wire.combatPreview.stats,Date.now(),()=>.5);arrive('lobby',null);
const kingdomWar=require('../kingdom-war.js');
const T=require('../talent-system.js');wire.talents={rulesetId:'original-talents-v1',revision:0,earned:2,spent:0,available:2,build:T.empty()};
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH}),out=process.env.MARE_QA_DIR||'tmp/talents-online';fs.mkdirSync(out,{recursive:true});
 const context=await browser.newContext({viewport:{width:1366,height:900}}),p=await context.newPage(),errors=[],sent=[],receipts=new Set();let lost=false,reloaded=false;
 await require('./helpers/post-onboarding-browser.cjs').preparePostOnboarding(context);
 const tree=async()=>{await p.locator('.bottom-nav [data-panel=character]').click();await p.locator('[data-character-section=talents]').click();await p.waitForSelector('[data-talent-select]');};
 const stage=async()=>{await node().click();assert.equal(await p.locator('.confirmation-overlay').count(),0);};
 const confirm=async()=>{await p.locator('[data-talent-confirm]').click();};
 const node=()=>p.locator('[data-talent-select="sword-0-0"]');
 try{
  p.on('pageerror',e=>errors.push(e.message));await context.addInitScript(()=>localStorage.setItem('mare-partida-save-v1','preserve-demo-talents'));
  await p.route('https://**/*',r=>r.abort());
  await p.route('**/v1/**',async route=>{
   const url=new URL(route.request().url());let body={};
   if(url.pathname==='/v1/me')body={character};
   else if(url.pathname==='/v1/auth/csrf')body={csrfToken:'local-fixture'};
   else if(url.pathname==='/v1/referrals')return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'fixture_unavailable'})});
   else if(route.request().method()==='GET'&&url.pathname==='/v1/characters/'+character.id+'/kingdom-war')body=kingdomWar.project(null,Date.now());
   else if(url.pathname.endsWith('/online-state'))body=wire;
   else if(url.pathname.endsWith('/control')||url.pathname.endsWith('/renew'))body={epoch:1,token:'x'.repeat(43)};
   else if(url.pathname.endsWith('/commands')){
    const v=route.request().postDataJSON();sent.push(v);assert.equal(v.action,'talents.commit');
    assert.deepEqual(Object.keys(v.payload),['build']);
    if(!receipts.has(v.requestId)){
     assert.equal(v.expectedVersion,wire.state.version);
     const build=v.payload.build;assert.equal(T.validate('sword',build,2,wire.talents.build),'');
     const goldCost=T.berryCost('sword',build,wire.talents.build);assert.ok(BigInt(wire.state.gold)>=BigInt(goldCost));wire.state.gold=String(BigInt(wire.state.gold)-BigInt(goldCost));
     const spent=T.spent(build);Object.assign(wire.talents,{build,spent,available:2-spent,revision:wire.talents.revision+1});
     refreshFighter();const base=wire.combatPreview.stats;wire.combatPreview.baseStats=base;wire.combatPreview.stats=T.applyStats(base,{classId:'sword',level:2,talentBuilds:{sword:build}});
     wire.state.version++;receipts.add(v.requestId);
    }
    if(wire.talents.spent===2&&!reloaded){lost=true;return route.abort('connectionreset');}
   }else throw Error('Unexpected route '+url.pathname);
   await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
  });
  await p.route(process.env.MARE_TEST_URL,async route=>{if(lost)reloaded=true;const r=await route.fetch(),html=await r.text(),boot='<script defer src="/apps/account-client/game-session.js"></script><script defer src="/apps/account-client/game-ui.js"></script>';await route.fulfill({response:r,body:html.replace(/<script defer src="game\.js/,boot+'<script defer src="game.js')});});
  await p.goto(process.env.MARE_TEST_URL);await p.waitForFunction(()=>window.MareGameSession?.controlled&&window.__mareDiagnostics?.().map.navigation.ready);await tree();
  await node().focus();await p.keyboard.down('Enter');await p.keyboard.down('Enter');await p.keyboard.up('Enter');
  await p.waitForFunction(()=>!MareGameSession.busy);
  assert.equal(sent.length,0,'Holding Enter must inspect without confirming or allocating points');
  await p.locator('#closePanel').click();await tree();
  assert.equal(await p.locator('[data-talent-select]').count(),21);await node().click();assert.equal(sent.length,0);assert.equal(wire.talents.spent,0);
  await p.screenshot({path:path.join(out,'talents-online-inspect-desktop.png')});
  await p.setViewportSize({width:393,height:852});await p.screenshot({path:path.join(out,'talents-online-inspect-mobile.png')});
  await p.setViewportSize({width:1366,height:900});
  await stage();assert.equal(sent.length,0);assert.equal(wire.talents.spent,0);assert.equal(await p.locator('[data-talent-pending]').textContent(),'1 PT na prévia');
  await p.locator('[data-talent-remove="sword-0-0"]').click();assert.equal(sent.length,0);assert.equal(await p.locator('[data-talent-pending]').textContent(),'0 PT na prévia');
  await node().click();await stage();await p.locator('[data-talent-discard]').click();assert.equal(sent.length,0);assert.equal(wire.talents.spent,0);
  await node().click();await stage();await node().click();await stage();assert.equal(sent.length,0);assert.equal(wire.talents.spent,0);
  assert.equal(await p.locator('[data-talent-points]').textContent(),'0 PT');
  assert.equal(await p.locator('[data-talent-berry-cost]').textContent(),'21.500 Berry');
  await p.locator('.talent-preview-changes summary').click();await p.screenshot({path:path.join(out,'talents-online-preview-desktop.png')});
  for(const width of [393,320]){
   await p.setViewportSize({width,height:852});await p.locator('[data-talent-berry-cost]').scrollIntoViewIfNeeded();
   const quote=await p.locator('[data-talent-berry-cost]').boundingBox();assert(quote&&quote.x>=0&&quote.x+quote.width<=width&&quote.y>=0&&quote.y+quote.height<=852);
   assert(await p.locator('#dialogBody').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
   await p.screenshot({path:path.join(out,'talents-online-preview-'+width+'.png')});
  }
  await p.setViewportSize({width:1366,height:900});
  await confirm();await p.waitForFunction(()=>MareGameSession.pending&&!MareGameSession.busy);assert.equal(receipts.size,1);
  const requestId=sent.at(-1).requestId;await p.reload();await p.waitForFunction(()=>window.MareGameSession?.controlled&&window.__mareDiagnostics?.().map.navigation.ready);await tree();
  // The current session automatically replays a saved request after a reconnect.
  await p.waitForFunction(()=>!MareGameSession.pending&&!MareGameSession.busy);assert(reloaded);assert(sent.length>=2);assert(sent.every(v=>v.requestId===requestId));assert.equal(sent.at(-1).requestId,requestId);assert.equal(receipts.size,1);assert.equal(wire.talents.spent,2);
  await p.evaluate(()=>document.fonts.ready);await p.screenshot({path:path.join(out,'talents-online-desktop.png')});
  await p.setViewportSize({width:393,height:852});await p.locator('[data-tree-zoom=fit]').click();await p.screenshot({path:path.join(out,'talents-online-mobile.png')});
  assert(await p.locator('#dialogBody').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  assert.equal(await p.locator('[data-talent-reset]').count(),0);assert.equal(await p.locator('[data-talent-confirm]').count(),1);assert(await p.locator('[data-talent-confirm]').isDisabled());
  assert.equal(receipts.size,1);assert.equal(wire.talents.available,0);assert.equal(wire.state.gold,'120');
  assert.equal(await p.evaluate(()=>localStorage.getItem('mare-partida-save-v1')),'preserve-demo-talents');assert.deepEqual(errors,[]);
  console.log('Online talent UI passed: original tree, first-click inspection, editable preview without mutations, atomic batch confirmation, lost-response replay after reload, no free reset, responsive layout and demo save preservation.');
 }catch(e){await p.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});console.error({pageErrors:errors,actions:sent.map(v=>v.action)});throw e;}finally{await context.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
