'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright'),esbuild=require('esbuild');
const root=path.resolve(__dirname,'..'),screenshots=process.env.AWAKENING_SCREENSHOT_DIR||path.resolve(root,'..');
fs.mkdirSync(screenshots,{recursive:true});
const F=require('../forge-system.js'),A=require('../akuma-system.js');
const defs=require('../item-catalog.js').create({forge:F,akuma:A,prison:require('../prison-system.js'),haki:require('../haki-system.js'),hakiProgression:require('../haki-progression.js')}).items;
const source=fs.readFileSync(path.join(root,'game.js'),'utf8');
const between=(a,b)=>{const start=source.indexOf(a),end=source.indexOf(b,start);assert.ok(start>=0&&end>start);return source.slice(start,end);};
const controls=between('  function fusionInventoryStamp(',"  let forgeViewportKey=")+between('  function renderForge(','  let forgeOperationBusy=');
const click=source.split('\n').filter(line=>["b=e.target.closest('[data-fusion-slot-index]')","b=e.target.closest('[data-forge-pearl]')","b=e.target.closest('[data-forge-fusion-pearl]')","b=e.target.closest('[data-forge-selection]')"].some(marker=>line.includes(marker))).join('\n');
const styles=(fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/g)||[]).join('\n');
const html='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+styles+'</head><body><div id="app" class="app-shell hud-nautical"><section id="panelOverlay" class="overlay hud-density forge-hd-mode"><div class="dialog"><header class="dialog-header"><div><h2 id="dialogTitle">Forja das Correntes</h2></div></header><main id="dialogBody" class="dialog-body"></main></div></section></div></body></html>';
const server=http.createServer((req,res)=>{
 const url=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 if(url==='/__stack_test__'){res.setHeader('Content-Type','text/html;charset=utf-8');res.end(html);return;}
 const file=path.resolve(root,'.'+url);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
 res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
});
(async()=>{
 const build=await esbuild.build({stdin:{contents:"require('./inventory-batch.js');require('./forge-system.js');require('./item-art.js');require('./game-tooltips.js');require('./forge-ui.js');require('./utilities-ui.js');require('./warehouse-system.js');",resolveDir:root},bundle:true,write:false,platform:'browser',format:'iife',logLevel:'silent'});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(fs.existsSync('/tmp/chromium')?'/tmp/chromium':undefined),headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  for(const viewport of [{width:1366,height:900},{width:390,height:844}]){
   const page=await browser.newPage({viewport});page.setDefaultTimeout(4000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:'+server.address().port+'/__stack_test__');await page.addScriptTag({content:build.outputFiles[0].text});
   await page.evaluate(defs=>{
    window.itemDefs=defs;window.currentPanel='forge';window.ONLINE_GAME=null;window.forgeViewportKey='';window.forgeOutcome=null;
    window.forgeUI={tab:'fusion',fusionMode:'pearls',pearlFusionIds:Array(5).fill(null),fusionIds:Array(6).fill(null),dismantleIds:[],filters:{},pearlFilters:{},selectionOpen:true};
    const pearl=(id,qty,locked=false)=>({id,def:defs.findIndex(d=>d.pearlId==='pearl_for_1'),pearlId:'pearl_for_1',qty,level:1,plus:0,locked,obtainedAt:1});
    window.game={characterId:'captain',classId:'sword',inventory:[pearl('available',7),pearl('locked',4,true)],equipment:{},gold:1000000,materials:0,forgeVersion:5,forgeSeq:0,forgeHistory:[]};
    window.escapeHTML=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));window.fmt=String;
    window.$=id=>document.getElementById(id);
    window.forgeTarget=()=>game.equipment.weapon||null;
    window.itemBase=item=>itemDefs[item.def];
    window.getDerived=()=>({power:100,attributes:{strength:10,dexterity:10,vitality:10,intelligence:10,spirit:10}});
    window.itemIcon=(key,name='')=>'<img src="'+MareItemArt.path(key,itemDefs[key])+'" alt="'+escapeHTML(name)+'">';
    window.renderPanel=()=>renderForge($('dialogBody'));
   },defs);
   await page.addScriptTag({content:controls+"\n$('dialogBody').addEventListener('click',function(e){let b;"+click+"});renderPanel();"});
   const tile=page.locator('[data-forge-fusion-pearl="pearl_for_1"]');
   for(let n=0;n<3;n++)await tile.click();
   assert.match(await tile.innerText(),/4 livres · 3 nos slots/);assert.match(await tile.innerText(),/4 bloqueadas/);
   assert.equal(await page.locator('[data-fusion-material-id="available"]').count(),3);
   await page.screenshot({path:path.join(screenshots,'stack_forge_'+(viewport.width>760?'desktop':'mobile')+'.png')});
   if(viewport.width<=760)await page.locator('[data-forge-selection]').click();
   await page.locator('[data-fusion-slot-index="1"]').click();
   assert.equal(await page.locator('[data-fusion-material-id="available"]').count(),2);assert.match(await tile.innerText(),/5 livres · 2 nos slots/);
   if(viewport.width<=760)await page.locator('[data-forge-selection]').click();
   for(let n=0;n<3;n++)await tile.click();
   if(viewport.width<=760)await page.locator('[data-forge-selection]').click();
   assert.equal(await page.locator('[data-forge-action="fuse"]').isDisabled(),false);
   assert.equal(await page.evaluate(()=>{const result=MareForge.execute(game,{type:'fuse',expectedSeq:game.forgeSeq,itemIds:forgeUI.pearlFusionIds},itemDefs,()=>0,100);if(!result.ok)return false;game=result.state;renderPanel();return true;}),true);
   assert.deepEqual(await page.evaluate(()=>[game.inventory.find(i=>i.id==='available').qty,game.inventory.find(i=>i.id==='locked').qty,game.inventory.filter(i=>i.pearlId==='pearl_for_2').reduce((n,i)=>n+MareInventoryBatch.quantity(i),0)]),[2,4,1]);
   await page.evaluate(()=>{game.equipment.weapon=MareForge.normalizeItem({id:'gear',def:1,level:1,plus:0,locked:false,rarity:'uncommon',obtainedAt:1},itemDefs);forgeUI.tab='imbue';forgeUI.socket=0;forgeUI.pearlItemId='available';renderPanel();});
   assert.equal(await page.locator('[data-forge-pearl="available"] b').innerText(),'×2');
   assert.equal(await page.evaluate(()=>{const result=MareForge.execute(game,{type:'imbue',expectedSeq:game.forgeSeq,itemId:'gear',pearlItemId:'available',socket:0},itemDefs,()=>0,100);if(!result.ok)return false;game=result.state;renderPanel();return true;}),true);
   assert.equal(await page.locator('[data-forge-pearl="available"] b').innerText(),'×1');
   // The actual warehouse renderer and transfer rule agree when all slots are used.
   await page.evaluate(()=>{
    const def=itemDefs.findIndex(d=>d.kind==='xp-boost'),base={def,level:1,plus:0,locked:false,rarity:itemDefs[def].rarity};
    game={inventory:[{...base,id:'incoming',qty:3,origin:'Missão'}],warehouse:[{...base,id:'stored',qty:2,origin:'Compra'},...Array.from({length:299},(_,n)=>({id:'gear-'+n,def:0}))],equipment:{}};
    window.warehouseUI=MareUtilitiesUI.createState();warehouseUI.inventory.selected=['incoming'];
    $('panelOverlay').className='overlay hud-density utilities-mode';$('dialogTitle').textContent='Armazém';
    window.drawWarehouse=()=>MareUtilitiesUI.renderWarehouse($('dialogBody'),{game,ui:warehouseUI,defs:itemDefs,icon:itemIcon,name:i=>itemDefs[i.def].name,rarity:i=>i.rarity,onTransfer(direction,id){const result=MareWarehouse.transfer(game,direction,id,{defs:itemDefs});if(!result.ok)throw Error(result.error);game=result.state;drawWarehouse();}});
    drawWarehouse();
   });
   assert.equal(await page.locator('[data-warehouse-action="deposit"]').isDisabled(),false);
   await page.locator('[data-warehouse-action="deposit"]').click();
   assert.equal(await page.locator('[data-warehouse-item="incoming"] .warehouse-quantity').innerText(),'×5');
   assert.deepEqual(await page.evaluate(()=>[game.inventory.length,game.warehouse.length,game.warehouse.find(i=>i.id==='incoming').qty]),[0,300,5]);
   assert.deepEqual(errors,[]);await page.close();
  }
  console.log('PASS: real desktop/mobile forge selects units, removes one slot, fuses five, imbues one, preserves locked stacks and deposits into compatible full warehouse.');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{if(server.listening)server.close();console.error(error.stack);process.exitCode=1;});
