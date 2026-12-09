'use strict';
// Catches a return to horizontal listing rows, clipped mobile cards, or selection
// that loses keyboard focus, changes prices/currency, or submits a purchase.
// Run with NODE_PATH for Playwright and CHROME_PATH when Chromium is external.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {chromium} = require('playwright');

const root = path.resolve(__dirname, '..');
const out = process.env.MARE_QA_DIR || path.join(os.tmpdir(), 'market-grid-qa');
const baseRef = process.env.MARE_GRID_BASE_REF;
const baselineFiles = ['market-online-ui.js', 'market-online-ui.css', 'rebrand-social.css', 'game-tooltips.js'];
const assetsRoot = path.resolve(process.env.MARE_ASSET_ROOT || path.join(root, 'assets'));
const source = file => baseRef && baselineFiles.includes(file)
  ? execFileSync('git', ['show', `${baseRef}:${file}`], {cwd:root, encoding:'utf8'})
  : fs.readFileSync(path.join(root, file), 'utf8');
const index = source('index.html');
const styles = [...index.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/g)].map(match => match[0]);
assert(styles.length > 0, 'Use the stylesheet cascade from the real index.html');
const catalog = require('../item-catalog.js').create({
  forge:require('../forge-system.js'), prison:require('../prison-system.js'),
  haki:require('../haki-system.js'), akuma:require('../akuma-system.js'),
  hakiProgression:require('../haki-progression.js'),
});
const hostileName = 'Adaga <img src=x onerror="window.__marketInjected=true">';
const now = new Date().toISOString();
const expiresAt = new Date(Date.now() + 27 * 60 * 60 * 1000).toISOString();
const examples = [
  ['direct-berry', 152, 'direct', 'berry', 4000, null],
  ['auction-berry', 164, 'auction', 'berry', 2500, 6500],
  ['direct-kairoseki', 150, 'direct', 'kairoseki', 20, null],
  ['auction-kairoseki', 165, 'auction', 'kairoseki', 7, null],
  ['boots', 169, 'direct', 'berry', 4000, null],
  ['katana', 67, 'direct', 'berry', 120000, null],
  ['nodachi', 68, 'auction', 'berry', 13000, null],
  ['hostile', 71, 'direct', 'berry', 999, null],
];
const listings = examples.map(([id, catalogId, mode, currency, amount, buyNow]) => {
  const def = catalog.items[catalogId];
  return {
    id, mode, currency, quantity:1, status:'active', version:1, feeBps:1000,
    directPrice:mode === 'direct' ? amount : null, minOffer:mode === 'auction' ? amount : null,
    buyNow, highestOffer:null, createdAt:now, expiresAt,
    seller:{id:'seller', name:id === 'hostile' ? '<b data-market-injected>Rosa</b>' : 'Rosa dos Ventos'},
    item:{instanceId:`item-${id}`, catalogId, name:id === 'hostile' ? hostileName : def.name,
      slot:def.slot, classId:def.type, category:def.slot === 'weapon' ? 'weapons' : 'armor',
      rarity:def.rarity, level:5, potential:72, upgrade:0, origin:'native',
      attributes:def.slot === 'weapon' ? {attack:13} : {defense:4}, pearls:[], quantity:1},
  };
});
const icons = Object.fromEntries(examples.map(([, id]) => [id, catalog.items[id].icon_path]));
const definitions = Object.fromEntries(examples.map(([, id]) => [id, {kind:catalog.items[id].kind,description:catalog.items[id].description}]));
const shell = `<div id="app" class="app-shell hud-nautical">
  <div id="panelOverlay" class="overlay hud-density market-mode" data-ui-panel="market" role="dialog" aria-modal="true" aria-label="Mercado dos Mares">
    <div class="dialog"><div class="dialog-header"><div><small>KAIZOKU IDLE · MENU</small><h2 id="dialogTitle">Mercado dos Mares</h2></div><button id="closePanel" class="close-button" aria-label="Fechar janela">×</button></div><div id="dialogBody" class="dialog-body"></div></div>
  </div></div>`;
const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${styles.join('\n')}</head><body>${shell}
<script src="ui-system.js"></script><script src="game-tooltips.js"></script><script src="market-online-ui.js"></script><script>
window.marketWrites=[];window.marketConfirmations=[];window.marketReads=[];
const icons=${JSON.stringify(icons)};
const definitions=${JSON.stringify(definitions)};
window.marketController=MareMarketUI.create({
  body:document.querySelector('#dialogBody'),available:()=>true,controlled:()=>true,selfId:()=> 'self',
  fetch:async(view,params={})=>{marketReads.push({view,params});const q=new URLSearchParams({view,...params});return (await fetch('/fixture/market?'+q)).json();},
  command:async payload=>{marketWrites.push(payload);},
  confirm:(model,accept)=>{marketConfirmations.push(model);},
  itemPresentation:item=>({definition:definitions[item.catalogId],icon:icons[item.catalogId],classId:'sword'}),
  onRender:()=>window.marketTip?.hide(),
  icon:id=>{const img=document.createElement('img');img.src=icons[id];img.alt='';img.draggable=false;return img.outerHTML;}
});window.marketTip=MareTooltips.attach(element=>marketController.tooltip?.(element.dataset.marketItem));marketController.open();
</script></body></html>`;
const mime = {'.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
const missing = [];
let cleanPreview=false;
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/') {res.setHeader('Content-Type', 'text/html'); return res.end(html);}
  if (url.pathname === '/fixture/market') {
    const q = url.searchParams, mode = q.get('mode'), name = (q.get('q') || '').toLowerCase();
    const model = q.get('view') === 'badge' ? {pending:0} : {
      wallet:{available:500000, reserved:0, receivable:0}, kairoseki:{available:100, reserved:0, receivable:0},
      listingCurrencies:true, feeBps:1000, durations:[24,48,72], page:1, hasMore:false, pending:0,
      entries:listings.filter(row => (!mode || row.mode === mode) && row.item.name.toLowerCase().includes(name))
        .map(row => cleanPreview && row.id === 'hostile' ? {...row,item:{...row.item,name:'Adaga de Cristal'},seller:{id:'seller',name:'Rosa dos Ventos'}} : row),
    };
    res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify(model));
  }
  const relative = decodeURIComponent(url.pathname).replace(/^\/+/, '');
  const isAsset = relative.startsWith('assets/');
  const directory = isAsset ? assetsRoot : root;
  const file = path.resolve(directory, isAsset ? relative.slice(7) : relative);
  if (!file.startsWith(directory + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    if (url.pathname !== '/favicon.ico') missing.push(url.pathname);
    res.statusCode=404; return res.end('Not found');
  }
  res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
  if (baseRef && baselineFiles.includes(relative)) return res.end(source(relative));
  fs.createReadStream(file).pipe(res);
});

async function geometry(page) {
  return page.evaluate(() => {
    const box = el => {const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom,overflow:el.scrollWidth-el.clientWidth};};
    return {viewport:innerWidth, docWidth:document.documentElement.scrollWidth,
      dialog:box(document.querySelector('.dialog')), workspace:box(document.querySelector('.market-workspace')),
      results:box(document.querySelector('.market-results')), scroll:box(document.querySelector('.market-scroll')),
      cards:[...document.querySelectorAll('.market-listing')].map(el => ({id:el.dataset.marketId,...box(el),
        flow:{wrap:getComputedStyle(el).flexWrap,direction:getComputedStyle(el).flexDirection,whiteSpace:getComputedStyle(el).whiteSpace},
        outside:[...el.querySelectorAll('*')].filter(child => child.getBoundingClientRect().right>el.getBoundingClientRect().right+1).map(child => ({className:child.className,...box(child),minWidth:getComputedStyle(child).minWidth,whiteSpace:getComputedStyle(child).whiteSpace})),
        clipped:[...el.querySelectorAll('*')].filter(child => child.scrollWidth-child.clientWidth>1).map(child => ({
          tag:child.tagName,className:child.className,overflow:child.scrollWidth-child.clientWidth,
          whiteSpace:getComputedStyle(child).whiteSpace,wrap:getComputedStyle(child).overflowWrap,
        }))}))};
  });
}

(async () => {
  fs.mkdirSync(out, {recursive:true});
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  const errors=[], reports=[];
  try {
    browser=await chromium.launch({headless:true, executablePath:process.env.CHROME_PATH, args:['--no-sandbox']});
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    page.on('pageerror', error => errors.push(error.message));
    await page.route('https://**/*', route => route.abort());
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.locator('.market-listing').first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => [...document.querySelectorAll('.market-listing img')].every(img => img.complete && img.naturalWidth > 0));
    const ids=() => page.locator('.market-listing').evaluateAll(nodes => nodes.map(node => node.dataset.marketId));
    const selected=id => page.locator(`.market-listing[data-market-id="${id}"]`);
    const mode=name => page.locator('.market-mode-actions').getByRole('button', {name, exact:true});
    const idle=() => page.waitForFunction(() => document.querySelector('.market-scroll')?.getAttribute('aria-busy') === 'false');
    await idle();

    if (!baseRef) {
    await selected('direct-berry').hover();
    assert(await page.locator('#gameTooltip').isVisible(), 'Hovering a market offer opens the shared inventory item tooltip');
    assert.match(await page.locator('#gameTooltip').textContent(), /Potencial 72%/, 'Quick inspection uses the listed instance potential');
    assert.match(await page.locator('#gameTooltip .game-tip-stats').textContent(), /Defesa\s*\+4/, 'Quick inspection keeps authoritative listed attributes instead of recalculating catalog defaults');
    assert.equal(await page.locator('#gameTooltip .game-tip-power').count(), 0, 'Missing listed power is not presented as an invented score');
    await page.screenshot({path:path.join(out,'market-tooltip.png'),animations:'disabled'});
    await page.keyboard.press('Escape');
    assert(!(await page.locator('#gameTooltip').isVisible()), 'Escape dismisses quick inspection');
    await selected('auction-berry').focus();
    assert(await page.locator('#gameTooltip').isVisible(), 'Keyboard focus opens the same quick inspection');
    await page.locator('.market-tabs button').first().focus();
    assert(!(await page.locator('#gameTooltip').isVisible()), 'Leaving an item dismisses its tooltip');
    }

    for (const [width,height] of [[1440,900],[1001,768],[760,900],[390,844],[320,700],[844,390]]) {
      await page.setViewportSize({width,height});
      await page.locator('.market-scroll').evaluate(el => el.scrollTop=0);
      if (width <= 760 || height < 500) await page.locator('.market-results').evaluate(el => el.scrollIntoView({block:'start'}));
      await page.screenshot({path:path.join(out, `market-${width}x${height}.png`), animations:'disabled'});
      const g=await geometry(page); reports.push({width,height,...g});
      assert(g.dialog.x >= -1 && g.dialog.right <= width+1, `Market dialog leaves viewport at ${width}px: ${JSON.stringify(g.dialog)}`);
      assert(g.docWidth <= width+1 && g.scroll.overflow <= 1 && g.results.overflow <= 1,
        `Market cards cause horizontal overflow at ${width}px: ${JSON.stringify(g)}`);
      assert(g.cards.every(card => card.overflow <= 1), `Item name or price overflows a card at ${width}px: ${JSON.stringify(g.cards.filter(card => card.overflow>1))}`);
      if (!baseRef) assert(await page.locator('.market-wallet-bar').evaluate(el=>el.scrollWidth<=el.clientWidth+1), `Wallet balances must fit without clipping at ${width}px`);
      assert(width < 390 || (g.cards.length >= 2 && Math.abs(g.cards[0].y-g.cards[1].y) <= 1 && g.cards[1].x >= g.cards[0].right-1),
        `Market must show cards side by side, not full-width horizontal listing rows (${width}px): ${JSON.stringify(g.cards.slice(0,2))}`);
    }
    await page.setViewportSize({width:1440,height:900});
    await selected('direct-berry').focus();
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement?.dataset.marketId), 'auction-berry', 'Tab reaches the next offer');
    await page.keyboard.press('Enter');
    assert.equal(await selected('auction-berry').getAttribute('aria-pressed'), 'true', 'Enter selects the focused offer');
    assert.equal(await page.evaluate(() => document.activeElement?.dataset.marketId), 'auction-berry', 'Selection preserves keyboard focus after repaint');
    assert.match(await page.locator('.market-inspect').textContent(), /Tiara da Maré Sagrada/, 'Selection updates real listing details');
    const focus=await selected('auction-berry').evaluate(el => ({visible:el.matches(':focus-visible'),width:getComputedStyle(el).outlineWidth,style:getComputedStyle(el).outlineStyle}));
    assert(focus.visible && parseFloat(focus.width)>0 && focus.style !== 'none', 'Keyboard focus is visibly outlined');

    for (const [id,price,kind] of [
      ['direct-berry','4.000 Berry','Venda direta'],
      ['auction-berry','6.500 Berry','Leilão'],
      ['direct-kairoseki','20 Kairoseki','Venda direta'],
      ['auction-kairoseki','7 Kairoseki','Leilão'],
    ]) {
      const card=selected(id);
      assert((await card.textContent()).includes(price), `${id} retains its correct price and currency`);
      assert((await card.textContent()).includes(kind), `${id} retains its sale mode`);
      await card.click();
      assert.equal(await card.getAttribute('aria-pressed'), 'true');
      assert((await page.locator('.market-inspect').textContent()).includes(price), `${id} details agree with its displayed price`);
    }
    await selected('hostile').click();
    assert((await selected('hostile').textContent()).includes(hostileName), 'Hostile item name remains literal visible text');
    assert((await page.locator('.market-inspect').textContent()).includes('<b data-market-injected>Rosa</b>'), 'Seller name remains literal visible text');
    assert.equal(await page.locator('[data-market-injected],.market-listing img[src="x"]').count(), 0, 'Public names cannot create HTML elements');
    assert.equal(await page.evaluate(() => window.__marketInjected === true), false, 'Public name markup cannot execute');
    await mode('Venda direta').click(); await idle();
    assert.deepEqual(await ids(), ['direct-berry','direct-kairoseki','boots','katana','hostile'], 'Direct-sale filter selects only direct offers');
    await mode('Leilões').click(); await idle();
    assert.deepEqual(await ids(), ['auction-berry','auction-kairoseki','nodachi'], 'Auction filter selects only auctions');
    await mode('Todos').click(); await idle();
    assert.deepEqual(await ids(), ['direct-berry','auction-berry','direct-kairoseki','auction-kairoseki','boots','katana','nodachi','hostile'], 'All restores every offer');
    await page.locator('.market-filters input[name="q"]').fill('Carmesim');
    await page.getByRole('button', {name:'Aplicar filtros',exact:true}).click(); await idle();
    assert.deepEqual(await ids(), ['direct-kairoseki'], 'Name search still narrows the visible market cards');
    assert.deepEqual(await page.evaluate(() => ({writes:marketWrites,confirmations:marketConfirmations})), {writes:[],confirmations:[]}, 'Selecting and filtering cards must never submit or prompt a purchase');
    assert.deepEqual(errors, [], 'No JavaScript errors in the real market component');
    assert.deepEqual(missing.filter(file => /\.(css|js)$/.test(file)), [], 'Every index stylesheet and market script loaded');
    cleanPreview=true;
    await page.evaluate(() => {marketController.close();marketController.open();}); await idle();
    for (const [width,height,name] of [[1440,900,'desktop'],[390,844,'mobile']]) {
      await page.setViewportSize({width,height});
      await page.locator('.market-scroll').evaluate(el => el.scrollTop=0);
      if (width < 760) await page.locator('.market-results').evaluate(el => el.scrollIntoView({block:'start'}));
      await page.screenshot({path:path.join(out, `market-preview-${name}.png`),animations:'disabled'});
      if (name === 'desktop' && !baseRef) {
        await selected('direct-berry').hover();
        await page.screenshot({path:path.join(out, 'market-preview-tooltip.png'),animations:'disabled'});
        await page.mouse.move(0,0);
      }
    }
    console.log(JSON.stringify({status:'passed',viewports:reports.map(r => `${r.width}x${r.height}`),screenshots:out,source:baseRef || 'working tree'}, null, 2));
  } finally {
    fs.writeFileSync(path.join(out, 'geometry.json'), JSON.stringify({source:baseRef || 'working tree',reports,errors,missing}, null, 2));
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => {console.error(error);process.exitCode=1;});
