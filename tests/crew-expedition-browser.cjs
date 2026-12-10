'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const source=name=>fs.readFileSync(path.join(root,name),'utf8');
(async()=>{
 const executablePath=process.env.CHROME_PATH||process.env.CHROMIUM_PATH;
 const browser=await chromium.launch({headless:true,args:process.env.CHROME_ARGS?JSON.parse(process.env.CHROME_ARGS):['--no-sandbox'],...(executablePath?{executablePath}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:900}});page.setDefaultTimeout(3500);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setContent('<!doctype html><html lang="pt-BR"><head></head><body><div id="crewContributionBalance"></div><main id="host"></main></body></html>');
  for(const name of ['crew-flag.js','crew-expedition-ui.js','crew-ui.js'])await page.addScriptTag({content:source(name)});
  await page.evaluate(()=>{
   window.calls=[];window.prepared=false;window.rejectPreparation=true;
   const materials=[{profession:'doctor',name:'Suprimentos Médicos Navais',amount:38,dailyAmount:10,dailyLimit:12,contributors:1}];
   const run={id:'11111111-1111-4111-8111-111111111111',status:'active',damage:0,coins:0,materials:0,crewXp:0,snapshot:{remainingMs:90000,player:{id:'self',classId:'sword',hero:{x:470,y:350},hp:100,maxHP:100,energy:50,maxEnergy:50}}};
   window.fresh={crew:{group:{id:'crew',tag:'ONE',name:'Tripulação Teste',role:'captain',level:5,xp:200,nextLevelXp:1000,levelStartXp:0,capacity:20,memberCount:1,treasury:100000,members:[],missions:[],facilities:{hull:1,infirmary:1,galley:1,command:1,workshop:1,navigation:1,warehouse:3},benefits:{},materials,projects:[{facility:'infirmary',level:1,nextLevel:2,requiredCrewLevel:2,cost:100,materials:[{profession:'doctor',name:'Suprimentos Médicos Navais',available:38,required:40}]}],supplies:[]},coins:{balance:50,price:10,claims:[]},expedition:{available:true,status:'ready',canEnter:true,remainingMs:90000,bestDamage:0,todayDamage:0,rules:{durationMs:90000,maxCoins:8},run:null}},profession:{profession:'doctor',choices:[],level:1,experience:0,nextLevelXp:100}};
   window.controller=MareCrewUI.create({body:document.querySelector('#host'),headerBalance:document.querySelector('#crewContributionBalance'),read:async()=>structuredClone(fresh),command:async(action,payload)=>{calls.push([action,payload]);if(action==='crew.expedition'){fresh.crew.expedition={...fresh.crew.expedition,status:'active',canEnter:false,run};return {crewExpedition:structuredClone(fresh.crew.expedition)};}return {};},prepareExpedition:async()=>{if(rejectPreparation)throw Error('Arte indisponível');prepared=true;},onExpedition:next=>{if(!prepared)throw Error('Entrada sem preparação');window.opened=next;},onError:e=>e.message,confirm:()=>{},available:()=>true,canWrite:()=>true,selfId:()=> 'self'});
   controller.open();
  });
  await page.locator('[data-crew-view="expedition"]').click();
  await page.locator('[data-crew-action="expedition-enter"]').click();
  await page.getByRole('alert').filter({hasText:'Arte indisponível'}).waitFor();
  assert.equal(await page.evaluate(()=>calls.length),0,'a falha no preload não pode consumir tentativa');
  await page.evaluate(()=>{rejectPreparation=false;});
  await page.locator('[data-crew-action="expedition-enter"]').click();
  await page.waitForFunction(()=>!!window.opened);
  assert.deepEqual(await page.evaluate(()=>calls),[['crew.expedition',{op:'begin'}]]);
  assert.equal(await page.locator('[data-crew-action="expedition-enter"]').count(),0);
  await page.locator('[data-crew-action="expedition-resume"]').click();
  assert.equal(await page.evaluate(()=>calls.length),1,'retomar não consome nova entrada');
  await page.locator('[data-crew-action="material-facility"]').click();
  assert.equal(await page.locator('[data-crew-action="upgrade"][data-value="infirmary"]').isDisabled(),true,'Berry suficiente não ignora material insuficiente');
  await page.evaluate(async()=>{fresh.crew.group.supplies=[{itemId:'laugh-tale-star',name:'Estrela de Laugh Tale',price:50,remaining:1,weeklyLimit:1},{itemId:'kairoseki-anchor',name:'Âncora de Kairoseki',price:50,remaining:1,weeklyLimit:1}];await controller.refresh();});
  await page.locator('[data-crew-view="store"]').click();
  await page.locator('[data-crew-action="store-next"]').click();
  assert.equal(await page.locator('.crew-store').getAttribute('data-store-index'),'1');
  await page.addStyleTag({content:'*{box-sizing:border-box}body{margin:0;background:#11191c}#panelOverlay{min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:8px}.dialog-header{padding:10px 16px}#dialogTitle{margin:0}#host{min-width:0}'});
  for(const file of ['crew-ui.css','rebrand-social.css','crew-workspace.css'])await page.addStyleTag({content:source(file)});
  await page.evaluate(async()=>{
   const host=document.querySelector('#host'),app=document.createElement('div');app.id='app';app.innerHTML='<section id="panelOverlay" class="hud-density crew-mode" data-ui-panel="crew"><div class="dialog"><header class="dialog-header"><h2 id="dialogTitle">Tripulação</h2></header><div id="dialogBody"></div></div></section>';document.body.append(app);app.querySelector('#dialogBody').append(host);app.querySelector('.dialog-header').append(document.querySelector('#crewContributionBalance'));
   fresh.crew.expedition={...fresh.crew.expedition,status:'ready',canEnter:true,run:null};
   fresh.crew.group.materials=['doctor','command','cook','carpenter','navigator'].map((profession,i)=>({profession,name:['Suprimentos médicos','Planos de combate','Provisões','Madeira naval','Cartas náuticas'][i],amount:38+i*15,dailyAmount:10,dailyLimit:12,contributors:1}));await controller.refresh();
  });
  await page.locator('[data-crew-view="expedition"]').click();
  for(const viewport of [{width:1280,height:900},{width:390,height:844},{width:844,height:390}]){
   await page.setViewportSize(viewport);
   const result=await page.evaluate(()=>{const window=document.querySelector('.crew-window'),enter=document.querySelector('[data-crew-action="expedition-enter"]'),r=enter.getBoundingClientRect();return {horizontal:document.documentElement.scrollWidth>innerWidth+1,scroll:window.scrollHeight>window.clientHeight+1,windowHeight:window.clientHeight,scrollHeight:window.scrollHeight,scrollWidth:window.scrollWidth,width:window.clientWidth,button:r.toJSON(),height:innerHeight};});
   fs.mkdirSync(path.join(root,'tmp/crew-expedition-ui'),{recursive:true});await page.screenshot({path:path.join(root,'tmp/crew-expedition-ui',viewport.width+'x'+viewport.height+'.png')});if(result.scroll)console.log(await page.evaluate(()=>Object.fromEntries(['.crew-banner','.crew-nav','.crew-expedition-workspace','.crew-expedition-entry','.crew-expedition-materials','.crew-expedition-entry-body'].map(s=>[s,document.querySelector(s)?.getBoundingClientRect().toJSON()]))));assert.equal(result.horizontal,false,JSON.stringify({viewport,result}));assert.equal(result.scroll,false,JSON.stringify({viewport,result}));assert.ok(result.button.bottom<=result.height+1,JSON.stringify({viewport,result}));
  }
  await page.evaluate(()=>controller.close());
  assert.deepEqual(errors,[]);
  const legacy=await browser.newPage();legacy.setDefaultTimeout(2500);
  await legacy.setContent('<main id="host"></main>');
  for(const file of ['crew-flag.js','crew-ui.js'])await legacy.addScriptTag({content:source(file)});
  await legacy.evaluate(async fixture=>{window.legacy=MareCrewUI.create({body:document.querySelector('#host'),read:async()=>fixture,command:async()=>{},confirm:()=>{},available:()=>true,canWrite:()=>true});window.legacy.open();},await page.evaluate(()=>fresh));
  await legacy.locator('[data-crew-view="ship"]').click();await legacy.locator('.crew-ship-detail').waitFor();
  await legacy.locator('[data-crew-facility="infirmary"]').click();assert.equal(await legacy.locator('[data-crew-action="upgrade"]').isDisabled(),true);
  await legacy.evaluate(()=>window.legacy.close());await legacy.close();
  console.log('Tripulação: preflight, entrada única, retomada e materiais aprovados.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
