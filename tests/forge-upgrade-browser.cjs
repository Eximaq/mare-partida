'use strict';
// Regression: a normal balance/sequence refresh must not require another confirmation.
// The action and its price must remain visible without scrolling the upgrade workspace.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/api/akuma/catalog',route=>route.fulfill({status:404,body:'{}'}));
  await page.route('**/__dev_version',route=>route.fulfill({body:'stable'}));
  await page.route('**/game.js*',async route=>{
   const response=await route.fetch();const source=await response.text();
   await route.fulfill({response,body:source.replace('  window.__mareDiagnostics=',
    '  window.__forgeQA={get game(){return game},get ui(){return forgeUI},defs:itemDefs,newItem,openPanel,render:renderPanel};\n  window.__mareDiagnostics=').replaceAll('requestAnimationFrame(frame)','window.__testFrame=frame')});
  });
  await page.goto(process.env.MARE_TEST_URL);
  await page.waitForFunction(()=>window.__forgeQA&&__mareDiagnostics().lobby96.state==='ready',null,{timeout:90000});
  await page.locator('#characterName').fill('Nauta Forja');
  await page.locator('#nextToClass').click();await page.locator('#nextToAppearance').click();
  await page.locator('#createCharacter').click();await page.locator('[data-confirm-accept]').click();
  await page.waitForFunction(()=>window.__forgeQA?.game);
  await page.locator('[data-kaizoku-guide=skip]').click();
  await page.evaluate(()=>{
   const q=__forgeQA,g=q.game;g.level=30;g.gold=1000000;g.materials=10000;
   const definition=q.defs.find(d=>d.slot==='weapon'&&d.type==='sword');
   const weapon=q.newItem(definition,10,false,'epic');weapon.plus=3;g.equipment.weapon=weapon;
   g.inventory=q.defs.filter(d=>d.slot&&d.type!=='akuma_no_mi'&&!d.kind).slice(0,16).map(d=>q.newItem(d,10,false,'rare'));
   q.ui.itemId=weapon.id;q.openPanel('forge');
  });
  if(!process.argv.includes('--confirmation-only')){
   const out=process.env.MARE_FORGE_EVIDENCE;
   if(out)await fs.mkdir(out,{recursive:true});
   for(const [width,height] of [[1440,900],[1280,720],[1024,768],[768,1024],[390,844],[360,640],[844,390]]){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>{__forgeQA.ui.selectionOpen=false;__forgeQA.render();});
    const visible=await page.locator('[data-forge-action=upgrade]').evaluate(button=>{
     const r=button.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
     return {x:r.x,y:r.y,width:r.width,height:r.height,hit:!!hit&&button.contains(hit)};
    });
    assert.ok(visible.y>=0&&visible.y+visible.height<=height&&visible.hit,'Upgrade is reachable without scrolling: '+JSON.stringify({width,height,visible}));
    assert.equal(await page.locator('.forge2-layout').evaluate(e=>e.scrollTop),0);
    const cost=await page.locator('[data-forge-view=upgrade] .forge2-costs').boundingBox();
    assert.ok(cost.y>=0&&cost.y+cost.height<=height,'Price is visible with action: '+JSON.stringify({width,height,cost}));
    assert.ok(await page.locator('.forge2-layout').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    if(out&&[1440,390].includes(width)){
     await page.waitForFunction(()=>[...document.querySelectorAll('#dialogBody img')].filter(i=>i.getBoundingClientRect().width).every(i=>i.complete&&i.naturalWidth),null,{timeout:90000});
     await page.screenshot({path:path.join(out,'forja-'+width+'.png')});
    }
   }
   await page.setViewportSize({width:390,height:844});
   await page.locator('[data-forge-selection]').click();
   assert.equal(await page.locator('[data-forge-selection]').getAttribute('aria-expanded'),'true');
   const selected=await page.locator('[data-forge-item]').last().getAttribute('data-forge-item');
   await page.locator('[data-forge-item]').last().focus();await page.keyboard.press('Enter');
   assert.equal(await page.evaluate(()=>__forgeQA.ui.itemId),selected);
   assert.equal(await page.locator('[data-forge-selection]').getAttribute('aria-expanded'),'false');
   assert.ok(await page.locator('[data-forge-selection]').evaluate(e=>document.activeElement===e),'Selecting equipment returns keyboard focus to the collapsed picker');
   await page.evaluate(()=>{__forgeQA.ui.itemId=__forgeQA.game.equipment.weapon.id;__forgeQA.render();});
  }
  await page.setViewportSize({width:1280,height:720});
  await page.locator('[data-forge-action=upgrade]').click();
  const before=await page.evaluate(()=>{
   const g=__forgeQA.game;g.gold+=123;g.materials+=2;g.forgeSeq+=1;
   Math.random=()=>0;return {gold:g.gold,materials:g.materials,seq:g.forgeSeq,plus:g.equipment.weapon.plus,cost:MareForge.upgradeCost(g.equipment.weapon)};
  });
  await page.locator('[data-confirm-accept]').click();
  await page.waitForFunction(seq=>__forgeQA.game.forgeSeq===seq+1,before.seq,{timeout:5000});
  const after=await page.evaluate(()=>({gold:__forgeQA.game.gold,materials:__forgeQA.game.materials,plus:__forgeQA.game.equipment.weapon.plus,seq:__forgeQA.game.forgeSeq}));
  assert.equal(after.gold,before.gold-before.cost.gold);assert.equal(after.materials,before.materials-before.cost.materials);
  assert.equal(after.plus,before.plus+1);assert.equal(after.seq,before.seq+1);
  const continueButton=page.locator('.forge-presentation button');if(await continueButton.isVisible())await continueButton.click();
  await page.waitForFunction(()=>!document.querySelector('.confirmation-overlay'));
  // A current shortage is still a real validation failure, with no charge or replay.
  await page.locator('[data-forge-action=upgrade]').click();
  const invalid=await page.evaluate(()=>{const g=__forgeQA.game;g.gold=0;return {seq:g.forgeSeq,plus:g.equipment.weapon.plus,materials:g.materials};});
  await page.locator('[data-confirm-accept]').click();
  assert.match(await page.locator('.confirmation-card').innerText(),/Recursos insuficientes/);
  assert.deepEqual(await page.evaluate(()=>({seq:__forgeQA.game.forgeSeq,plus:__forgeQA.game.equipment.weapon.plus,materials:__forgeQA.game.materials})),invalid);
  assert.deepEqual(errors,[]);
  console.log('Forge upgrade: reachable action/price, mobile picker, refreshed confirmation, exact single charge and current validation passed.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exit(1);});
