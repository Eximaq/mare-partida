/* Real compositor and pixels: catches partial sail decals, transparent holes,
 * repainting the hull/rigging and clipped ships in the narrow HUD. No account. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const {PNG}=require('pngjs');
const root=path.resolve(__dirname,'..');
const assetRoot=process.env.MARE_QA_ASSET_ROOT&&path.resolve(process.env.MARE_QA_ASSET_ROOT);
const out=process.env.MARE_QA_DIR||path.join(root,'tmp/crew-sails');
const samples=[
  [[146,55],[194,52],[145,94],[194,94],[115,99]],
  [[80,32],[145,30],[65,87],[102,70],[133,68],[168,77],[39,85],[200,70]],
  [[83,28],[148,17],[68,80],[107,74],[134,65],[172,87],[41,72],[225,65]],
  [[87,42],[150,29],[201,58],[87,71],[145,60],[80,114],[112,108],[136,108],[173,125],[43,109],[241,99]],
  [[77,49],[141,29],[193,63],[75,83],[136,68],[70,128],[97,120],[124,121],[164,131],[33,108],[231,110]]
];
const shell='<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/crew-vessel.css"><style>body{margin:0;background:#14242c;color:#f6ebcc;font:16px sans-serif}#host{width:min(96vw,640px);height:380px;margin:auto}.crew-ship-scene{background:none}h1{font-size:18px;text-align:center}</style><h1>Tripulação · identidade nas velas</h1><div id="host"></div><script src="/crew-flag.js"></script><script src="/crew-vessel.js"></script><script>window.show=(stage,appearance,flag)=>{const group={flag,shipAppearance:appearance,facilities:{hull:stage}};document.querySelector("#host").innerHTML=MareCrewVessel.render(group,{flagUrl:MareCrewFlag.dataUrl(flag)});return MareCrewVessel.describe(group).hull;};</script></html>';
const mime={'.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/'){res.setHeader('Content-Type','text/html');return res.end(shell);}
  let file=path.resolve(root,'.'+decodeURIComponent(url.pathname));
  if(assetRoot&&url.pathname.startsWith('/assets/')&&file.startsWith(root+path.sep)&&!fs.existsSync(file))file=path.resolve(assetRoot,'.'+decodeURIComponent(url.pathname));
  if(!(file.startsWith(root+path.sep)||assetRoot&&file.startsWith(assetRoot+path.sep+'assets'+path.sep))||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.statusCode=404;return res.end('Not found');}
  res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
});
function pixel(image,x,y,width,height){
  const ix=Math.max(0,Math.min(image.width-1,Math.floor((x+.5)*image.width/width)));
  const iy=Math.max(0,Math.min(image.height-1,Math.floor((y+.5)*image.height/height)));
  return Array.from(image.data.subarray((iy*image.width+ix)*4,(iy*image.width+ix)*4+3));
}
async function capture(page,stage,appearance,flag){
  const hull=await page.evaluate(({stage,appearance,flag})=>show(stage,appearance,flag),{stage,appearance,flag});
  await page.locator('.crew-ship-hull').evaluate(img=>img.decode());
  await page.waitForFunction(()=>[...document.querySelectorAll('#host img')].every(img=>img.complete&&img.naturalWidth>0));
  // CSS masks are not HTMLImageElements; await the exact browser resource used.
  await page.evaluate(async()=>{const layer=document.querySelector('.crew-ship-sails');if(!layer)return;const url=getComputedStyle(layer).maskImage.match(/^url\(["']?(.*?)["']?\)$/)?.[1];if(url){const img=new Image();img.src=url;await img.decode();}});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  return {hull,png:PNG.sync.read(await page.locator('.crew-ship-vessel').screenshot({animations:'disabled'}))};
}
(async()=>{
  fs.mkdirSync(out,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  const results=[],errors=[];
  try{
    const page=await browser.newPage({viewport:{width:1100,height:800}});page.setDefaultTimeout(6000);page.on('pageerror',error=>errors.push(error.message));
    await page.goto('http://127.0.0.1:'+server.address().port+'/');
    const check=async(name,fn)=>{try{await fn();results.push({name,ok:true});}catch(error){results.push({name,ok:false,error:error.message});}};
    for(const width of [1100,390]){
      await page.setViewportSize({width,height:800});
      for(let stage=1;stage<=5;stage++)for(const appearance of ['classic','corsair','naval']){
        await check(`Full fabric identity, hull ${stage}, ${appearance}, ${width}px`,async()=>{
          const {hull,png}=await capture(page,stage,appearance,'3'.repeat(1024));
          for(const [x,y] of samples[stage-1]){
            const [r,g,b]=pixel(png,x,y,hull.width,hull.height);
            assert(r>g*1.6&&r>b*1.3,`Original fabric still visible at ${x},${y}: ${r},${g},${b}`);
          }
          const fits=await page.locator('.crew-ship-vessel').evaluate(el=>{const r=el.getBoundingClientRect(),host=document.querySelector('#host').getBoundingClientRect();return r.left>=host.left-1&&r.right<=host.right+1&&r.top>=host.top-1&&r.bottom<=host.bottom+1;});
          assert(fits,'The ship must fit its HUD without cropping or horizontal scrolling');
        });
      }
    }
    await page.setViewportSize({width:1100,height:800});
    for(let stage=1;stage<=5;stage++){
      await check(`Transparent design receives matching fabric, hull ${stage}`,async()=>{
        const flag=Array.from({length:1024},(_,i)=>i%32>=10&&i%32<=21&&i>=32*10&&i<32*22?'8':'0').join('');
        const {hull,png}=await capture(page,stage,'classic',flag);
        for(const [x,y] of samples[stage-1]){
          const [r,g,b]=pixel(png,x,y,hull.width,hull.height);
          assert(b>r*1.5&&b>g*1.2,`Transparent area did not receive the crew's blue at ${x},${y}: ${r},${g},${b}`);
        }
      });
      await check(`Hull and mast keep their artwork, hull ${stage}`,async()=>{
        const bare=await capture(page,stage,'classic','0'.repeat(1024));
        const painted=await capture(page,stage,'classic','3'.repeat(1024));
        const mast=[[175,25],[90,16],[91,12],[157,10],[151,10]][stage-1];
        for(const [x,y] of [mast,[Math.floor(bare.hull.width*.5),Math.floor(bare.hull.height*.84)],[Math.floor(bare.hull.width*.5),Math.floor(bare.hull.height*.9)]]){
          const before=pixel(bare.png,x,y,bare.hull.width,bare.hull.height),after=pixel(painted.png,x,y,bare.hull.width,bare.hull.height);
          assert(before.every((value,i)=>Math.abs(value-after[i])<=2),'Sail customization must not repaint the hull');
        }
      });
    }
    await check('Visible flag emblem keeps square proportions',async()=>{
      const flag=Array.from({length:1024},(_,i)=>i%32>=12&&i%32<20&&i>=32*8&&i<32*24?'e':'8').join('');
      await capture(page,5,'classic',flag);
      const boxes=await page.locator('.crew-ship-sail-design').evaluateAll(images=>images.map(image=>{const r=image.getBoundingClientRect();return [r.width,r.height];}));
      assert(boxes.length>=1,'The actual flag must be visible on the sail');
      for(const [w,h] of boxes)assert(Math.abs(w-h)<1,'The square flag must keep its proportions');
      await page.locator('#host').screenshot({path:path.join(out,'crew-sails-stage5-desktop.png'),animations:'disabled'});
      await page.setViewportSize({width:390,height:800});
      await page.locator('#host').screenshot({path:path.join(out,'crew-sails-stage5-mobile.png'),animations:'disabled'});
    });
    await page.setViewportSize({width:1320,height:900});
    await page.evaluate(()=>{
      const pixels=Array(1024).fill('8');
      const dot=(x,y,color='e')=>{pixels[y*32+x]=color;};
      for(let y=7;y<=19;y++)for(let x=8;x<=23;x++)if((x-15.5)**2+(y-13)**2<=55)dot(x,y);
      for(const x of [11,12,19,20])for(const y of [11,12,13])dot(x,y,'1');
      for(let y=19;y<=21;y++)for(let x=12;x<=19;x++)dot(x,y,x%2===0&&y===21?'1':'e');
      for(let x=7;x<=24;x++){dot(x,Math.round(23+(x-7)/5));dot(x,Math.round(26-(x-7)/5));}
      const flag=pixels.join(''),url=MareCrewFlag.dataUrl(flag);
      document.body.innerHTML='<main id="gallery"><header><h1>Bandeira em toda a vela</h1><p>Mesma identidade nos cinco cascos · bandeira demonstrativa</p></header><div class="gallery-ships">'+[1,2,3,4,5].map(stage=>'<section class="gallery-ship" data-stage="'+stage+'"><h2>Casco '+stage+'</h2>'+MareCrewVessel.render({flag,facilities:{hull:stage}},{flagUrl:url})+'</section>').join('')+'</div></main>';
      const style=document.createElement('style');style.textContent='#gallery{box-sizing:border-box;width:1280px;padding:24px;background:#14242c}#gallery header{text-align:center;margin-bottom:16px}#gallery h1{font-size:26px;margin:0 0 8px}#gallery p{margin:0;color:#b8bfae;font-size:15px}.gallery-ships{display:grid;grid-template-columns:repeat(6,1fr);gap:12px}.gallery-ship{position:relative;box-sizing:border-box;grid-column:span 2;height:265px;border:1px solid #bd9a553f;background:#0d1c23;border-radius:8px;padding:20px 4px 4px;overflow:hidden}.gallery-ship[data-stage="4"],.gallery-ship[data-stage="5"]{grid-column:span 3;height:360px}.gallery-ship h2{position:absolute;left:16px;top:12px;font:600 14px sans-serif;margin:0;color:#dbc485}.gallery-ship .crew-ship-scene{height:100%;width:100%}';document.head.append(style);
    });
    await page.waitForFunction(()=>[...document.querySelectorAll('#gallery img')].every(img=>img.complete&&img.naturalWidth>0));
    await page.locator('#gallery').screenshot({path:path.join(out,'crew-sails-all-hulls.png'),animations:'disabled'});
    assert.deepEqual(errors,[],'No browser errors');
  }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
  fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({results,errors},null,2));
  const failed=results.filter(row=>!row.ok);console.log(JSON.stringify({passed:results.length-failed.length,failed:failed.length,failures:failed},null,2));
  assert.equal(failed.length,0,'Crew sail checks failed');
})().catch(error=>{console.error(error);process.exitCode=1;});
