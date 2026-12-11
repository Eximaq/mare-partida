'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {chromium}=require('playwright');
const html='<!doctype html><html lang="pt-BR"><body><div id="app"><button data-captain-section="journal">Jornal</button><section id="floatingChat" class="hud-open"><nav id="channels"><button data-chat-channel="all" aria-pressed="true">Geral</button></nav><div id="messages"></div><form id="chatForm"><input maxlength="240"><button>Enviar</button></form></section></div></body></html>';
const server=http.createServer((req,res)=>{res.setHeader('Content-Type','text/html;charset=utf-8');res.end(html);});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(fs.existsSync('/tmp/chromium')?'/tmp/chromium':undefined),headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  for(const width of [1366,390]){
   const page=await browser.newPage({viewport:{width,height:900}}),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:'+server.address().port);
   await page.clock.install({time:new Date('2026-12-11T12:00:00Z')});
   // Freeze wall-clock drift before mounting: browser actions must not spend
   // part of the notice's lifetime before the explicit 29,999 ms assertion.
   await page.clock.pauseAt(new Date('2026-12-11T12:01:00Z'));
   await page.addScriptTag({path:path.resolve(__dirname,'../ui-system.js')});
   await page.evaluate(()=>{
    window.broadcasts=[{id:'patch-one',kind:'patch'}];window.openedPatches=0;
    window.addEventListener('mare-open-patch',()=>window.openedPatches++);
    window.testSession={available:true,portChatAvailable:true,controlled:true,data:{character:{id:'captain-one'}},api:async()=>({messages:[],available:true,broadcasts:window.broadcasts})};
    MareUI.mountPortChat(document.querySelector('#floatingChat'),document.querySelector('#channels'),document.querySelector('#messages'),testSession,matchMedia('(max-width:760px)'));
   });
   const patch=page.locator('.staff-news-button'),journal=page.locator('[data-captain-section="journal"]');
   await patch.waitFor({state:'visible'});
   await patch.click();assert.equal(await page.evaluate(()=>openedPatches),1);
   await page.clock.runFor(29999);
   assert.equal(await patch.isVisible(),true,'Patch notification remains visible until the full 30 seconds');
   await page.clock.runFor(1);
   assert.equal(await patch.isVisible(),false,'Patch notification hides at 30 seconds');
   assert.match(await journal.getAttribute('class'),/has-staff-patch/,'Expiry preserves the unread journal indicator');
   await page.clock.runFor(10000);
   assert.equal(await patch.isVisible(),false,'Polling cannot restart an expired notification for the same patch');
   await page.evaluate(()=>{broadcasts=[{id:'patch-two',kind:'patch'}];document.dispatchEvent(new Event('visibilitychange'));});
   await patch.waitFor({state:'visible'});
   await page.clock.runFor(29999);assert.equal(await patch.isVisible(),true,'A new patch gets its own full duration');
   await page.clock.runFor(1);assert.equal(await patch.isVisible(),false);
   await page.evaluate(()=>{broadcasts=[{id:'patch-three',kind:'patch'}];document.dispatchEvent(new Event('visibilitychange'));});
   await patch.waitFor({state:'visible'});
   await page.evaluate(()=>{broadcasts=[];window.dispatchEvent(new CustomEvent('mare-patch-read',{detail:'patch-three'}));});
   assert.equal(await patch.isVisible(),false,'Reading the patch dismisses its notification immediately');
   assert.doesNotMatch(await journal.getAttribute('class'),/has-staff-patch/);
   await page.clock.runFor(30000);assert.equal(await patch.isVisible(),false);
   assert.deepEqual(errors,[]);await page.close();
  }
  console.log('Patch notification: desktop/mobile, exact 30-second duration, stable polling, new patch and read dismissal passed.');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
