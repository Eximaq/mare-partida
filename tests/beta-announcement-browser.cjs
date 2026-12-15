'use strict';
// Exercise the online HUD with the existing session client and a local BFF fixture.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto'),{chromium}=require('playwright');
const out=process.env.MARE_QA_DIR||'tmp/beta-announcement';
const character={id:'11111111-1111-4111-8111-111111111111',name:'Navegante BETA',classId:'sword',factionId:'pirate'};
const state={characterId:character.id,version:1,level:46,experience:'80',gold:'4673'};
const allocated={strength:0,dexterity:0,vitality:0,intelligence:0,spirit:0};
const original={catalogId:'original-game-v1',inventory:[],equipment:{},potions:4,materials:0,forgeVersion:4,forgeSeq:0,forgeHistory:[]};
const maps=require('../world-catalog.cjs').load(),engine=require('../world-battle.cjs');
const gameCatalog=require('../item-catalog.js').create({forge:require('../forge-system.js'),prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')});
const characters=require('../character-system.js');
const catalog=require('../character-catalog.js').create({characters});
const stat=characters.derive({classId:character.classId,level:state.level,attributes:allocated},catalog.classes.sword,catalog.factions.pirate,{attack:0,defense:0,hp:0});
const world={rulesetId:'original-world-v1',rulesHash:maps.rulesHash,mapId:'lobby',area:null,position:{...maps.maps.lobby.spawn},path:[],speed:162,direction:'front',serverNow:new Date().toISOString(),motionUntil:new Date().toISOString()};
const serverNow=new Date().toISOString();
const weeklyBoss={serverNow,events:[],daily:{boss:'daily-zoro',status:'waiting',minLevel:100,members:0,maxPlayers:16,serverNow}};
const wire={state,originalInventory:original,world,weeklyBoss,battle:engine.create(null,stat,Date.now(),()=>.5),inventory:{items:[],equipped:{weapon:null,armor:null}},attributes:{allocated,available:0},progression:{xpIntoLevel:'0',xpForNextLevel:'80'},journey:{started:false},hunt:{status:'locked'},combat:{status:'locked',playerHp:300,playerMaxHp:300},combatPreview:{rulesetId:'original-character-v1',stats:stat,maxHp:stat.maxHP}};
wire.kairoseki='25';
wire.kairosekiShop={serverNow:Date.now(),vipUntil:0,dropBoostUntil:0,crewCreationCost:10,
  prices:{'xp-1h':5,'drop-1h':5,'change-class':8,'change-faction':5,'reset-attributes':7,'reset-talents':7,'change-name':5,'vip-7d':10,'vip-30d':20}};
const pixCode='PIX-SIMULADO-SEM-VALOR';
const amountCents=9990;
const root=new URL(process.env.MARE_TEST_URL);
const assets={'beta-button.png':'153e55362b6a208bd12f105c9de1c2ea8791855cd202c6f75177c8cc217c7cd6','beta-rewards.png':'508c7dd9fe2754ab061ea947c875696f619bd41c8eed64d3fc1035938a77cce2'};
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 const page=await browser.newPage({viewport:{width:1366,height:768},reducedMotion:'reduce',hasTouch:true}),commands=[],errors=[];
 let order=null,missingResponse=false,creates=0,fixtureQr;
 try{
  fixtureQr=await page.evaluate(()=>{
   const canvas=document.createElement('canvas');canvas.width=canvas.height=13;
   const ctx=canvas.getContext('2d');
   ctx.fillStyle='white';ctx.fillRect(0,0,13,13);
   ctx.fillStyle='black';for(const [x,y] of [[1,1],[8,1],[1,8],[8,8]])ctx.fillRect(x,y,4,4);
   return canvas.toDataURL('image/png');
  });
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/v1/**',async route=>{
   const pathname=new URL(route.request().url()).pathname;
   let data;
   if(pathname==='/v1/me')data={character};
   else if(pathname==='/v1/auth/csrf')data={csrfToken:'fixture'};
   else if(pathname.endsWith('/game-catalog'))data=gameCatalog;
   else if(pathname.endsWith('/online-state'))data=wire;
   else if(pathname.endsWith('/control')||pathname.endsWith('/renew'))data={epoch:1,token:'x'.repeat(43)};
   else if(pathname==='/v1/beta-supporter')data={enabled:true,amountCents,order};
   else if(pathname==='/v1/beta-supporter/order'){
    assert.equal(route.request().method(),'POST');
    assert.deepEqual(route.request().postDataJSON(),{characterId:character.id});
    assert.equal(order,null,'one order per fixture');
    creates++;
    order={status:'pending',characterId:character.id,amountCents,qrCode:pixCode,qrCodeBase64:fixtureQr,expiresAt:new Date(Date.now()+3600000).toISOString()};
    await new Promise(resolve=>setTimeout(resolve,350));
    if(missingResponse){await route.abort('failed');return;}
    data={order};
   }
   else if(pathname.endsWith('/commands')){commands.push(route.request().postDataJSON());data={};}
   else {await route.fulfill({status:404,body:'{}'});return;}
   await route.fulfill({json:data});
  });
  await page.route(new URL('/online/**',root).href,async route=>{
   const url=new URL(route.request().url());
   const response=await route.fetch({url:new URL(url.pathname.replace('/online/','/apps/account-client/'),root).href});
   await route.fulfill({response});
  });
  await page.route(new URL('/game',root).href,async route=>{
   const response=await route.fetch({url:root.href}),html=await response.text();
   const boot='<script defer src="/online/game-session.js"></script><script defer src="/online/game-ui.js"></script><link rel="stylesheet" href="/online/game.css">';
   await route.fulfill({response,body:html.replace('<script defer src="game.js',boot+'<script defer src="game.js')});
  });
  for(const [filename,digest] of Object.entries(assets)){
   const res=await page.request.get(new URL('/apps/account-client/art/'+filename,root).href);
   assert(res.ok());
   assert.equal(createHash('sha256').update(await res.body()).digest('hex'),digest);
  }
  // Returning player. The first visit presents the tutorial before the journal.
  await page.addInitScript(()=>localStorage.setItem('mare-partida-player-ui-v1',JSON.stringify({tutorialStatus:'complete'})));
  await page.goto(new URL('/game',root).href);
  await page.waitForFunction(()=>window.MareGameSession?.controlled&&document.querySelector('#betaAnnouncementToggle img')?.naturalWidth===2172);
  await page.locator('#gameLoading').waitFor({state:'hidden'});
  await page.waitForFunction(()=>window.__mareDiagnostics?.().lobby96.worldVisual?.state==='ready',null,{timeout:90000});
  const journal=page.locator('.journal-window');
  const activeSection=()=>journal.locator('[data-journal-page][aria-pressed="true"]').getAttribute('data-journal-page');
  const journalLayout=()=>journal.evaluate(el=>({className:el.className,panel:el.closest('.dialog')?.className,rect:el.getBoundingClientRect().toJSON()}));
  const openJournal=async()=>{
   await page.locator('#captainMenuTrigger').click();
   await page.locator('[data-captain-section="journal"]').click();
   await journal.waitFor({state:'visible'});
  };
  await journal.waitFor({state:'visible'});
  assert.equal(await activeSection(),'welcome');
  async function verifyWelcome(width,height){
   await page.setViewportSize({width,height});
   await page.evaluate(()=>document.fonts.ready);
   const welcome=journal.locator('.journal-welcome');
   const fit=el=>el.scrollHeight<=el.clientHeight+1&&el.scrollWidth<=el.clientWidth+1;
   assert(await welcome.evaluate(fit),'Welcome, offers and votes fit without scrolling at '+width);
   assert(await journal.evaluate(fit),'Journal header and opt-out fit at '+width);
   assert(await welcome.locator('.journal-votes a').evaluateAll(links=>links.length===2&&links.every(a=>a.offsetHeight>=40&&a.scrollWidth<=a.clientWidth+1)),'Both votes are usable at '+width);
   for(const summary of await welcome.locator('summary').all()){
    await summary.click();
    assert(await welcome.evaluate(fit),'Details remain in view at '+width);
    await summary.click();
   }
   await page.screenshot({path:path.join(out,'jornal-boas-vindas-'+width+'.png')});
  }
  for(const size of [[320,740],[390,844],[1920,1080],[1280,720],[1366,768]])await verifyWelcome(...size);
  const startupLayout=await journalLayout();
  await page.screenshot({path:path.join(out,'jornal-entrada-1366.png')});
  await page.locator('#closePanel').click();
  await openJournal();
  assert.equal(await activeSection(),'welcome');
  assert.deepEqual(await journalLayout(),startupLayout,'same journal layout on entry and through the menu');
  await page.screenshot({path:path.join(out,'jornal-menu-1366.png')});
  await page.locator('#closePanel').click();
  await page.locator('.location-heading[data-panel=map]').click();
  for(const [width,height] of [[320,740],[390,844],[768,1024],[1366,768]]){
   await page.setViewportSize({width,height});
   await page.locator('#voyageRegionTabs').waitFor();
   await require('./helpers/voyage-header.cjs').checkVoyageHeader(page);
   const help=await page.locator('#panelOverlay .kaizoku-context-help').boundingBox();
   const close=await page.locator('#closePanel').boundingBox(),tabs=await page.locator('#voyageRegionTabs').boundingBox();
   assert(help.y+help.height<=tabs.y+1&&help.x+help.width<=close.x+1,'Map help stays above regions, beside close at '+width);
   const hint=await page.locator('.voyage-map-legend').boundingBox();
   assert(await page.locator('.archipelago-island').evaluateAll((tiles,y)=>tiles.every(t=>t.getBoundingClientRect().bottom<=y+1),hint.y),'Map hint clear of destinations at '+width);
   await page.screenshot({path:path.join(out,'ajuda-mapa-'+width+'.png')});
  }
  await page.locator('#closePanel').click();
  await page.locator('#hudKairoseki').click();
  for(const [width,height] of [[390,844],[1366,768]]){
   await page.setViewportSize({width,height});
   const store=page.locator('.kairoseki-store');
   await store.waitFor();
   assert.equal(await store.locator('[data-kairoseki-buy]').count(),9);
   assert(await store.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Kairoseki offers fit at '+width);
   assert(await store.locator('[data-kairoseki-buy]').evaluateAll(buttons=>buttons.every(b=>b.clientHeight>=40&&b.scrollWidth<=b.clientWidth+1)),'Readable purchase buttons at '+width);
   await page.screenshot({path:path.join(out,'loja-kairoseki-'+width+'.png')});
  }
  await page.locator('#closePanel').click();
  const trigger=page.locator('#betaAnnouncementToggle'),dialog=page.locator('#betaAnnouncementDialog');
  const art=dialog.locator('.beta-benefits figure img'),donate=dialog.getByRole('button',{name:'Doar agora'}),close=dialog.getByRole('button',{name:'Fechar divulgação do BETA'});
  await page.evaluate(()=>document.getElementById('worldCanvas').addEventListener('pointerdown',()=>window.__mapClicks=(window.__mapClicks||0)+1));
  for(const [width,height] of [[1366,768],[390,844],[320,740],[844,390]]){
   await page.setViewportSize({width,height});
   order=null;
   missingResponse=width===1366;
   const priorCreates=creates;
   if(width===1366||width===390){
    const menus=[['modes','modos'],['social','social'],['character','personagem'],['captain','navegante']];
    for(const [id,label] of menus){
     await page.locator('#'+id+'MenuTrigger').click();
     const menu=page.locator('#'+id+'QuickMenu');
     await menu.waitFor({state:'visible'});
     const rows=await menu.locator('button').evaluateAll(buttons=>buttons.filter(b=>b.getClientRects().length).map(b=>{
      const title=b.querySelector('span:not([aria-hidden]):not(.party-invite-badge)')??b;
      const walker=document.createTreeWalker(title,NodeFilter.SHOW_TEXT),textRects=[];
      while(walker.nextNode()){
       const range=document.createRange();
       range.selectNodeContents(walker.currentNode);
       textRects.push(...Array.from(range.getClientRects()).filter(r=>r.width&&r.height));
      }
      const rect=b.getBoundingClientRect();
      return {label:title.textContent,lines:new Set(textRects.map(r=>Math.round(r.bottom))).size,subtitles:b.querySelectorAll('small').length,fits:textRects.every(r=>r.right<=Math.min(rect.right,innerWidth)+1)};
     }));
     assert(rows.length>=3,id+' visible entries');
     if(id==='modes')assert(rows.some(row=>row.label==='Desafio das Sete Lâminas'));
     for(const row of rows)assert(row.lines===1&&row.subtitles===0&&row.fits,JSON.stringify(row));
     await page.screenshot({path:path.join(out,'atalhos-'+label+'-'+width+'.png')});
     await page.keyboard.press('Escape');
    }
   }
   if(width===390){
    await openJournal();
    await page.screenshot({path:path.join(out,'jornal-menu-390.png')});
    await journal.locator('[data-journal-page="news"]').click();
    await page.locator('#closePanel').click();
    await openJournal();
    assert.equal(await activeSection(),'news');
    await journal.locator('[data-journal-optout]').check();
    await page.locator('#closePanel').click();
   }
   try{await trigger.waitFor({state:'visible',timeout:2500});}catch(error){
    console.error(await page.evaluate(()=>Object.fromEntries(['.nautical-profile','#betaAnnouncementToggle','#mainMenu','#onlinePerformance','#targetHud','#huntXpTracker','#floatingChat','#hudUtilities','#chatCornerToggle','#floatingExpedition','.action-panel','.map-label','#journeyToggle'].map(key=>{const el=document.querySelector(key);return[key,el&&{rect:el.getBoundingClientRect().toJSON(),visible:getComputedStyle(el).visibility}]}))));
    await page.screenshot({path:path.join(out,'beta-falha-'+width+'.png')});
    throw error;
   }
   await page.waitForFunction(()=>{
    const t=document.getElementById('betaAnnouncementToggle').getBoundingClientRect();
    const p=document.querySelector('.nautical-profile').getBoundingClientRect();
    return (t.left>=p.right||t.top>=p.bottom) && t.right<=innerWidth && t.bottom<=innerHeight;
   });
   const hud=()=>page.evaluate(()=>['.topbar.nautical-profile','#hudPlayerName','#miniHPText','#miniXPText','#mainMenu'].map(selector=>document.querySelector(selector).getBoundingClientRect().toJSON()));
   await page.evaluate(async()=>{await document.fonts.ready;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));});
   const before=await hud(),[profile,,,,menu]=before,button=await trigger.boundingBox();
   assert(button.x>=0&&button.y>=0&&button.x+button.width<=width&&button.y+button.height<=height,'button fits '+width);
   assert(button.x>=profile.right||button.y>=profile.bottom,'outside profile '+width);
   assert(button.x+button.width<=menu.left||button.x>=menu.right||button.y+button.height<=menu.top||button.y>=menu.bottom,'outside main menu '+width);
   if(width===1366)assert(button.x>=profile.right);
   if(width===390)assert(button.y>=profile.bottom);
   await page.evaluate(()=>document.activeElement.blur());
   await page.screenshot({path:path.join(out,'beta-hud-'+width+'.png')});
   await trigger.click();
   await art.evaluate(img=>img.decode());
   assert.equal(await art.evaluate(el=>el.naturalWidth),402);
   assert.equal(await dialog.locator('.beta-benefits li').count(),4);
   assert(await close.isVisible());
   await page.waitForFunction(()=>!document.querySelector('.beta-donate').disabled);
   const imgSize=await art.boundingBox();assert(imgSize.width>0&&imgSize.height>0);
   await donate.scrollIntoViewIfNeeded();
   const hit=await donate.boundingBox();assert(hit.x>=0&&hit.x+hit.width<=width+1&&hit.y>=0&&hit.y+hit.height<=height+1,'accessible donation button '+width);
   if(width===1366||width===390)await page.screenshot({path:path.join(out,'beta-divulgacao-'+width+'.png')});
   if(width===1366){
    await donate.evaluate(button=>{button.click();button.click();});
    await dialog.getByText('Preparando seu Pix…',{exact:true}).waitFor();
    await dialog.getByText('A resposta do Pix não chegou.',{exact:false}).waitFor();
    await dialog.getByRole('button',{name:'Atualizar situação'}).click();
   }else await donate.tap();
   await dialog.getByRole('heading',{name:'Pague com Pix'}).waitFor();
   assert.equal(await dialog.getByLabel('Pix Copia e Cola').inputValue(),pixCode);
   assert.match(await dialog.locator('.beta-character').textContent(),/R\$\s*99,90/);
   await dialog.getByAltText('QR Code Pix').evaluate(img=>img.decode());
   assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Pix code does not widen the checkout at '+width);
   assert(await dialog.locator('[data-beta-action]').evaluateAll(buttons=>buttons.every(b=>b.clientHeight>=40)),'Tap targets for Pix actions at '+width);
   const checkoutRect=await dialog.boundingBox();
   assert(checkoutRect.x>=0&&checkoutRect.y>=0&&checkoutRect.x+checkoutRect.width<=width+1&&checkoutRect.y+checkoutRect.height<=height+1,'checkout fits '+width);
   assert.equal(creates,priorCreates+1,'repeated click and recovery create one order');
   await page.mouse.click(1,1);
   assert(await dialog.isVisible(),'backdrop click remains isolated');
   assert.equal(await page.evaluate(()=>window.__mapClicks||0),0);
   if(width===1366||width===390)await page.screenshot({path:path.join(out,'beta-pix-simulado-'+width+'.png')});
   await page.keyboard.press('m');
   assert(await page.locator('#modesQuickMenu').evaluate(el=>el.classList.contains('hidden')));
   if(width===1366)await page.keyboard.press('Escape');else await close.click();
   await dialog.waitFor({state:'hidden'});
   await page.waitForFunction(()=>document.activeElement===document.getElementById('betaAnnouncementToggle'));
   assert.deepEqual(await hud(),before,'HUD geometry remains identical after the dialog');
   await trigger.click();
   await dialog.getByRole('heading',{name:'Pague com Pix'}).waitFor();
   assert.equal(creates,priorCreates+1,'reopening recovers the same order');
   await close.click();
   await dialog.waitFor({state:'hidden'});
  }
  await page.reload();
  await page.locator('#gameLoading').waitFor({state:'hidden'});
  assert.equal(await journal.count(),0,'login respects the saved opt-out');
  await openJournal();
  assert.equal(await activeSection(),'news');
  assert(await journal.locator('[data-journal-optout]').isChecked());
  await page.locator('#closePanel').click();
  assert.deepEqual(commands,[]);
  assert.deepEqual(errors,[]);
  const demo=await browser.newPage();
  await demo.goto(root.href);
  await demo.locator('#characterName').waitFor({state:'attached'});
  assert.equal(await demo.locator('#betaAnnouncementToggle').count(),0);
  await demo.close();
  console.log('PASS atalhos, Jornal e BETA com serviço de teste: desktop, celular, entrada, menu, preferência, Pix, perda de resposta, recuperação, cobrança única e isolamento do mapa.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
