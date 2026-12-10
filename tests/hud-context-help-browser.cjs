'use strict';
// Regression: help must remain readable after a live render and consume Escape
// before the surrounding game window or native daily-login dialog closes.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const button=(id,skin='')=>`<button type="button" class="hud-help-trigger" data-hud-help="${id}" ${skin?'data-hud-help-skin="'+skin+'"':''} aria-haspopup="dialog" aria-controls="hudContextHelp" aria-expanded="false" aria-label="Entender as regras"><span aria-hidden="true">?</span></button>`;
const html=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/hud-context-help.css"><style>
:root{--glass-type:Arial,sans-serif;--glass-gold:#d8c18a;--glass-muted:#bfc0bd;--glass-line:#a4874259}body{margin:0;background:#101820;color:#ddd;font:14px Arial}#panelOverlay{position:fixed;inset:0;display:grid;place-items:center}.dialog{width:min(500px,90vw);background:#141619;padding:16px;transform:scale(.9)}header{display:flex;align-items:center;justify-content:space-between}button{min-height:44px}dialog{box-sizing:border-box;width:min(430px,calc(100vw - 30px));max-height:calc(100dvh - 30px);padding:16px;background:#141619;color:#ddd;overflow:auto}dialog::backdrop{background:#0008}#gameTooltip{display:none;background:rgba(20,22,25,.95);color:#f1e0bc;border:1px solid #a4874259;border-radius:8px;font:14px/1.5 Arial}
</style></head><body><aside id="gameTooltip"></aside><section id="panelOverlay" role="dialog" aria-modal="true"><div class="dialog"><header><h2>Benefício da tripulação</h2>${button('crew-help','crew')}</header><div id="context"><p id="activeBenefit">+6% · Enfermaria Nv. 2 · 4 de 7</p><template id="crew-help" data-hud-help-title="Como funciona o benefício"><p>O maior nível é aproveitado até o limite da instalação.</p><p data-help-source>Fonte atual: Doutora do Porto, nível 7.</p></template></div><button id="outside" type="button">Continuar</button><button id="openNative" type="button">Abrir Login Diário</button></div></section><dialog id="native"><header><h2>Login Diário</h2>${button('daily-help')}</header><p>Falta 1 hora de jogo hoje.</p><button id="closeNative" type="button">Fechar Login Diário</button><template id="daily-help" data-hud-help-title="Regras e recompensas"><p>Recompensas não resgatadas expiram à meia-noite de Brasília.</p>${Array.from({length:12},(_,i)=>'<p>Recompensa '+(i+1)+': a descrição permanece completa, com as condições de uso e os valores originais.</p>').join('')}</template></dialog><script src="/hud-context-help.js"></script><script>
window.parentEscapes=0;window.addEventListener('keydown',e=>{if(e.key==='Escape')window.parentEscapes++;});
openNative.onclick=()=>native.showModal();closeNative.onclick=()=>native.close();native.addEventListener('close',()=>MareHudHelp.close(native));
</script></body></html>`;
(async()=>{
 const server=http.createServer((req,res)=>{if(req.url==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(html);}const name=req.url.slice(1);if(!['hud-context-help.js','hud-context-help.css'].includes(name)){res.writeHead(404);return res.end();}res.setHeader('Content-Type',name.endsWith('.js')?'text/javascript; charset=utf-8':'text/css; charset=utf-8');const file=path.join(root,name);res.end(fs.existsSync(file)?fs.readFileSync(file):'');});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  const crew=page.locator('[data-hud-help="crew-help"]'),help=page.locator('#hudContextHelp');
  await crew.hover();
  assert.equal(await help.isVisible(),true,'Hover exposes the complete secondary rules');
  assert.match(await help.innerText(),/Doutora do Porto, nível 7/);
  assert.equal(await page.locator('#activeBenefit').innerText(),'+6% · Enfermaria Nv. 2 · 4 de 7','Opening help cannot alter the active benefit');
  await page.mouse.move(5,5);await help.waitFor({state:'hidden'});
  await crew.focus();assert.equal(await help.isVisible(),true,'Keyboard focus opens the help');
  await page.keyboard.press('Escape');assert.equal(await help.isVisible(),false);
  assert.equal(await crew.evaluate(el=>el===document.activeElement),true);
  assert.equal(await page.evaluate(()=>parentEscapes),0,'The first Escape belongs only to the help');
  await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>parentEscapes),1,'Escape resumes normal window handling after the help closes');
  await crew.click();await page.mouse.move(5,5);
  assert.equal(await help.isVisible(),true,'A click keeps help open while the pointer moves away');
  await page.evaluate(()=>{
   const prior=document.querySelector('[data-hud-help="crew-help"]');prior.replaceWith(prior.cloneNode(true));
   document.querySelector('#crew-help').content.querySelector('[data-help-source]').textContent='Fonte atual: Capitã do Porto, nível 8.';
   MareHudHelp.refresh(document.querySelector('#panelOverlay'));
  });
  assert.equal(await help.isVisible(),true,'Live rendering keeps an open explanation available');
  assert.match(await help.innerText(),/Capitã do Porto, nível 8/,'Help follows the current source after a live render');
  assert.equal(await page.locator('#hudContextHelp').count(),1,'Rendering cannot duplicate the popover');
  await page.keyboard.press('Escape');assert.equal(await crew.evaluate(el=>el===document.activeElement),true,'Focus returns to the replacement trigger');
  await crew.click();await page.locator('#outside').click();assert.equal(await help.isVisible(),false,'Outside interaction dismisses the help');
  await page.locator('#openNative').click();
  const daily=page.locator('[data-hud-help="daily-help"]');
  for(const viewport of [{width:390,height:844},{width:320,height:700},{width:844,height:390}]){
   await page.setViewportSize(viewport);await daily.click();
   assert.equal(await help.isVisible(),true);
   assert.equal(await help.evaluate(el=>el.closest('dialog')?.id),'native','A modal help remains in the interactive native-dialog subtree');
   const box=await help.boundingBox();assert(box.x>=0&&box.y>=0&&box.x+box.width<=viewport.width+1&&box.y+box.height<=viewport.height+1,JSON.stringify({viewport,box}));
   assert.equal(await help.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,'Long help does not overflow horizontally');
   await page.keyboard.press('Escape');assert.equal(await help.isVisible(),false);
   assert.equal(await page.locator('#native').evaluate(el=>el.open),true,'Escape closes help without dismissing Login Diário');
  }
  const touch=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});const phone=await touch.newPage();await phone.goto('http://127.0.0.1:'+server.address().port+'/');
  await phone.locator('#openNative').tap();await phone.locator('[data-hud-help="daily-help"]').tap();assert.equal(await phone.locator('#hudContextHelp').isVisible(),true,'Touch opens complete help');
  await phone.locator('#hudContextHelp [data-hud-help-close]').tap();assert.equal(await phone.locator('#hudContextHelp').isVisible(),false,'The close control is reachable by touch');await touch.close();
  await daily.click();await page.locator('#closeNative').click();assert.equal(await help.isVisible(),false,'Closing the owner cannot leave an orphan help');
  await crew.click();await page.evaluate(()=>{document.querySelector('[data-hud-help="crew-help"]').remove();MareHudHelp.refresh(document.querySelector('#panelOverlay'));});assert.equal(await help.isVisible(),false,'Removing the active view clears its help');
  assert.deepEqual(errors,[]);
  console.log('PASS HUD context help: hover, focus, click, touch, Escape ownership, current content after live render, modal lifecycle and narrow viewports.');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
