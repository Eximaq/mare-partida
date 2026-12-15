'use strict';
// Exercises the actual renderer and stylesheet cascade. Catches misleading
// activation states, clipped names/controls, or a collection that cannot scroll.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {chromium} = require('playwright');

const root = path.resolve(__dirname, '..');
const out = process.env.MARE_QA_DIR || path.join(os.tmpdir(), 'sword-density-qa');
const assetsRoot = path.resolve(process.env.MARE_ASSET_ROOT || path.join(root, 'assets'));
const baseRef = process.env.MARE_SWORD_BASE_REF;
const changed = new Set(['sword-compendium-ui.js', 'sword-compendium-ui.css', 'rebrand-progression.css']);
const source = file => baseRef && changed.has(file)
  ? execFileSync('git', ['show', `${baseRef}:${file}`], {cwd:root, encoding:'utf8'})
  : fs.readFileSync(path.join(root, file), 'utf8');
const styles = [...source('index.html').matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/g)].map(match => match[0]);
assert(styles.length > 0, 'Use the complete production stylesheet cascade');
const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${styles.join('\n')}</head><body>
<div id="app" class="app-shell hud-nautical"><div id="panelOverlay" class="overlay hud-density compendium-hd-mode sword-compendium-mode" role="dialog" aria-modal="true" aria-labelledby="dialogTitle">
<div class="dialog"><header class="dialog-header"><div><small>KAIZOKU IDLE · MENU</small><h2 id="dialogTitle">Compêndio de Espadas</h2></div><button id="closePanel" class="close-button" aria-label="Fechar janela">×</button></header><div id="dialogBody" class="dialog-body"></div></div></div></div>
<script src="sword-compendium.js"></script><script src="sword-compendium-ui.js"></script><script>
window.collection={enma:{active:true,fragments:0},konpira:{active:false,fragments:7},kashu:{active:false,fragments:15}};
window.paint=(rank='C',options={})=>{document.querySelector('#dialogBody').innerHTML=MareSwordCompendiumUI.render(collection,rank,{online:true,ready:true,complete:new Set(['shusui']),...options});};paint();
</script></body></html>`;
const mime = {'.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
const server = http.createServer((req,res) => {
  const pathname = new URL(req.url,'http://localhost').pathname;
  if (pathname === '/') {res.setHeader('Content-Type','text/html');return res.end(html);}
  const relative = decodeURIComponent(pathname).replace(/^\/+/, '');
  const isAsset = relative.startsWith('assets/');
  const directory = isAsset ? assetsRoot : root;
  const file = path.resolve(directory,isAsset ? relative.slice(7) : relative);
  if (!file.startsWith(directory+path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {res.statusCode=404;return res.end('Not found');}
  res.setHeader('Content-Type',mime[path.extname(file)] || 'application/octet-stream');
  if (baseRef && changed.has(relative)) return res.end(source(relative));
  fs.createReadStream(file).pipe(res);
});

(async()=>{
  fs.mkdirSync(out,{recursive:true});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  const errors=[],measurements=[];
  try {
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox']});
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('https://**/*',route=>route.abort());
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.evaluate(()=>document.fonts.ready);
    const before=await page.evaluate(()=>JSON.stringify(collection));
    const card=id=>page.locator('.sword-card').filter({has:page.locator(`[data-sword-activate="${id}"]`)});
    const named=name=>page.locator('.sword-card').filter({has:page.getByRole('heading',{name,exact:true})});

    for (const [width,height] of [[1440,900],[1280,720],[1024,768],[390,844],[360,700],[320,640],[844,390]]) {
      await page.setViewportSize({width,height});
      await page.evaluate(()=>paint('C'));
      await page.locator('.sword-card-art img').evaluateAll(images=>Promise.all(images.map(image=>image.decode())));
      await page.screenshot({path:path.join(out,`compendium-${width}x${height}.png`),animations:'disabled'});
      const geometry=await page.evaluate(()=>{
        const box=el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height,overflow:el.scrollWidth-el.clientWidth};};
        return {viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,dialog:box(document.querySelector('.dialog')),
          gallery:box(document.querySelector('.sword-grid')),cards:[...document.querySelectorAll('.sword-card')].map(box),
          controls:[...document.querySelectorAll('[data-sword-rank], [data-sword-activate]')].map(box),
          names:[...document.querySelectorAll('.sword-card h3')].map(box)};
      });
      measurements.push({width,height,...geometry});
      if (!process.env.SWORD_CAPTURE_ONLY) {
        assert(geometry.documentWidth<=width+1 && geometry.dialog.x>=-1 && geometry.dialog.right<=width+1,`Dialog exceeds viewport at ${width}`);
        assert(geometry.dialog.bottom<=height+1 && geometry.gallery.height>35,`Collection has no usable space at ${width}×${height}`);
        assert(geometry.cards.every(c=>c.overflow<=1) && geometry.names.every(c=>c.overflow<=1),`Clipped card content at ${width}`);
        assert(geometry.controls.every(c=>c.height>=(width<=760?43:35)),`Controls are too short at ${width}`);
        await page.locator('.sword-card').last().scrollIntoViewIfNeeded();
        assert(await page.locator('.sword-card').last().getByRole('heading').isVisible(),'The last sword is reachable');
      }
    }
    fs.writeFileSync(path.join(out,'geometry.json'),JSON.stringify(measurements,null,2));
    if (process.env.SWORD_CAPTURE_ONLY) return;

    await page.setViewportSize({width:1440,height:900});
    await page.evaluate(()=>paint('C'));
    const marked=()=>page.locator('[data-sword-rank][data-available]').evaluateAll(bs=>bs.map(b=>b.dataset.swordRank).sort());
    assert.deepEqual(await marked(),['A','C'],'Flag full swords and sufficient fragments even on unselected ranks');
    assert.match(await page.locator('[data-sword-rank=C]').getAttribute('aria-label'),/1 para ativar/);
    assert.match(await named('Konpira').innerText(),/Faltam 8 fragmentos/);
    assert.equal(await named('Konpira').getByRole('button').count(),0,'Incomplete swords explain what is missing, without an unusable action');
    assert.equal(await card('kashu').getByRole('button').isEnabled(),true,'Enough fragments allow activation online');
    await page.evaluate(()=>paint('C',{ready:false}));
    assert.equal(await card('kashu').getByRole('button').isDisabled(),true,'Busy/control state still blocks activation');
    assert.match(await card('kashu').innerText(),/Aguarde/);
    await page.evaluate(()=>paint('C',{online:false}));
    assert.deepEqual(await marked(),['A'],'Only full swords activate offline');
    assert.equal(await named('Kashu').getByRole('button').count(),0,'Offline fragment collection cannot activate');
    assert.match(await named('Kashu').innerText(),/espada completa/i);

    await page.evaluate(()=>paint('A'));
    assert.equal(await named('Enma').getByRole('button').count(),0,'Already active sword has no action');
    assert.match(await named('Enma').innerText(),/Ativada/);
    assert.equal(await card('shusui').getByRole('button').isEnabled(),true,'Complete sword activates with the original item identifier');
    assert.match(await named('Shusui').innerText(),/Espada completa/);
    await page.locator('.sword-card-art img').evaluateAll(images=>Promise.all(images.map(image=>image.decode())));
    await page.screenshot({path:path.join(out,'compendium-activation.png'),animations:'disabled'});
    await page.locator('.sword-guide summary').focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('.sword-guide[open]').count(),1,'Collection instructions are available by keyboard');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('.sword-guide[open]').count(),0);
    for (const [rank,count] of Object.entries({E:5,D:7,C:8,B:7,A:9,S:4})) {
      await page.evaluate(rank=>paint(rank),rank);
      assert.equal(await page.locator('.sword-card').count(),count);
      assert.equal(await page.locator(`[data-sword-rank="${rank}"]`).getAttribute('aria-pressed'),'true');
    }
    assert.equal(await page.evaluate(()=>JSON.stringify(collection)),before,'Consultation never mutates the collection');
    assert.deepEqual(errors,[]);
    console.log('PASS sword compendium presentation: six ranks, fragment/complete/busy/offline states, readable cards and touch controls across seven viewports.');
  } finally {await browser?.close();server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
