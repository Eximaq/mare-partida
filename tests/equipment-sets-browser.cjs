'use strict';
// The real set renderer and item-tooltip consumer must reflect equipped catalog
// pieces, cumulative thresholds, accessible states, and narrow-panel geometry.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const os=require('node:os');
const path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const out=process.env.MARE_QA_DIR||path.join(os.tmpdir(),'equipment-sets-qa');
const assetsRoot=path.resolve(process.env.MARE_ASSET_ROOT||path.join(root,'assets'));
const catalog=require('../item-catalog.js').create({forge:require('../forge-system.js'),prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')});
const index=fs.readFileSync(path.join(root,'index.html'),'utf8');
const styles=[...index.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/g)].map(match=>match[0]);
if(!styles.some(style=>style.includes('equipment-sets.css'))&&fs.existsSync(path.join(root,'equipment-sets.css')))styles.push('<link rel="stylesheet" href="equipment-sets.css">');
const optional=['equipment-sets.js','equipment-sets-ui.js'].filter(file=>fs.existsSync(path.join(root,file))).map(file=>'<script src="'+file+'"></script>').join('');
const fixtureItems=catalog.items.map((def,id)=>({name:def.name,slot:def.slot,kind:def.kind,type:def.type,icon_path:def.icon_path,rarity:def.rarity,id}));
const html=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${styles.join('\n')}
<style>body{margin:0;background:#0b1116}.sets-qa-layout{display:grid;grid-template-columns:minmax(0,320px) minmax(0,280px);gap:20px;max-width:650px;margin:32px auto;padding:16px;color:#edf0ed;font:13px/1.45 var(--glass-type,system-ui)}.sets-qa-panel{min-width:0;padding:14px;border:1px solid #6c5c3f;border-radius:8px;background:#15191c}.sets-qa-title{margin:0 0 12px;font:650 18px/1.25 var(--glass-type,system-ui);color:#e4ce96}.sets-qa-item{display:flex;align-items:center;gap:10px;margin-bottom:14px}.sets-qa-item img{width:50px;height:50px;object-fit:contain;image-rendering:pixelated}.sets-qa-item strong{color:#b7a2ce}.sets-qa-item small{display:block;color:#a4adb4}.sets-qa-tooltip{min-width:0;border:1px solid #5b605a;border-radius:8px;background:#10171d}.sets-qa-tooltip .game-tooltip-grid{width:100%}.sets-qa-layout #inventorySetSummary{margin-top:12px}@media(max-width:600px){.sets-qa-layout{grid-template-columns:minmax(0,1fr);margin:0;padding:12px;gap:12px}}</style></head><body><div id="app" class="hud-nautical"><main class="sets-qa-layout"><section id="inventory-detail" class="sets-qa-panel"><h1 class="sets-qa-title">Detalhes do item</h1><div id="itemHeading"></div><div id="setDetails"></div><div id="inventorySetSummary"></div></section><aside class="sets-qa-tooltip" id="tooltipPreview" aria-label="Prévia do tooltip"></aside></main></div>
<script src="ui-system.js"></script><script src="game-tooltips.js"></script>${optional}<script>
window.defs=${JSON.stringify(fixtureItems).replaceAll('<','\\u003c')};
window.renderFixture=function(count,index=129,first=129,slots=['head','coat','gloves','belt','legs','boots','cloak']){
 const equipment={};
 for(let n=0;n<count;n++)equipment[slots[n]]={id:'equipped-'+n,def:first+n};
 const item={id:'viewed-item',def:index,catalogId:178,setId:'horizonte-final'},def=defs[index];
 const ui=window.MareEquipmentSetsUI;window.fixtureState={item,equipment};
 document.querySelector('#itemHeading').innerHTML='<div class="sets-qa-item"><img alt="" src="'+def.icon_path+'"><div><strong>'+def.name+'</strong><small>Equipamento · Nível 5</small></div></div>';
 document.querySelector('#setDetails').innerHTML=ui?.itemHTML(item,equipment,defs)||'';
 document.querySelector('#inventorySetSummary').innerHTML=ui?.summary(equipment,defs)||'';
 document.querySelector('#tooltipPreview').innerHTML='<div id="gameTooltip" class="game-tooltip" style="position:static;max-width:100%;width:100%;pointer-events:auto">'+MareTooltips.itemHTML({name:def.name,rarity:def.rarity,rarityName:'Raro',gear:true,level:5,showLevel:true,stats:{defense:4},equipmentSet:ui?.itemModel(item,equipment,defs)})+'</div>';
};renderFixture(1);
</script></body></html>`;
const mime={'.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/'){res.setHeader('Content-Type','text/html');return res.end(html);}
 const relative=decodeURIComponent(url.pathname).replace(/^\/+/,''),isAsset=relative.startsWith('assets/');
 const directory=isAsset?assetsRoot:root,file=path.resolve(directory,isAsset?relative.slice(7):relative);
 if(!file.startsWith(directory+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.statusCode=404;return res.end('Not found');}
 res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
});
function contrast(foreground,background){
 const luminance=color=>{const rgb=color.match(/[\d.]+/g).slice(0,3).map(value=>{const n=Number(value)/255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;});return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;};
 const a=luminance(foreground),b=luminance(background);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
}
(async()=>{
 fs.mkdirSync(out,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;const errors=[];
 try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:920,height:900}});page.on('pageerror',error=>errors.push(error.message));
  await page.route('https://**/*',route=>route.abort());await page.goto('http://127.0.0.1:'+server.address().port+'/');await page.evaluate(()=>document.fonts.ready);
  assert.equal(await page.locator('#setDetails [data-equipment-set]').count(),1,'Inventory item details must show its canonical equipment set and equipped count');
  for(const [count,active] of [[1,0],[4,2],[7,3]]){
   await page.evaluate(count=>renderFixture(count),count);
   const block=page.locator('#setDetails [data-equipment-set]');
   assert.equal(await block.getAttribute('data-equipment-set'),'corsario-das-mares','Forged instance setId/catalogId cannot override the canonical def');
   assert((await block.textContent()).includes('Corsário das Marés'));
   assert((await block.locator('.equipment-set-count').textContent()).includes(count+'/7'));
   assert.equal(await block.locator('.equipment-set-bonus').count(),3,'All cumulative milestones remain visible');
   assert.equal(await block.locator('.equipment-set-bonus[data-active="true"]').count(),active);
   assert.equal(await block.locator('.equipment-set-bonus[data-active="false"]').count(),3-active);
   assert.deepEqual(await block.locator('.equipment-set-threshold').allTextContents(),['2/7','4/7','7/7']);
   assert.deepEqual(await block.locator('.equipment-set-status').allTextContents(),count===1?['Requer 2 peças','Requer 4 peças','Requer 7 peças']:count===4?['Ativo','Ativo','Requer 7 peças']:['Ativo','Ativo','Ativo']);
   const colors=await block.evaluate(el=>[...el.querySelectorAll('.equipment-set-bonus')].map(row=>({active:row.dataset.active,color:getComputedStyle(row).color,italic:getComputedStyle(row).fontStyle,background:getComputedStyle(el).backgroundColor})));
   assert(colors.every(row=>row.italic==='italic'),'Every active/inactive bonus uses italic reading text');
   assert(colors.every(row=>contrast(row.color,row.background)>=4.5),'Bonus annotations remain legible on the dark panel');
   if(count===4)assert.notEqual(colors[0].color,colors[2].color,'Active and inactive bonuses retain distinct colors');
   assert.equal(await page.locator('#tooltipPreview [data-equipment-set]').count(),1,'The real tooltip consumer includes the set block');
   assert.equal(await page.locator('#tooltipPreview .equipment-set-bonus[data-active="true"]').count(),active,'Tooltip uses the same equipped progress');
   assert.equal(await page.locator('#inventorySetSummary .equipment-sets-summary').count(),active?1:0,'Only equipped sets with active bonuses enter the summary');
   const pieces=block.locator('details');await pieces.locator('summary').focus();await page.keyboard.press('Enter');
   assert.equal(await pieces.getAttribute('open'),'','Piece list is keyboard-expandable');
   assert.equal(await pieces.locator('[data-set-piece]').count(),7,'Canonical set contains seven named pieces');
   assert.equal(await pieces.locator('[data-set-piece][data-equipped="true"]').count(),count);
   assert.equal(await pieces.locator('[data-set-piece][data-equipped="false"]').count(),7-count);
   await pieces.locator('summary').press('Enter');
   await page.screenshot({path:path.join(out,'equipment-set-'+count+'-of-7.png'),animations:'disabled'});
  }
  await page.setViewportSize({width:390,height:844});await page.evaluate(()=>renderFixture(4));
  const overflow=await page.evaluate(()=>({page:document.documentElement.scrollWidth-innerWidth,blocks:[...document.querySelectorAll('[data-equipment-set]')].map(el=>el.scrollWidth-el.clientWidth)}));
  assert(overflow.page<=1&&overflow.blocks.every(value=>value<=1),'Set details and tooltips fit mobile without horizontal scrolling');
  await page.screenshot({path:path.join(out,'equipment-set-mobile.png'),animations:'disabled'});
  for(const [count,active] of [[1,0],[2,1],[3,2]]){
   await page.evaluate(count=>renderFixture(count,276,276,['necklace','ring','charm']),count);
   const block=page.locator('#setDetails [data-equipment-set]');
   assert.equal(await block.getAttribute('data-equipment-set'),'passos-sabaody');
   assert.equal(await block.locator('.equipment-set-count').textContent(),count+'/3');
   assert.deepEqual(await block.locator('.equipment-set-threshold').allTextContents(),['2/3','3/3']);
   assert.equal(await block.locator('.equipment-set-bonus[data-active="true"]').count(),active);
   assert.equal(await block.locator('.equipment-set-vocation').textContent(),'Favorece: Assassino');
   assert.equal(await page.locator('#tooltipPreview .equipment-set-vocation').textContent(),'Favorece: Assassino');
   assert.equal(await page.locator('#tooltipPreview .equipment-set-bonus[data-active="true"]').count(),active);
   const pieces=block.locator('details');await pieces.locator('summary').focus();await page.keyboard.press('Enter');
   assert.equal(await pieces.getAttribute('open'),'');
   assert.equal(await pieces.locator('[data-set-piece]').count(),3);
   assert.equal(await pieces.locator('[data-set-piece][data-equipped="true"]').count(),count);
   const bounds=await page.evaluate(()=>({page:document.documentElement.scrollWidth-innerWidth,blocks:[...document.querySelectorAll('[data-equipment-set]')].map(el=>el.scrollWidth-el.clientWidth)}));
   assert(bounds.page<=1&&bounds.blocks.every(value=>value<=1),'Three-piece sets and their class guidance fit mobile');
   await page.screenshot({path:path.join(out,'accessory-set-'+count+'-of-3-mobile.png'),animations:'disabled'});
  }
  await page.evaluate(()=>{
   const equipment={head:{id:'head',def:129},coat:{id:'coat',def:130},necklace:{id:'necklace',def:276},ring:{id:'ring',def:277},charm:{id:'charm',def:278}};
   document.querySelector('#inventorySetSummary').innerHTML=MareEquipmentSetsUI.summary(equipment,defs);
  });
  const combinedSummary=page.locator('#inventorySetSummary .equipment-sets-summary');
  assert.equal(await combinedSummary.locator('summary > span').textContent(),'2');
  await combinedSummary.locator('summary').press('Enter');
  const combinedText=await combinedSummary.textContent();
  assert(combinedText.includes('Corsário das Marés')&&combinedText.includes('Passos de Sabaody'));
  assert(combinedText.includes('2/7')&&combinedText.includes('3/3'));
  assert(combinedText.includes('de Destreza'),'The active summary describes the attribute bonus');
  await page.screenshot({path:path.join(out,'clothing-and-accessory-sets-mobile.png'),animations:'disabled'});
  await page.evaluate(()=>renderFixture(7,1));
  assert.equal(await page.locator('#setDetails [data-equipment-set],#tooltipPreview [data-equipment-set]').count(),0,'A non-set item cannot acquire a set through spoofed instance fields');
  const mixed=await page.evaluate(()=>{
   const equipment={head:{id:'a',def:129},coat:{id:'b',def:130},gloves:{id:'c',def:138},belt:{id:'d',def:139}};
   return MareEquipmentSetsUI.summary(equipment,defs);
  });
  assert(mixed.includes('Corsário das Marés')&&mixed.includes('Peregrino de Alabasta'),'Mixed equipped sets retain separate active summaries');
  await page.evaluate(()=>{document.querySelector('#setDetails').innerHTML=MareEquipmentSetsUI.itemHTML({def:129},null,defs);});
  const unknown=page.locator('#setDetails [data-equipment-set]');
  assert.equal(await unknown.getAttribute('data-set-count'),'','Public inspection without complete equipment has no equipped count');
  assert.equal(await unknown.locator('.equipment-set-count').textContent(),'7 peças');
  assert.equal(await unknown.locator('[data-active="true"]').count(),0,'Unknown equipment cannot claim any active bonus');
  assert.deepEqual(await unknown.locator('.equipment-set-status').allTextContents(),['Requer 2 peças','Requer 4 peças','Requer 7 peças']);
  assert.deepEqual(errors,[],'Real set renderer and tooltip run without JavaScript errors');
  console.log(JSON.stringify({status:'passed',thresholds:['1/7','4/7','7/7','1/3','2/3','3/3'],combinedSets:true,mobile:'390x844',screenshots:out},null,2));
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
