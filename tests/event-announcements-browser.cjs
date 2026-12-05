'use strict';
// Isolated real-browser coverage: public server fixtures, no player account or save.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {chromium}=require('playwright');
const {assertHudHeading,headingViewports}=require('./hud-heading-browser-asserts.cjs');
const root=path.resolve(__dirname,'..');
const out=process.env.MARE_QA_DIR||path.join(root,'tmp/event-announcements');
const now=Date.parse('2026-12-07T00:00:00.000Z');
const noticeDuration=10000;
const sample={id:'akainu-sunday',eventType:'weekly-boss',bossId:'akainu',title:'Boss semanal — Akainu',phase:'active',openedAt:now,expiresAt:now+noticeDuration,destination:'weekly-boss',label:'Evento aberto em Marineford',actionLabel:'Ver evento',available:true};
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'};
// Keep every production stylesheet, in its real order and with its media query.
// The RED test therefore exercises the old design, not a missing future file.
const styles=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<link\b(?=[^>]*\brel=["']stylesheet["'])[^>]*>/gi)].map(match=>match[0]).join('\n');
const fixture=`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Kaizoku · ensaio de interface</title>
${styles}
<style>body{margin:0;background:#07151e;color:#eee}#app{min-height:100dvh;--profile-bottom:170px;--menu-bottom:90px;--hud-edge:24px}#gameField{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 60%,#16434a88,#07151e),repeating-linear-gradient(0deg,transparent,transparent 63px,#ffffff04 64px)}#testControls{position:fixed;bottom:20px;left:20px;z-index:30}#testControls button{padding:10px}#testNavigation{display:none}</style>
<div id="app" class="hud-nautical"><div id="gameField"></div><div id="testControls"><button id="focusSentinel">Continuar jogando</button></div></div>
<div id="testNavigation"><button id="modesMenuTrigger">Modos</button><div id="modesQuickMenu"><button id="weeklyBossMenu">Boss</button><button id="swordEventMenu">Espadas</button><button id="goodValleyMenu">God Valley</button></div><div id="captainQuickMenu"></div></div>
<script src="/sword-compendium.js"></script><script src="/weekly-boss-ui.js"></script><script src="/kingdom-war.js"></script><script src="/kingdom-war-ui.js"></script><script src="/god-valley-war-ui.js"></script><script src="/event-notifications.js"></script></html>`;
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname==='/fixture'){res.writeHead(200,{'content-type':'text/html; charset=utf-8'});res.end(fixture);return;}
 const file=path.resolve(root,'.'+pathname);
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
 res.writeHead(200,{'content-type':mime[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 const errors=[],missing=[];fs.mkdirSync(out,{recursive:true});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const headingErrors=[];
  const verifyHeading=async panel=>{
   try{await assertHudHeading(page,{...panel,out});}
   catch(error){headingErrors.push(`${panel.name} at ${page.viewportSize().width}px: ${error.stack||error}`);}
  };
  const decodeVisibleImages=()=>page.evaluate(async()=>{
   const visible=[...document.images].filter(img=>{
    const box=img.getBoundingClientRect();
    return box.width>0&&box.height>0&&box.bottom>0&&box.right>0&&box.top<innerHeight&&box.left<innerWidth;
   });
   await Promise.all(visible.map(img=>img.decode()));
   if(visible.some(img=>!img.complete||img.naturalWidth===0))throw Error('A visible portrait has not loaded.');
  });
  const verifyAdmiralNames=async()=>{
   const names=await page.locator('#weeklyBossDialog .event-card').evaluateAll(cards=>cards.map(card=>{
    const strong=card.querySelector('.event-card-content strong'),range=document.createRange();
    range.selectNodeContents(strong);
    const name=range.getBoundingClientRect(),box=card.getBoundingClientRect(),badge=card.querySelector('.event-state').getBoundingClientRect();
    return {name:strong.textContent,inside:name.width>0&&name.height>0&&name.left>=box.left&&name.right<=box.right&&name.top>=box.top&&name.bottom<=box.bottom,
     unobstructed:!(name.left<badge.right&&name.right>badge.left&&name.top<badge.bottom&&name.bottom>badge.top)};
   }));
   assert.deepEqual(names.map(row=>row.name),['Akainu','Aokiji','Kizaru']);
   assert(names.every(row=>row.inside&&row.unobstructed),'admiral names must be inside each card and clear of its badge: '+JSON.stringify(names));
  };
  const verifyCombatSpace=async()=>{
   const overlaps=await page.evaluate(()=>{
    const strip=document.getElementById('eventAnnouncements').getBoundingClientRect();
    return ['weeklyBossHUD','weeklyDamageHUD','godValleyWarHUD'].filter(id=>{
     const hud=document.getElementById(id);if(!hud||hud.hidden)return false;
     const box=hud.getBoundingClientRect();
     return box.width>0&&box.height>0&&strip.left<box.right&&strip.right>box.left&&strip.top<box.bottom&&strip.bottom>box.top;
    });
   });
   assert.deepEqual(overlaps,[],'passive notices must leave combat health and rankings visible');
  };
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',response=>{if(response.status()>=400&&/\.(?:js|css|woff2|webp|png|svg)(?:\?|$)/.test(response.url()))missing.push(response.url());});
  await page.goto(origin+'/fixture');
  await page.clock.install({time:new Date(now)});
  await page.locator('#focusSentinel').focus();
  await page.evaluate(({notice,now})=>{
   window.openedDestinations=[];
   window.MareEventNotifications?.configure?.({onNavigate:(destination,item)=>openedDestinations.push({destination,id:item.id})});
   window.MareEventNotifications?.render?.({serverNow:now,items:[notice]});
  },{notice:sample,now});
  assert.equal(await page.locator('[data-event-announcement]').count(),1,'opening broadcasts one passive notice');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'focusSentinel','the announcement cannot steal focus');
  assert.deepEqual(await page.evaluate(()=>openedDestinations),[],'receiving a broadcast cannot navigate or enter an event');
  await page.locator('[data-event-announcement] button').click();
  assert.deepEqual(await page.evaluate(()=>openedDestinations),[{destination:'weekly-boss',id:'akainu-sunday'}]);
  await page.clock.fastForward(noticeDuration-1000);
  await page.evaluate(({notice,now})=>MareEventNotifications.render({serverNow:now,items:[notice]}),{notice:sample,now});
  await page.clock.fastForward(1001);
  assert.equal(await page.locator('[data-event-announcement]').count(),0,'an unchanged server snapshot must not restart the ten-second timer');
  await page.evaluate(({notice,now})=>MareEventNotifications.render({serverNow:now+10001,items:[notice]}),{notice:sample,now});
  assert.equal(await page.locator('[data-event-announcement]').count(),0,'reconnecting after ten seconds cannot replay an opening');
  // Freeze visual fixtures so image decoding cannot consume their six seconds remaining.
  await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()+60000)));
  const late=now+4000;
  const events=[
   {...sample,id:'sword',eventType:'sword-event',destination:'sword-event',title:'Desafio das Sete Lâminas',label:'Desafio aberto na arena',openedAt:now+3},
   {...sample,id:'war',eventType:'kingdom-war',destination:'kingdom-war',title:'Guerra dos Reinos',phase:'prepare',label:'Preparação aberta no Bastião dos Reinos',openedAt:now+2},
   {...sample,id:'valley',eventType:'god-valley',destination:'god-valley',title:'God Valley',phase:'registration',label:'Inscrições abertas',openedAt:now+1},
   {...sample,phase:'finished',available:false,label:'Evento encerrado'}
  ];
  // Exercise the existing production health/ranking HUD alongside the new strip.
  await page.evaluate(({late})=>{
   const current={id:'fixture-current-boss',mode:'official',mapId:'marineford',status:'active',
    endsAt:new Date(late+3600000).toISOString(),boss:{name:'Aokiji',hp:750000,maxHp:1000000},
    damageRanking:Array.from({length:10},(_,i)=>({name:'Participante '+(i+1),damage:10000-i*700}))};
   window.MareGameSession={available:true,controlled:true,busy:false,pending:null,
    data:{online:{weeklyBoss:{serverNow:new Date(late).toISOString(),events:[current],current},
     world:{mapId:'marineford'},battle:{hp:100,weeklyBossInstanceId:current.id},state:{level:100}}},
    subscribe:()=>()=>{},read:async()=>{}};
   document.getElementById('modesMenuTrigger').click();
  },{late});
  await page.evaluate(({events,late})=>MareEventNotifications.render({serverNow:late,items:events}),{events,late});
  assert.equal(await page.locator('[data-event-announcement]:visible').count(),2,'desktop keeps two passive rows');
  assert.match(await page.locator('[data-event-more]').textContent(),/2/);
  await page.locator('[data-event-more]').click();
  assert.equal(await page.locator('[data-event-announcement]:visible').count(),4,'all concurrent notices remain accessible');
  assert.match(await page.locator('[data-event-announcement="akainu-sunday"]').textContent(),/Evento encerrado/);
  await page.locator('[data-event-more]').click();
  await page.evaluate(()=>document.fonts.ready);
  const fontsReady=await page.evaluate(async()=>{
   await document.fonts.load('400 16px "Kaizoku Barlow Semi Condensed"');
   await document.fonts.load('600 16px "Kaizoku Barlow Semi Condensed"');
   return document.fonts.check('400 16px "Kaizoku Barlow Semi Condensed"')&&document.fonts.check('600 16px "Kaizoku Barlow Semi Condensed"');
  });
  assert.equal(fontsReady,true,'the production font files decode and load');
  assert.equal(await page.locator('#weeklyDamageHUD li').count(),10,'the real weekly ranking is populated');
  await verifyCombatSpace();
  await decodeVisibleImages();
  await page.screenshot({path:path.join(out,'events-desktop.png'),animations:'disabled'});
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>document.fonts.ready);
  await page.evaluate(()=>dispatchEvent(new Event('pageshow')));
  assert.equal(await page.locator('[data-event-announcement]:visible').count(),1,'mobile keeps one passive row');
  assert.match(await page.locator('[data-event-more]').textContent(),/3/);
  const bounds=await page.locator('#eventAnnouncements').boundingBox();
  assert(bounds&&bounds.x>=0&&bounds.x+bounds.width<=390,'mobile notice fits the viewport');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'no horizontal overflow');
  await verifyCombatSpace();
  await decodeVisibleImages();
  await page.screenshot({path:path.join(out,'events-mobile.png'),animations:'disabled'});
  await page.locator('[data-event-more]').click();
  await page.getByRole('button',{name:'Ver evento: Boss semanal — Akainu'}).click();
  assert.equal(await page.evaluate(()=>openedDestinations.at(-1).id),'akainu-sunday','closed notices route to details without claiming entry');
  await page.evaluate(({sample,late})=>MareEventNotifications.render({serverNow:late,items:[{...sample,id:'escaped',title:'<img src=x onerror=alert(1)>'}]}),{sample,late});
  assert.equal(await page.locator('#eventAnnouncements img').count(),0,'server copy is text, never injected HTML');
  assert.match(await page.locator('.event-announcement-title').textContent(),/<img/);
  await page.evaluate(({notice,now})=>MareEventNotifications.render({serverNow:now+10001,items:[notice]}),{notice:sample,now});
  assert.equal(await page.locator('#eventAnnouncements').isVisible(),false);
  // Render the production dialog from its real calendar/reward model, not a screenshot mock.
  await page.setViewportSize({width:1440,height:900});
  const calendar={timezone:'America/Sao_Paulo',entries:[
   {bossId:'akainu',weekday:0,hour:21,configured:true,durationMinutes:60,nextStartsAt:'2026-12-14T00:00:00Z'},
   {bossId:'aokiji',weekday:2,hour:21,configured:true,durationMinutes:60,nextStartsAt:'2026-12-09T00:00:00Z'},
   {bossId:'kizaru',weekday:4,hour:21,configured:true,durationMinutes:60,nextStartsAt:'2026-12-11T00:00:00Z'}
  ]};
  await page.evaluate(({calendar,now})=>{
   const data={schedule:calendar,events:[],serverNow:new Date(now).toISOString(),lootRules:{rankBChance:.01,hakiChance:.01,armamentShare:.5}};
   window.detailCommands=[];
   window.MareGameSession={available:true,controlled:true,busy:false,pending:null,
    data:{online:{weeklyBoss:data,world:{mapId:'dawn'},battle:{hp:1},state:{level:1}}},
    subscribe:()=>()=>{},read:async()=>{},command:async(...args)=>detailCommands.push(args)};
   MareWeeklyBossUI.openWeekly('aokiji');
  },{calendar,now});
  await page.evaluate(()=>document.fonts.ready);
  assert.equal(await page.locator('#weeklyBossDialog [data-weekly-op="join"]').isDisabled(),true);
  assert.match(await page.locator('#weeklyBossDialog .event-hero h3').textContent(),/Aokiji/);
  assert.deepEqual(await page.evaluate(()=>detailCommands),[],'opening details cannot travel, register or enter a fight');
  await decodeVisibleImages();
  await verifyAdmiralNames();
  await page.screenshot({path:path.join(out,'weekly-desktop.png'),animations:'disabled'});
  await page.setViewportSize({width:390,height:844});
  const dialog=await page.locator('#weeklyBossDialog').boundingBox();
  assert(dialog&&dialog.x>=0&&dialog.x+dialog.width<=390,'the real weekly dialog fits mobile');
  await decodeVisibleImages();
  await verifyAdmiralNames();
  await page.screenshot({path:path.join(out,'weekly-mobile.png'),animations:'disabled'});
  await page.setViewportSize({width:320,height:780});
  await verifyAdmiralNames();
  for(const viewport of headingViewports){
   await page.setViewportSize(viewport);
   await verifyHeading({name:'boss-semanal',text:'BOSS SEMANAL',dialog:'#weeklyBossDialog',header:'#weeklyBossDialog .event-header',title:'#weeklyBossTitle',close:'#weeklyBossDialog .event-close',info:'#weeklyBossDialog .event-next-opening'});
  }
  await page.locator('#weeklyBossDialog .event-close').click();
  // The same real renderers cover the long title and the two independent war
  // headers. Only the server boundary supplies fixed, read-only public state.
  const war=require('../kingdom-war.js');
  const warNow=Date.parse('2026-12-05T17:10:00Z');
  const character={id:'heading-fixture',name:'Navegante',classId:'sword',factionId:'pirate'};
  const warState=war.project(war.create(war.calendar(warNow)),warNow,character,{},null);
  await page.evaluate(({now,character,warState})=>{
   const session=MareGameSession;
   session.data.character=character;
   session.api=async url=>{
    if(url!=='/v1/characters/'+character.id+'/kingdom-war')throw Error('Unexpected fixture request: '+url);
    return warState;
   };
   session.data.online.weeklyBoss.daily={boss:'daily-mihawk',status:'waiting',minLevel:100,maxPlayers:16,members:0,serverNow:new Date(now).toISOString(),opensAt:'2026-12-07T23:00:00Z',endsAt:'2026-12-08T00:00:00Z'};
   session.data.online.godValley={available:true,serverNow:new Date(now).toISOString(),coins:45,registered:false,registration:null,canRegister:false,dailyParticipationLocked:false,
    event:null,policy:{maxPerFaction:5,maxParticipants:20,maxCoins:10,fragmentCost:30},
    shop:[{branch:'observation',price:30,name:'Fragmento de Haki da Observação'},{branch:'armament',price:30,name:'Fragmento de Haki do Armamento'}],arena:null,reward:null};
  },{now,character,warState});
  for(const panel of [
   {name:'sete-laminas',text:'Desafio das Sete Lâminas',dialog:'#swordEventDialog',header:'#swordEventDialog .event-header',title:'#swordEventTitle',close:'#swordEventDialog .event-close'},
   {name:'god-valley-loja',text:'God Valley',dialog:'#godValleyDialog',header:'#godValleyDialog .gv-header',title:'#godValleyTitle',close:'#godValleyDialog .gv-close'},
   {name:'guerra-dos-reinos',text:'East Blue',dialog:'.kingdom-war',header:'.kingdom-war .war-header',title:'#kingdomWarTitle',close:'.kingdom-war .war-close'},
  ]){
   await page.setViewportSize(headingViewports[0]);
   if(panel.name==='sete-laminas')await page.evaluate(()=>MareWeeklyBossUI.openSwords());
   else if(panel.name==='god-valley-loja'){
    await page.evaluate(()=>MareGodValleyWarUI.open());
    await page.locator('[data-god-valley-tab="shop"]').click();
   }else{
    await page.evaluate(()=>MareKingdomWarUI.open());
    await page.locator('[data-war-island="loguetown"]').waitFor();
   }
   for(const viewport of headingViewports){
    await page.setViewportSize(viewport);
    await decodeVisibleImages();
    await verifyHeading(panel);
   }
   await page.locator(panel.close).click();
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(missing,[],'all production scripts, fonts, styles and images must load');
  assert.deepEqual(headingErrors,[],'all event headings must pass; collect every viewport before reporting failures');
  console.log('PASS: expiry/reconnect, passive focus/navigation, closed state, simultaneous events, production headings in four events at 1440/390/320.');
  console.log('Screenshots:',out);
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
