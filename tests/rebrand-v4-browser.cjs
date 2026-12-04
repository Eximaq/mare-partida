'use strict';
// Actual game windows, isolated local characters. Baseline and V4 use the same
// game fixture and original assets; only the requested revision's UI is served.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const cp=require('node:child_process');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..'),out=process.env.MARE_QA_DIR||'tmp/rebrand-v4';
const base=process.env.MARE_REBRAND_BASE;
const hook=`  window.__rebrandQA={get game(){return game},open:openPanel,close:closePanel,refresh:updateUI,
 merchant(){const npc=npcs.find(n=>n.kind==='shop');Object.assign(world.hero,{x:npc.x,y:npc.y});activateNPC(npc)}};window.__mareDiagnostics=`;
const sourceFor=(file,revision)=>revision?cp.execFileSync('git',['show',revision+':'+file],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore']}):fs.readFileSync(path.join(root,file),'utf8');
const changed=base?cp.execFileSync('git',['diff','--name-only',base,'HEAD'],{cwd:root,encoding:'utf8'}).trim().split('\n').filter(f=>/\.(css|js|html)$/.test(f)&&!f.startsWith('tests/')):[];
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 const fingerprints={};let characterFixture,activePage,activeLabel;
 try{
  for(const [label,revision] of [...(base?[['before',base]]:[]),['after',null]]){
   const context=await browser.newContext({viewport:{width:1366,height:900},reducedMotion:'reduce'});
   const p=await context.newPage(),errors=[];activePage=p;activeLabel=label;
   p.on('pageerror',e=>errors.push(e.message));
   const versions=new Map();
   if(revision)for(const file of changed){try{versions.set(file,sourceFor(file,revision));}catch{if(file.endsWith('.css'))versions.set(file,'');}}
   let gameSource=sourceFor('game.js',revision);assert(gameSource.includes('  window.__mareDiagnostics='));
   versions.set('game.js',gameSource.replace('  window.__mareDiagnostics=',hook));
   const origin=new URL(process.env.MARE_TEST_URL),prefix=origin.pathname;
   await p.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin===origin.origin&&url.pathname.startsWith(prefix)){
     const file=url.pathname.slice(prefix.length)||'index.html';
     if(versions.has(file))return route.fulfill({contentType:file.endsWith('.css')?'text/css':file.endsWith('.html')?'text/html':'application/javascript',body:versions.get(file)});
    }
    return route.continue();
   });
   await p.goto(origin.href);
   await p.waitForFunction(()=>window.__rebrandQA);
   await p.locator('#characterName').fill('Navegante V4');
   await p.locator('#nextToClass').click();await p.locator('#nextToAppearance').click();await p.locator('#createCharacter').click();await p.locator('[data-confirm-accept]').click();
   await p.locator('#gameLoading').waitFor({state:'hidden',timeout:90000});
   await p.waitForFunction(()=>__rebrandQA.game&&__mareDiagnostics().lobby96.state==='ready',null,{timeout:90000});
   if(!characterFixture){
    await p.evaluate(()=>{__rebrandQA.game.level=55;__rebrandQA.game.gold=1000000;});
    characterFixture=await p.evaluate(()=>JSON.stringify(__rebrandQA.game));
   }else await p.evaluate(saved=>Object.assign(__rebrandQA.game,JSON.parse(saved)),characterFixture);
   await p.evaluate(()=>__rebrandQA.refresh());
   await p.evaluate(()=>document.fonts.ready);
   // The existing ResizeObserver places the access controls from this measured
   // edge. Wait for its frame after changing the character's level and wallet;
   // otherwise the first fingerprint can capture the previous profile height.
   const settleHud=()=>p.waitForFunction(()=>Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--profile-bottom'))===Math.ceil(document.querySelector('.topbar').getBoundingClientRect().bottom));
   await settleHud();
   const hud=()=>p.evaluate(()=>['.topbar.nautical-profile','#mainMenu','.action-panel','#cobyOfferOpen','#journeyToggle','#chatCornerToggle'].map(selector=>{
    const e=document.querySelector(selector),r=e.getBoundingClientRect(),s=getComputedStyle(e);
    return {selector,x:r.x,y:r.y,width:r.width,height:r.height,font:s.font,background:s.background,border:s.border};
   }));
   fingerprints[label]=await hud();
   const gameState=()=>p.evaluate(()=>JSON.stringify({inventory:__rebrandQA.game.inventory,equipment:__rebrandQA.game.equipment,attributes:__rebrandQA.game.attributes,gold:__rebrandQA.game.gold,preferences:__rebrandQA.game.preferences}));
   const initial=await gameState();
   const shot=async name=>{await p.mouse.move(1,1);await p.screenshot({path:path.join(out,label+'-'+name+'.png')});};
   const open=async(panel,tab)=>{await p.evaluate(([panel,tab])=>__rebrandQA.open(panel,tab),[panel,tab]);await p.evaluate(()=>document.fonts.ready);};
   const fits=async()=>{
    const box=await p.locator('#panelOverlay > .dialog').boundingBox();
    assert(box.x>=-1&&box.y>=-1&&box.x+box.width<=1367&&box.y+box.height<=901,'window fits desktop');
    assert(await p.locator('#dialogBody').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'no horizontal window overflow');
   };
   await shot('hud-preserved');
   for(const [panel,tab,name] of [['inventory',null,'inventory'],['forge',null,'forge'],['character','talents','talents'],['character','achievements','achievements'],['contracts',null,'contracts'],['myprofile',null,'profile'],['settings',null,'settings']]){
    await open(panel,tab);await fits();
    if(panel==='myprofile')await p.waitForFunction(()=>document.querySelector('#captainPortraitState')?.hidden,null,{timeout:30000});
    await shot(name);
   }
   await p.locator('[data-settings-card=audio]').click();await fits();await shot('audio');
   await p.locator('[data-captain-music-volume]').focus();await p.keyboard.press('ArrowRight');
   assert(await p.locator('[data-captain-music-volume]').evaluate(e=>e===document.activeElement),'audio keyboard focus retained');
   await p.evaluate(()=>__rebrandQA.close());await p.evaluate(()=>__rebrandQA.merchant());await fits();await shot('merchant');
   await p.evaluate(()=>__rebrandQA.close());await p.locator('#potionSettingsToggle').click();await shot('potions');await p.keyboard.press('Escape');
   await p.locator('#cobyOfferOpen').click();await p.locator('#cobyOfferArt').evaluate(e=>e.decode());await shot('coby');
   if(label==='after'){
    assert.match(await p.locator('#cobyOfferPrice').innerText(),/1\.000\.000 Berry/);
    assert.equal(await p.locator('#cobyOfferBuy').evaluate(e=>getComputedStyle(e).position),'static','purchase is a visible native control');
   }
   await p.locator('#cobyOfferClose').click();
   await p.locator('#journeyToggle').click();await shot('expedition');await p.locator('#floatingExpedition [data-close-window]').click();
   assert.equal(await gameState(),initial,'window navigation does not spend currency or change character items/preferences');
   await settleHud();
   assert.deepEqual(await hud(),fingerprints[label],'opening and closing the windows preserves access HUD');
   if(label==='after'){
    await p.setViewportSize({width:390,height:844});
    for(const [panel,tab,name] of [['inventory',null,'inventory-mobile'],['forge',null,'forge-mobile'],['settings',null,'settings-mobile'],['myprofile',null,'profile-mobile']]){
     await open(panel,tab);
     assert(await p.locator('#dialogBody').evaluate(e=>e.scrollWidth<=e.clientWidth+1),name+' has no horizontal overflow');
     assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' fits viewport');
     await shot(name);
    }
    await p.evaluate(()=>__rebrandQA.close());await p.locator('#cobyOfferOpen').click();
    await p.locator('#cobyOfferArt').evaluate(e=>e.decode());
    const coby=await p.locator('#cobyOfferDialog').boundingBox();
    assert(coby&&coby.x>=0&&coby.y>=0&&coby.x+coby.width<=390&&coby.y+coby.height<=844,'Coby fits the mobile viewport');
    await p.locator('#cobyOfferBuy').scrollIntoViewIfNeeded();await p.locator('#cobyOfferBuy').click({trial:true});
    await shot('coby-mobile');await p.locator('#cobyOfferClose').click();
   }
   assert.deepEqual(errors,[],label+' runtime errors');
   await context.close();activePage=null;
  }
  if(base)assert.deepEqual(fingerprints.after,fingerprints.before,'V4 must leave the permanent access HUD identical to baseline');
  fs.writeFileSync(path.join(out,'hud-preservation.json'),JSON.stringify(fingerprints,null,2));
  console.log('PASS V4: real internal windows, baseline comparison, fixed HUD preservation, keyboard audio, native Coby purchase, responsive layout and unchanged game state.');
 }catch(error){
  if(activePage&&!activePage.isClosed())await activePage.screenshot({path:path.join(out,activeLabel+'-failure.png')}).catch(()=>{});
  throw error;
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
