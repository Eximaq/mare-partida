'use strict';
// UI contract test only. Transactions/authorization are exercised by
// server-hierarchy.test.mts. This fixture never contacts Supabase.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const forge=require('../forge-system.js'),catalog=require('../item-catalog.js').create({forge,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')});
const chars=require('../character-system.js'),birth=require('../character-catalog.js').create({characters:chars});
const make=(def,id)=>forge.normalizeItem({def,id,level:1,plus:0,rarity:'common',locked:false,obtainedAt:1},catalog.items,()=>0);
const character={id:'11111111-1111-4111-8111-111111111111',name:'Navegante',classId:'sword',factionId:'pirate'};
const allocated={strength:0,dexterity:0,vitality:0,intelligence:0,spirit:0};
const original={catalogId:'original-game-v1',inventory:[make(8,'server-boots')],equipment:Object.fromEntries([...catalog.inventorySlotsLeft,...catalog.inventorySlotsRight].map(k=>[k,null])),potions:4,materials:3,forgeVersion:4,forgeSeq:0,forgeHistory:[]};
original.equipment.weapon=make(0,'server-weapon');original.equipment.coat=make(6,'server-coat');
const wire={state:{characterId:character.id,version:1,level:170,experience:'80',gold:'120'},originalInventory:original,inventory:{items:[],equipped:{weapon:null,armor:null}},itemCatalog:[],attributes:{allocated,available:5},progression:{xpIntoLevel:'0',xpForNextLevel:'80'},journey:{started:false},hunt:{status:'locked'},combat:{status:'locked',playerHp:65,playerMaxHp:65},combatPreview:{maxHp:65,attackMin:19,armor:4,cooldownMs:1860,total:{strength:15,dexterity:14,vitality:9,intelligence:6,spirit:6}}};
function refreshFighter(){
 const stats=chars.derive({classId:'sword',level:wire.state.level,attributes:wire.attributes.allocated},birth.classes.sword,birth.factions.pirate,forge.aggregate(wire.originalInventory.equipment,catalog.items));
 wire.combatPreview={rulesetId:'original-character-v1',stats,maxHp:stats.maxHP};
}
refreshFighter();
const maps=require('../world-catalog.cjs').load();
function arrive(mapId,area){wire.world={rulesetId:'original-world-v1',rulesHash:maps.rulesHash,mapId,area,position:{...maps.maps[mapId].spawn},path:[],speed:162.2,direction:'front',serverNow:new Date().toISOString(),motionUntil:new Date().toISOString()};}
arrive('lobby',null);
const engine=require('../world-battle.cjs');wire.battle=engine.create(null,wire.combatPreview.stats,Date.now(),()=>.5);arrive('lobby',null);
const T=require('../talent-system.js');wire.talents={rulesetId:'original-talents-v1',revision:0,earned:2,spent:0,available:2,build:T.empty()};
const H=require('../hierarchy-system.js');
const coinDef=catalog.items.findIndex(v=>v.id===H.coin.id);
assert(coinDef>=0,'the tested coin exists in the real catalog');
let available=4,rank=5;
const unavailable=11;
wire.crewAvailable=true;
wire.profile={identity:character,appearance:require('../character-appearance.js').defaults,preferences:{},createdAt:'2026-12-04T12:00:00Z'};
function projectRank(){
 const next=H.next(rank,wire.state.level,available);
 wire.hierarchy={rulesetId:'original-hierarchy-v1',tier:rank,title:H.title('pirate',rank),power:wire.combatPreview.stats.power,bonusPercent:H.bonus(rank),next:{...next,total:available+unavailable}};
 wire.originalInventory.inventory=[make(8,'server-boots'),
  ...(available?[{...make(coinDef,'eligible-coin'),qty:available}]:[]),
  {...make(coinDef,'locked-coin'),qty:unavailable,locked:true}
 ];
 wire.profile.titles={selected:'hierarchy-2',options:H.titles.pirate.slice(0,rank).map((label,i)=>({id:'hierarchy-'+(i+1),label}))};
}
projectRank();

(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH}),out=process.env.MARE_QA_DIR||'tmp/hierarchy-online';fs.mkdirSync(out,{recursive:true});
 const context=await browser.newContext({serviceWorkers:'block',viewport:{width:1366,height:900}}),p=await context.newPage(),errors=[],sent=[],legacy=[];
 try{
 p.on('pageerror',e=>errors.push(e.message));await context.addInitScript(()=>localStorage.setItem('mare-partida-save-v1','preserve-demo-hierarchy'));
 await p.route('https://**/*',r=>r.abort());await p.route('**/api/hierarchy/**',r=>{legacy.push(r.request().url());return r.abort();});
 await p.route('**/v1/**',async route=>{
  const url=new URL(route.request().url());let body={};
  if(url.pathname==='/v1/me')body={character};else if(url.pathname==='/v1/auth/csrf')body={csrfToken:'local-fixture'};
  else if(url.pathname==='/v1/referrals')return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'fixture_unavailable'})});
  else if(url.pathname.endsWith('/game-catalog'))body=catalog;
  else if(url.pathname.endsWith('/online-state'))body=wire;
  else if(url.pathname.endsWith('/kingdom-war')&&route.request().method()==='GET')return route.fulfill({status:404,contentType:'application/json',body:'{}'});
  else if(url.pathname.endsWith('/control')||url.pathname.endsWith('/renew'))body={epoch:1,token:'x'.repeat(43)};
  else if(url.pathname==='/v1/hierarchy/ranking'){
   if(url.searchParams.get('view')==='self'){
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({position:1})});return;
   }
   const faction=url.searchParams.get('faction');
   const sailors=[
    {player_id:character.id,name:character.name,faction:'pirate',class_id:'sword',tier:rank,level:wire.state.level,power:25400,portrait:''},
    {player_id:'fixture-rival',name:'Corsário de East Blue',faction:'pirate',class_id:'rogue',tier:4,level:125,power:18490,portrait:''},
    {player_id:'fixture-marine',name:'Navegante da Marinha',faction:'marine',class_id:'gunner',tier:5,level:158,power:21680,portrait:''}
   ];
   body={faction,leaderboard:H.ranking(sailors.filter(v=>!faction||v.faction===faction))};
  }else if(url.pathname.endsWith('/crew')&&route.request().method()==='GET'){
   body={crew:null,identity:null};
  }else if(url.pathname==='/v1/crews/ranking'){
   body={leaderboard:[{rank:1,tag:'NVT',name:'Navegantes',captain:'Navegante',level:170,shipStage:2,memberCount:5,capacity:6,power:25400}]};
  }else if(url.pathname.endsWith('/commands')){
   const v=route.request().postDataJSON();sent.push(v);assert.equal(v.action,'hierarchy.promote');assert.deepEqual(v.payload,{expectedTier:wire.hierarchy.tier});assert.equal(v.expectedVersion,wire.state.version);
   assert.equal(wire.hierarchy.next.state,'ready');
   available-=wire.hierarchy.next.cost;
   rank++;wire.state.version++;
   projectRank();
  }else throw Error('Unexpected route '+url.pathname);
  await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
 });
 await p.route(process.env.MARE_TEST_URL,async route=>{const r=await route.fetch(),html=await r.text(),boot='<link rel="stylesheet" href="/apps/account-client/game.css"><script defer src="/apps/account-client/game-session.js"></script><script defer src="/apps/account-client/game-ui.js"></script>';await route.fulfill({response:r,body:html.replace(/<script defer src="game\.js/,boot+'<script defer src="game.js')});});
 await p.goto(process.env.MARE_TEST_URL);await p.waitForFunction(()=>window.MareGameSession?.controlled&&window.__mareDiagnostics?.().map.navigation.ready);
 async function skipGuide(){if(await p.locator('[data-kaizoku-guide=skip]').isVisible())await p.locator('[data-kaizoku-guide=skip]').click();}
 async function open(){await skipGuide();await p.locator('#characterMenuTrigger').click();await p.locator('[data-character-section="hierarchy"]').click();await p.waitForSelector('[data-hierarchy-promote]');}
 await skipGuide();
 await p.locator('#captainMenuTrigger').click();
 await p.locator('[data-captain-section=myprofile]').click();
 await p.waitForFunction(()=>document.querySelector('[data-profile-ranking-value]')?.textContent==='#1 geral');
 const facts=p.locator('.captain-overview .captain-fact');
 assert.equal(await facts.count(),8);
 assert.deepEqual(await facts.locator('small').allTextContents(),
  ['Nível','Classe','Poder','Tempo de jogo','Aventureiro desde','Título','Bounty','Ranking na Hierarquia']);
 await p.locator('.captain-ranking-link').click();
 await p.waitForSelector('[data-hierarchy-promote]');
 const promotion=p.locator('[data-hierarchy-promote]'),progress=p.locator('.hierarchy-wallet-progress');
 await p.waitForFunction(()=>document.querySelectorAll('.hierarchy-rank-row').length===2);
 assert.equal(await progress.innerText(),'4 / 15');
 assert(await promotion.isDisabled(),'a total of 15 coins cannot authorize promotion with only 4 available');
 assert.match(await p.locator('.hierarchy-coin-status').innerText(),/11 indisponíveis/);
 assert.equal(await p.locator('.hierarchy-summary-main h2').innerText(),'Shichibukai');
 assert.match(await p.locator('.hierarchy-displayed-title').innerText(),/Pirata Promissor/);
 assert.equal(await p.locator('.hierarchy-track [data-rank-state=unlocked]').count(),4);
 assert.equal(await p.locator('.hierarchy-track [aria-current=step]').getAttribute('data-hierarchy-tier'),'5');
 assert.equal(await p.locator('.hierarchy-track [data-rank-state=next]').getAttribute('data-hierarchy-tier'),'6');
 assert.equal(await p.locator('.hierarchy-track [data-rank-state=locked]').count(),2);
 await p.evaluate(()=>document.fonts.ready);
 const ownRow=p.locator('.hierarchy-rank-row.is-self');
 assert.equal(await ownRow.locator('.hierarchy-row-name').innerText(),character.name);
 assert.equal(await ownRow.locator('.hierarchy-row-title').innerText(),H.title('pirate',rank));
 assert.equal(await ownRow.locator('.hierarchy-row-details').innerText().then(text=>text.replace(/\s+/g,' ')),'Pirata Espadachim Nv. 170');
 assert(await ownRow.locator('.hierarchy-row-heading').evaluate(e=>{
  const [name,title]=[...e.children].map(child=>child.getBoundingClientRect());
  return title.left>=name.right&&Math.abs(title.top-name.top)<4;
 }));
 assert.equal(await ownRow.locator('.hierarchy-row-title').evaluate(e=>getComputedStyle(e).color),'rgb(244, 209, 133)');
 await p.screenshot({path:path.join(out,'hierarquia-desktop.png')});
 await p.locator('.hierarchy-board').screenshot({path:path.join(out,'ranking-desktop.png')});
 await p.setViewportSize({width:393,height:852});
 assert(await p.locator('#dialogBody').evaluate(e=>e.scrollWidth<=e.clientWidth+2));
 assert(await p.locator('.hierarchy-requirements').evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight));
 await p.screenshot({path:path.join(out,'hierarquia-celular.png')});
 assert(await p.locator('.hierarchy-board').isHidden());
 await p.locator('[data-hierarchy-page=ranking]').click();
 assert(await p.locator('.hierarchy-board').isVisible());
 assert(await p.locator('.hierarchy-rank-row').evaluateAll(rows=>rows.every(e=>e.scrollWidth<=e.clientWidth+2)));
 await p.locator('.hierarchy-board').screenshot({path:path.join(out,'ranking-celular.png')});
 await p.locator('[data-hierarchy-faction="marine"]').click();
 assert(await p.locator('.hierarchy-board').isVisible());
 await p.locator('[data-hierarchy-page=patente]').click();
 await p.locator('[data-hierarchy-tier="8"]').click();
 assert.match(await p.locator('.hierarchy-promotion').innerText(),/Almirante de Frota/);
 assert.equal(await promotion.count(),0,'Faction consultation replaces the inert promotion control with a return action');
 assert(await p.locator('[data-hierarchy-current]').isEnabled());
 await p.locator('[data-hierarchy-current]').click();
 assert.equal(await p.locator('[data-hierarchy-faction=pirate]').getAttribute('aria-pressed'),'true');
 assert.equal(await progress.innerText(),'4 / 15');
 assert(await p.evaluate(()=>{const e=document.activeElement;return e.getClientRects().length>0&&e.matches('[data-hierarchy-faction][aria-pressed="true"],[data-hierarchy-tier][aria-current="step"]');}),'Returning to the current rank restores visible keyboard focus in rank navigation on mobile');
 await p.locator('[data-hierarchy-page=ranking]').click();
 await p.locator('[data-hierarchy-scope="all"]').click();
 await p.waitForFunction(()=>document.querySelectorAll('.hierarchy-rank-row').length===3);
 await p.locator('[data-hierarchy-crews]').click();
 await p.waitForFunction(()=>document.querySelector('.crew-hierarchy-ranking')?.textContent.includes('Navegantes'));
 await p.locator('[data-hierarchy-crews]').click();
 await p.waitForFunction(()=>document.querySelectorAll('.hierarchy-rank-row').length===2);
 // Updated stock comes from the test response. It does not originate in the client.
 available=45;projectRank();
 await p.reload();await p.waitForFunction(()=>window.MareGameSession?.controlled);
 await open();assert.equal(await progress.innerText(),'45 / 15');
 await promotion.click();await p.locator('[data-confirm-accept]').click();
 await p.waitForFunction(()=>MareGameSession.data.online.hierarchy.tier===6&&!MareGameSession.busy);
 assert.equal(await progress.innerText(),'30 / 30');
 await p.locator('.confirmation-overlay').waitFor({state:'detached'});
 assert(await promotion.isEnabled());
 await promotion.click();await p.locator('[data-confirm-accept]').click();
 await p.waitForFunction(()=>MareGameSession.data.online.hierarchy.tier===7&&!MareGameSession.busy);
 assert(await promotion.isDisabled());assert.match(await p.locator('.hierarchy-locked').innerText(),/item futuro/);
 assert.equal(available,0);
 assert.equal(sent.length,2);assert.deepEqual(legacy,[]);assert.deepEqual(errors,[]);
 assert.equal(await p.evaluate(()=>localStorage.getItem('mare-partida-save-v1')),'preserve-demo-hierarchy');
 console.log('Hierarchy UI: 15/30 coin costs, eligible versus locked stock, title, promotion, faction/global/crew rankings, mobile and unaffected demo save.');
 }catch(e){console.error({errors,diagnostic:await p.evaluate(()=>({online:!!window.MareGameSession,controlled:window.MareGameSession?.controlled,map:window.__mareDiagnostics?.().map,confirmation:document.querySelector('.confirmation-card')?.innerText,body:document.body.innerText.slice(0,1000)}))});throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
