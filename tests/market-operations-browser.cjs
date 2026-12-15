'use strict';
// Real Mercado DOM/event regression. Only server responses and command transport
// are controlled. Layout/assets use the separate market-grid/browser consumers.
// MARE_MARKET_UI_ROOT permits an identical run against a baseline checkout.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),os=require('node:os');
const {chromium}=require('playwright');
const root=path.resolve(process.env.MARE_MARKET_UI_ROOT||path.join(__dirname,'..'));
const fixture=fs.readFileSync(path.join(__dirname,'helpers/market-operations-fixture.js'),'utf8');
const out=path.resolve(process.env.MARE_QA_DIR||path.join(os.tmpdir(),'mare-market-operations'));
const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6jR0AAAAASUVORK5CYII=','base64');
const html=`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:14px sans-serif}button,input,select,summary{min-height:32px}img{max-width:20px}.market-tabs{display:flex;gap:5px}.market-operation-row,.market-record{padding:8px;border-bottom:1px solid #ccc}.market-item-title{margin:0}.market-operation-identity small,.market-operation-amount{display:block}.market-operation-help>p{max-width:40ch}dialog{max-width:480px}dialog::backdrop{background:#0005}</style><div id="body"></div><dialog id="confirm"><h2 id="confirmTitle"></h2><p id="confirmBody"></p><button id="cancelConfirm">Cancelar</button><button id="acceptConfirm">Confirmar</button></dialog><script>window.MareCharacterCatalog={classNames:{sword:'Espadachim'}};</script><script src="/market-online-ui.js"></script><script src="/fixture.js"></script></html>`;
const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname==='/'){res.setHeader('content-type','text/html');return res.end(html);}
  if(pathname==='/fixture.js'){res.setHeader('content-type','text/javascript');return res.end(fixture);}
  if(pathname==='/market-online-ui.js'){res.setHeader('content-type','text/javascript');return res.end(fs.readFileSync(path.join(root,'market-online-ui.js')));}
  if(pathname.startsWith('/assets/')){res.setHeader('content-type','image/png');return res.end(image);}
  res.writeHead(404);res.end();
});
const action=(page,name,id)=>page.locator(`[data-market-action="${name}"]${id===undefined?'':`[data-market-id="${id}"]`}`);
const next=page=>page.locator('[data-market-action="operation-next"],[data-market-action="next"]');
const prev=page=>page.locator('[data-market-action="operation-prev"],[data-market-action="prev"]');
const names=page=>page.locator('article .market-item-title:visible').allTextContents();
const ready=page=>page.waitForFunction(()=>document.querySelector('.market-scroll')?.getAttribute('aria-busy')==='false');
async function tab(page,view){
  if(['sales','purchases','offers'].includes(view)&&!await page.locator('.market-deals').count())await action(page,'tab','deals').click();
  await action(page,'tab',view).click();await page.locator(`[data-market-view="${view}"]`).waitFor();await ready(page);}
async function confirmed(page){await page.locator('#confirm[open]').waitFor();return page.locator('#confirmBody').innerText();}
async function accept(page){const count=await page.evaluate(()=>marketFixture.writes.length);await page.locator('#acceptConfirm').click();await page.waitForFunction(n=>marketFixture.writes.length===n+1,count);await ready(page);return page.evaluate(()=>marketFixture.writes.at(-1));}
async function cancel(page){const before=await page.evaluate(()=>marketFixture.writes.length);await page.locator('#cancelConfirm').click();assert.equal(await page.evaluate(()=>marketFixture.writes.length),before,'Cancel must not dispatch a command');}
async function pageOneLastSlice(page){
  for(let guard=0;guard<30;guard++){
    const visible=await names(page);
    if(visible.some(name=>name.includes('Registro 24')))return;
    await next(page).click();await ready(page);
  }
  assert.fail('The 24th record is unreachable');
}
async function reveal(page,detail,legacy){
  const button=action(page,'operation-detail',detail);
  if(await button.count())await button.click();
  else if(legacy)await page.locator(legacy).click();
}
const cases=[
  ['one-deals-tab-keeps-real-views-and-keyboard-focus',async page=>{
    const main=page.locator('.market-tabs [data-market-action="tab"]');
    assert.deepEqual(await main.allTextContents(),['Mercado','Anunciar','Negociações','Câmbio','Poupança']);
    await action(page,'tab','deals').click();await ready(page);
    assert.deepEqual(await page.locator('.market-deals button').allTextContents(),['Vendas','Compras','Propostas']);
    for(const id of ['sales','purchases','offers']){
      await tab(page,id);
      assert.equal(await page.locator('.market-tabs [aria-pressed=true]').textContent(),'Negociações');
      assert.equal(await page.locator('.market-deals [aria-pressed=true]:focus').getAttribute('data-market-id'),id);
    }
    assert(!await page.evaluate(()=>marketFixture.reads.some(x=>x.view==='deals')||marketFixture.writes.length));
    await tab(page,'market');assert.equal(await page.locator('.market-deals').count(),0);
  }],
  ['approved-market-and-announce-commands',async page=>{
    await action(page,'select','direct').click();
    assert.deepEqual(await page.evaluate(()=>marketFixture.writes),[],'Selecting an item must not buy it');
    await action(page,'buy','direct').click();assert.match(await confirmed(page),/19\.000 Berry/);await cancel(page);
    await action(page,'buy','direct').click();assert.deepEqual(await accept(page),{kind:'market_buy',listingId:'direct',version:3,amount:19000});
    await tab(page,'inventory');
    const form=page.locator('[data-market-form="publish"]');
    await form.locator('[name="price"]').fill('10019');
    await form.locator('button[type="submit"]').click();
    assert.match(await confirmed(page),/1\.001 Berry/);assert.match(await confirmed(page),/9\.018 Berry/);
    assert.deepEqual(await accept(page),{kind:'market_publish',itemId:'item-90',mode:'direct',quantity:1,hours:24,feeBps:1000,currency:'berry',price:10019});
  }],
  ['secondary-help-replaces-general-help-and-closes-with-escape',async page=>{
    await action(page,'help').click();
    assert.equal(await page.getByRole('heading',{name:'Como negociar',exact:true}).count(),1);
    await tab(page,'inventory');
    assert.equal(await page.getByRole('heading',{name:'Como negociar',exact:true}).count(),1,'Mercado/Anunciar preserve their existing help behavior');
    await tab(page,'offers');
    assert.equal(await page.getByRole('heading',{name:'Como negociar',exact:true}).count(),0,'General help leaked into a secondary tab without its close control');
    const help=page.locator('.market-operation-help'),toggle=help.locator('summary');
    await toggle.click();assert(await help.evaluate(node=>node.open),'Contextual help did not open');
    await toggle.press('Escape');assert(!(await help.evaluate(node=>node.open)),'Escape did not close contextual help');
    assert(await toggle.evaluate(node=>document.activeElement===node),'Closing help must return focus to its control');
  }],
  ['compact-histories-preserve-all-server-pages',async page=>{
    for(const view of ['offers','sales','purchases']){
      await tab(page,view);const visited=new Set(),forward=[];
      for(let guard=0;guard<40;guard++){
        const rows=await names(page);assert(rows.length>0&&rows.length<=4,`${view}: compact page must not expose all 24 records at once`);
        rows.forEach(name=>visited.add(name.match(/Registro \d+/)?.[0]));forward.push(rows);
        if(await next(page).isDisabled())break;
        await next(page).click();await ready(page);
      }
      assert.deepEqual([...visited].sort(),Array.from({length:29},(_,i)=>'Registro '+String(i+1).padStart(2,'0')));
      const backward=[];
      for(let guard=0;guard<40;guard++){
        backward.push(await names(page));if(await prev(page).isDisabled())break;await prev(page).click();await ready(page);
      }
      assert.deepEqual(backward,forward.slice().reverse(),`${view}: reverse navigation must not skip records`);
      const reads=await page.evaluate(v=>marketFixture.reads.filter(r=>r.view===v),view);
      assert(reads.some(r=>r.params.page===2));assert(reads.every(r=>!('pageSize' in r.params)),'Do not send unsupported pageSize to the strict server schema');
    }
  }],
  ['pending-page-click-does-not-skip-first-records',async page=>{
    await tab(page,'offers');await pageOneLastSlice(page);
    await page.evaluate(()=>marketFixture.hold('offers',2));
    await next(page).click();await page.waitForFunction(()=>marketFixture.waiting()===1);
    // Native click respects disabled state. A second quick click must not alter
    // the local offset while the authoritative page is still being fetched.
    await next(page).evaluate(button=>button.click());
    await page.evaluate(()=>marketFixture.release());await ready(page);
    assert.match((await names(page))[0],/Registro 25/,'Pending navigation skipped the beginning of server page 2');
  }],
  ['late-page-response-does-not-replace-new-tab',async page=>{
    await tab(page,'offers');await pageOneLastSlice(page);await next(page).click();await ready(page);
    assert.match((await names(page))[0],/Registro 25/);
    await page.evaluate(()=>marketFixture.hold('offers',1));
    await prev(page).click();await page.waitForFunction(()=>marketFixture.waiting()===1);
    await tab(page,'purchases');await page.evaluate(()=>marketFixture.release());await ready(page);
    assert.equal(await page.locator('.market-shell').getAttribute('data-market-view'),'purchases');
    assert.match((await names(page))[0],/Registro 01/,'Restore-last offset leaked into another tab');
  }],
  ['resize-after-tab-change-keeps-navigation-contiguous',async page=>{
    await tab(page,'sales');await page.setViewportSize({width:1440,height:850});await page.waitForTimeout(150);
    await tab(page,'offers');assert.equal((await names(page)).length,4);
    await page.setViewportSize({width:900,height:850});await page.waitForTimeout(150);
    const before=await names(page);await next(page).click();const after=await names(page);
    assert(!before.some(name=>after.includes(name)),'Resize used a stale render limit and repeated a record on Next');
  }],
  ['editing-survives-keyboard-resize',async page=>{
    await tab(page,'offers');await reveal(page,'offer:proposal-1');
    const input=page.locator('[data-market-form="offer-update"][data-market-id="proposal-1"] [name="amount"]');
    await input.fill('23');await page.setViewportSize({width:390,height:640});await page.waitForTimeout(150);
    assert.equal(await input.inputValue(),'23');
    await page.locator('[data-market-form="offer-update"][data-market-id="proposal-1"] button[type="submit"]').click();
    assert.match(await confirmed(page),/23 Kairoseki/);
    assert.deepEqual(await accept(page),{kind:'market_offer',listingId:'listing-1',version:3,amount:23,proposalId:'proposal-1',proposalVersion:4});
  }],
  ['legacy-currency-remains-berry-in-all-histories',async page=>{
    await page.evaluate(()=>{
      marketFixture.legacyCurrency();
      delete marketFixture.db.offers[0].listing.currency;
      delete marketFixture.db.sales[0].currency;
      delete marketFixture.db.purchases[0].currency;
      delete marketFixture.db.purchases[0].listing.currency;
    });
    for(const [view,amount] of [['offers','2.800 Berry'],['sales','1.000 Berry'],['purchases','19.000 Berry']]){
      await tab(page,view);const row=page.locator('article').first();
      assert((await row.innerText()).includes(amount),`${view}: missing legacy Berry value ${amount}`);
      assert(!(await row.innerText()).includes('undefined'),`${view}: undefined currency exposed to the player`);
      const icon=row.locator('.market-operation-amount img');
      if(await icon.count())assert((await icon.first().getAttribute('src')).includes('berry'),`${view}: legacy Berry uses the Kairoseki image`);
    }
  }],
  ['proposal-net-mixed-wallet-and-mail-preserved',async page=>{
    await tab(page,'sales');await reveal(page,'sale:own-0','.market-proposals summary');
    await action(page,'accept','received').click();
    const text=await confirmed(page);assert.match(text,/10\.019 Berry/);assert.match(text,/1\.502 Berry/);assert.match(text,/8\.517 Berry/);
    await cancel(page);await action(page,'reject','received').click();
    assert.deepEqual(await accept(page),{kind:'market_reject',listingId:'own-0',version:3,proposalId:'received',proposalVersion:5});
    await action(page,'collect-all').click();assert.match(await confirmed(page),/18\.000 Berry/);assert.match(await confirmed(page),/81 Kairoseki/);
    assert.deepEqual(await accept(page),{kind:'market_collect_all'});
    await tab(page,'purchases');await action(page,'mail','mail-0').click();assert.deepEqual(await page.evaluate(()=>marketFixture.mail),['mail-0']);
  }],
  ['exchange-and-savings-retain-command-contracts',async page=>{
    await tab(page,'exchange');const select=action(page,'exchange-select','exchange-peer');if(await select.count())await select.click();
    const trade=page.locator('[data-market-form="exchange-accept"]');await trade.locator('[name="lots"]').fill('3');await trade.locator('button[type="submit"]').click();
    assert.match(await confirmed(page),/2\.250 Berry/);assert.match(await confirmed(page),/3 Kairoseki/);
    assert.deepEqual(await accept(page),{kind:'exchange_accept',listingId:'exchange-peer',version:6,lots:3});
    const create=action(page,'exchange-panel','create');if(await create.count())await create.click();
    const publish=page.locator('[data-market-form="exchange-publish"]');await publish.locator('[name="offered"]').selectOption('kairoseki');await publish.locator('[name="give"]').fill('20');await publish.locator('[name="want"]').fill('500000');await publish.locator('button[type="submit"]').click();
    assert.match(await confirmed(page),/20 Kairoseki/);assert.match(await confirmed(page),/500\.000 Berry/);await cancel(page);
    await tab(page,'savings');const withdrawal=action(page,'savings-mode','withdraw');if(await withdrawal.count())await withdrawal.click();
    const form=page.locator('[data-market-form="savings-withdraw"]');await form.locator('[name="amount"]').fill('40');await form.locator('button[type="submit"]').click();
    assert.match(await confirmed(page),/72 horas corridas/);assert.match(await confirmed(page),/deixa de render/);
    assert.deepEqual(await accept(page),{kind:'savings_withdraw',amount:40});
  }],
];
(async()=>{
  fs.mkdirSync(out,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  const results=[];
  try{
    for(const [name,run] of cases){
      const page=await browser.newPage({viewport:{width:1440,height:900},timezoneId:'America/Sao_Paulo'}),errors=[];
      page.setDefaultTimeout(5000);page.on('pageerror',error=>errors.push(error.message));
      try{
        await page.goto('http://127.0.0.1:'+server.address().port+'/');await ready(page);await run(page);assert.deepEqual(errors,[]);
        results.push({name,passed:true});console.log('PASS '+name);
      }catch(error){results.push({name,passed:false,error:error.message,errors});console.error('FAIL '+name+': '+error.message);}
      finally{await page.close();}
    }
  }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
  const report={root,cases:results,passed:results.every(row=>row.passed)};
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify({passed:report.passed,cases:results.length,out}));
  if(!report.passed)process.exitCode=1;
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
