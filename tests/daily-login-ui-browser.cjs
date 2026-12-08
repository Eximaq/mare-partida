'use strict';
// Exercise the shipped dialog with only authenticated transport replaced.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const css=['ui-tokens.css','ui-components.css','apps/account-client/game.css','daily-login.css'].filter(f=>fs.existsSync(path.join(root,f))).map(f=>fs.readFileSync(path.join(root,f),'utf8')).join('\n');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setContent('<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style></head><body><div id="dock" style="display:grid;width:138px"><button id="referralToggle">Indicar</button></div></body></html>');
  for(const file of ['daily-login-system.js','daily-login-ui.js'])if(fs.existsSync(path.join(root,file)))await page.addScriptTag({path:path.join(root,file)});
  assert.equal(await page.evaluate(()=>typeof globalThis.MareDailyLoginUI?.mount),'function','The daily login dialog must be available to the existing HUD');
  await page.evaluate(()=>{
   const state={rulesetId:'weekly-login-v1',serverNow:Date.parse('2026-12-07T18:00:00Z'),day:1,dayKey:'2026-12-07',weekStart:'2026-12-07',nextResetAt:Date.parse('2026-12-08T03:00:00Z'),weekEndsAt:Date.parse('2026-12-14T03:00:00Z'),playedSeconds:10799,requiredSeconds:10800,claimedDays:[],canClaim:false};
   window.calls=[];window.listeners=new Set();
   window.client={available:true,controlled:true,busy:false,pending:null,data:{character:{id:'one'},online:{dailyLogin:state}},
    subscribe(fn){listeners.add(fn);fn();return()=>listeners.delete(fn);},
    async command(action,payload){calls.push({action,payload});await new Promise(resolve=>window.releaseClaim=resolve);this.data.online.dailyLogin={...this.data.online.dailyLogin,claimedDays:[1],canClaim:false};for(const fn of listeners)fn();},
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
  assert.equal(await page.locator('[data-login-claim]').isDisabled(),true,'One second short must not unlock the reward');
  await page.evaluate(()=>{client.data.online.dailyLogin={...client.data.online.dailyLogin,playedSeconds:10800,canClaim:true};for(const fn of listeners)fn();});
  assert.equal(await page.locator('[data-login-claim]').isDisabled(),false);
  assert.equal(await page.locator('#dailyLoginToggle .hud-notification-badge').getAttribute('hidden'),null);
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
  await page.evaluate(()=>{client.data.online.dailyLogin={...MareDailyLogin.snapshot(Date.parse('2026-12-09T18:00:00Z'),[{dayKey:'2026-12-07',claimed:true},{dayKey:'2026-12-09',playedMs:3600000}])};for(const fn of listeners)fn();});
  for(const [width,height] of [[1280,720],[390,844],[844,390]]){
   await page.setViewportSize({width,height});
   const geometry=await page.locator('#dailyLoginDialog').evaluate(el=>({scroll:el.scrollWidth,width:el.clientWidth,box:el.getBoundingClientRect().toJSON()}));
   assert.ok(geometry.scroll<=geometry.width+1,'No horizontal scroll at '+width);
   assert.ok(geometry.box.x>=0&&geometry.box.right<=width+1&&geometry.box.y>=0&&geometry.box.bottom<=height+1,'Dialog fits viewport '+width);
  }
  await page.locator('[data-login-close]').click();
  assert.equal(await page.locator('#dailyLoginDialog').evaluate(el=>el.open),false);
  assert.equal(await page.evaluate(()=>document.activeElement.id),'dailyLoginToggle');
  await page.evaluate(()=>dailyUI.dispose());
  assert.equal(await page.locator('#dailyLoginDialog').count(),0);
  assert.equal(await page.evaluate(()=>listeners.size),0);
  assert.deepEqual(errors,[]);
  console.log('Daily login HUD: seven rewards, 3h gate, one request, confirmed claim, identity reset, responsive layout and keyboard focus passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
