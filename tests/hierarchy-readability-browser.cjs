'use strict';
// The real renderer and stylesheet cascade must keep progression and long
// ranking identities readable without horizontal scrolling. Consultation must
// offer the existing return action, never an inert promotion action.
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),out=process.env.MARE_QA_DIR||path.join(os.tmpdir(),'hierarchy-readability');
const assetsRoot=path.resolve(process.env.MARE_ASSET_ROOT||path.join(root,'assets'));
const baseRef=process.env.MARE_HIERARCHY_BASE_REF;
const source=file=>baseRef&&['hierarchy-ui.js','rebrand-progression.css'].includes(file)?execFileSync('git',['show',`${baseRef}:${file}`],{cwd:root,encoding:'utf8'}):fs.readFileSync(path.join(root,file),'utf8');
const styles=[...source('index.html').matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/g)].map(m=>m[0]);
const html=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${styles.join('\n')}</head><body>
<div id="app" class="app-shell hud-nautical"><div id="panelOverlay" class="overlay hud-density honors-hd-mode hierarchy-hd-mode" data-ui-panel="character" role="dialog" aria-modal="true" aria-label="Hierarquia dos Mares"><div class="dialog"><header class="dialog-header"><div><small>KAIZOKU IDLE — MENU</small><h2 id="dialogTitle">Hierarquia dos Mares</h2></div><button id="closePanel" class="close-button" aria-label="Fechar janela">×</button><p id="honorsHeaderNote">Consulte as quatro facções, conheça seus patamares e acompanhe o ranking dos mares.</p></header><div id="dialogBody" class="dialog-body"></div></div></div></div>
<script src="character-catalog.js"></script><script src="ui-system.js"></script><script src="hierarchy-system.js"></script><script src="hierarchy-ui.js"></script><script>
const fixtureGame={name:'Capitão das Correntes',factionId:'pirate',hierarchyTier:5,hierarchyPlayerId:'self',level:170,displayTitles:{selected:'hierarchy-2',options:[{id:'hierarchy-2',label:'Pirata Promissor'},{id:'hierarchy-5',label:'Shichibukai'}]}};
const fixtureBoard=Array.from({length:10},(_,i)=>({player_id:i?'sailor-'+i:'self',name:i===1?'Revolucionário dos Mares Distantes':i?'Navegante da Grand Line '+i:fixtureGame.name,faction:i%3===1?'revolutionary':i%3===2?'government':'pirate',class_id:i%2?'gunner':'sword',tier:i%3===1?6:5,level:170-i,power:2540039-i*13457,portrait:''}));
window.renderHierarchyFixture=(overrides={})=>{const view={status:'ready',scope:'all',faction:'pirate',tier:5,board:fixtureBoard,promotion:{...MareHierarchy.next(5,170,4),total:15},...overrides};const body=document.querySelector('#dialogBody');body.innerHTML=MareHierarchyUI.render({game:fixtureGame,view});MareUI.upgrade(body);};renderHierarchyFixture();
</script></body></html>`;
const mime={'.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
const missing=[];
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/'){res.setHeader('Content-Type','text/html');return res.end(html);}
 const relative=decodeURIComponent(url.pathname).replace(/^\/+/,''),isAsset=relative.startsWith('assets/'),directory=isAsset?assetsRoot:root,file=path.resolve(directory,isAsset?relative.slice(7):relative);
 if(!file.startsWith(directory+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){if(url.pathname!=='/favicon.ico')missing.push(url.pathname);res.statusCode=404;return res.end('Not found');}
 res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
 if(baseRef&&['hierarchy-ui.js','rebrand-progression.css'].includes(relative))return res.end(source(relative));
 fs.createReadStream(file).pipe(res);
});
async function geometry(page){return page.evaluate(()=>{
 const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height,overflow:e.scrollWidth-e.clientWidth};};
 return {width:innerWidth,docWidth:document.documentElement.scrollWidth,dialog:box(document.querySelector('.dialog')),main:box(document.querySelector('.hierarchy-main')),board:box(document.querySelector('.hierarchy-board')),requirements:box(document.querySelector('.hierarchy-requirements')),factions:box(document.querySelector('.hierarchy-factions')),rows:[...document.querySelectorAll('.hierarchy-rank-row')].map(e=>({...box(e),name:e.querySelector('.hierarchy-row-name').textContent,power:e.querySelector('.hierarchy-row-power').textContent})),trackWords:[...document.querySelectorAll('.hierarchy-track button small')].map(e=>({text:e.textContent,height:e.getBoundingClientRect().height,line:parseFloat(getComputedStyle(e).lineHeight),visible:e.getClientRects().length>0}))};
});}
(async()=>{
 fs.mkdirSync(out,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));let browser;const errors=[],reports=[];
 try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:1440,height:900}});page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://**/*',r=>r.abort());await page.goto(`http://127.0.0.1:${server.address().port}/`);await page.locator('.hierarchy-rank-row').first().waitFor();await page.evaluate(()=>document.fonts.ready);
  for(const [width,height] of [[1440,900],[1024,768],[390,844],[320,700],[844,390]]){
   await page.setViewportSize({width,height});await page.locator('#dialogBody').evaluate(e=>e.scrollTop=0);
   const g=await geometry(page);
   if(!baseRef){
    assert.match(await page.locator('.hierarchy-board-caption').textContent(),/patente, poder e nível/);
    assert.equal(await page.locator('[data-hierarchy-tier]:visible').count(),8);
    assert.equal(await page.locator('.hierarchy-progress').getAttribute('aria-valuenow'),'4');
    assert.equal(await page.locator('.hierarchy-progress').getAttribute('aria-valuemax'),'15');
    assert.equal(await page.locator('.hierarchy-board').isVisible(),width>=1000);
   }
   await page.screenshot({path:path.join(out,`hierarchy-${width}x${height}.png`),animations:'disabled'});
   if(width<1000){
    if(!baseRef){
     await page.evaluate(()=>renderHierarchyFixture({showBoard:true}));
     assert(await page.locator('.hierarchy-board').isVisible());
     const ranking=await geometry(page);g.board=ranking.board;g.rows=ranking.rows;
    }
    await page.locator('.hierarchy-board').evaluate(e=>e.scrollIntoView({block:'start'}));await page.screenshot({path:path.join(out,`hierarchy-ranking-${width}x${height}.png`),animations:'disabled'});}
   reports.push({width,height,...g});
   await page.evaluate(()=>renderHierarchyFixture());
  }
  fs.writeFileSync(path.join(out,'geometry.json'),JSON.stringify({reports,missing,errors},null,2));
  if(baseRef){console.log(JSON.stringify({baseline:baseRef,reports,missing,errors}));return;}
  for(const g of reports){
   assert(g.docWidth<=g.width+1&&g.dialog.x>=-1&&g.dialog.right<=g.width+1,`Hierarchy stays inside ${g.width}px viewport`);
   assert(g.main.overflow<=1&&g.board.overflow<=1&&g.rows.every(r=>r.overflow<=1),`Long names and power values fit at ${g.width}px`);
   assert(g.trackWords.every(w=>!w.visible||w.height<=w.line*1.4),`Rank status words must not be split into fragments at ${g.width}px`);
  }
  await page.setViewportSize({width:1440,height:900});
  await page.evaluate(()=>renderHierarchyFixture({faction:'marine',tier:8}));
  await page.screenshot({path:path.join(out,'hierarchy-consultation.png'),animations:'disabled'});
  assert.equal(await page.locator('[data-hierarchy-promote]:visible').count(),0,'Browsing another faction must not show an inert promotion button');
  assert(await page.locator('[data-hierarchy-current]').first().isEnabled(),'Consultation keeps a return to the real character rank');
  await page.evaluate(()=>renderHierarchyFixture());
  assert(await page.locator('[data-hierarchy-promote]').isDisabled(),'Only 4 of 15 required eligible coins cannot authorize a promotion');
  assert.equal(await page.locator('.hierarchy-wallet-progress').innerText(),'4 / 15');
  await page.evaluate(()=>renderHierarchyFixture({promotion:{...MareHierarchy.next(5,170,15),total:15}}));
  assert(await page.locator('[data-hierarchy-promote]').isEnabled(),'Authoritative ready state keeps the existing promotion action available');
  const original=await page.evaluate(()=>JSON.stringify(fixtureGame));
  for(const faction of ['pirate','marine','revolutionary','government']){
   await page.evaluate(faction=>renderHierarchyFixture({faction,tier:6}),faction);
   assert.equal(await page.locator(`[data-hierarchy-faction="${faction}"]`).getAttribute('aria-pressed'),'true');
   assert.equal(await page.evaluate(()=>JSON.stringify(fixtureGame)),original,'Consultation does not mutate the character');
  }
  await page.setViewportSize({width:320,height:700});
  for(const [faction,tier] of [['pirate',7],['marine',8],['revolutionary',6],['government',7]]){
   await page.evaluate(([faction,tier])=>renderHierarchyFixture({faction,tier}),[faction,tier]);
   assert(await page.locator('.hierarchy-title-plate').evaluate(e=>{const plate=e.getBoundingClientRect(),title=e.querySelector('strong').getBoundingClientRect(),mark=e.querySelector('.rank-insignia').getBoundingClientRect();return title.left>=mark.right-1&&title.right<=plate.right+1&&title.top>=plate.top-1&&title.bottom<=plate.bottom+1;}),`Long ${faction} title fits its original plaque at 320px`);
  }
  assert.deepEqual(errors,[]);console.log('Hierarchy readability: five viewports, long ranking identities, intact promotion eligibility and read-only faction consultation.');
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1;});
