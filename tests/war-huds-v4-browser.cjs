'use strict';
// UI contract test only. Transactions/authorization are exercised by
// server-fruits.test.mts. This fixture never contacts Supabase.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const forge=require('../forge-system.js'),catalog=require('../item-catalog.js').create({forge,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')});
const chars=require('../character-system.js'),birth=require('../character-catalog.js').create({characters:chars});
const make=(def,id)=>forge.normalizeItem({def,id,level:1,plus:0,rarity:'common',locked:false,obtainedAt:1},catalog.items,()=>0);
const character={id:'11111111-1111-4111-8111-111111111111',name:'Navegante',classId:'sword',factionId:'pirate'};
const allocated={strength:0,dexterity:0,vitality:0,intelligence:0,spirit:0};
const original={catalogId:'original-game-v1',inventory:[make(8,'server-boots')],equipment:Object.fromEntries([...catalog.inventorySlotsLeft,...catalog.inventorySlotsRight].map(k=>[k,null])),potions:4,materials:3,forgeVersion:4,forgeSeq:0,forgeHistory:[]};
original.equipment.weapon=make(0,'server-weapon');original.equipment.coat=make(6,'server-coat');
const wire={state:{characterId:character.id,version:1,level:50,experience:'80',gold:'120'},originalInventory:original,inventory:{items:[],equipped:{weapon:null,armor:null}},itemCatalog:[],attributes:{allocated,available:5},progression:{xpIntoLevel:'0',xpForNextLevel:'80'},journey:{started:false},hunt:{status:'locked'},combat:{status:'locked',playerHp:65,playerMaxHp:65},combatPreview:{maxHp:65,attackMin:19,armor:4,cooldownMs:1860,total:{strength:15,dexterity:14,vitality:9,intelligence:6,spirit:6}}};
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

(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 const page=await browser.newPage({viewport:{width:1536,height:1024}}), errors=[];
 try{
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  await page.route('https://**/*',r=>r.abort());
  wire.godValley={available:true,serverNow:'2026-12-03T20:40:00Z',coins:45,registered:false,registration:null,canRegister:true,dailyParticipationLocked:false,
 policy:{maxPerFaction:5,maxParticipants:20,maxCoins:10,fragmentCost:30},
 event:{status:'registration',roomIndex:2,roomCount:3,editionId:'god-valley:2026-12-03',counts:{pirate:4,marine:5,revolutionary:2,government:5},averages:{},bonus:{},scores:{},globalAverage:null,...{id:'god-valley:2026-12-03:2',registrationOpensAt:'2026-12-03T20:30:00Z',startsAt:'2026-12-03T21:00:00Z',endsAt:'2026-12-03T21:20:00Z'}},
 shop:[{branch:'observation',price:30,name:'Fragmento de Haki da Observação'},{branch:'armament',price:30,name:'Fragmento de Haki do Armamento'}],arena:null,reward:null};
  const war=require('../kingdom-war.js');
  const testFlag=(color,glyph)=>Array.from({length:256},(_,i)=>{
    const x=i%16,y=i>>4;
    if(x===1&&y>=1)return 'ba7f';
    if(y<2||y>12||x<2||x>14)return '0000';
    return glyph[y-2]?.[x-3]==='#'?'ffdf':color;
  }).join('');
  const tick=Date.parse('2026-12-05T17:10:00Z');
  const warState=war.project(war.create(war.calendar(tick)),tick,character,{},null);
  Object.assign(warState,{phase:'open',crews:[
    {id:'blue',name:'Frota Azul',tag:'FA',faction:'marine',valid:true,flag:testFlag('39af',["","","    ##","   #  #","    ##","    ##"," #  ##  #"," ## ## ##","   ####","    ##"])},
    {id:'green',name:'Aurora Livre',tag:'AL',faction:'revolutionary',valid:true,flag:testFlag('593f',["","","     #","    ##","   ####","  ## ##","  ######","  ######","   ####"])},
    {id:'red',name:'Piratas do Horizonte',tag:'PDH',faction:'pirate',valid:true,flag:testFlag('a52f',["","","   ####","  ######","  # ## #","  ######","   #  #","   ####","  #    #"])}
  ]});
  for(const t of warState.islands)t.confirmed=t.owner=({dawn:'red',shells:'blue',loguetown:'blue',sixis:'green'})[t.id]||null;
  warState.roster=['Capitão Teste','Atiradora Teste','Curandeiro Teste','Lutador Teste'].map((name,i)=>({id:'m'+i,name,level:[80,75,78,76][i],classId:['sword','gunner','healer','brawler'][i],state:i===3?'disconnected':'available',online:i<3}));
  Object.assign(warState.me,{registered:true,leader:true,crew:'red',roster:warState.roster.map(p=>p.id)});
  warState.islands.find(i=>i.id==='loguetown').queue=[{crew:'green',count:3}];
  await page.route('**/v1/**',async route=>{
   const pathname=new URL(route.request().url()).pathname;
   let body={};
   if(pathname==='/v1/me')body={character};
   else if(pathname==='/v1/auth/csrf')body={csrfToken:'local-fixture'};
   else if(pathname.endsWith('/game-catalog'))body=catalog;
   else if(pathname.endsWith('/online-state'))body=wire;
   else if(pathname.endsWith('/control')||pathname.endsWith('/renew'))body={epoch:1,token:'x'.repeat(43)};
   else if(pathname.endsWith('/kingdom-war'))body=warState;
   else if(pathname.endsWith('/god-valley'))return route.fulfill({status:404,json:{error:'not_found'}});
   else if(pathname.endsWith('/commands')){
    const command=route.request().postDataJSON();
    assert.equal(command.action,'godValley.execute');assert.deepEqual(command.payload,{op:'buy',branch:'observation'});wire.godValley.coins-=30;wire.state.version++;
   }
   await route.fulfill({status:200,json:body});
  });
  await page.route(process.env.MARE_TEST_URL,async route=>{
   const r=await route.fetch(),html=await r.text();
   const boot='<script defer src="/apps/account-client/game-session.js"></script><script defer src="/apps/account-client/game-ui.js"></script>';
   await route.fulfill({response:r,body:html.replace('<script defer src="game.js',boot+'<script defer src="game.js')});
  });
  const journal=require('./journal-ui-v4.cjs');
  wire.profile={rulesetId:'original-profile-v1',appearance:require('../character-appearance.js').defaults,preferences:{},identity:{name:character.name,classId:character.classId,factionId:character.factionId},createdAt:new Date().toISOString()};
  await journal.install(page);
  await page.goto(process.env.MARE_TEST_URL);
  await page.waitForFunction(()=>window.MareGameSession?.controlled,{}, {timeout:45000});
  await page.locator('#gameLoading').waitFor({state:'hidden'});
  await page.locator('#modesMenuTrigger').click();
  await page.getByRole('menuitem',{name:/Guerra dos Reinos/}).click();
  const snap=async name=>{
   await page.evaluate(()=>document.fonts.ready);
   await page.screenshot({path:path.join(process.env.MARE_QA_DIR,name+'.png'),animations:'disabled'});
  };
  const eastBlue=page.getByRole('dialog',{name:'East Blue'});
  await eastBlue.locator('[data-war-island="loguetown"]').waitFor();
  assert.equal(await eastBlue.locator('[data-war-island]').count(),9);
  await snap('war-map');
  await eastBlue.locator('[data-war-island=dawn]').click();
  assert.equal(await eastBlue.locator('.war-territory-title h3').textContent(),'Ilha Dawn');
  await eastBlue.locator('[data-war-view=ranking]').click();
  assert.equal(await eastBlue.locator('.war-rank-table li').count(),3);
  assert.equal(await eastBlue.locator('.war-benefits li').count(),9);
  await snap('war-ranking');
  await eastBlue.getByRole('button',{name:'Fechar Guerra dos Reinos'}).click();
  await page.evaluate(()=>MareGodValleyWarUI.open());
  await page.getByRole('tab',{name:'Guerra de facções'}).waitFor();
  assert.equal(await page.locator('.gv-room-heading progress').getAttribute('value'),'16');
  assert(await page.locator('[data-god-valley-op=register]').isEnabled());
  await snap('gv-war');
  assert(await page.locator('.gv-hero').evaluate(hero=>{
   const img=hero.querySelector('img');
   return img.naturalWidth===1536 && getComputedStyle(img).objectFit==='fill'
    && getComputedStyle(hero.querySelector('h3')).fontFamily.startsWith('"Source Serif 4"')
    && [...document.fonts].some(face=>face.family.includes('Source Serif 4')&&face.status==='loaded')
    && [...document.fonts].some(face=>face.family.includes('Source Sans 3')&&face.status==='loaded');
  }),'God Valley uses the original panorama and both local fonts');
  await page.locator('.gv-rewards summary').click();
  assert(await page.locator('.gv-rewards dl').isVisible());
  await page.getByRole('tab',{name:'Loja da facção'}).click();
  await page.locator('#godValleyShopPanel').waitFor();
  await snap('gv-shop');
  await page.locator('[data-god-valley-buy=observation]').click();
  await page.waitForFunction(()=>document.querySelector('.gv-wallet strong')?.textContent==='15');
  assert(await page.locator('[data-god-valley-buy=observation]').isDisabled());
  await page.setViewportSize({width:390,height:844});
  for(const tab of ['shop','war']){
   await page.locator('[data-god-valley-tab="'+tab+'"]').click();
   assert(await page.locator('#godValleyDialog').evaluate(e=>e.scrollWidth<=e.clientWidth+1));await snap('gv-'+tab+'-mobile');
  }
  await page.getByRole('button',{name:'Fechar God Valley'}).click();
  await page.locator('#modesMenuTrigger').click();await page.getByRole('menuitem',{name:/Guerra dos Reinos/}).click();
  for(const tab of ['map','ranking']){
   await page.locator('[data-war-view="'+tab+'"]').click();
   assert(await eastBlue.evaluate(e=>e.scrollWidth<=e.clientWidth+1));await snap('war-'+tab+'-mobile');
  }
  await eastBlue.getByRole('button',{name:'Fechar Guerra dos Reinos'}).click();
  await page.setViewportSize({width:1536,height:1024});
  await journal.verify(page,character);
  assert.deepEqual(errors,[]);
  console.log('Quatro telas conferidas no jogo local em 1536×1024 e 390×844 com sessão online simulada.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
