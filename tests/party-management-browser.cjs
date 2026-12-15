'use strict';
// Production party renderer, settings adapter, select upgrade and styles with an isolated command boundary.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),out=process.env.MARE_QA_DIR||path.join(os.tmpdir(),'kaizoku-party-management');
const styles=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<link[^>]*href="([^"?]+\.css)"[^>]*>/g)].map(m=>m[1]).filter(f=>fs.existsSync(path.join(root,f)));
const html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+styles.map(f=>'<link rel="stylesheet" href="/'+f+'">').join('')+'<style>body{margin:0;background:#182a34}#app{width:100vw;height:100dvh}#panelOverlay{position:fixed;inset:0;display:flex;align-items:center;justify-content:center}.hidden{display:none!important}</style><main id="app" class="hud-nautical"><section id="panelOverlay" class="overlay hud-density party-mode" data-ui-panel="party" role="dialog" aria-modal="true"><div class="dialog"><header class="dialog-header"><h2 id="dialogTitle">Grupo de Caçada</h2><button id="closePanel" class="close-button" aria-label="Fechar">×</button></header><div id="dialogBody" class="dialog-body"></div></div></section><aside id="partyCompact"></aside><div id="socialAnchor"><button id="socialMenuTrigger"></button><div id="socialQuickMenu" class="hidden"></div></div></main>';
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage({viewport:{width:1366,height:900}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://kaizoku.test/**',route=>{
   const pathname=decodeURIComponent(new URL(route.request().url()).pathname);if(pathname==='/')return route.fulfill({contentType:'text/html',body:html});
   const file=path.join(root,pathname);if(file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
   return route.fulfill({status:204,body:''});
  });
  await page.goto('https://kaizoku.test/');
  for(const name of ['character-catalog.js','ui-system.js','hud-context-help.js','party-ui.js','apps/account-client/game-session.js'])await page.addScriptTag({path:path.join(root,name)});
  await page.evaluate(()=>{
   const ids=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333','44444444-4444-4444-8444-444444444444'];
   window.$=id=>document.getElementById(id);window.fmt=n=>Math.round(Number(n)||0).toLocaleString('pt-BR');
   window.fixture={ids,commands:[],failNext:false,holdNext:false,pendingResolve:null};
   const group={id:'party',leaderId:ids[0],targetPolicy:'varied',lootMemberId:null,preparation:null,activity:{id:'room',kind:'hunt',destination:'dawn'},members:ids.map((id,i)=>({id,name:['Capitão Aurora','Maré Clara','Vento do Norte','Guardião do Cais'][i],classId:['sword','mage','healer','gunner'][i],factionId:'pirate',level:50+i,power:12300+i*2500,hp:850-i*110,maxHp:1400,role:['tank','mage','support','dps'][i],connected:i!==3,ready:false,autoFollow:i===1,inActivity:i!==1,appearance96:{body:'masculino'},equipment:{}}))};
   window.ONLINE_GAME={available:true,controlled:true,busy:false,pending:null,data:{character:{id:ids[0]},online:{party:{group,invites:[]}}}};
   window.MareArchipelago={islands:[{id:'dawn',name:'Vila Dawn',region:'east-blue',minLevel:1,area:'beach'},{id:'shells',name:'Cidade das Conchas',region:'east-blue',minLevel:5,area:'shells'}],get(id){return this.islands.find(x=>x.id===id);}};
   window.MareBossDungeons={catalog:[]};window.currentPanel='party';window.partyObservedPlan=null;window.partyCollapsed=false;window.partyCompactStamp=null;window.partyPanelStamp=null;
   window.drawContactPortrait=()=>false;window.socialAnchor=$('socialAnchor');
   window.closePanel=()=>{currentPanel='';$('panelOverlay').classList.add('hidden');};
   window.openPanel=()=>{currentPanel='party';$('panelOverlay').classList.remove('hidden');renderPartyPanel();};
   window.showConfirmation=(_title,_text,confirm)=>confirm();
   window.onlineItemCommand=async(action,payload)=>{
    if(!MareGameSessionFactory.validIntent(action,payload))throw Error('Unexpected command shape '+action);
    fixture.commands.push({action,payload});ONLINE_GAME.busy=true;ONLINE_GAME.pending={action};
    if(fixture.holdNext){fixture.holdNext=false;await new Promise(resolve=>fixture.pendingResolve=resolve);}
    const ok=!fixture.failNext;fixture.failNext=false;
    if(ok){
     const g=ONLINE_GAME.data.online.party.group;
     if(action==='party.configure')Object.assign(g,payload);
     if(action==='party.member')g.members.find(m=>m.id===payload.memberId).role=payload.role;
     if(action==='party.preferences')g.members.find(m=>m.id===ONLINE_GAME.data.character.id).autoFollow=payload.autoFollow;
     if(action==='party.rejoin')g.members.find(m=>m.id===ONLINE_GAME.data.character.id).inActivity=true;
    }
    ONLINE_GAME.busy=false;ONLINE_GAME.pending=null;return ok;
   };
  });
  const game=fs.readFileSync(path.join(root,'game.js'),'utf8');
  const functions=game.slice(game.indexOf('  const partyDestination='),game.indexOf('  const lobby96=MarePlayerVisual.create('));
  const click=game.split('\n').find(line=>line.includes("document.addEventListener('click',e=>{if(!socialAnchor.contains"));
  const change=game.split('\n').find(line=>line.includes("document.addEventListener('change',e=>{const control=e.target.closest('[data-party-setting]')"));
  assert.ok(click&&change,'real game event adapters must be present');
  await page.addScriptTag({content:functions+'\n'+click+'\n'+change+'\nrenderPartyPanel();updatePartyUI();'});
  const tab=async view=>{await page.locator('[data-party-view="'+view+'"]').click();await page.locator('#party-pane-'+view+':not([hidden])').waitFor();};
  for(const [width,height]of [[1366,900],[390,844],[320,640],[844,390]]){
   await page.setViewportSize({width,height});
   for(const view of ['members','management','adventure','invites']){
    await tab(view);
    const box=await page.locator('.party-mode .dialog').evaluate(el=>{const r=el.getBoundingClientRect(),pane=el.querySelector('.party-pane:not([hidden])');return{x:r.x,y:r.y,right:r.right,bottom:r.bottom,overflow:pane.scrollWidth-pane.clientWidth,scroll:pane.scrollHeight-pane.clientHeight};});
    assert.ok(box.x>=0&&box.y>=0&&box.right<=width+1&&box.bottom<=height+1,JSON.stringify({width,height,view,box}));
    assert.ok(box.overflow<=1,'No horizontal overflow '+JSON.stringify({width,height,view,box}));
    if(height>=640&&['members','management'].includes(view)){
     if(box.scroll>1){await page.screenshot({path:path.join(out,'party-layout-failure.png')});console.error(await page.locator('#panelOverlay').evaluate(el=>[el,...el.querySelectorAll('.dialog,.dialog-header,#dialogBody,.party-topbar,.party-summary,.party-members,.party-member,.party-command-row,.party-leave')].map(n=>({class:n.className,height:n.getBoundingClientRect().height,width:n.getBoundingClientRect().width,cssWidth:getComputedStyle(n).width,zoom:getComputedStyle(n).zoom,transform:getComputedStyle(n).transform}))));}
     assert.ok(box.scroll<=1,'Main party views fit without scrolling '+JSON.stringify({width,height,view,box}));
    }
   }
   await tab('management');
   const checkbox=await page.locator('#partyAutoFollow').evaluate(el=>{const r=el.getBoundingClientRect();return{width:r.width,height:r.height};});
   assert.ok(checkbox.width>=18&&checkbox.width<=26&&checkbox.height>=18&&checkbox.height<=26,'Checkbox remains compact '+JSON.stringify(checkbox));
   await page.locator('#partyLootMember').selectOption('random',{force:true});
   await page.waitForFunction(()=>!ONLINE_GAME.busy);
   await page.screenshot({path:path.join(out,'party-management-'+width+'x'+height+'.png')});
  }
  await page.setViewportSize({width:1366,height:900});await tab('members');
  const portraits=await page.locator('#party-pane-members canvas').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect(),s=getComputedStyle(n);return{width:r.width,height:r.height,display:s.display};}));
  assert.ok(portraits.every(p=>p.width>=40&&p.height>=44&&p.display!=='none'),'Portraits stay visible and legible '+JSON.stringify(portraits));
  await page.locator('#party-pane-members canvas').evaluateAll(nodes=>nodes.forEach(n=>n.dataset.ready='true'));
  assert.ok((await page.locator('#party-pane-members canvas').evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).opacity))).every(v=>v==='1'),'A painted portrait must be visible above the loading placeholder');
  const colors=await page.locator('#party-pane-members .party-role').evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).color));assert.equal(new Set(colors).size,4,'Each function has its own readable accent');
  assert.equal(await page.locator('#party-pane-members .party-offline').evaluate(el=>getComputedStyle(el).opacity),'1','Offline information stays readable');
  await page.screenshot({path:path.join(out,'party-roster-desktop.png')});
  await tab('management');
  await page.locator('#partyTargetPolicy').selectOption('same',{force:true});await page.waitForFunction(()=>fixture.commands.at(-1)?.action==='party.configure'&&!ONLINE_GAME.busy);
  assert.deepEqual(await page.evaluate(()=>fixture.commands.at(-1)),{action:'party.configure',payload:{targetPolicy:'same'}});
  assert.equal(await page.locator('#partyTargetPolicy').inputValue(),'same');
  await page.evaluate(()=>fixture.failNext=true);await page.locator('#partyTargetPolicy').selectOption('lowest_hp',{force:true});await page.waitForFunction(()=>!ONLINE_GAME.busy);
  assert.equal(await page.locator('#partyTargetPolicy').inputValue(),'same','failed change restores the confirmed server value');
  await page.locator('#partyLootMember').selectOption('',{force:true});await page.waitForFunction(()=>!ONLINE_GAME.busy);
  await page.locator('#partyLootMember').selectOption('random',{force:true});await page.waitForFunction(()=>!ONLINE_GAME.busy);
  assert.deepEqual(await page.evaluate(()=>fixture.commands.at(-1)),{action:'party.configure',payload:{lootMemberId:'random'}});
  assert.equal(await page.locator('#partyLootMember').inputValue(),'random');
  await page.evaluate(()=>fixture.holdNext=true);await page.locator('#partyLootMember').selectOption('22222222-2222-4222-8222-222222222222',{force:true});
  assert.equal(await page.locator('[data-party-setting]:not(:disabled)').count(),0,'pending setting disables concurrent edits');
  await page.evaluate(()=>fixture.pendingResolve());await page.waitForFunction(()=>!ONLINE_GAME.busy);
  assert.equal(await page.locator('#partyLootMember').inputValue(),'22222222-2222-4222-8222-222222222222');
  await page.evaluate(()=>{ONLINE_GAME.data.character.id=fixture.ids[1];renderPartyPanel();});
  assert.equal(await page.locator('[data-party-setting]:not(:disabled)').count(),1,'member can edit only their own travel preference');
  await page.locator('#partyAutoFollow').uncheck();await page.waitForFunction(()=>fixture.commands.at(-1)?.action==='party.preferences'&&!ONLINE_GAME.busy);
  assert.deepEqual(await page.evaluate(()=>fixture.commands.at(-1).payload),{autoFollow:false});
  await tab('adventure');await page.locator('[data-party-action="rejoin"]').click();await page.waitForFunction(()=>fixture.commands.at(-1)?.action==='party.rejoin');
  assert.equal(await page.evaluate(()=>ONLINE_GAME.data.online.party.group.members[1].inActivity),true);
  await page.evaluate(()=>{currentPanel='';$('panelOverlay').classList.add('hidden');updatePartyUI();});
  const compact=await page.locator('#partyCompact').evaluate(el=>{const pane=el.querySelector('.party-compact-members'),canvas=el.querySelector('canvas'),name=el.querySelector('.party-member strong'),hp=el.querySelector('[data-party-hp]');return{scroll:pane.scrollHeight-pane.clientHeight,portrait:canvas.getBoundingClientRect().width,name:parseFloat(getComputedStyle(name).fontSize),hp:parseFloat(getComputedStyle(hp).fontSize)};});
  assert.ok(compact.scroll<=1&&compact.portrait>=40&&compact.name>=13&&compact.hp>=11,'Compact party fits four readable members '+JSON.stringify(compact));
  await page.screenshot({path:path.join(out,'party-compact-desktop.png')});
  assert.deepEqual(errors,[]);console.log('Party management browser: 4 viewports, 4 panes, role accents, portrait bounds, setting confirmation/rollback, pending locks and rejoin passed. Screenshots: '+out);
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
