'use strict';
// Scoped UI regression with production rules, DOM renderers and CSS. Art is a
// fixture placeholder; combat/economy remain covered by their dedicated tests.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),os=require('node:os');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),source=fs.readFileSync(path.join(root,'game.js'),'utf8');
const out=process.env.MARE_QA_DIR||path.join(os.tmpdir(),'mare-character-controls');
function extract(name){const start=new RegExp('  (?:async )?function '+name+'\\(').exec(source);assert(start,name);const next=source.slice(start.index+start[0].length).search(/\n  (?:async )?function /);return source.slice(start.index,start.index+start[0].length+next);}
const stylesheet=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(m=>m[1]);
const scripts=['berry-costs.js','forge-system.js','inventory-batch.js','visual-completo.js','loot-automation.js','loot-automation-ui.js','prison-system.js','voyage-ui.js','ui-system.js'];
const fixture=`
const $=id=>document.getElementById(id),escapeHTML=MareUI.escape,itemDefs=[{name:'Livro',kind:'haki-book',slot:'consumable'}];
let game={inventory:Array.from({length:51},(_,i)=>({id:'item-'+i,def:0,level:1,plus:0,qty:1})),equipment:{}};
const inventorySelection={active:true,ids:new Set(game.inventory.map(i=>i.id))},rarityNames=Object.fromEntries(Object.entries(MareForge.rarity).map(([id,r])=>[id,r.name])),itemRarity=item=>item.rarity||'common';
const ONLINE_GAME=null;
${['batchPlan','batchButton','batchToolbar','compactHudHelp'].map(extract).join('\n')}
let lootSettings={action:'dismantle',minPotential:80,rarities:['common']},lootSaved=null;
const prisonGame={inventory:[],equipment:{},impelDown:{version:1,cleared:40,day:'2026-12-11',dailyStart:30,dailyCleared:29,claimed:[],pendingClaims:[],options:{autoAdvance:false,pauseBeforeBoss:true}}};
function show(mode){
 const panel=$('panelOverlay'),body=$('dialogBody');panel.className='overlay hud-density '+(mode==='inventory'?'inventory-mode pirate-hd':'voyage-mode voyage-hd-mode');panel.dataset.uiPanel=mode==='loot'?'map':mode;
 if(mode==='inventory'){$('dialogTitle').textContent='Inventário';body.innerHTML='<div class="op-inventory-shell ui-hd"><div class="op-body-grid"><section class="op-panel op-character-panel"></section><section id="inventory-bag" class="hd-frame op-panel op-bag-panel">'+batchToolbar(game.inventory.map(item=>({id:item.id,item})))+'</section><section class="op-panel op-detail-panel"></section></div></div>';}
 if(mode==='loot'){$('dialogTitle').textContent='Mapa do Arquipélago';body.innerHTML='<div class="voyage-destination-actions">'+MareLootAutomationUI.render(lootSettings)+'</div>';MareLootAutomationUI.bind(body,{getSettings:()=>lootSettings,onSave:async settings=>{lootSettings=settings;lootSaved=settings;return true;}});}
 if(mode==='prison'){$('dialogTitle').textContent='Impel Down';body.innerHTML=MareVoyageUI.prison({system:MarePrison,game:prisonGame,floor:30,enemy:{floor:30,type:'marine',name:'Guarda de teste'}});}
}
window.controlsFixture={show,select:count=>{inventorySelection.ids=new Set(game.inventory.slice(0,count).map(i=>i.id));show('inventory');},saved:()=>lootSaved,prison:()=>({can30:MarePrison.canEnter(prisonGame,30),can29:MarePrison.canEnter(prisonGame,29),can40:MarePrison.canEnter(prisonGame,40)}),pending:()=>{Object.assign(prisonGame.impelDown,{pendingClaimsAuthoritative:true,pendingClaims:[{floor:40,day:'2026-12-09',quantity:2}]});show('prison');}};
show('inventory');`;
const html=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${stylesheet.map(src=>'<link rel="stylesheet" href="/'+src+'">').join('')}<style>body{margin:0}#app{display:block}#panelOverlay{display:flex}#dialogBody{min-height:0}.dialog-header{display:flex;justify-content:space-between}#dialogTitle{margin:0}</style></head><body><div id="app" class="app-shell hud-nautical"><div id="panelOverlay" class="overlay hud-density"><section class="dialog"><div class="dialog-header"><div><small>KAIZOKU IDLE · MENU</small><h2 id="dialogTitle"></h2></div><button type="button" id="closePanel" class="close-button" aria-label="Fechar janela">×</button></div><div id="dialogBody" class="dialog-body"></div></section></div></div>${scripts.map(src=>'<script src="/'+src+'"></script>').join('')}<script src="/fixture.js"></script></body></html>`;
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname==='/'){res.setHeader('content-type','text/html');return res.end(html);}
 if(pathname==='/fixture.js'){res.setHeader('content-type','text/javascript');return res.end(fixture);}
 const filename=pathname.slice(1);
 if(stylesheet.includes(filename)||scripts.includes(filename)){res.setHeader('content-type',filename.endsWith('.css')?'text/css':'text/javascript');return res.end(fs.readFileSync(path.join(root,filename)));}
 if(pathname.startsWith('/assets/')||pathname.startsWith('/icones_menu_pirata/')){res.setHeader('content-type','image/svg+xml');return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle cx="16" cy="16" r="12" fill="#c8a15e"/></svg>');}
 res.writeHead(404);res.end();
});
const visibleFit=async locator=>locator.evaluate(el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;});
(async()=>{
 fs.mkdirSync(out,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||process.env.CHROME_PATH||undefined,headless:true,args:['--no-sandbox']});
 try{for(const [width,height] of [[1366,768],[390,844],[320,740]]){
  const page=await browser.newPage({viewport:{width,height}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port+'/');
  await page.screenshot({path:path.join(out,'sale-limit-'+width+'.png')});
  assert(await page.locator('[data-batch="sell"]').isDisabled());assert(await visibleFit(page.locator('.batch-sale-limit')),'sale limit must be visible at '+width);
  await page.evaluate(()=>controlsFixture.select(50));assert(await page.locator('[data-batch="sell"]').isEnabled());assert.equal(await page.locator('.batch-sale-limit').count(),0);
  await page.evaluate(()=>controlsFixture.show('loot'));await page.locator('[data-loot-settings-toggle]').click();
  const potential=page.getByRole('spinbutton',{name:'Potencial mínimo do equipamento para guardar, em porcentagem'});assert.equal(await potential.inputValue(),'80');assert(await visibleFit(potential),'potential must fit '+width);
  await page.screenshot({path:path.join(out,'equipment-potential-'+width+'.png')});await potential.fill('75');await page.locator('[data-loot-save]').click();
  await page.waitForFunction(()=>controlsFixture.saved()?.minPotential===75);assert.deepEqual(await page.evaluate(()=>controlsFixture.saved()),{action:'dismantle',minPotential:75,rarities:['common']});
  await page.evaluate(()=>controlsFixture.show('prison'));assert.deepEqual(await page.evaluate(()=>controlsFixture.prison()),{can30:true,can29:false,can40:false});
  assert(await page.getByRole('button',{name:'Entrar no andar 30',exact:true}).isEnabled());
  const text=await page.locator('.prison-floor-list').innerText();assert.match(text,/Recorde: 40/);assert.match(text,/Reinício diário: andar 30/);
  assert.match(await page.locator('[data-prison-floor="1"]').innerText(),/Fora do ciclo/);
  assert.match(await page.locator('[data-prison-milestone="1"]').innerText(),/Em outro ciclo/);
  await page.screenshot({path:path.join(out,'prison-daily-'+width+'.png')});
  assert(await visibleFit(page.locator('[data-prison-enter]')),'daily next floor button must fit '+width);
  await page.screenshot({path:path.join(out,'prison-daily-'+width+'.png')});
  await page.evaluate(()=>controlsFixture.pending());const claimAll=page.getByRole('button',{name:'Resgatar tudo (2)',exact:true});
  assert(await visibleFit(claimAll),'pending claim count must fit '+width);assert.equal(await page.locator('[data-prison-claim]').count(),1);
  assert.match(await page.locator('.prison-pending-list').innerText(),/2× Caixa de Pérolas/);
  await page.screenshot({path:path.join(out,'prison-pending-'+width+'.png')});assert.deepEqual(errors,[]);await page.close();
 }process.stdout.write('PASS: sale 51→50, equipment potential save, daily Impel 40→30 and multi-day rewards at 1366, 390 and 320 px\n');}
 finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;server.close();});
