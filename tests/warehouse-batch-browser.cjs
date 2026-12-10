'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');

(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  try{
    const page=await browser.newPage({viewport:{width:1120,height:900}}),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.setContent('<div id="app"><div id="panelOverlay" class="utilities-mode hud-density"><div class="dialog"><div id="dialogBody"></div></div></div></div>');
    await page.addStyleTag({content:'body{margin:0;background:#14202b}#panelOverlay{padding:18px}#dialogBody{box-sizing:border-box}button{cursor:pointer}'});
    await page.addStyleTag({path:path.join(root,'utilities.css')});
    await page.addScriptTag({path:path.join(root,'warehouse-system.js')});
    await page.addScriptTag({path:path.join(root,'utilities-ui.js')});
    await page.evaluate(()=>{
      window.storageFixture={game:{inventory:Array.from({length:26},(_,n)=>({id:'item-'+n,def:0,label:'Espada '+String(n).padStart(2,'0'),plus:n,locked:n===0})),warehouse:[],equipment:{}},ui:MareUtilitiesUI.createState(),commits:0};
      const f=storageFixture;
      f.context={game:f.game,ui:f.ui,icon:()=>'<span class="item-icon" aria-hidden="true">⚔</span>',name:item=>item.label,rarity:()=> 'rare',onTransfer:(direction,ids)=>{
        const result=MareWarehouse.transfer(f.game,direction,ids,{commit:()=>f.commits++});
        if(result.ok){f.game=result.state;f.context.game=f.game;f.render();}
      }};
      f.render=()=>MareUtilitiesUI.renderWarehouse(document.getElementById('dialogBody'),f.context);f.render();
    });
    const chosen=id=>page.locator('[data-warehouse-side="inventory"][data-warehouse-item="item-'+id+'"]');
    assert.equal(await page.locator('.warehouse-empty').count(),0,'unused capacity must not create empty grid rows');
    assert.equal(await page.locator('[data-warehouse-page="warehouse"]').count(),0,'an empty warehouse needs an empty message, not page controls');
    assert.match(await page.locator('[data-warehouse-pane="warehouse"]').innerText(),/Seu armazém está vazio/);
    const help=page.locator('.warehouse-help summary');
    await help.focus();await help.press('Enter');
    assert.equal(await page.locator('.warehouse-help').evaluate(node=>node.open),true,'warehouse instructions open with the keyboard');
    assert.match(await page.locator('.warehouse-help').innerText(),/Itens empilhados são movidos juntos/);
    assert.match(await page.locator('.warehouse-help').innerText(),/aprimoramentos, pérolas e bloqueios/);
    await help.press('Enter');
    await chosen(0).click();await chosen(1).click();
    assert.equal(await chosen(0).getAttribute('aria-pressed'),'true','the second click preserves the first selected item');
    assert.equal(await chosen(1).getAttribute('aria-pressed'),'true');
    await chosen(1).click();assert.equal(await chosen(1).getAttribute('aria-pressed'),'false','clicking selected item deselects it');
    await page.locator('[data-warehouse-page="inventory"][data-step="1"]').click();await chosen(24).click();
    await page.locator('[data-warehouse-search="inventory"]').fill('Espada 25');await chosen(25).click();
    const store=page.locator('[data-warehouse-action="deposit"]');
    assert.match(await store.innerText(),/Guardar 3 itens/,'the transfer action names the entire selected batch, including other pages');
    assert.equal(await page.locator('[data-warehouse-page="inventory"]').count(),0,'filtered results on a single page do not need a pager');
    assert.match(await page.locator('[data-warehouse-select-page="inventory"]').innerText(),/Desmarcar resultados/);
    assert.match(await page.locator('[data-warehouse-pane="inventory"] .warehouse-selection').innerText(),/3 itens selecionados/);
    await page.evaluate(()=>{storageFixture.context.warehouseCapacity=2;storageFixture.render();});
    assert.equal(await store.isDisabled(),true,'no partial deposit when selected items exceed free slots');
    await page.evaluate(()=>{storageFixture.context.warehouseCapacity=300;storageFixture.render();});
    await store.click();
    assert.deepEqual(await page.evaluate(()=>({ids:storageFixture.game.warehouse.map(item=>item.id),commits:storageFixture.commits})),{ids:['item-0','item-24','item-25'],commits:1});
    await page.locator('[data-warehouse-search="inventory"]').fill('');
    assert.equal(await page.locator('[data-warehouse-page="inventory"]').count(),0,'23 remaining items fit on one page');
    assert.match(await page.locator('[data-warehouse-select-page="inventory"]').innerText(),/Selecionar todos/);
    await page.locator('[data-warehouse-select-page="inventory"]').click();
    assert.match(await page.locator('[data-warehouse-pane="inventory"] .warehouse-selection').innerText(),/23 itens selecionados/);
    await page.locator('[data-warehouse-clear="inventory"]').click();assert.equal(await store.isDisabled(),true);
    await page.setViewportSize({width:390,height:844});
    await chosen(1).click();await chosen(2).click();
    assert.equal(await page.locator('#dialogBody').evaluate(node=>node.scrollWidth>node.clientWidth+1),false,'batch controls fit the phone without horizontal scroll');
    for(const width of [390,320]){
      await page.setViewportSize({width,height:844});
      const targets=await page.locator('.warehouse-select-tools button,.warehouse-help summary').evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().height));
      assert(targets.every(height=>height>=44),'selection and help need usable phone touch targets at '+width+'px');
      assert.equal(await page.locator('#dialogBody').evaluate(node=>node.scrollWidth>node.clientWidth+1),false,'warehouse controls fit at '+width+'px');
    }
    await page.setViewportSize({width:390,height:844});
    if(process.env.MARE_QA_DIR){await fs.mkdir(process.env.MARE_QA_DIR,{recursive:true});await page.screenshot({path:path.join(process.env.MARE_QA_DIR,'armazem-selecao-mobile.png'),fullPage:true});}
    await store.click();
    assert.equal(await page.evaluate(()=>storageFixture.game.warehouse.length),5);
    await page.locator('[data-warehouse-side="warehouse"][data-warehouse-item="item-0"]').click();
    await page.locator('[data-warehouse-action="withdraw"]').click();
    assert.equal(await page.evaluate(()=>storageFixture.game.inventory.some(item=>item.id==='item-0')),true,'legacy single withdrawal still restores the whole item');
    assert.deepEqual(errors,[]);
    console.log('PASS warehouse batch selection, deselection, page/search persistence, capacity, atomic commit, clear, mobile and withdrawal');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
