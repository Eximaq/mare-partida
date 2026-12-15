'use strict';
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 try{
  const page=await browser.newPage();
  const root=path.resolve(__dirname,'..'),read=name=>fs.readFileSync(path.join(root,name),'utf8');
  const html=read('index.html'),js=read('game.js');
  const badges=html.slice(html.indexOf('<div id="hudActiveBoosts"'),html.indexOf('<section id="characterPoster"'));
  const logic=js.match(/function elapsedString[^\n]+/)[0]+'\n'+js.slice(js.indexOf('function updateBoostHud('),js.indexOf('function updateMiniHud('));
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('http://localhost/**',route=>{
   const url=new URL(route.request().url());
   if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><html><meta charset="UTF-8"><body style="margin:0;background:#142632"><div id="app" class="hud-nautical"><div class="nautical-profile" style="padding:8px;width:264px">'+badges+'</div></div></body></html>'});
   const file=path.resolve(root,'.'+url.pathname);
   return file.startsWith(root+path.sep)&&fs.existsSync(file)?route.fulfill({path:file}):route.abort();
  });
  await page.goto('http://localhost/');
  for(const f of ['hud-glass.css','hud-mobile.css'])await page.addStyleTag({content:read(f)});
  await page.addScriptTag({content:`
   const $=id=>document.getElementById(id),start=Date.now(),ONLINE_GAME={data:{online:{contracts:{xpBoostUntil:start+500000},battle:{}}}};
   const game={equipment:{weapon:{id:'sword'}},services:{food:{attribute:'strength',power:8,end:start+3500000},adjustments:{sword:{kind:'attack',power:6,end:start+2400000}},change:{end:start+91000000}}};
   ${logic}
   window.draw=(dt=0)=>updateBoostHud({now:start+dt,dropBoostUntil:start+400000});
   draw();`});
  assert.deepEqual(errors,[]);
  assert.equal(await page.locator('#hudActiveBoosts .hud-boost:not([hidden])').count(),5);
  assert.equal(await page.locator('#hudBoostFood time').textContent(),'58:20');
  assert.equal(await page.locator('#hudBoostWeapon time').textContent(),'40:00');
  for(const width of [360,1280]){
   await page.setViewportSize({width,height:800});
   assert(await page.locator('#hudActiveBoosts').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   await page.evaluate(async()=>Promise.all([...document.images].map(i=>i.decode())));
   if(process.env.MARE_QA_DIR)await page.locator('#hudActiveBoosts').screenshot({path:path.join(process.env.MARE_QA_DIR,'timers-'+width+'.png')});
  }
  await page.evaluate(()=>{game.services=JSON.parse(JSON.stringify(game.services));game.equipment.weapon=null;draw(1000)});
  assert.equal(await page.locator('#hudBoostFood time').textContent(),'58:19');
  assert(await page.locator('#hudBoostWeapon').isHidden());
  await page.evaluate(()=>{game.equipment.weapon={id:'sword'};game.services.adjustments.sword.kind='slot';draw(2000)});
  assert.match(await page.locator('#hudBoostWeapon b').textContent(),/Encaixe/);
  await page.evaluate(()=>draw(3500000));
  assert(await page.locator('#hudBoostFood').isHidden());
  assert(await page.locator('#hudBoostChange').isVisible());
  await page.evaluate(()=>draw(91000000));
  assert(await page.locator('#hudActiveBoosts').isHidden());
  console.log('PASS HUD countdown, restore, weapon switch, expiry and wrapping');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
