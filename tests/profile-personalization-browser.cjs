'use strict';
// Actual profile renderers/styles; isolated public character data and approved preview artwork.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),out=process.env.MARE_QA_DIR||'/tmp/kaizoku-profile-qa';
const index=fs.readFileSync(path.join(root,'index.html'),'utf8');
const gameSource=fs.readFileSync(path.join(root,'game.js'),'utf8'),pickerStart=gameSource.indexOf('  async function chooseDisplayTitle(){');
const pickerSource=gameSource.slice(pickerStart,gameSource.indexOf('\n  }\n',pickerStart)+5);
const links=(index.match(/<link\b[^>]*rel="stylesheet"[^>]*>/g)||[]).filter(tag=>fs.existsSync(path.join(root,tag.match(/href="([^"]+)"/)?.[1]||'')));
const html='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+links.join('')+'<style>body{margin:0;background:#10181d}#app{width:100vw;height:100dvh}#fixtureChat{display:none}</style></head><body><div id="app" class="hud-nautical"><div id="panelOverlay" class="overlay hud-density social-mode" data-ui-panel="social-friends" role="dialog" aria-modal="true" aria-label="Perfil"><div class="dialog"><div class="dialog-header"><div><small>KAIZOKU IDLE</small><h2 id="dialogTitle">Perfil do personagem</h2></div><button type="button" class="kaizoku-context-help" aria-label="Ajuda desta tela">?</button><button id="closePanel" class="close-button" aria-label="Fechar janela">×</button></div><div id="dialogBody" class="dialog-body"></div></div></div><section id="fixtureChat"><div class="chat-tabs"></div><div id="gameLog"></div><form id="chatForm"><input id="chatInput"></form></section></div></body></html>';
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage({viewport:{width:1366,height:900}}),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('https://kaizoku.test/**',route=>{
   const url=new URL(route.request().url());if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:html});
   const file=path.join(root,decodeURIComponent(url.pathname));
   if(file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
   return route.fulfill({status:204,body:''});
  });
  await page.goto('https://kaizoku.test/');
  for(const file of ['ui-system.js','hierarchy-system.js','display-title-ui.js','player-hub.js','social-ui.js'])await page.addScriptTag({path:path.join(root,file)});
  await page.evaluate(async()=>{
   const image=new Image();image.src='assets/skins/visual-completo/luffy/icon.png';await image.decode().catch(()=>{});
   const draw=canvas=>{if(!image.naturalWidth)return false;const c=canvas.getContext('2d');c.clearRect(0,0,canvas.width,canvas.height);c.imageSmoothingEnabled=false;c.drawImage(image,0,0,canvas.width,canvas.height);canvas.dataset.ready='true';return true;};
   const gear=[['weapon','Arma principal',125,'LV. 10 Bastão Medicinal de Drum'],['head','Cabeça',157,'LV. 15 Diadema da Tormenta'],['coat','Peitoral',151,'LV. 15 Sobretudo do Almirante'],['cape','Capa',156,'Capa do Almirante Carmesim'],['hands','Mãos',131,'LV. 22 Luvas do Navegante'],['pants','Calça',133,'LV. 15 Calças do Convés'],['feet','Pés',134,'LV. 15 Botas do Corsário'],['fruit','Akuma no Mi',63,'Beri-Beri no Mi']].map(([key,slot,def,name])=>({key,slot,def,name,icon:'assets/ui/items-approved/item-'+def+'.png',detail:{name}}));
   const person={id:'peer',name:'Xndr',crew:{tag:'NV'},level:24,classId:'healer',factionId:'government',online:true,equipment:{},actions:{crew:'crew_not_joined'},publicProfile:{title:'Agente Oficial',power:3401,bounty:'859303',equipmentHidden:false,items:[],bannerId:'ocean',titles:{selected:'hierarchy-2',options:[{id:'hierarchy-1',label:'Agente Menor',gold:false},{id:'hierarchy-2',label:'Agente Oficial',gold:false},{id:'beta-golden-age',label:'Membro da Era de Ouro',gold:true},{id:'coliseu-diamante',label:'Gladiador de Diamante',gold:false}]}}};
   window.fixture={person,gear,draw};
   const body=document.getElementById('dialogBody');let social;
   social=MareSocialUI.create({body,chat:document.getElementById('fixtureChat'),available:()=>true,canWrite:()=>true,selfId:()=> 'self',selfName:()=> 'Navegante',faction:()=> 'Governo Mundial',className:()=> 'Curandeiro',identity:(_,name)=>name,profileClassIcon:()=> 'assets/ui/items-approved/item-31.png',profileEquipment:()=>gear,
    draw,read:async q=>q.view==='profile'?{character:person}:{friends:[],matches:[],blocked:[],incoming:[],outgoing:[]},command:async()=>({}),openPanel:id=>social.open(id),profileMode(){},alert(){},mailReceived(){}});
   window.social=social;social.openContact(person,'profile');
  });
  await page.waitForSelector('.social-profile-gear li');await page.evaluate(()=>document.fonts.ready);
  for(const [name,width,height] of [['desktop',1366,900],['portrait',390,844],['small',320,640],['landscape',844,390]]){
   await page.setViewportSize({width,height});
   await page.locator('[data-social-id="gear"][data-social-action="profile-tab"]').click();
   const dialog=page.locator('#panelOverlay > .dialog'),rect=await dialog.boundingBox();
   assert(rect&&rect.x>=-1&&rect.y>=-1&&rect.x+rect.width<=width+1&&rect.y+rect.height<=height+1,name+' profile stays inside viewport');
   assert(await page.locator('#dialogBody').evaluate(e=>e.scrollWidth<=e.clientWidth+1),name+' profile has no horizontal overflow');
   if(height>=800)assert(await page.locator('#dialogBody').evaluate(e=>e.scrollHeight<=e.clientHeight+1),name+' profile fits without main scrolling');
   assert.equal(await page.locator('.social-profile-item').count(),8);
   assert(await page.locator('.social-profile-item strong').first().evaluate(e=>parseFloat(getComputedStyle(e).fontSize)>=(innerWidth<=520?16:17)),'equipment names stay readable');
   assert(await page.locator('.social-profile-title').evaluate(e=>parseFloat(getComputedStyle(e).fontSize)>=(innerWidth<=520?18:20)),'active title stays readable');
   assert.equal(await page.locator('.social-profile-item:visible').count(),width<=520?4:8);
   if(width<=520){
    await page.locator('[data-social-action="profile-gear-page"][data-social-id="1"]').click();
    assert.equal(await page.locator('.social-profile-item:visible').count(),4);
    assert(await page.locator('.social-profile-item:visible').first().textContent().then(text=>text.includes('Luvas')));
    await page.locator('[data-social-action="profile-gear-page"][data-social-id="0"]').click();
   }
   await dialog.screenshot({path:path.join(out,'perfil-equipamentos-'+name+'.png')});
   await page.locator('[data-social-id="titles"][data-social-action="profile-tab"]').click();
   assert.equal(await page.locator('[data-public-title]').count(),4);
   assert.equal(await page.locator('[data-public-title] > .profile-title-icon').count(),4);
   assert.equal(await page.locator('[data-public-title="hierarchy-2"] [data-rank-art]').getAttribute('data-rank-art'),'government:2');
   assert(await page.locator('[data-public-title="coliseu-diamante"] img').evaluate(e=>e.complete&&e.naturalWidth>0),'existing Coliseu artwork loaded');
   assert(await page.locator('[data-public-title] strong').first().evaluate(e=>parseFloat(getComputedStyle(e).fontSize)>=18),'title names stay readable');
   assert.equal(await page.locator('[data-public-title="hierarchy-2"] small').textContent(),'Em uso');
   await dialog.screenshot({path:path.join(out,'perfil-titulos-'+name+'.png')});
  }
  await page.evaluate(()=>{
   const overlay=document.getElementById('panelOverlay');overlay.className='overlay hud-density captain-hd-mode';overlay.dataset.uiPanel='myprofile';document.getElementById('dialogTitle').textContent='Meu Perfil';
   const game={characterId:'self',name:'Xndr',level:24,classId:'healer',factionId:'government',hierarchyTier:2,preferences:{profileBanner:'ocean'},equipment:{},displayTitles:fixture.person.publicProfile.titles};
   const snapshot={game,online:false,stats:{power:3401},className:'Curandeiro',factionName:'Governo Mundial',factionIcon:'assets/ui/faction-emblems/government.png',classIcon:'assets/ui/items-approved/item-31.png',title:'Agente Oficial',equipment:[]};
   const render=()=>{document.getElementById('dialogBody').innerHTML=MarePlayerHub.render('myprofile',snapshot);MarePlayerHub.hydrate('myprofile');};
   MarePlayerHub.configure({redraw:render,drawPortrait:fixture.draw,setProfileBanner:async id=>{game.preferences.profileBanner=id;return true;}});render();
   document.querySelector('[data-profile-tab="custom"]').click();window.fixture.own=game;
  });
  for(const [name,width,height] of [['desktop',1366,900],['portrait',390,844],['small',320,640]]){
   await page.setViewportSize({width,height});
   const colors=[];
   for(const color of ['ocean','ember','forest']){
    await page.locator('[data-profile-banner-choice="'+color+'"]').click();
    await page.waitForFunction(color=>document.querySelector('.captain-profile-banner').dataset.profileBanner===color,color);
    colors.push(await page.locator('.captain-profile-banner').evaluate(e=>getComputedStyle(e).backgroundImage));
    assert.equal(await page.locator('[data-profile-banner-choice="'+color+'"]').getAttribute('aria-pressed'),'true');
   }
   assert.equal(new Set(colors).size,3,'all three banner colors must actually render');
   const dialog=page.locator('#panelOverlay > .dialog'),rect=await dialog.boundingBox();
   assert(rect&&rect.x>=-1&&rect.y>=-1&&rect.x+rect.width<=width+1&&rect.y+rect.height<=height+1,name+' customization stays inside viewport');
   assert(await page.locator('#dialogBody').evaluate(e=>e.scrollWidth<=e.clientWidth+1),name+' customization has no horizontal overflow');
   if(height>=800)assert(await page.locator('#dialogBody').evaluate(e=>e.scrollHeight<=e.clientHeight+1),name+' customization fits without main scrolling');
   await dialog.screenshot({path:path.join(out,'perfil-personalizar-'+name+'.png')});
  }
  for(const [name,width,height] of [['desktop',1366,900],['portrait',390,844]]){
   await page.setViewportSize({width,height});
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   await page.evaluate(source=>{
    const open=new Function('game','ONLINE_GAME','onlineItemCommand','renderPanel','updateUI','keys',source+';return chooseDisplayTitle;')(fixture.own,{controlled:true},async()=>false,()=>{},()=>{},new Set());
    return open();
   },pickerSource);
   const picker=page.locator('#titlePicker');
   assert.equal(await picker.locator('.title-picker-row > .profile-title-icon').count(),4);
   assert(await picker.evaluate(e=>e.scrollWidth<=e.clientWidth+1),'title chooser has no horizontal overflow');
   assert(await picker.locator('.title-picker-options').evaluate(e=>e.scrollHeight<=e.clientHeight+1),'four titles fit without an unnecessary scroll area');
   assert(await picker.locator('.captain-gold-icon').evaluate(e=>getComputedStyle(e).backgroundImage.includes('captain-hd/icons.webp')),'special title artwork is also styled outside the main overlay');
   await picker.screenshot({path:path.join(out,'perfil-escolher-titulo-'+name+'.png')});
   await picker.getByRole('button',{name:'Fechar',exact:true}).click();
  }
  assert.deepEqual(errors,[]);console.log('Profile UI: readable text, equipment paging, title artwork/chooser, three rendered colors and desktop/mobile/landscape fit. Screenshots: '+out);
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
