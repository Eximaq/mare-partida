'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const out=process.env.MARE_QA_DIR||'tmp/sword-compendium';
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const game=fs.readFileSync(path.join(__dirname,'../game.js'),'utf8');
  const fixture="  window.__swordCompendiumQA={seed(){game.swords={'enma':{active:true,fragments:0},'konpira':{active:false,fragments:7}};const item=itemDefs.find(d=>d.kind==='sword-collection'&&d.swordId==='shusui');game.inventory.push(newItem(item,1,false));},stats:getDerived,get swords(){return game.swords}};window.__mareDiagnostics=";
  await page.route('**/game.js*',r=>r.fulfill({contentType:'application/javascript',body:game.replace('  window.__mareDiagnostics=',fixture)}));
  await page.goto(process.env.MARE_TEST_URL);
  await page.locator('#characterName').fill('Nauta Lâmina');
  await page.locator('#nextToClass').click();await page.locator('#nextToAppearance').click();
  await page.locator('#createCharacter').click();await page.locator('[data-confirm-accept]').click();
  await page.locator('#gameLoading').waitFor({state:'hidden'});
  await page.locator('[data-kaizoku-guide=skip]').click();
  await page.evaluate(()=>__swordCompendiumQA.seed());
  await page.locator('#characterMenuTrigger').click();
  await page.locator('[data-character-section=swords]').click();
  await page.locator('[data-sword-rank=C]').click();
  const gallery=page.locator('.sword-gallery');
  await gallery.locator('.sword-card img').first().evaluate(img=>img.decode());
  if(process.env.SWORD_QA_BEFORE){await page.screenshot({path:path.join(out,'compendio-antes.png')});return;}
  const compendium=page.locator('.sword-compendium');
  const rankCounts={E:5,D:7,C:8,B:7,A:9,S:4};
  const bonuses={E:'0,5%',D:'0,75%',C:'1%',B:'1,5%',A:'2%',S:'3%'};
  const selected=rank=>page.locator('[data-sword-rank='+rank+']');
  const choose=async rank=>{await selected(rank).click();assert.equal(await selected(rank).getAttribute('aria-pressed'),'true');};
  const firstRow=()=>gallery.locator('.sword-card').evaluateAll(cards=>cards.filter(c=>c.offsetTop===cards[0].offsetTop).length);
  assert((await firstRow())>=2,'Desktop shows several readable swords together');
  assert.match(await compendium.locator('.sword-overview').innerText(),/\+2%/);
  assert.equal(await page.locator('[data-sword-activate=konpira]').count(),0);
  assert.match(await gallery.locator('.sword-card').filter({has:page.getByRole('heading',{name:'Konpira',exact:true})}).innerText(),/Requer espada completa/);
  assert.equal(await gallery.locator('progress[value="7"]').count(),1);
  await page.screenshot({path:path.join(out,'compendio-desktop.png')});
  for(const [rank,count] of Object.entries(rankCounts)){
   await choose(rank);
   assert.equal(await gallery.locator('.sword-card').count(),count);
   assert.equal(await gallery.locator('.sword-card-bonus strong').first().textContent(),'+'+bonuses[rank]);
   assert.doesNotMatch(await gallery.innerText(),/chance de receber|vitória elegível/i);
  }
  await choose('A');
  assert.equal(await gallery.locator('[data-state=active]').count(),1);
  const activate=page.locator('[data-sword-activate=shusui]');
  assert(await activate.isEnabled());
  await activate.scrollIntoViewIfNeeded();
  await page.screenshot({path:path.join(out,'compendio-ativacao.png')});
  const before=await page.evaluate(()=>__swordCompendiumQA.stats().attributes);
  await activate.click();
  await page.waitForFunction(()=>__swordCompendiumQA.swords.shusui?.active===true);
  assert.match(await compendium.locator('.sword-overview').innerText(),/\+4%/);
  const after=await page.evaluate(()=>__swordCompendiumQA.stats().attributes);
  for(const attr of Object.keys(before))assert(Math.abs(after[attr]-before[attr]/1.02*1.04)<1e-9,attr);
  await page.getByText('Espada ativada no Compêndio.',{exact:true}).waitFor({state:'hidden'});
  for(const [width,height] of [[1280,720],[390,844],[360,700],[844,390]]){
   await page.setViewportSize({width,height});await choose('C');
   assert(await compendium.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'No horizontal scroll at '+width);
   assert(await gallery.locator('.sword-grid').evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.clientHeight>35),'Readable card collection at '+width);
   if(width===390)await page.screenshot({path:path.join(out,'compendio-celular.png')});
   await gallery.locator('.sword-card').last().scrollIntoViewIfNeeded();
   await gallery.locator('.sword-card img').last().evaluate(img=>img.decode());
  }
  assert.deepEqual(errors,[]);
  console.log('PASS sword compendium: all six ranks, five attributes, activation, desktop/mobile, no drop rates.');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
