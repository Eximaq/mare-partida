'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const forge=require('../forge-system.js'),catalog=require('../item-catalog.js').create({forge,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')});
const chars=require('../character-system.js'),birth=require('../character-catalog.js').create({characters:chars});
const make=(def,id)=>forge.normalizeItem({def,id,level:1,plus:0,rarity:'common',locked:false,obtainedAt:1},catalog.items,()=>0);
const character={id:'11111111-1111-4111-8111-111111111111',name:'Garp',classId:'gunner',factionId:'marine'};
const allocated={strength:0,dexterity:0,vitality:0,intelligence:0,spirit:0};
const original={catalogId:'original-game-v1',inventory:[make(8,'server-boots')],equipment:Object.fromEntries([...catalog.inventorySlotsLeft,...catalog.inventorySlotsRight].map(k=>[k,null])),potions:4,materials:3,forgeVersion:4,forgeSeq:0,forgeHistory:[]};
original.equipment.weapon=make(0,'server-weapon');original.equipment.coat=make(6,'server-coat');
const wire={state:{characterId:character.id,version:1,level:5,experience:'80',gold:'4341'},originalInventory:original,inventory:{items:[],equipped:{weapon:null,armor:null}},itemCatalog:[],attributes:{allocated,available:5},progression:{xpIntoLevel:'0',xpForNextLevel:'80'},journey:{started:false},hunt:{status:'locked'},combat:{status:'locked',playerHp:65,playerMaxHp:65},combatPreview:{maxHp:65,attackMin:19,armor:4,cooldownMs:1860,total:{strength:15,dexterity:14,vitality:9,intelligence:6,spirit:6}}};
function refreshFighter(){
 const stats=chars.derive({classId:character.classId,level:wire.state.level,attributes:wire.attributes.allocated},birth.classes[character.classId],birth.factions[character.factionId],forge.aggregate(wire.originalInventory.equipment,catalog.items));
 wire.combatPreview={rulesetId:'original-character-v1',stats,maxHp:stats.maxHP};
}
refreshFighter();
const maps=require('../world-catalog.cjs').load();
function arrive(mapId,area){wire.world={rulesetId:'original-world-v1',rulesHash:maps.rulesHash,mapId,area,position:{...maps.maps[mapId].spawn},path:[],speed:162.2,direction:'front',serverNow:new Date().toISOString(),motionUntil:new Date().toISOString()};}
arrive('lobby',null);
const engine=require('../world-battle.cjs');wire.battle=engine.create(null,wire.combatPreview.stats,Date.now(),()=>.5);arrive('lobby',null);
const T=require('../talent-system.js');wire.talents={rulesetId:'original-talents-v1',revision:0,earned:2,spent:0,available:2,build:T.empty()};


const A=require('../character-appearance.js');wire.profile={rulesetId:'original-profile-v1',appearance:A.defaults,preferences:{hideItems:false,hideHeadgear:false,healThreshold:.7},createdAt:'2026-01-01T00:00:00Z',identity:{name:character.name,classId:character.classId,factionId:character.factionId}};
const H=require('../hierarchy-system.js');wire.hierarchy={rulesetId:'original-hierarchy-v1',tier:1,title:H.title(character.factionId,1),power:wire.combatPreview.stats.power,next:H.next(1,wire.state.level)};
wire.haki={state:wire.battle.haki,runtime:wire.battle.hakiRuntime};
wire.crewAvailable=true;wire.fruits={registered:[],revision:0};wire.achievements={rulesetId:'original-achievements-v1',claimed:[],records:{coins:120,peakPower:150,islands:[]},kills:0,bonus:0};
(async()=>{
 const out=process.env.MARE_QA_DIR,b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 const p=await b.newPage({viewport:{width:1536,height:1024}}),errors=[],fail=[];
 try{
 p.setDefaultTimeout(6000);p.on('pageerror',e=>{errors.push(e.message);console.error('Página',e.message)});
 // Serve tracked scripts directly in the fixture: simultaneous requests can exceed the tiny backlog of the local Python test server.
 await p.route(/\.(?:js|css)(?:\?|$)/,async r=>{const base=path.resolve(__dirname,'..'),file=path.resolve(base,'.'+decodeURIComponent(new URL(r.request().url()).pathname));if(!file.startsWith(base+path.sep)||!fs.existsSync(file))return r.continue();await r.fulfill({path:file,contentType:file.endsWith('.js')?'application/javascript':'text/css'});});
 const src=fs.readFileSync(path.resolve(__dirname,'../game.js'),'utf8'),key='  window.__mareDiagnostics=';
 assert(src.includes(key));await p.route('**/game.js*',r=>r.fulfill({contentType:'application/javascript',body:src.replace(key,'  window.__v4={open:openPanel,close:closePanel,get game(){return game}};window.__mareDiagnostics=')}));
 await p.route('https://**/*',r=>r.abort());
 await p.route('**/v1/**',r=>{
  const href=new URL(r.request().url()).pathname;
  const faction=new URL(r.request().url()).searchParams.get('faction');
  const sailors=[['Rosa dos Ventos','marine','gunner',3,35,3692],['Bússola','marine','sword',2,25,1075],['Norte','marine','fighter',1,12,834],['Mar Aberto','pirate','sword',2,31,3967],['Aurora','revolutionary','healer',2,19,2521]].map(([name,faction,class_id,tier,level,power],i)=>({name,faction,class_id,tier,level,power,player_id:'fixture-'+i}));
  const data=href==='/v1/beta-supporter'?{enabled:true,amountCents:9990,order:null}:href.endsWith('/hierarchy/ranking')?{faction,leaderboard:sailors.filter(v=>!faction||v.faction===faction).sort((a,b)=>b.tier-a.tier||b.level-a.level||b.power-a.power)}:/ranking/.test(href)?{leaderboard:[]}:href.endsWith('/game-catalog')?catalog:href.endsWith('/online-state')?wire:href==='/v1/me'?{character}:href.endsWith('/csrf')?{csrfToken:'fixture'}:/\/(control|renew)$/.test(href)?{epoch:1,token:'x'.repeat(43)}:{};
  return r.fulfill({json:data});
 });
 await p.route(process.env.MARE_TEST_URL,async r=>{const resp=await r.fetch();await r.fulfill({response:resp,body:(await resp.text()).replace('<html lang=', '<html data-beta-supporter="1" lang=').replace('<script defer src="game.js','<link rel="stylesheet" href="apps/account-client/game.css"><script defer src="apps/account-client/game-session.js"></script><script defer src="apps/account-client/game-ui.js"></script><script defer src="game.js')})});
 await p.goto(process.env.MARE_TEST_URL,{waitUntil:'domcontentloaded',timeout:90000});
 await p.waitForFunction(()=>window.MareGameSession?.controlled&&!!window.__v4?.game,null,{timeout:90000});
 await p.locator('#gameLoading').waitFor({state:'hidden',timeout:90000});
 const panel=async(name,tab)=>p.evaluate(([name,tab])=>{__v4.close();__v4.open(name,tab)},[name,tab]);
 const click=sel=>p.locator(sel).first().click(),close=()=>p.evaluate(()=>__v4.close());
 const take=async(n,action,selector)=>{
 try{const [width,height]=({56:[1448,1086],62:[1752,897],78:[1183,1329]})[n]||[1536,1024];await p.setViewportSize({width,height});await action();const el=p.locator(selector||'#panelOverlay>.dialog').first();await el.waitFor({state:'visible'});await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(180);await p.screenshot({path:path.join(out,'HUD-'+String(n).padStart(3,'0')+'.png'),timeout:18000}); const geom=await p.evaluate(sel=>{let el=document.querySelector(sel);const dialog=el?.closest('dialog,.dialog,.confirmation-card')||el;let g=dialog.getBoundingClientRect();return {box:[g.x,g.y,g.width,g.height],title:document.querySelector('#dialogTitle')?.textContent,insideApp:!!dialog.closest('#app'),modes:document.querySelector('#panelOverlay')?.className,border:getComputedStyle(dialog).border,header:getComputedStyle(document.querySelector('#panelOverlay .dialog-header'),'::after').backgroundImage}},selector||'#panelOverlay>.dialog');fs.writeFileSync(path.join(out,'HUD-'+String(n).padStart(3,'0')+'.json'),JSON.stringify(geom));console.log('OK',n,(await el.innerText()).slice(0,65).replace(/\s+/g,' '));}
 catch(e){console.error('FAIL',n,e.message.slice(0,280));fail.push(n);}
 };
 await take(52,()=>panel('shop'),'.merchant-shop');
 await take(53,async()=>{await close();await click('#cobyOfferOpen');await p.locator('#cobyOfferArt').evaluate(i=>i.decode());assert((await p.locator('#cobyOfferPrice').textContent()).includes('1.000.000'));},'#cobyOfferDialog');await p.evaluate(()=>document.querySelector('#cobyOfferDialog')?.close());
 await take(54,async()=>{await click('#betaAnnouncementToggle');await p.locator('.beta-benefits figure img').evaluate(i=>i.decode());await p.waitForFunction(()=>document.querySelector('[data-beta-price]')?.textContent.includes('99,90'))},'#betaAnnouncementDialog');
 await click('#betaAnnouncementDialog .beta-donate');await p.locator('.beta-checkout').waitFor({state:'visible'});await p.locator('#betaAnnouncementDialog .beta-close').click();
 for(const [n,tab,sel] of [[55,'status','#dialogBody'],[56,'appearance','#profileAppearanceBlocked'],[58,'achievements','#dialogBody'],[61,'akuma','#dialogBody'],[62,'swords','#dialogBody']])await take(n,()=>panel('character',tab),sel);
 await take(57,async()=>{await panel('inventory');await click('[data-inv-tab=visual]')},'[data-inv-tab=visual][aria-pressed=true]');
 await take(59,()=>panel('haki'),'.confirmation-card');await p.locator('[data-confirm-accept]').first().click();
 await take(60,async()=>{await p.evaluate(()=>{__v4.game.has_haki_unlocked=true;__v4.game.level=50});await panel('haki')},'.haki-mastery');
 await p.evaluate(()=>{__v4.game.level=5});
 await take(63,async()=>{await panel('character','hierarchy');await click('[data-hierarchy-faction=marine]');await p.locator('.hierarchy-rank-row').first().waitFor()},'.hierarchy-board');
 await take(64,async()=>{await click('[data-hierarchy-scope="all"]');await p.locator('.hierarchy-rank-row').first().waitFor()},'.hierarchy-board');
 await take(65,async()=>{await click('[data-hierarchy-crews]')},'#dialogBody');
 for(const [idx,tab] of ['overview','gear','wall','custom'].entries())await take(66+idx,async()=>{if(!idx)await panel('myprofile');await click('[data-profile-tab='+tab+']')},'.captain-profile');
 for(const [idx,tab] of ['general','audio','graphics','interface','accessibility'].entries())await take(72+idx,async()=>{if(!idx)await panel('settings');await click('[data-settings-card='+tab+']')},'.settings-content');
 await take(77,async()=>{await close();await click('#potionSettingsToggle')},'#potionSettingsForm');
 await take(78,async()=>{await p.locator('#potionSettingsForm button[type=submit]').click();await click('#journeyToggle')},'#floatingExpedition');
 await p.locator('[data-close-window=expedition]').first().click();
 await p.setViewportSize({width:390,height:844});
 for(const [id,trigger,dialog,cta,exit] of [
  ['053','#cobyOfferOpen','#cobyOfferDialog','#cobyOfferBuy','#cobyOfferClose'],
  ['054','#betaAnnouncementToggle','#betaAnnouncementDialog','.beta-donate','.beta-close']]){
  await click(trigger);const d=p.locator(dialog);
  await d.locator(cta).scrollIntoViewIfNeeded();
  const rect=await d.locator(cta).boundingBox();assert(rect.x>=0&&rect.x+rect.width<=391,'CTA outside viewport '+id);
  assert(await d.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'horizontal overflow '+id);
  await p.screenshot({path:path.join(out,'mobile-'+id+'.png')});await d.locator(exit).click();
 }
 assert.deepEqual(errors,[]);assert.deepEqual(fail,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
