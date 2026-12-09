'use strict';
// Exercise the shipped dialog with only authenticated transport replaced.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const css=['ui-tokens.css','ui-components.css','apps/account-client/game.css','daily-login.css','hud-context-help.css'].filter(f=>fs.existsSync(path.join(root,f))).map(f=>fs.readFileSync(path.join(root,f),'utf8')).join('\n');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setContent('<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style></head><body><div id="dock" style="display:grid;width:138px"><button id="referralToggle">Indicar</button></div></body></html>');
  for(const file of ['daily-login-system.js','hud-context-help.js','daily-login-ui.js'])if(fs.existsSync(path.join(root,file)))await page.addScriptTag({path:path.join(root,file)});
  assert.equal(await page.evaluate(()=>typeof globalThis.MareDailyLoginUI?.mount),'function','The daily login dialog must be available to the existing HUD');
  await page.evaluate(()=>{
   const state={rulesetId:'weekly-login-v1',serverNow:Date.parse('2026-12-07T18:00:00Z'),day:1,dayKey:'2026-12-07',weekStart:'2026-12-07',nextResetAt:Date.parse('2026-12-08T03:00:00Z'),weekEndsAt:Date.parse('2026-12-14T03:00:00Z'),playedSeconds:10799,requiredSeconds:10800,claimedDays:[],canClaim:false};
   window.calls=[];window.listeners=new Set();
   window.client={available:true,controlled:true,busy:false,pending:null,data:{character:{id:'one'},online:{dailyLogin:state}},
    subscribe(fn){listeners.add(fn);fn();return()=>listeners.delete(fn);},
    async command(action,payload){const owner=this.data.character.id,snapshot=this.data.online.dailyLogin;calls.push({action,payload});await new Promise(resolve=>window.releaseClaim=resolve);if(this.data.character.id===owner)this.data.online.dailyLogin={...snapshot,claimedDays:[...snapshot.claimedDays,snapshot.day],canClaim:false};for(const fn of listeners)fn();},
    async read(){for(const fn of listeners)fn();}};
   window.dailyUI=MareDailyLoginUI.mount(document.querySelector('#dock'),()=>{},client);
  });
  assert.equal(await page.evaluate(()=>document.querySelector('#referralToggle').nextElementSibling.id),'dailyLoginToggle','Daily login belongs immediately below Indicar');
  // The game owns Space as a hunt shortcut; the HUD must preserve native activation.
  await page.evaluate(()=>{
   window.huntShortcutCalls=0;
   window.addEventListener('keydown',event=>{if(event.code==='Space'){event.preventDefault();window.huntShortcutCalls++;}});
  });
  await page.locator('#dailyLoginToggle').focus();
  await page.keyboard.press('Space');
  assert.equal(await page.locator('#dailyLoginDialog').evaluate(el=>el.open),true,'Space opens the focused reward button');
  assert.equal(await page.evaluate(()=>huntShortcutCalls),0,'Activating the reward button does not toggle the hunt');
  assert.equal(await page.locator('[data-login-day]').count(),7);
  // Compacting the HUD must leave its rules reachable without competing per-card controls.
  const help=page.locator('#dailyLoginDialog [data-hud-help]');
  assert.equal(await help.count(),1,'Daily login has one shared rules/rewards help control');
  assert.equal(await help.getAttribute('aria-label'),'Ajuda: Regras e recompensas');
  assert.equal((await page.locator('#dailyLoginDialog').innerText()).match(/3 horas/g)?.length,1,'The time requirement stays visible once, without repeating on the card and action');
  assert.match(await page.locator('.daily-login-week').innerText(),/não resgatadas expiram.*meia-noite.*Brasília/s);
  for(const day of [1,2])assert.match(await page.locator('[data-login-day="'+day+'"]').innerText(),/Vinculado ao personagem/);
  assert.match(await page.locator('[data-login-day="3"]').innerText(),/1\.000 a 25\.000 Berry/);
  assert.match(await page.locator('[data-login-day="4"]').innerText(),/2\.000 a 35\.000 Berry/);
  for(const day of [5,6])assert.match(await page.locator('[data-login-day="'+day+'"]').innerText(),/Comum, Incomum ou Raro.*No seu nível ao abrir/s);
  assert.match(await page.locator('[data-login-day="7"]').innerText(),/Épico.*No seu nível ao abrir/s);
  await help.click();
  assert.equal(await page.locator('#hudContextHelp').isVisible(),true,'Shared help is interactive inside the native reward dialog');
  const helpText=await page.locator('#hudContextHelp').innerText();
  for(const rule of [/3 horas de jogo no próprio dia/,/caçada automática conectada/,/100% de sucesso/,/Protege o aprimoramento/,/1\.000 a 25\.000 Berry/,/2\.000 a 35\.000 Berry/,/Comum, Incomum ou Raro/,/equipamento aleatório Épico/])assert.match(helpText,rule);
  assert.equal(await page.evaluate(()=>calls.length),0,'Opening help never requests a reward');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#hudContextHelp').isVisible(),false);
  assert.equal(await page.locator('#dailyLoginDialog').evaluate(el=>el.open),true,'Escape closes help before the parent reward dialog');
  assert.equal(await page.locator('[data-login-claim]').isDisabled(),true,'One second short must not unlock the reward');
  await page.evaluate(()=>{client.data.online.dailyLogin={...client.data.online.dailyLogin,playedSeconds:10800,canClaim:true};for(const fn of listeners)fn();});
  assert.equal(await page.locator('[data-login-claim]').isDisabled(),false);
  assert.equal(await page.locator('#dailyLoginToggle .hud-notification-badge').getAttribute('hidden'),null);
  for(const [flag,blocked] of [['available',false],['controlled',false],['busy',true],['pending',{}]]){
   await page.evaluate(([flag,value])=>{client[flag]=value;for(const fn of listeners)fn();},[flag,blocked]);
   assert.equal(await page.locator('[data-login-claim]').isDisabled(),true,'Claim remains gated by '+flag);
   await page.evaluate(()=>document.querySelector('[data-login-claim]').click());
   assert.equal(await page.evaluate(()=>calls.length),0,'A blocked '+flag+' cannot send a claim');
   if(flag==='available')assert.match(await page.locator('[data-login-status]').innerText(),/Conecte-se/);
   if(flag==='controlled')assert.match(await page.locator('[data-login-status]').innerText(),/Assuma o controle/);
   await page.evaluate(flag=>{client[flag]=flag==='pending'?null:flag==='busy'?false:true;for(const fn of listeners)fn();},flag);
  }
  await page.locator('[data-login-claim]').click();
  await page.evaluate(()=>document.querySelector('[data-login-claim]').click());
  assert.equal(await page.evaluate(()=>calls.length),1,'Pending claim must suppress a repeated click');
  assert.deepEqual(await page.evaluate(()=>calls[0]),{action:'dailyLogin.claim',payload:{}});
  await page.evaluate(()=>releaseClaim());
  await page.waitForFunction(()=>document.querySelector('[data-login-day="1"]').dataset.state==='claimed');
  assert.equal(await page.locator('[data-login-claim]').isDisabled(),true);
  assert.equal(await page.locator('#dailyLoginToggle .hud-notification-badge').getAttribute('hidden'),'');
  await page.evaluate(()=>{client.data.character.id='two';client.data.online.dailyLogin=null;for(const fn of listeners)fn();});
  assert.equal(await page.locator('[data-login-claim]').isDisabled(),true,'Changing characters clears the old reward eligibility');
  assert.match(await page.locator('[data-login-status]').innerText(),/indisponível|Carregando|conectar/i);
  await page.evaluate(()=>{client.data.online.dailyLogin=MareDailyLogin.snapshot(Date.parse('2026-12-09T21:00:00Z'),[{dayKey:'2026-12-07',claimed:true},{dayKey:'2026-12-08',claimed:true},{dayKey:'2026-12-09',playedMs:10800000}]);for(const fn of listeners)fn();});
  await page.locator('[data-login-claim]').click();
  await page.evaluate(()=>{client.data.character.id='three';client.data.online.dailyLogin=null;for(const fn of listeners)fn();releaseClaim();});
  await page.waitForFunction(()=>!document.querySelector('[data-login-claim]').textContent.includes('Resgatando'));
  assert.equal(await page.locator('[data-login-claim]').isDisabled(),true,'An in-flight claim never enables a newly selected character');
  assert.match(await page.locator('[data-login-status]').innerText(),/indisponível|Carregando|conectar/i,'The old character claim cannot publish a success notice on the new character');
  await page.evaluate(()=>{client.data.online.dailyLogin=MareDailyLogin.snapshot(Date.parse('2026-12-09T21:00:00Z'),[{dayKey:'2026-12-07',claimed:true},{dayKey:'2026-12-08',claimed:true},{dayKey:'2026-12-09',playedMs:7200000}]);for(const fn of listeners)fn();});
  for(const [width,height] of [[1440,900],[390,844],[320,700],[844,390]]){
   await page.setViewportSize({width,height});
   const geometry=await page.locator('#dailyLoginDialog').evaluate(el=>({scroll:el.scrollWidth,width:el.clientWidth,box:el.getBoundingClientRect().toJSON()}));
   assert.ok(geometry.scroll<=geometry.width+1,'No horizontal scroll at '+width);
   assert.ok(geometry.box.x>=0&&geometry.box.right<=width+1&&geometry.box.y>=0&&geometry.box.bottom<=height+1,'Dialog fits viewport '+width);
   const action=await page.locator('[data-login-claim]').boundingBox();
   assert.ok(action.x>=0&&action.x+action.width<=width+1&&action.y>=0&&action.y+action.height<=height+1,'Claim action remains visible at '+width);
   await help.click();
   const popup=await page.locator('#hudContextHelp').boundingBox();
   assert.ok(popup&&popup.x>=0&&popup.x+popup.width<=width+1&&popup.y>=0&&popup.y+popup.height<=height+1,'Full help remains reachable within viewport '+width);
   await page.keyboard.press('Escape');
  }
  await help.click();
  await page.locator('[data-login-close]').click();
  assert.equal(await page.locator('#dailyLoginDialog').evaluate(el=>el.open),false);
  assert.equal(await page.locator('#hudContextHelp').isVisible(),false,'Closing the native dialog dismisses its help');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'dailyLoginToggle');
  await page.locator('#dailyLoginToggle').click();await help.click();
  assert.equal(await page.locator('#hudContextHelp').isVisible(),true);
  await page.evaluate(()=>dailyUI.dispose());
  assert.equal(await page.locator('#dailyLoginDialog').count(),0);
  assert.equal(await page.locator('#hudContextHelp').isVisible(),false,'Disposing an open reward dialog dismisses its help');
  assert.equal(await page.evaluate(()=>listeners.size),0);
  assert.deepEqual(errors,[]);
  console.log('Daily login HUD: compact approved layout, shared help, seven rewards, server 3h gate, offline/control/busy guards, single confirmed request, identity switch, four viewports and keyboard cleanup passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
