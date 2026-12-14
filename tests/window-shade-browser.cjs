'use strict';
// Compare both styles on the same running game, camera and item. Do not gate
// correctness on absolute frame rates from a shared headless runner.
const assert = require('node:assert/strict');
require('./inventory-refresh.test.cjs');
const {profile,installProbes,instrument}=require('./inventory-profile.cjs');
const {chromium} = require('playwright');

(async()=>{
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_PATH});
  try {
    const page = await browser.newPage({viewport:{width:1366,height:768}});
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.addInitScript(installProbes);
    await page.route('**/ui-system.js*',async route=>{
      const response=await route.fetch();
      const body=instrument(await response.text(),['syncModals','upgrade'],'  root.MareUI={');
      await route.fulfill({response,body});
    });
    await page.route('**/game.js*',async route=>{
      const response=await route.fetch();
      const source=(await response.text()).replace('function presentGameWorld(){',
        'function presentGameWorld(){if(["oldCadence","fullMapRate"].includes(window.inventoryQA.skip))return presentWorld();')
        .replace('function refreshCoveredHUD(){','function refreshCoveredHUD(){if(window.inventoryQA.skip==="oldCadence")return updateUI();');
      const body=instrument(source,['frame','renderPanel','renderInventory','updateUI','tick',
        'inventoryEntries','getDerived','drawWorld','renderPortrait','drawInventoryAvatar','refreshInventoryComparison',
        'selectInventoryItem'],'  window.__mareDiagnostics=').replace('  window.__mareDiagnostics=',
        '  window.shadeQA={get game(){return game},openPanel,showConfirmation,closePanel,defs:itemDefs,newItem};\n  window.__mareDiagnostics=');
      await route.fulfill({response,body});
    });
    await page.goto(process.env.MARE_TEST_URL||'http://127.0.0.1:8123/');
    await page.waitForFunction(()=>window.shadeQA&&__mareDiagnostics().lobby96.state==='ready',null,{timeout:90000});
    await page.fill('#characterName','Nauta');
    for(const selector of ['#nextToClass','#nextToAppearance','#createCharacter','[data-confirm-accept]'])
      await page.click(selector);
    await page.waitForFunction(()=>shadeQA.game&&!document.querySelector('.confirmation-overlay'));
    await page.evaluate(()=>document.querySelector('[data-kaizoku-guide="skip"]')?.click());
    await page.evaluate(()=>{
      const q=shadeQA;
      q.game.inventory.push({...q.game.equipment.weapon,id:'compare-qa',plus:2});
      q.openPanel('inventory');
    });
    const panel=page.locator('#panelOverlay');
    const shade=el=>el.evaluate(node=>getComputedStyle(node).backgroundColor);
    const dim='rgba(0, 0, 0, 0.7)',clear='rgba(0, 0, 0, 0)';
    const item=page.locator('.op-grid [data-item="compare-qa"]').first();
    await item.waitFor();
    await item.evaluate(el=>el.click());
    await page.mouse.move(0,0);
    assert.equal(await shade(panel),dim);
    assert.deepEqual(await page.evaluate(()=>['#panelOverlay','.op-inventory-shell','#inventory-detail']
      .map(sel=>getComputedStyle(document.querySelector(sel)).backdropFilter)),['none','none','none']);

    // Disable only the three new dimmer rules for the baseline, keeping all
    // earlier themes, geometry and the live game loop unchanged. Restore in finally.
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
    async function compare(name){
      const result=await page.evaluate(async()=>{
        const sheet=[...document.styleSheets].find(s=>s.href?.includes('hud-glass.css'));
        const rules=[...sheet.cssRules].filter(rule=>rule.selectorText?.includes('data-window-shade')
          ||rule.selectorText?.includes('data-window-open')
          ||(rule.selectorText?.includes('dialog::backdrop')&&rule.selectorText.includes('.confirmation-overlay')));
        const saved=rules.map(rule=>rule.style.cssText);
        const frames=[[],[]],filters=[];
        const tick=()=>new Promise(requestAnimationFrame);
        try{
          for(const variant of [0,1,1,0]){
            rules.forEach((rule,i)=>{rule.style.cssText=variant?saved[i]:'';});
            const start=await tick();
            while((await tick())-start<450){}
            filters[variant]=['#panelOverlay','.op-inventory-shell','#gameTooltip','.confirmation-overlay']
              .map(sel=>{const el=document.querySelector(sel);return el?getComputedStyle(el).backdropFilter:null;});
            const t0=await tick();
            let t=t0;
            while(t-t0<1600){
              const next=await tick();
              frames[variant].push(next-t);
              t=next;
            }
          }
        }finally{rules.forEach((rule,i)=>{rule.style.cssText=saved[i];});}
        return frames.map((d,i)=>({
          fps:+(1000*d.length/d.reduce((a,b)=>a+b,0)).toFixed(2),
          p95ms:+d.sort((a,b)=>a-b)[Math.ceil(.95*d.length)-1].toFixed(2),
          count:d.length,filters:filters[i]
        }));
      });
      console.log('WINDOW_PERF',name,JSON.stringify({original:result[0],overlay:result[1]}));
      assert.match(result[0].filters[0],/blur/);
      assert.equal(result[1].filters[0],'none');
    }
    await compare('inventory');
    await item.hover();
    await page.locator('#gameTooltip .with-comparison').waitFor({timeout:5000});
    assert.equal(await page.locator('#gameTooltip').evaluate(el=>getComputedStyle(el).backdropFilter),'none');
    await compare('comparison');
    await page.mouse.move(0,0);
    await page.evaluate(()=>shadeQA.showConfirmation('Teste','Apenas visual',()=>false,'Confirmar',false));
    assert.equal(await shade(panel),clear);
    assert.equal(await shade(page.locator('.confirmation-overlay')),dim);
    await compare('confirmation');
    await page.click('[data-confirm-cancel]');
    assert.equal(await shade(panel),dim);
    assert.deepEqual(errors,[]);
    await profile(page,cdp);
    assert.deepEqual(errors,[]);
  } finally {
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
