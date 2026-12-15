'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),artRoot=process.env.MARE_ASSET_ROOT||root;
const out=process.env.MARE_QA_DIR||path.join(require('node:os').tmpdir(),'mare-contract-notices');
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,
  args:process.env.CHROME_ARGS_JSON?JSON.parse(process.env.CHROME_ARGS_JSON):[]});
 try{
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const index=await fs.readFile(path.join(root,'index.html'),'utf8');
  const styles=[...index.matchAll(/<link[^>]*rel="stylesheet"[^>]*>/g)].map(match=>match[0]).join('\n');
  await page.route('http://contracts.test/**',async route=>{
   const name=new URL(route.request().url()).pathname.slice(1);
   if(!name)return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1">'+styles+'</head><body><main id="app"><div id="panelOverlay" class="overlay contracts-mode hud-density"><section class="dialog" role="dialog"><header class="dialog-header"><div><small>KAIZOKU IDLE</small><h2 id="dialogTitle">Quadro de Contratos</h2></div></header><div id="dialogBody"></div></section></div></main></body></html>'});
   try{
    const file=path.join(name.startsWith('assets/')?artRoot:root,name);
    const bytes=await fs.readFile(file).catch(error=>{if(name.startsWith('assets/')&&process.env.MARE_ASSET_FALLBACK)return fs.readFile(path.join(process.env.MARE_ASSET_FALLBACK,name));throw error;});
    const contentType=({'.css':'text/css','.js':'application/javascript','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream';
    await route.fulfill({contentType,body:bytes});
   }catch{await route.fulfill({status:404,body:'Missing test resource'});}
  });
  await page.goto('http://contracts.test/');
  for(const file of ['ui-system.js','contract-system.js','contracts-board.js'])await page.addScriptTag({path:path.join(root,file)});
  for(const [width,height] of [[1440,900],[390,844]]){
   await page.setViewportSize({width,height});
   await page.evaluate(()=>{
    const objectives=[{id:'weekly-combat',title:'Monstros derrotados',target:2,current:2},{id:'weekly-berry',title:'Tesouros da Semana',target:8,current:3}];
    const mission={id:'weekly-mission-upgrade',title:'Aprimorar equipamento',target:7,current:0,claimed:false,xp:175};
    const data=window.__contractNoticeData={period:'weekly',quests:[mission,...objectives],progress:q=>q.current,
     weekly:{cycle:30,claimed:false,objectives}};
    document.getElementById('dialogBody').innerHTML=MareContractsBoard.render(data);
   });
   const dots=page.locator('.reward-pending-dot'),all=page.locator('[data-contract-claim-all]');
   assert.equal(await dots.count(),0,'a partially completed weekly reward must not notify');
   assert(await all.isDisabled());
   const combat=page.locator('[data-contract-id="weekly-combat"]');
   assert.equal(await combat.getAttribute('data-state'),'ready');
   assert.equal(await combat.locator('.contract-state').innerText(),'Concluído');
   assert.equal(await combat.locator('[data-claim]').count(),0,'a weekly objective alone has no individual payout');
   const refresh=async change=>page.evaluate(change);
   await refresh(()=>{__contractNoticeData.quests[0].current=7;MareContractsBoard.refresh(document.getElementById('dialogBody'),__contractNoticeData);});
   assert.equal(await page.locator('[data-contract-period="weekly"] .reward-pending-dot').count(),1);
   assert.equal(await page.locator('[data-contract-id="weekly-mission-upgrade"] .reward-pending-dot').count(),1);
   assert.equal(await all.isDisabled(),false);
   await refresh(()=>{__contractNoticeData.quests[0].claimed=true;MareContractsBoard.refresh(document.getElementById('dialogBody'),__contractNoticeData);});
   assert.equal(await dots.count(),0,'confirmed mission claims clear every notification without reopening the board');
   assert(await all.isDisabled());
   await page.waitForFunction(()=>[...document.querySelectorAll('.contracts-board .contract-icon')].every(image=>image.complete&&image.naturalWidth));
   await page.screenshot({path:path.join(out,'weekly-no-pending-'+width+'.png')});
   await refresh(()=>{__contractNoticeData.weekly.objectives[1].current=8;MareContractsBoard.refresh(document.getElementById('dialogBody'),__contractNoticeData);});
   assert.equal(await page.locator('[data-contract-period="weekly"] .reward-pending-dot').count(),1);
   assert.equal(await page.locator('[data-claim="weekly-reward"]').count(),1);
   await refresh(()=>{__contractNoticeData.weekly.claimed=true;MareContractsBoard.refresh(document.getElementById('dialogBody'),__contractNoticeData);});
   assert.equal(await dots.count(),0);
   assert(await all.isDisabled());
   await refresh(()=>{const data=__contractNoticeData;data.weekly.cycle++;data.weekly.claimed=false;for(const q of data.quests){q.current=0;q.claimed=false;}MareContractsBoard.refresh(document.getElementById('dialogBody'),data);});
   assert.equal(await dots.count(),0,'rollover cannot inherit a claimed week notification');
  }
  assert.deepEqual(errors,[]);
  console.log('Contract board passed in real Chromium: 1440 and 390 px, incomplete rewards, available mission, confirmed claim, final reward, rollover, and live badge removal.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
