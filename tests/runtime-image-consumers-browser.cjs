'use strict';
// Uses the shipped CSS and images; no game state or generated replacement art.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {createServer}=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const output=process.env.MARE_QA_DIR||path.join(os.tmpdir(),'mare-runtime-images');
const scene='assets/skypiea/celestial-island/scene-4k';
const settings='assets/ui/hud-icons/settings.webp';
const allowed=new Set(['voyage-hd.css',scene+'.avif',scene+'.webp',settings]);
const fixture=mode=>`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/voyage-hd.css?mode=${mode}">
<body style="margin:0;background:#07131d;color:#e6c580"><main id="app">
<section id="panelOverlay" class="voyage-hd-mode"><section data-region="skypiea">
<div class="voyage-map" style="width:calc(100vw - 32px);height:70vh"></div>
</section></section><button type="button" aria-label="Configurações" style="margin:16px;background:#122736;border:1px solid #e6c580;padding:8px">
<img src="/${settings}" width="32" height="32" alt=""></button></main>`;

(async()=>{
  await fs.mkdir(output,{recursive:true});
  const server=createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,'http://qa.invalid'),file=url.pathname.slice(1);
      if(!file){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(fixture(url.searchParams.get('mode')||'native'));return;}
      if(!allowed.has(file)){res.writeHead(404);res.end();return;}
      let body=await fs.readFile(path.join(root,file));
      if(file==='voyage-hd.css'&&url.searchParams.get('mode')==='unsupported-type'){
        // Exercise native image-set type selection in the same browser without
        // pretending a network failure is an unsupported codec.
        body=body.toString().replaceAll("type('image/avif')","type('image/x-qa-unsupported')");
      }
      res.setHeader('Content-Type',({'.css':'text/css; charset=utf-8','.avif':'image/avif','.webp':'image/webp','.svg':'image/svg+xml'})[path.extname(file)]);
      res.setHeader('Cache-Control','public, max-age=3600');res.end(body);
    }catch{res.writeHead(404);res.end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));let browser;
  try{
    browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||process.env.CHROME_PATH});
    const origin='http://127.0.0.1:'+server.address().port;
    for(const [mode,extension] of [['native','avif'],['unsupported-type','webp']]){
      const context=await browser.newContext({viewport:{width:1440,height:900}});
      const page=await context.newPage(),requested=[],responses=[],errors=[];
      page.on('request',request=>{const name=new URL(request.url()).pathname;if(name.startsWith('/'+scene))requested.push(name);});
      page.on('response',response=>{if(new URL(response.url()).pathname.startsWith('/'+scene))responses.push(response);});
      page.on('pageerror',error=>errors.push(error.message));
      await page.goto(origin+'/?mode='+mode,{waitUntil:'networkidle'});
      assert.deepEqual([...new Set(requested)],['/'+scene+'.'+extension],mode+' chooses only its supported representation');
      assert.equal(responses.length,1);
      assert.equal(responses[0].status(),200);
      assert.equal(responses[0].headers()['content-type'],'image/'+extension);
      const decoded=await page.evaluate(async asset=>{
        const image=new Image();image.src=asset;await image.decode();
        return {width:image.naturalWidth,height:image.naturalHeight};
      },'/'+scene+'.'+extension);
      assert.deepEqual(decoded,{width:4096,height:2731});
      const icon=await page.locator('button img').evaluate(img=>({complete:img.complete,width:img.naturalWidth,height:img.naturalHeight}));
      assert.deepEqual(icon,{complete:true,width:96,height:96});
      for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
        await page.setViewportSize(viewport);
        const bounds=await page.locator('.voyage-map').evaluate(node=>node.getBoundingClientRect().toJSON());
        assert(bounds.width>0&&bounds.height>0);
        assert(bounds.left>=0&&bounds.right<=viewport.width,'background remains within the viewport');
        await page.screenshot({path:path.join(output,mode+'-'+viewport.width+'.png')});
      }
      assert.deepEqual(errors,[]);await context.close();
    }
    console.log('Runtime images: native AVIF, unsupported-type WebP fallback, 4096×2731 decoding and illustrated WebP passed (1440×900 / 390×844).');
  }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
