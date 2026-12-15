'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 try{
  const page=await browser.newPage({viewport:{width:1120,height:900}}),errors=[];page.setDefaultTimeout(2000);page.on('pageerror',e=>errors.push(e.message));
  await page.setContent('<div id="app"><div id="panelOverlay" class="utilities-mode hud-density"><div class="dialog"><div id="dialogBody"></div></div></div></div>');
  await page.addStyleTag({content:'body{margin:0;background:#14202b}#panelOverlay{padding:18px}#dialogBody{box-sizing:border-box}button{cursor:pointer}'});
  await page.addStyleTag({path:path.join(root,'utilities.css')});
  for(const file of ['inventory-batch.js','warehouse-system.js','utilities-ui.js'])await page.addScriptTag({path:path.join(root,file)});
  await page.evaluate(()=>{
   const gear=(id,label=id)=>({id,def:0,label,level:1,plus:0,locked:false,obtainedAt:1});
   window.withdrawFixture={game:{inventory:Array.from({length:248},(_,i)=>gear('bag-'+i)),warehouse:Array.from({length:26},(_,i)=>gear('stored-'+i,'Espada '+String(i).padStart(2,'0'))),equipment:{}},ui:MareUtilitiesUI.createState(),commits:0};
   const f=withdrawFixture;
   f.context={game:f.game,ui:f.ui,defs:[{name:'Espada'}],icon:()=>'<span aria-hidden="true">⚔</span>',name:item=>item.label,rarity:()=> 'rare',onTransfer:(direction,ids)=>{
    const result=MareWarehouse.transfer(f.game,direction,ids,{defs:f.context.defs,commit:()=>f.commits++});
    if(result.ok){f.game=result.state;f.context.game=f.game;}f.render();
   }};f.render=()=>MareUtilitiesUI.renderWarehouse(document.querySelector('#dialogBody'),f.context);f.render();
  });
  const item=id=>page.locator('[data-warehouse-side="warehouse"][data-warehouse-item="stored-'+id+'"]'),withdraw=page.locator('[data-warehouse-action="withdraw"]');
  await item(0).click();await page.locator('[data-warehouse-page="warehouse"][data-step="1"]').click();await item(24).click();await item(25).click();
  await page.locator('[data-warehouse-search="warehouse"]').fill('25');
  assert.match(await page.locator('[data-warehouse-pane="warehouse"] .warehouse-selection').innerText(),/3 itens selecionados/,'selection must persist across pages and search');
  assert.equal(await withdraw.isDisabled(),true,'three complete items cannot enter two free slots');
  await page.locator('[data-warehouse-select-page="warehouse"]').click();
  assert.match(await withdraw.innerText(),/Retirar 2 itens/);assert.equal(await withdraw.isDisabled(),false);
  await withdraw.click();
  assert.deepEqual(await page.evaluate(()=>({moved:withdrawFixture.game.inventory.filter(i=>i.id.startsWith('stored-')).map(i=>i.id),stored:withdrawFixture.game.warehouse.length,commits:withdrawFixture.commits})),{moved:['stored-0','stored-24'],stored:24,commits:1});
  await page.evaluate(()=>{
   const f=withdrawFixture,fruit=(id,qty)=>({id,def:1,label:'Kuku-Kuku no Mi',fruitId:'akuma_kuku_kuku',rank:'E',type:'akuma_no_mi',qty,level:1,plus:0,locked:false,obtainedAt:1});
   f.context.defs.push({type:'akuma_no_mi',fruitId:'akuma_kuku_kuku',rank:'E',rarity:'common'});
   f.game.inventory=[fruit('bag-fruit',2),...f.game.inventory.slice(0,249)];f.game.warehouse=[fruit('stored-fruit-a',3),fruit('stored-fruit-b',4)];f.ui=MareUtilitiesUI.createState();f.context.ui=f.ui;f.render();
  });
  await page.locator('[data-warehouse-select-page="warehouse"]').click();
  assert.equal(await withdraw.isDisabled(),false,'full bags still accept compatible fruit stacks');await withdraw.click();
  assert.deepEqual(await page.evaluate(()=>({slots:withdrawFixture.game.inventory.length,qty:withdrawFixture.game.inventory.find(i=>i.fruitId)?.qty,stored:withdrawFixture.game.warehouse.length,commits:withdrawFixture.commits})),{slots:250,qty:9,stored:0,commits:2});
  for(const width of [390,320]){
   await page.setViewportSize({width,height:844});
   assert.equal(await page.locator('#dialogBody').evaluate(n=>n.scrollWidth>n.clientWidth+1),false,'no horizontal scroll at '+width);
   assert((await page.locator('.warehouse-select-tools button').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().height))).every(h=>h>=44));
  }
  assert.deepEqual(errors,[]);console.log('PASS warehouse batch withdrawal, capacity after fruit stacking, search/page selection and mobile targets');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
