'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '..');
const out = process.env.MARE_QA_DIR || '/tmp/kaizoku-trade-qa';
const css = [...fs.readFileSync(path.join(root, 'index.html'), 'utf8').matchAll(/<link[^>]*href="([^"?]+\.css)"[^>]*>/g)].map(m => m[1]).filter(f => fs.existsSync(path.join(root, f)));
if (!css.includes('trade-compact.css')) css.push('trade-compact.css');
const html = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' + css.map(f => '<link rel="stylesheet" href="/' + f + '">').join('') + '<style>body{margin:0;background:#151e24}#app{width:100vw;height:100dvh}#chat{display:none}#panelOverlay{position:fixed;inset:0;display:flex;align-items:center;justify-content:center}.hidden{display:none!important}</style><div id="app" class="hud-nautical"><button id="socialMenuTrigger">Social</button><section id="panelOverlay" class="overlay hud-density" role="dialog" aria-modal="true"><div class="dialog"><header class="dialog-header"><h2 id="dialogTitle">Inventário</h2><button id="closePanel" class="close-button" aria-label="Fechar">×</button></header><div id="dialogBody" class="dialog-body"><label>Filtrar <input id="inventoryDraft"></label></div></div></section><section id="chat"><div class="chat-tabs"></div><div id="gameLog"></div><form id="chatForm"><input id="chatInput"></form></section></div>';
(async () => {
  fs.mkdirSync(out, {recursive: true});
  const bundled = process.env.CHROME_PATH;
  const browser = await chromium.launch({executablePath: bundled, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage']});
  try {
    const page = await browser.newPage({viewport: {width: 1366, height: 900}});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('https://kaizoku.test/**', async route => {
      const pathname = decodeURIComponent(new URL(route.request().url()).pathname);
      if (pathname === '/') return route.fulfill({contentType: 'text/html', body: html});
      const file = path.join(root, pathname);
      if (file.startsWith(root + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) return route.fulfill({path: file});
      return route.fulfill({status: 204, body: ''});
    });
    await page.goto('https://kaizoku.test/');
    await page.addScriptTag({path: path.join(root, 'ui-system.js')});
    await page.addScriptTag({path: path.join(root, 'hud-context-help.js')});
    await page.addScriptTag({path: path.join(root, 'inventory-controls.js')});
    await page.addScriptTag({path: path.join(root, 'social-ui.js')});
    await page.evaluate(() => {
      const overlay = document.getElementById('panelOverlay'), body = document.getElementById('dialogBody');
      MareInventoryControls.mount({body,bag:()=>[]});
      window.fixture = {pending: true, active: false, accepted: 0};
      const trade = () => window.fixture.active ? {id:'browser-trade',status:'active',initiatorId:'sender',targetId:'receiver',partnerName:'Navegante A',offerVersion:0,ownItems:[],peerItems:[],ownLocked:false,peerLocked:false,ownConfirmed:false,peerConfirmed:false} : null;
      window.social = MareSocialUI.create({
        body, chat: document.getElementById('chat'), available:()=>true, canWrite:()=>true, selfId:()=> 'receiver', selfName:()=> 'Navegante B',
        className:()=>'', faction:()=>'', item:item=>item, category:()=> 'materials', draw(){}, alert(){}, mailReceived(){},
        read:async ({view}) => view === 'badge' ? {activeTradeId: fixture.active?'browser-trade':null, incomingInvites: fixture.pending?[{id:'browser-trade',kind:'trade',name:'Navegante A'}]:[]} : {trade:trade(),invites:[],history:[],eligibleItems:[{id:'stack',name:'Livro',qty:9,level:1,rarity:'common'},{id:'second',name:'Livro B',qty:2,level:1,rarity:'common'}]},
        command:async(action,payload)=>{if(action==='trade.offer')fixture.submitted=payload;if(action==='trade.respond'&&payload.accept){fixture.pending=false;fixture.active=true;fixture.accepted++;}return {};},
        openPanel:()=>{overlay.classList.add('social-mode');overlay.dataset.uiPanel='social-trade';body.dataset.view='social-trade';document.getElementById('dialogTitle').textContent='Trocas';overlay.classList.remove('hidden');social.open('trade');},
      });
      document.getElementById('closePanel').onclick=()=>{social.close();overlay.classList.add('hidden');};
      social.start();
    });
    await page.waitForSelector('.activity-invite-card');
    await page.evaluate(() => MareUI.syncModals());
    assert.equal(await page.locator('[data-answer="yes"]').evaluate(el => !!el.closest('[inert]')), false, 'the invitation must remain usable while a regular HUD is open');
    await page.locator('[data-answer="yes"]').click();
    await page.waitForSelector('.trade-desk-active');
    assert.equal(await page.evaluate(() => fixture.accepted), 1);
    await page.locator('#socialInventorySearch').fill('rascunho');
    await page.evaluate(() => social.refreshBadge());
    assert.equal(await page.locator('#socialInventorySearch').inputValue(), 'rascunho');
    assert.equal(await page.locator('#socialInventorySearch').evaluate(el => document.activeElement===el), true);
    await page.locator('[data-hud-help="tradeCompactHelp"]').hover();
    await page.waitForSelector('#hudContextHelp:not([hidden])');
    assert.match(await page.locator('#hudContextHelp').innerText(), /só ocorre depois que os dois confirmam/);
    await page.keyboard.press('Escape');
    await page.screenshot({path:path.join(out, 'trade-active-desktop.png')});
    await page.locator('#socialInventorySearch').fill('');
    const offer=page.locator('[data-social-action="offer-add"][data-social-id="stack"]');
    await offer.click({button:'right',timeout:4500});
    await page.locator('.kz-item-menu button').first().click({timeout:3000});
    for(const [choice,qty] of [['half','4'],['all','9'],['one','1']]){
      await page.locator('[data-trade-qty="'+choice+'"]').click({timeout:3000});
      assert.equal(await page.locator('#socialTradeQuantity').inputValue(),qty);
    }
    await page.locator('[data-social-action="offer-close"]').click();
    await page.locator('[data-social-action="offer-select"]').click();
    await offer.click();await page.locator('[data-social-id="second"]').click();
    assert.equal(await page.locator('.trade-stock [aria-pressed=true]').count(),2);
    assert.equal(await page.evaluate(()=>fixture.submitted),undefined);
    await page.locator('[data-social-action="offer-review"]').click();
    await page.locator('[data-trade-qty="half"]').click();
    await page.locator('.trade-quantity .social-primary').click();
    await page.waitForFunction(()=>fixture.submitted?.quantity===4,null,{timeout:3500});
    assert.equal(await page.evaluate(()=>fixture.submitted.itemId),'stack');
    assert.equal(await page.locator('.trade-stock [aria-pressed=true]').count(),1);
    await page.locator('[data-social-action="offer-select"]').click();
    // Confirmations still own focus and block the game and incoming invite tray.
    await page.evaluate(() => {
      fixture.pending=true;
      const dialog=document.createElement('div');dialog.className='confirmation-overlay';dialog.style.cssText='position:fixed;inset:0;z-index:9999';dialog.innerHTML='<div class="confirmation-card"><button>Confirmar compra</button></div>';document.body.append(dialog);
      MareUI.syncModals();
    });
    assert.equal(await page.locator('#app').evaluate(el=>el.inert), true, 'confirmation stays sovereign');
    await page.evaluate(() => {document.querySelector('.confirmation-overlay').remove();fixture.active=false;fixture.pending=false;social.open('trade');MareUI.syncModals();});
    await page.waitForSelector('.trade-desk-idle');
    const desktop = await page.locator('#panelOverlay > .dialog').boundingBox();
    assert(desktop.width <= 522 && desktop.height < 400, 'idle trade must fit its short content');
    await page.screenshot({path:path.join(out, 'trade-idle-desktop.png')});
    const measurements=[];
    for (const viewport of [{width:390,height:844},{width:844,height:390}]) {
      await page.setViewportSize(viewport);
      for (const active of [false,true]) {
        await page.evaluate(active => {fixture.active=active;social.open('trade');}, active);
        await page.waitForSelector(active?'.trade-desk-active':'.trade-desk-idle');
        const layout=await page.evaluate(()=>{const n=document.querySelector('#panelOverlay > .dialog'),r=n.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,viewportWidth:innerWidth,viewportHeight:innerHeight,overflow:document.documentElement.scrollWidth>innerWidth+1};});
        assert.equal(layout.overflow,false);
        assert(layout.x>=-1&&layout.y>=-1&&layout.x+layout.width<=viewport.width+1&&layout.y+layout.height<=viewport.height+1,JSON.stringify(layout));
        measurements.push({viewport,active,...layout});
        await page.screenshot({path:path.join(out, 'trade-'+(active?'active':'idle')+'-'+viewport.width+'x'+viewport.height+'.png')});
      }
    }
    assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(out,'measurements.json'),JSON.stringify({desktop,measurements,errors},null,2));
    console.log(JSON.stringify({desktop,measurements,errors,screenshots:out}));
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
