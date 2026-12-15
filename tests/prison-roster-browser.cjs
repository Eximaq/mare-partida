'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const {preparePostOnboarding}=require('./helpers/post-onboarding-browser.cjs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
 try{
  const ctx=await browser.newContext({viewport:{width:1366,height:768}});
  await preparePostOnboarding(ctx);
  const page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/game.js*',async route=>{
   const response=await route.fetch();
   const body=(await response.text()).replace('  window.__mareDiagnostics=',"  window.prisonQA={get game(){return game},get mob(){return world.mobs[0]},get hero(){return world.hero},open:openPanel};window.__mareDiagnostics=");
   await route.fulfill({response,body});
  });
  await page.goto(process.env.MARE_TEST_URL,{waitUntil:'domcontentloaded'});
  await page.locator('#characterName').fill('Marujo');
  for(const sel of ['#nextToClass','#nextToAppearance','#createCharacter','[data-confirm-accept]'])await page.locator(sel).click();
  await page.waitForFunction(()=>document.querySelector('#worldLoading').dataset.state==='ready',null,{timeout:90000});
  await page.keyboard.press('Escape');
  const shot=name=>page.screenshot({path:path.join(process.env.MARE_QA_DIR||'tmp',name+'.png')});
  const report=await page.evaluate(async()=>{
   const art=await import('./prison-art.js');
   const canvas=document.createElement('canvas');canvas.width=1100;canvas.height=850;
   const c=canvas.getContext('2d');c.fillStyle='#162021';c.fillRect(0,0,1100,850);c.fillStyle='#ffe9b3';c.textAlign='center';c.font='13px system-ui';
   const floors=[1,2,3,4,5,6,7,8,9,19,10,20,30,40,50,60,70,80,90,100];
   for(const [i,floor] of floors.entries()){
    const x=i%5*220+110,y=Math.floor(i/5)*210+173;
    for(const emberFacing of ['west','east','north','south']){
     const a={x,y,emberFacing};
     for(let n=0;n<200;n++){
      if(art.draw(c,floor,a,0)==='ready')break;
      if(n===199)throw Error('Atlas '+floor+' '+emberFacing);
      await new Promise(resolve=>setTimeout(resolve,20));
     }
     c.clearRect(x-109,y-172,218,173);c.fillStyle='#162021';c.fillRect(x-109,y-172,218,173);
     art.draw(c,floor,a,0);
    }
    c.fillStyle='#ffe9b3';c.fillText(floor+' · '+MarePrison.enemyName(floor),x,y+20);
   }
   return canvas.toDataURL();
  });
  require('node:fs').writeFileSync(path.join(process.env.MARE_QA_DIR||'tmp','elenco563.png'),Buffer.from(report.split(',')[1],'base64'));
  await page.evaluate(()=>{const g=prisonQA.game;g.level=100;g.impelDown={version:1,cleared:59,claimed:[],options:{autoAdvance:false,pauseBeforeBoss:true}};prisonQA.open('prison')});
  await page.waitForFunction(()=>document.querySelector('.prison-hero-monster')?.dataset.state==='available');
  assert.match(await page.locator('.prison-enemy-caption').innerText(),/Ferro em Brasa/);
  await shot('andar60');
  await page.setViewportSize({width:390,height:844});await shot('andar60-celular');
  await page.setViewportSize({width:1366,height:768});
  await page.locator('[data-prison-enter]').click();
  await page.waitForFunction(()=>prisonQA.mob?.source==='impel-down'&&prisonQA.mob?.prisonPose&&Math.hypot(prisonQA.hero.x-prisonQA.mob.x,prisonQA.hero.y-prisonQA.mob.y)<365);
  await shot('duelo60');
  assert.deepEqual(errors,[]);console.log('20 sprites, quatro direções, prévia e combate do andar 60');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
