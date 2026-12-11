'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
// Real HUD and renderer, with one recoverable failure at each network boundary.
let manifestFailures=1,gestureFailures=1;
const html=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<div id="app"><section id="panelOverlay" class="pet-hd-mode"><div id="body"></div></section></div>
<script src="/pet-rules.js"></script><script src="/pet-renderer.js"></script><script src="/pet-ui.js"></script>
<script>window.interactions=[];MarePetUI.mount(document.querySelector('#body'),{onInteract:id=>interactions.push(id)});</script>`;
const server=http.createServer((req,res)=>{
 const name=new URL(req.url,'http://localhost').pathname;
 if(name==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html);return;}
 if(name==='/assets/pets/hud/manifest.json'&&manifestFailures-- >0||name==='/assets/pets/hud/den_den_mushi-gesture.webp'&&gestureFailures-- >0){res.writeHead(503);res.end('temporary failure');return;}
 const file=path.resolve(root,'.'+name);
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);res.end();return;}
 res.setHeader('Content-Type',({'.js':'text/javascript','.json':'application/json','.webp':'image/webp','.png':'image/png'})[path.extname(file)]||'application/octet-stream');
 fs.createReadStream(file).pipe(res);
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:900}}),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  await page.waitForFunction(()=>MarePetRenderer.snapshot().hudAtlases==='failed');
  const unavailable=await page.locator('[data-pet-preview]').getAttribute('aria-label');
  assert.match(unavailable||'',/Prévia indisponível/,'a failed preview must remain visibly unavailable');
  assert.equal(await page.locator('[data-pet-pause]').isVisible(),false,'failed preparation cannot start an empty animation loop');
  await page.locator('[data-pet-select="den_den_mushi"]').click();
  await page.waitForFunction(()=>document.querySelector('[data-pet-preview]').dataset.ready==='true');
  await page.locator('[data-pet-interact]').click();
  await page.waitForFunction(()=>document.querySelector('[data-pet-message]').textContent.includes('não carregou'));
  assert.deepEqual(await page.evaluate(()=>interactions),[],'failed gesture must not announce interaction');
  assert.equal(await page.locator('[data-pet-interact]').isDisabled(),false,'retry remains available after failure');
  await page.locator('[data-pet-interact]').click();
  await page.waitForFunction(()=>interactions.length===1);
  assert.deepEqual(await page.evaluate(()=>interactions),['den_den_mushi']);
  assert.equal(await page.locator('[data-pet-message]').isVisible(),false,'successful retry clears stale error');
  assert.equal(await page.evaluate(()=>MarePetRenderer.snapshot().failed),0);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({previewRetry:true,gestureRetry:true,interactions:1,errors}));
 }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
