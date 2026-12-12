/* Focused CSS regression: the live slot renderer and the complete stylesheet
   cascade, without requiring the unrelated lobby/native-character assets. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const vm = require('node:vm');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const out = process.env.MARE_QA_DIR || path.join(require('node:os').tmpdir(), 'mare-item-art-qa');
const rarities = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'supreme'];
const art = require('../item-art.js');
const catalog = require('../item-catalog.js').create({ forge: require('../forge-system.js'), prison: require('../prison-system.js'), haki: require('../haki-system.js'), akuma: require('../akuma-system.js'), hakiProgression: require('../haki-progression.js') });

(async () => {
  await fs.mkdir(out, { recursive: true });
  const index = await fs.readFile(path.join(root, 'index.html'), 'utf8');
  const styles = [...index.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/g)].map(m => m[0]).join('\n');
  const source = await fs.readFile(path.join(root, 'game.js'), 'utf8');
  const fn = name => {
    const start = source.indexOf('  function ' + name + '(');
    assert(start >= 0, name + ' renderer exists');
    return source.slice(start, source.indexOf('\n  function ', start + 1));
  };
  const slotNames = catalog.slotNames;
  const slots = Object.keys(slotNames);
  const equipment = Object.fromEntries(slots.map((slot, i) => [slot, { id: slot, def: 179, name: 'Armadura do Horizonte Final', rarity: rarities[i % 6], plus: 12, locked: true }]));
  const context = vm.createContext({ game: { equipment }, selectedItem: '', slotNames,
    activeEquipmentFeedback: () => null, itemRarity: item => item.rarity, itemBase: item => catalog.items[item.def],
    itemPower: () => 100, fmt: String, escapeHTML: s => String(s).replaceAll('&', '&amp;').replaceAll('"', '&quot;'),
    potions: require('../item-catalog.js').potions, itemDefs: catalog.items, currentPanel: 'inventory',
    window: { MareItemArt: art }, MareAkuma: { itemData: () => ({ rank: 'S' }) }
  });
  vm.runInContext(fn('itemIcon') + '\n' + fn('invSlotHtml'), context);
  const equip = slot => context.invSlotHtml(slot);
  const icon = context.itemIcon(179, 'Armadura do Horizonte Final');
  const bag = rarities.map(rarity => `<button class="op-item rarity-${rarity}" aria-label="${rarity}"><span class="op-item-icon">${icon}</span><span class="op-item-refine">+12</span><span class="op-item-lock"></span><span class="op-item-qty">x999</span></button>`).join('');
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">${styles}</head><body>
    <main id="app" class="hud-nautical"><div id="panelOverlay" class="overlay inventory-mode pirate-hd hud-density"><div class="dialog"><div id="dialogBody" class="dialog-body">
    <div class="op-inventory-shell ui-hd"><header class="op-topbar">INVENTÁRIO</header><div class="op-body-grid">
      <section class="hd-frame op-panel op-character-panel"><div class="op-tabs"><button>Equipamento</button><button>Visual</button></div><div class="op-character-core">
        <div class="op-equip-side left">${slots.slice(0, 5).map(equip).join('')}</div><div class="op-avatar-column"><div class="op-avatar-stage"></div></div><div class="op-equip-side right">${slots.slice(5, 11).map(equip).join('')}</div>
      </div><div class="op-character-summary"><div class="op-power-banner"><img class="inv-ui-icon" src="assets/ui/inventory-final/icons/power.png" alt=""><label>PODER TOTAL</label><b>4.453</b></div><div class="op-stats-list"><div><img class="inv-ui-icon" src="assets/ui/inventory-final/icons/heart.png" alt=""><span>Vida</span><b>3.791</b></div><div><img class="inv-ui-icon" src="assets/ui/inventory-final/icons/attack.png" alt=""><span>Ataque</span><b>216</b></div><div><img class="inv-ui-icon" src="assets/ui/inventory-final/icons/shield.png" alt=""><span>Defesa</span><b>187</b></div></div></div><div id="inventorySetSummary"><details class="equipment-sets-summary"><summary>Conjuntos ativos <span>1</span></summary></details></div><div class="op-fruit-equipped">${equip('akuma_no_mi')}<div><strong>AKUMA NO MI</strong><span>Fruta equipada</span></div></div><label class="op-hide-check"><input type="checkbox"><span>Ocultar itens no perfil</span></label></section>
      <section class="hd-frame op-panel op-bag-panel"><div class="op-panel-head">MOCHILA</div><div class="op-grid-wrap"><div class="op-grid" style="--bag-columns:6">${bag}<span class="op-item empty"></span></div></div></section>
      <section class="hd-frame op-panel op-detail-panel"><div class="op-detail-head"><span class="op-detail-icon rarity-supreme">${icon}</span><h3>Armadura do Horizonte Final</h3></div></section>
    </div></div></div></div></div></main></body></html>`;
  const proofRarity = key => (key.startsWith('item-') ? catalog.items[Number(key.slice(5))] : key.startsWith('compendium-') ? catalog.items.find(def => def.swordId === key.slice(11)) : null)?.rarity || 'common';
  const proof = (size, keys = art.keys) => `<!doctype html><html lang="pt-BR"><head><meta charset="UTF-8">${styles}<style>body { height:auto; min-height:100vh; overflow:auto; background:#09171e; } #app { position:static; display:block; min-height:0; height:auto; } #app #panelOverlay { position:static; display:block; padding:16px; min-height:0; height:auto; } #app #panelOverlay .op-inventory-shell { margin:0; height:auto; max-height:none; padding:18px; } .art-proof { display:grid; grid-template-columns:repeat(${keys.length === 7 ? 7 : 13},max-content); gap:12px; width:max-content; margin:auto; } .art-proof > h1 { grid-column:1/-1; margin:0 0 12px; font:600 18px system-ui; color:#fff4d7; } .art-proof figure { margin:0; width:${Math.max(size, 76)}px; display:grid; justify-items:center; gap:5px; } .art-proof figcaption { font:10px/1.3 system-ui; color:#e0e3e8; text-align:center; overflow-wrap:anywhere; } #app #panelOverlay .art-proof .op-grid { display:block; height:auto; width:${size}px; } #app #panelOverlay .art-proof .op-item { width:${size}px; height:${size}px; } </style></head><body><main id="app" class="hud-nautical"><div id="panelOverlay" class="overlay inventory-mode pirate-hd"><div class="op-inventory-shell"><div class="art-proof"><h1>${keys.length === 7 ? 'Horizonte Final · Supremo' : `Catálogo aprovado · ${keys.length} ícones · ${size}px`}</h1>${keys.map((key, i) => `<figure><div class="op-grid" style="width:${size}px;height:${size}px"><button style="width:${size}px;height:${size}px" class="op-item rarity-${keys.length === 7 ? 'supreme' : proofRarity(key)}"><span class="op-item-icon"><img class="item-icon item-icon-hd" src="${art.path(key)}" alt="${key}" width="128" height="128"></span></button></div><figcaption>${keys.length === 7 ? catalog.items[Number(key.slice(5))].name : key}</figcaption></figure>`).join('')}</div></div></div></main></body></html>`;
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost'), pathname = url.pathname;
      if (pathname === '/') { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(url.searchParams.has('size') ? proof(Number(url.searchParams.get('size')), url.searchParams.has('set') ? Array.from({length:7}, (_,i) => 'item-' + (178+i)) : art.keys) : html); return; }
      const file = path.resolve(root, '.' + decodeURIComponent(pathname));
      if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
      res.setHeader('Content-Type', file.endsWith('.css') ? 'text/css' : file.endsWith('.png') ? 'image/png' : 'application/octet-stream');
      res.end(await fs.readFile(file));
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
    const page = await browser.newPage();
    await page.goto('http://127.0.0.1:' + server.address().port);
    await page.locator('.item-icon').evaluateAll(images => Promise.all(images.map(img => img.decode())));
    for (const [width, height] of [[1672, 941], [768, 941], [390, 844], [320, 844], [844, 390]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => document.fonts.ready);
      const metrics = await page.evaluate(() => {
        const box = el => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, bottom: r.bottom, right: r.right }; };
        const item = el => {
          const style = getComputedStyle(el), image = el.querySelector('.item-icon');
          const scale = box(el).width / parseFloat(style.width);
          return { slot: box(el), image: box(image), fill: style.backgroundColor, rim: style.borderTopColor, glow: style.boxShadow,
            useful: box(el).width - scale * (parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth) + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight)),
            overlays: [...el.querySelectorAll('.op-slot-refine,.op-item-refine,.op-item-qty,.op-item-lock')].map(box) };
        };
        const equipment = [...document.querySelectorAll('.op-equip-side .op-equip-slot')].map(el => ({ ...item(el), label: box(el.querySelector('.op-slot-label')), column: box(el.parentElement), clippedLabel: el.querySelector('.op-slot-label').scrollWidth > el.querySelector('.op-slot-label').clientWidth }));
        return { equipment, bag: [...document.querySelectorAll('.op-grid button')].map(item), fruit: item(document.querySelector('.op-fruit-equipped .op-equip-slot')), detail: item(document.querySelector('.op-detail-icon')),
          overflow: [...document.querySelectorAll('.op-panel,.op-body-grid')].some(el => el.scrollWidth > el.clientWidth + 1),
          bodyScroll: document.querySelector('.op-body-grid').scrollHeight - document.querySelector('.op-body-grid').clientHeight,
          characterScroll: document.querySelector('.op-character-panel').scrollHeight - document.querySelector('.op-character-panel').clientHeight };
      });
      await page.screenshot({ path: path.join(out, `slots-${width}x${height}.png`), fullPage: true });
      const all = [...metrics.equipment, ...metrics.bag, metrics.fruit, metrics.detail];
      assert(all.every(m => Math.abs(m.slot.width - m.slot.height) < 1), `Item sockets remain square at ${width}: ${JSON.stringify(metrics)}`);
      assert(all.every(m => Math.abs(m.image.width - m.useful) < 1 && Math.abs(m.image.height - m.useful) < 1), `Art uses the complete useful square (the PNG already supplies its margin) at ${width}: ${JSON.stringify(metrics)}`);
      assert(metrics.equipment.every(m => m.label.y >= m.slot.bottom && m.label.x >= m.column.x - 1 && m.label.right <= m.column.right + 1 && !m.clippedLabel), `Labels remain below their art and fit their column at ${width}`);
      assert(all.every(m => !m.fill.startsWith('rgba') && m.fill !== 'transparent'), `Rarity fills the complete tile opaquely at ${width}`);
      assert.equal(new Set(metrics.bag.map(m => m.fill)).size, 6, 'Six distinct rarity surfaces');
      assert.equal(new Set(metrics.bag.map(m => m.rim)).size, 6, 'Six distinct rarity rims');
      assert.equal(new Set(metrics.equipment.slice(0, 6).map(m => m.glow)).size, 6, 'Equipped rarity glows remain distinct');
      for (let i = 0; i < 6; i++) {
        assert.equal(metrics.equipment[i].fill, metrics.bag[i].fill, 'Equipped and backpack share rarity fill');
        assert.equal(metrics.equipment[i].rim, metrics.bag[i].rim, 'Equipped and backpack share rarity rim');
      }
      const [red, green, blue] = metrics.bag[5].rim.match(/\d+/g).map(Number);
      assert(red > green * 2 && red > blue * 2, 'Supreme has an unmistakably red rim');
      assert(all.every(m => m.overlays.every(o => o.x >= m.slot.x && o.y >= m.slot.y && o.right <= m.slot.right + 1 && o.bottom <= m.slot.bottom + 1)), `Counters and locks fit inside the square at ${width}: ${JSON.stringify(all.filter(m => m.overlays.some(o => o.x < m.slot.x || o.y < m.slot.y || o.right > m.slot.right + 1 || o.bottom > m.slot.bottom + 1)))}`);
      assert(!metrics.overflow, `Inventory panels do not overflow horizontally at ${width}`);
      if (width === 1672) assert(metrics.characterScroll <= 1 && metrics.bodyScroll <= 1, `The full equipment panel fits a 941px desktop without extra scrolling (${metrics.characterScroll}px panel / ${metrics.bodyScroll}px body overflow)`);
      const lastLabel = page.locator('.op-equip-side.right .op-equip-slot:last-child .op-slot-label');
      await lastLabel.scrollIntoViewIfNeeded();
      assert(await lastLabel.evaluate(el => {
        const r = el.getBoundingClientRect(), body = document.querySelector('.op-body-grid').getBoundingClientRect();
        return r.top >= body.top - 1 && r.bottom <= body.bottom + 1;
      }), `The final equipment label remains reachable by scrolling at ${width}`);
    }
    await page.locator('.op-equip-slot').first().focus();
    assert.notEqual(await page.locator('.op-equip-slot').first().evaluate(el => getComputedStyle(el).outlineStyle), 'none', 'Keyboard focus remains visible');
    // The same markup inside the cosmetics collection must keep its existing
    // compact portrait styling instead of inheriting equipment artwork sizing.
    await page.evaluate(() => {
      document.querySelector('.op-inventory-shell').dataset.invView = 'visual';
      const el = document.querySelector('.op-equip-slot');
      el.classList.add('op-cosmetic-slot', 'op-full-visual-slot');
    });
    assert(Math.abs(await page.locator('.op-full-visual-slot .item-icon').evaluate(el => parseFloat(getComputedStyle(el).width)) - 24) < .1, 'Visual Completo keeps its own icon size');
    await page.setViewportSize({ width: 1400, height: 1000 });
    for (const size of [32, 40, 56, 72]) {
      await page.goto('http://127.0.0.1:' + server.address().port + '/?size=' + size);
      const images = page.locator('.art-proof .item-icon');
      assert.equal(await images.count(), 307, 'Every approved image appears in the size proof');
      await images.evaluateAll(images => Promise.all(images.map(img => img.decode())));
      assert(await images.evaluateAll(images => images.every(img => {
        const native = img.alt === 'awakening-essence' || img.alt.startsWith('pet_fragment_') ? 96 : 128;
        return img.naturalWidth === native && img.naturalHeight === native;
      })), 'All icons decode at their approved native dimensions');
      assert(await page.locator('.art-proof .op-item').evaluateAll((items, size) => items.every(el => Math.abs(el.getBoundingClientRect().width - size) < 1 && Math.abs(el.getBoundingClientRect().height - size) < 1), size), 'Proof icons retain the requested screen size');
      await page.locator('.art-proof').screenshot({ path: path.join(out, `all-items-${size}px.png`) });
    }
    await page.goto('http://127.0.0.1:' + server.address().port + '/?size=72&set=1');
    await page.locator('.art-proof .item-icon').evaluateAll(images => Promise.all(images.map(img => img.decode())));
    await page.locator('.art-proof').screenshot({ path: path.join(out, 'horizonte-final-supreme.png') });
    console.log('Inventory item art: full-square icons, six rarity surfaces, labels, overlays, focus and Visual Completo passed at five viewports; 307 approved images decoded at 32/40/56/72px.');
  } finally { await browser?.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
