const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 try{
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const root=path.resolve(__dirname,'..');
  await page.route('http://localhost/**',async route=>{
   const url=new URL(route.request().url());
   if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body><main id="app"><div id="panelOverlay" class="hud-density profession-mode"><section class="dialog"><header><h2>Minha Profissão</h2></header><div id="dialogBody"></div></section></div></main></body></html>'});
   const p=path.resolve(root,'.'+url.pathname);
   if(!p.startsWith(root+path.sep)||!require('fs').existsSync(p))return route.abort();
   return route.fulfill({path:p});
  });
  await page.goto('http://localhost/');
  await page.emulateMedia({reducedMotion:'reduce'});
  const file=name=>path.join(__dirname,'..',name);
  for(const css of ['ui-tokens','styles','ui-nautical','ui-components','crew-ui','crew-workspace','hud-event-theme','profession-panel','profession-daily','hud-context-help'])await page.addStyleTag({url:'/'+css+'.css'});
  for(const name of ['crew-ui','hud-context-help','profession-panel','item-catalog','profession-services','profession-services-ui']){
   if(require('fs').existsSync(file(name+'.js')))await page.addScriptTag({path:file(name+'.js')});
  }
  await page.evaluate(()=>{
   const now=Date.now();
   window.fixture={crew:{group:{members:[{id:'cook',name:'Marina',profession:{id:'cook',level:10}}],benefits:{cook:.06},facilities:{galley:3}}},profession:{profession:'cook',level:10,levelStartXp:10800,experience:10800,nextLevelXp:null,
    choices:[{id:'cook',name:'Cozinheiro',benefitEffect:'de Vitalidade',maxBenefit:.1,facility:'galley'}],daily:{dayKey:'today',serverNow:now,nextResetAt:now+100000,available:true},
    services:{now,id:'cook',payouts:[{product:'meal:spirit:8',amount:'5000',paid_at:now},{product:'potion:mana:2',amount:'180',paid_at:now}],orders:[],pantry:[],pharmacy:[{kind:'health',tier:2,quantity:100}],stock:{herb:52,timber:38,seasoning:74,potions:3,manaPotions:1,life2:5},meals:[{attribute:'strength',power:5,quantity:2}],food:{attribute:'vitality',power:8,end:now+3300000},adjustments:[],healthTiers:[1],manaTiers:[1]}}};
   const client={available:true,controlled:true,data:{online:{crewAvailable:true},character:{id:'cook'}}};
   window.panel=MareProfessionPanel.create({client,read:async()=>fixture,confirm:(title,message,accept)=>{window.review={title,message}}});
   panel.open(document.querySelector('#dialogBody'));
  });
  await page.locator('[data-profession-start]').waitFor({timeout:2500});
  assert.equal(await page.getByRole('button',{name:'Serviços',exact:true}).count(),1);
  await page.getByRole('button',{name:'Serviços',exact:true}).click();
  assert.equal(await page.locator('[data-profession-start]').count(),0);
  assert.equal(await page.locator('[data-recipe]').count(),5);
  const help=page.locator('[data-hud-help="service-cook"]');
  assert.equal(await help.count(),1);
  await help.click();
  assert.match(await page.locator('#hudContextHelp').innerText(),/5%.*monstro/);
  assert.match(await page.locator('#hudContextHelp').innerText(),/50%.*antigos.*própri/s);
  await page.keyboard.press('Escape');
  const history=page.locator('.ps-payouts');
  await history.locator('summary').click();
  assert.match(await history.innerText(),/Taça de amoras.*5\.000 Berry.*Energia II.*180 Berry/s);
  await history.locator('summary').click();
  await page.mouse.move(1,1);
  await page.locator('[data-recipe="dexterity"]').click();
  await page.getByRole('button',{name:'Aumentar quantidade'}).first().click();
  await page.getByRole('button',{name:/Abastecer/}).first().click();
  assert.match(await page.evaluate(()=>review.message),/Destreza.*2 un./s);
  assert.match(await page.evaluate(()=>review.message),/60.*74/s);
  await page.getByRole('button',{name:'Aumentar quantidade'}).first().click();
  assert.equal(await page.getByRole('button',{name:/Abastecer/}).first().isDisabled(),true);
  await page.getByRole('button',{name:'Diminuir quantidade'}).first().click();
  await page.locator('[data-recipe="strength"]').click();
  for(const width of [1280,390,320,360]){
   await page.setViewportSize({width,height:820});
   await page.evaluate(async()=>{document.querySelector('.dialog').scrollTop=0;await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode()))});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
   assert.equal(await page.locator('.ps-book').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
   assert(await page.locator('.ps-tabs button').evaluateAll(buttons=>buttons.every(b=>b.scrollWidth<=b.clientWidth+1&&b.offsetHeight>=44)));
   const step=await page.locator('.ps-step').first().evaluate(el=>{
     const left=el.firstElementChild.getBoundingClientRect(),right=el.lastElementChild.getBoundingClientRect();
     const box=el.getBoundingClientRect();
     return Math.max(left.left-box.left,box.right-right.right);
   });
   assert(step<=2,'Os botões devem delimitar o seletor de quantidade em '+width+' px');
   if(process.env.MARE_QA_DIR)await page.screenshot({path:path.join(process.env.MARE_QA_DIR,'services-'+width+'.png'),fullPage:true});
  }
  await history.locator('summary').click();
  assert.equal(await history.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  if(process.env.MARE_QA_DIR)await history.screenshot({path:path.join(process.env.MARE_QA_DIR,'commissions-360.png')});
  await history.locator('summary').click();
  await page.getByRole('button',{name:'Consumir'}).first().click();
  assert.match(await page.evaluate(()=>review.message),/Vitalidade/);
  for(const [job,name] of Object.entries({doctor:'Médico',carpenter:'Carpinteiro',navigator:'Navegador',command:'Oficial de Comando'})){
   await page.evaluate(({job,name})=>{
    fixture.profession.profession=job;
    fixture.profession.choices=[{id:job,name}];
    fixture.crew.group.members[0].profession.id=job;
    panel.update(structuredClone(fixture));
    document.querySelector('#dialogBody').scrollTop=0;
   },{job,name});
   if(job==='command')assert.equal(await page.locator('.ps-medal strong').textContent(),'+5% XP');
   if(job==='doctor'){
    assert.equal(await page.locator('[data-brew]').count(),4);
    await page.locator('[data-brew="mana:3"]').click();
    await page.getByRole('button',{name:/Preparar/}).first().click();
    assert.match(await page.evaluate(()=>review.message),/Energia.*100.*30 de 52/s);
   }
   if(job==='carpenter')assert.match(await page.locator('.ps-book').innerText(),/Madeira Naval.*38/);
   for(const width of [1280,360]){
    await page.setViewportSize({width,height:820});
    await page.locator('[data-job='+job+']').waitFor({timeout:1500});
    await page.evaluate(async()=>{await Promise.all([...document.querySelectorAll('.ps-book img')].map(i=>i.decode()))});
    assert.equal(await page.locator('.ps-scene').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,job+' '+width);
    if(process.env.MARE_QA_DIR)await page.locator('.dialog').screenshot({path:path.join(process.env.MARE_QA_DIR,job+'-panel-'+width+'.png')});
    if(process.env.MARE_QA_DIR)await page.locator('.ps-scene').screenshot({path:path.join(process.env.MARE_QA_DIR,job+'-'+width+'.png')});
   }
  }
  await page.evaluate(()=>{
   fixture.profession.profession='cook';
   fixture.profession.choices=Object.entries({cook:'Cozinheiro',doctor:'Médico',carpenter:'Carpinteiro',navigator:'Navegador',command:'Oficial de Comando'}).map(([id,name])=>({id,name}));
   Object.assign(fixture.profession.services,{scroll:'scroll1',rollover:Date.UTC(2026,11,21)});
   panel.update(structuredClone(fixture));
  });
  await page.locator('.ps-change summary').click({timeout:1800});
  assert.equal(await page.locator('.ps-change button').count(),4);
  await page.getByRole('button',{name:'Médico',exact:true}).click();
  // 74 temperos e 38 madeiras, arredondados separadamente. As 52 ervas são mantidas.
  assert.match(await page.evaluate(()=>review.message),/8\.100.*83.*Erva Marinha/s);
  for(const width of [360,1280]){
   await page.setViewportSize({width,height:820});
   assert.equal(await page.locator('.ps-change').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
   if(process.env.MARE_QA_DIR)await page.locator('.ps-change').screenshot({path:path.join(process.env.MARE_QA_DIR,'change-'+width+'.png')});
  }
  await page.getByRole('button',{name:'Tarefa diária',exact:true}).click();
  assert.equal(await page.locator('[data-profession-start]').count(),1);
  await page.evaluate(()=>{
   const s={...fixture.profession.services,doctor:7,pantry:[{power:8,attribute:'strength',quantity:4}]};
   const body=document.querySelector('#dialogBody');
   body.innerHTML=MareServiceUI.shop(s);
   body.addEventListener('input',e=>MareServiceUI.input(e,s));
   body.addEventListener('click',e=>MareServiceUI.click(e,s,(title,msg,ok)=>ok(),p=>window.purchase=p));
  });
  await page.getByRole('button',{name:'Aumentar quantidade'}).last().click();
  await page.getByRole('button',{name:'Comprar'}).last().click();
  assert.deepEqual(await page.evaluate(()=>purchase),{op:'buyMeal',attribute:'strength',power:8,quantity:2,total:20000});
  const potion=page.locator('.ps-row').nth(2);
  await potion.locator('input').fill('3');
  assert.equal(await potion.locator('output').textContent(),'383 Berry');
  assert.equal(await page.locator('.ps-book').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
