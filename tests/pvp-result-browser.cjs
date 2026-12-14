'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {createServer}=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const output=process.env.MARE_QA_DIR||path.join(os.tmpdir(),'mare-pvp-result');
const html='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="pvp-result.css"><script defer src="pvp-result.js"></script><body style="margin:0;background:#314134;color:white;font-family:Georgia"><dialog id="underlay"><button id="back">Voltar</button><p>Resultado por cima da atividade</p></dialog><button id="start">Combate</button></body>';
(async()=>{
  await fs.mkdir(output,{recursive:true});
  const server=createServer(async(req,res)=>{
    try{
      const name=new URL(req.url,'http://qa.invalid').pathname;
      if(name==='/'){res.setHeader('Content-Type','text/html');res.end(html);return;}
      const file=path.resolve(root,'.'+name);if(!file.startsWith(root+path.sep))throw Error('path');
      res.setHeader('Content-Type',({'.gif':'image/gif','.png':'image/png','.webp':'image/webp','.js':'text/javascript','.css':'text/css'})[path.extname(file)]||'application/octet-stream');
      res.end(await fs.readFile(file));
    }catch{res.writeHead(404);res.end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));let browser;
  try{
    browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||process.env.CHROME_PATH});
    const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto('http://127.0.0.1:'+server.address().port,{waitUntil:'networkidle'});
    const show=(outcome,key)=>page.evaluate(({outcome,key})=>MarePvpResult.show({key,outcome,mode:'Liga do Coliseu',detail:outcome==='win'?'+10 pontos':'−10 pontos',host:document.querySelector('#underlay'),replay:true}),{outcome,key});
    await page.evaluate(()=>document.querySelector('#underlay').showModal());
    for(const outcome of ['win','loss']){
      await show(outcome,outcome);await page.locator('[data-pvp-result][data-art=ready]').waitFor();
      // Read rendered pixels: canvas.drawImage uses an animated image's default
      // frame and cannot prove that the browser is presenting its moving frames.
      const sample=()=>page.locator('.pvp-result-frame').screenshot({animations:'allow'});
      await page.waitForTimeout(450);const before=await sample();await page.waitForTimeout(650);const during=await sample();
      assert.notDeepEqual(during,before,'GIF actually animates in Chromium');
      await page.screenshot({path:path.join(output,outcome+'-desktop.png')});
      await page.keyboard.press('Escape');
      assert.equal(await page.evaluate(()=>MarePvpResult.isOpen()),false);
      assert.equal(await page.locator('#underlay').evaluate(d=>d.open),true,'Escape leaves the activity open');
    }
    await page.setViewportSize({width:390,height:844});await show('win','mobile-win');
    await page.locator('[data-pvp-result][data-art=ready]').waitFor();await page.waitForTimeout(700);
    const layout=await page.locator('[data-pvp-result]').evaluate(d=>({width:d.clientWidth,scroll:d.scrollWidth,button:d.querySelector('button').getBoundingClientRect().toJSON()}));
    assert(layout.scroll<=layout.width,'no horizontal overflow');
    assert(layout.button.x>=0&&layout.button.right<=390&&layout.button.bottom<=844,'Continue stays reachable on mobile');
    await page.screenshot({path:path.join(output,'win-mobile.png')});await page.locator('.pvp-result-continue').click();
    assert.equal(await page.evaluate(()=>MarePvpResult.isOpen()),false);
    await page.emulateMedia({reducedMotion:'reduce'});await show('loss','reduced');
    await page.locator('[data-pvp-result][data-art=ready]').waitFor();
    assert.match(await page.locator('.pvp-result-art').getAttribute('src'),/defeat\.webp/);
    assert.equal(await page.locator('.pvp-result-content').evaluate(e=>getComputedStyle(e).animationName),'none');
    await page.locator('[data-pvp-result]').waitFor({state:'detached',timeout:5000});
    assert.deepEqual(errors,[]);console.log('PvP result browser: animated GIFs, native modal layering, Escape, Continue, reduced motion and automatic cleanup passed (1440×900 / 390×844).');
  }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
