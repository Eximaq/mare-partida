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
const characters=require('../character-system.js');
const catalog=require('../character-catalog.js').create({characters});
const stat=characters.derive({classId:character.classId,level:state.level,attributes:allocated},catalog.classes.sword,catalog.factions.pirate,{attack:0,defense:0,hp:0});
const world={rulesetId:'original-world-v1',rulesHash:maps.rulesHash,mapId:'lobby',area:null,position:{...maps.maps.lobby.spawn},path:[],speed:162,direction:'front',serverNow:new Date().toISOString(),motionUntil:new Date().toISOString()};
const wire={state,originalInventory:original,world,battle:engine.create(null,stat,Date.now(),()=>.5),inventory:{items:[],equipped:{weapon:null,armor:null}},attributes:{allocated,available:0},progression:{xpIntoLevel:'0',xpForNextLevel:'80'},journey:{started:false},hunt:{status:'locked'},combat:{status:'locked',playerHp:300,playerMaxHp:300},combatPreview:{rulesetId:'original-character-v1',stats:stat,maxHp:stat.maxHP}};
const root=new URL(process.env.MARE_TEST_URL);
const assets={'beta-button.png':'153e55362b6a208bd12f105c9de1c2ea8791855cd202c6f75177c8cc217c7cd6','beta-rewards.png':'508c7dd9fe2754ab061ea947c875696f619bd41c8eed64d3fc1035938a77cce2'};
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 const page=await browser.newPage({viewport:{width:1366,height:768},reducedMotion:'reduce',hasTouch:true}),commands=[],errors=[];
 try{
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/v1/**',async route=>{
   const pathname=new URL(route.request().url()).pathname;
   let data;
   if(pathname==='/v1/me')data={character};
   else if(pathname==='/v1/auth/csrf')data={csrfToken:'fixture'};
   else if(pathname.endsWith('/online-state'))data=wire;
   else if(pathname.endsWith('/control')||pathname.endsWith('/renew'))data={epoch:1,token:'x'.repeat(43)};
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
   await route.fulfill({response,body:html.replace('<head>','<head>'+boot)});
  });
  for(const [filename,digest] of Object.entries(assets)){
   const res=await page.request.get(new URL('/apps/account-client/art/'+filename,root).href);
   assert(res.ok());
   assert.equal(createHash('sha256').update(await res.body()).digest('hex'),digest);
  }
  await page.goto(new URL('/game',root).href);
  await page.waitForFunction(()=>window.MareGameSession?.controlled&&document.querySelector('#betaAnnouncementToggle')?.textContent==='BETA');
  await page.locator('#gameLoading').waitFor({state:'hidden'});
  await page.waitForFunction(()=>window.__mareDiagnostics?.().lobby96.worldVisual?.state==='ready',null,{timeout:90000});
  const trigger=page.locator('#betaAnnouncementToggle'),dialog=page.locator('#betaAnnouncementDialog');
  const coby=page.locator('#cobyOfferOpen');
  assert.equal(await trigger.textContent(),'BETA');
  assert.equal(await page.locator('#cobyOfferDock button').count(),2);
  assert.equal(await coby.locator('.hud-companion-avatar img').getAttribute('src'),'assets/ui/coby-offer/button.png');
  const art=dialog.locator('.beta-art img'),donate=dialog.getByRole('button',{name:'Doar agora'}),close=dialog.getByRole('button',{name:'Fechar divulgação do BETA'});
  await page.evaluate(()=>document.getElementById('worldCanvas').addEventListener('pointerdown',()=>window.__mapClicks=(window.__mapClicks||0)+1));
  for(const [width,height] of [[1366,768],[390,844],[320,740],[844,390]]){
   await page.setViewportSize({width,height});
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
   const cobyBounds=await coby.boundingBox();
   assert(cobyBounds&&button.y+button.height<cobyBounds.y,'BETA is above Coby');
   assert.equal(button.x,cobyBounds.x,'both buttons align');
   assert.equal(button.width,cobyBounds.width,'both buttons share a width');
   assert(cobyBounds.width<=104&&cobyBounds.height<=34,'Coby stays compact '+width);
   assert(cobyBounds.x>=0&&cobyBounds.x+cobyBounds.width<=width&&cobyBounds.y+cobyBounds.height<=height,'Coby fits '+width);
   assert(button.x>=0&&button.y>=0&&button.x+button.width<=width&&button.y+button.height<=height,'button fits '+width);
   assert(button.x>=profile.right||button.y>=profile.bottom,'outside profile '+width);
   assert(button.x+button.width<=menu.left||button.x>=menu.right||button.y+button.height<=menu.top||button.y>=menu.bottom,'outside main menu '+width);
   if(width===1366)assert(button.x>=profile.right);
   if(width===390)assert(button.y>=profile.bottom);
   await page.evaluate(()=>document.activeElement.blur());
   await page.screenshot({path:path.join(out,'beta-hud-'+width+'.png')});
   await trigger.click();
   await art.evaluate(img=>img.decode());
   const frame=await art.boundingBox(),hit=await donate.boundingBox(),closeBox=await close.boundingBox();
   assert.equal(await art.evaluate(el=>el.naturalWidth),1254);
   assert(Math.abs(frame.width-frame.height)<.05&&frame.x>=0&&frame.y>=0&&frame.x+frame.width<=width&&frame.y+frame.height<=height,'poster entirely visible '+width);
   assert(closeBox.y+closeBox.height<=frame.y,'close outside artwork '+width);
   assert(Math.abs((hit.x-frame.x)/frame.width-.1962)<.002&&Math.abs((hit.y-frame.y)/frame.height-.8294)<.002,'hotspot follows poster '+width);
   if(width===1366)await page.mouse.click(frame.x+frame.width*.50,frame.y+frame.height*.89);
   else await page.touchscreen.tap(frame.x+frame.width*.50,frame.y+frame.height*.89);
   assert.equal(await dialog.getByRole('status').textContent(),'A página de recarga será disponibilizada em breve.');
   await page.mouse.click(1,1);
   assert(await dialog.isVisible(),'backdrop click remains isolated');
   assert.equal(await page.evaluate(()=>window.__mapClicks||0),0);
   if(width===1366||width===390)await page.screenshot({path:path.join(out,'beta-divulgacao-'+width+'.png')});
   await page.keyboard.press('m');
   assert(await page.locator('#modesQuickMenu').evaluate(el=>el.classList.contains('hidden')));
   if(width===1366)await page.keyboard.press('Escape');else await close.click();
   await dialog.waitFor({state:'hidden'});
   await page.waitForFunction(()=>document.activeElement===document.getElementById('betaAnnouncementToggle'));
   assert.deepEqual(await hud(),before,'HUD geometry remains identical after the dialog');
  }
  assert.deepEqual(commands,[]);
  assert.deepEqual(errors,[]);
  const demo=await browser.newPage();
  await demo.goto(root.href);
  await demo.locator('#characterName').waitFor({state:'attached'});
  assert.equal(await demo.locator('#betaAnnouncementToggle').count(),0);
  await demo.close();
  console.log('PASS BETA online: original files, HUD, native dialog, Escape, after/below placement, hotspot and no game commands.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
