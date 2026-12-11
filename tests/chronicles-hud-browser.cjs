'use strict';
// Actual Chronicles renderers and stylesheet cascade, with isolated presentation
// snapshots. This does not substitute for authoritative encounter integration.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http'),vm=require('node:vm');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),out=process.env.MARE_QA_DIR||path.join(require('node:os').tmpdir(),'mare-chronicles-hud-qa');
const rules=require('../chronicles-rules.js'),art=require('../item-art.js'),UI=require('../chronicles-ui.js');
const catalog=require('../item-catalog.js').create({forge:require('../forge-system.js'),prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')});
const guardian={...rules.getGuardian('benn-beckman'),xp:72000,berry:20000};
const state={id:'captain',name:'Capitão',level:1,available:true,controlled:true};
const members=[{id:'captain',name:'Capitão',level:1,ready:true,connected:true,hasPoneglyph:true},
 {id:'navigator',name:'Navegadora',level:45,ready:true,connected:true,hasPoneglyph:true},
 {id:'swordsman',name:'Espadachim',level:41,ready:true,connected:true,hasPoneglyph:true},
 {id:'medic',name:'Médica',level:40,ready:true,connected:true,hasPoneglyph:true}];
function snapshot(size,status='preparing'){
 return {catalog:[guardian],encounter:{id:'presentation-fixture',guardianId:guardian.id,leaderId:state.id,nonce:'fixture-nonce',status,members:members.slice(0,size),durationMs:65000,
  rewards:{xp:72000,berry:20000,drops:[{def:269,name:'Cápsula do Haki do Ruivo',qty:1}]}}};
}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const index=await fs.readFile(path.join(root,'index.html'),'utf8');
 const styles=[...index.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/g)].map(m=>m[0]).join('\n');
 const game=await fs.readFile(path.join(root,'game.js'),'utf8'),start=game.indexOf('  function itemIcon('),end=game.indexOf('  function drawCharacterStatusPreview',start);
 assert(start>=0&&end>start);
 const scope={itemDefs:catalog.items,potions:require('../item-catalog.js').potions,window:{MareItemArt:art},escapeHTML:value=>String(value).replaceAll('&','&amp;').replaceAll('"','&quot;')};
 vm.createContext(scope);vm.runInContext(game.slice(start,end),scope);
 function html(url){
  const inventory=url.searchParams.has('inventory'),size=Number(url.searchParams.get('size')||1),status=url.searchParams.get('status')||'preparing';
  const content=inventory?`<main id="app" class="hud-nautical"><div id="panelOverlay" class="inventory-mode pirate-hd"><div class="op-inventory-shell"><div class="op-grid">${catalog.items.slice(262,276).map((def,i)=>`<button class="op-item rarity-legendary" aria-label="${def.name}"><span class="op-item-icon">${scope.itemIcon(262+i,def.name)}</span></button>`).join('')}</div><section class="op-detail-panel">${UI.itemDetail({item:{id:'stone',def:262,qty:2},def:catalog.items[262],icon:scope.itemIcon(262,catalog.items[262].name),available:true})}</section></div></div></main>`:
   `<dialog id="chroniclesDialog" class="event-dialog chronicles-dialog" data-status="${status}" aria-labelledby="chroniclesTitle">${UI.render(UI.model(snapshot(size,status),state))}</dialog>`;
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${styles}<style>body{margin:0;background:#0d1a20;background-image:radial-gradient(ellipse at 22% 72%,#274247,#0d1a20 75%);min-height:100dvh}#app #panelOverlay.inventory-mode{position:static;padding:18px;display:block;width:min(760px,100%);margin:auto;box-sizing:border-box}#app #panelOverlay .op-inventory-shell{display:grid;grid-template-columns:minmax(0,1fr);padding:12px;gap:14px;height:auto;min-height:0}#app #panelOverlay .op-grid{display:grid;grid-template-columns:repeat(auto-fit,48px);grid-auto-rows:48px;gap:8px;height:auto;justify-content:center}#app #panelOverlay .op-detail-panel{max-width:420px;margin:auto;width:100%;box-sizing:border-box}#app{position:static;display:block;height:auto;min-height:0}</style><script src="chronicles-art.js"></script></head><body>${content}<script>const dialog=document.querySelector('dialog');if(dialog){dialog.showModal();const canvas=dialog.querySelector('canvas');window.portraitReady=MareChroniclesArt.portrait(canvas,'benn-beckman');}</script></body></html>`;
 }
 const server=http.createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://localhost');
   if(url.pathname==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html(url));return;}
   const file=path.resolve(root,'.'+decodeURIComponent(url.pathname));
   if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
   const types={'.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.json':'application/json','.woff2':'font/woff2'};
   res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(await fs.readFile(file));
  }catch{res.writeHead(404).end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:process.env.CHROMIUM_ARGS?JSON.parse(process.env.CHROMIUM_ARGS):['--no-sandbox','--disable-dev-shm-usage']});
  const page=await browser.newPage(),errors=[],missingAssets=[];page.on('pageerror',error=>errors.push(error.message));
  page.on('response',response=>{if(response.status()>=400&&/chronicles|regional-relics|regional-bosses-hd|item-229/.test(response.url()))missingAssets.push(response.url());});
  const base='http://127.0.0.1:'+server.address().port;
  const records=[];
  for(const [width,height] of [[1366,768],[390,844],[320,568],[844,390]]){
   await page.setViewportSize({width,height});
   for(const size of [1,4]){
    await page.goto(base+'/?size='+size,{waitUntil:'load'});
    await page.evaluate(async()=>{await document.fonts.ready;await window.portraitReady;await Promise.all([...document.querySelectorAll('dialog img')].map(img=>img.decode()));});
    assert.equal(await page.locator('[data-chronicles-op=start]').isEnabled(),true,'ready solo/party starts at '+width);
    const metrics=await page.locator('dialog').evaluate(el=>({box:el.getBoundingClientRect().toJSON(),horizontal:el.scrollWidth-el.clientWidth,vertical:el.scrollHeight-el.clientHeight,images:[...el.querySelectorAll('img')].map(img=>({width:img.naturalWidth,height:img.naturalHeight}))}));
    await page.evaluate(()=>document.activeElement?.blur());
    await page.screenshot({path:path.join(out,`chronicles-${size===1?'solo':'party'}-${width}x${height}.png`)});
    assert(metrics.horizontal<=1,'no horizontal clipping at '+width+': '+JSON.stringify(metrics));
    assert(metrics.vertical<=1,'compact encounter fits at '+width+'x'+height+' / '+size+': '+JSON.stringify(metrics));
    assert(metrics.box.x>=0&&metrics.box.right<=width+1&&metrics.box.y>=0&&metrics.box.bottom<=height+1,'dialog stays in viewport');
    assert(metrics.images.every(img=>img.width>0&&img.height>0),'reward and Poneglyph images decode');
    records.push({width,height,size,...metrics});
   }
  }
  for(const status of ['active','won','lost','abandoned']){
   await page.setViewportSize({width:390,height:844});await page.goto(base+'/?size=4&status='+status);
   await page.evaluate(()=>window.portraitReady);
   assert.equal(await page.locator('[data-chronicles-op=start]').count(),0,'terminal/active never offers another start');
   const action=status==='active'?'[data-chronicles-close]':'[data-chronicles-op=return]';
   await page.locator(action).first().focus();
   assert.notEqual(await page.locator(action).first().evaluate(el=>getComputedStyle(el).outlineStyle),'none','visible keyboard focus');
  }
  await page.goto(base+'/?inventory=1');
  const images=page.locator('.item-icon');await images.evaluateAll(list=>Promise.all(list.map(img=>img.decode())));
  assert.equal(await page.locator('.op-grid img').count(),14);
  assert(await images.evaluateAll(list=>list.every(img=>img.naturalWidth===128&&img.naturalHeight===128)),'all regional icons decode at 128px');
  assert.equal(await page.locator('[data-chronicles-challenge]').isEnabled(),true);
  await page.screenshot({path:path.join(out,'poneglyph-inventory-mobile.png'),fullPage:true});
  assert.deepEqual(errors,[]);assert.deepEqual(missingAssets,[],'all Chronicles assets requested by the HUD are published');
  await fs.writeFile(path.join(out,'chronicles-hud-metrics.json'),JSON.stringify(records,null,2));
  console.log('Chronicles HUD: solo and four-player Party fit four desktop/mobile viewports, 14 WebP icons decoded, terminal actions and keyboard focus passed.');
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
