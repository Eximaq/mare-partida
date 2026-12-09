'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const root=path.resolve(__dirname,'..');
const F=require('../forge-system.js'),UI=require('../forge-ui.js');
require('../game-tooltips.js');
const defs=[
 {name:'Mosquete dos Faróis',slot:'weapon',type:'pistol',attack:10,defense:2,hp:20,rarity:'rare',icon_path:'assets/ui/items-hd/4.png'},
 {id:'laugh-tale-star',name:'Estrela de Laugh Tale',kind:'forge-booster',forgeEffect:'success',slot:'consumable',rarity:'legendary',icon_path:'assets/ui/items-hd/laugh-tale-star.png'},
 {id:'kairoseki-anchor',name:'Âncora de Kairoseki',kind:'forge-booster',forgeEffect:'protection',slot:'consumable',rarity:'epic',icon_path:'assets/ui/items-hd/kairoseki-anchor.png'},
];
const E=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const css=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/g)].map(m=>m[0]).join('\n');
function fixture(url){
 globalThis.innerWidth=Number(url.searchParams.get('width')||1366);globalThis.innerHeight=Number(url.searchParams.get('height')||768);
 const g=F.migrate({characterId:'owner',level:20,classId:'pistol',gold:1000000,materials:1000,equipment:{weapon:{id:'gear',def:0,level:20,plus:5,locked:false}},inventory:[{id:'star',def:1,qty:2,level:1,plus:0,locked:false},{id:'anchor',def:2,qty:2,level:1,plus:0,locked:false}]},defs);
 const ui={tab:'upgrade',...(url.searchParams.has('star')?{successItemId:'star'}:{}),...(url.searchParams.has('anchor')?{protectionItemId:'anchor'}:{})};
 const view=UI.render({game:g,defs,item:g.equipment.weapon,ui,derive:()=>({power:2791}),icon:(key,name)=>`<img class="item-icon" src="${key==='material'?'assets/ui/items-hd/material.png':defs[key]?.icon_path||''}" alt="${E(name)}">`,escapeHTML:E,fmt:x=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:0}).format(x)});
 return `<!doctype html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">${css}<style>body{margin:0;background:#10212a}</style></head><body><div id="app" class="app-shell hud-nautical"><div id="panelOverlay" class="overlay hud-density forge-hd-mode" role="dialog" aria-modal="true"><div class="dialog"><div class="dialog-header"><div><h2>Forja das Correntes</h2></div><button class="close-button">×</button></div><div id="dialogBody" class="dialog-body">${view}</div></div></div></div><script src="/ui-system.js"></script><script src="/hud-context-help.js"></script><script>MareUI.upgrade(document.getElementById('panelOverlay'));</script></body></html>`;
}
(async()=>{
 const server=http.createServer((request,response)=>{
  const url=new URL(request.url,'http://localhost');
  if(url.pathname==='/fixture'){response.setHeader('content-type','text/html');response.end(fixture(url));return;}
  const file=path.join(root,decodeURIComponent(url.pathname));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){response.statusCode=404;response.end();return;}
  response.setHeader('content-type',({'.css':'text/css','.js':'application/javascript','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');
  fs.createReadStream(file).pipe(response);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/tmp/chromium',args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:1366,height:768},reducedMotion:'reduce'});
  const url='http://127.0.0.1:'+server.address().port+'/fixture';
  await page.goto(url);
  assert.equal(await page.locator('[data-forge-booster]').count(),2,'two usable booster slots exist');
  assert.equal(await page.locator('.forge-booster-help[data-hud-help]').count(),2,'empty slots have corner help');
  assert.equal(await page.locator('.forge2-chance strong').innerText(),'62%');
  const help=page.locator('.forge-booster-help').first();
  const corner=await help.boundingBox(),slot=await page.locator('[data-forge-booster=success]').boundingBox();
  assert.ok(corner.x+corner.width<=slot.x+slot.width+3&&corner.y+corner.height<=slot.y+27,'help stays small inside the slot corner');
  await help.hover();assert.equal(await page.locator('#hudContextHelp').isVisible(),true,'hover reveals effect');
  await help.click();assert.equal(await help.getAttribute('aria-expanded'),'true','click pins effect for touch');
  assert.match(await page.locator('#hudContextHelp').innerText(),/Estrela de Laugh Tale[\s\S]*100%/);
  await page.keyboard.press('Escape');
  await page.goto(url+'?star=1&anchor=1');
  assert.equal(await page.locator('.forge2-chance strong').innerText(),'100%');
  assert.equal(await page.locator('[data-forge-booster=success]').getAttribute('aria-pressed'),'true');
  assert.match(await page.locator('.forge-booster-note').innerText(),/Âncora.*preservada/);
  await page.goto(url+'?anchor=1');
  assert.match(await page.locator('.forge2-risk').innerText(),/mantém.*\+5/);
  const preview=await page.locator('.forge2-preview').boundingBox(),supplements=await page.locator('.forge-upgrade-supplements').boundingBox();
  assert.ok(supplements.y>=preview.y+preview.height-1,'slots sit below the preview');
  assert.ok(Math.abs(supplements.x-preview.x)<2,'slots share the right preview column');
  for(const [width,height] of [[1366,768],[1024,768],[390,844],[360,640],[844,390]]){
   await page.setViewportSize({width,height});
   await page.goto(url+'?anchor=1&width='+width+'&height='+height);
   const action=page.locator('[data-forge-action=upgrade]');
   const bounds=await action.boundingBox();
   assert.ok(bounds.y>=0&&bounds.y+bounds.height<=height,'upgrade button remains visible: '+width+'x'+height);
   assert.equal(await page.locator('.forge2-layout').evaluate(e=>e.scrollWidth<=e.clientWidth+1),true,'no horizontal overflow');
   if(process.env.MARE_FORGE_EVIDENCE&&[1366,390].includes(width)){
    fs.mkdirSync(process.env.MARE_FORGE_EVIDENCE,{recursive:true});
    await page.screenshot({path:path.join(process.env.MARE_FORGE_EVIDENCE,'forge-boosters-'+width+'.png')});
   }
  }
  console.log('Forge booster UI: two slots, hover/touch help, real chance/protection and five viewport layouts passed.');
 }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
