'use strict';
// Real event components and the real stylesheet cascade, served by the CI HTTP
// server. The in-memory session below is a fixture transport, never an online
// account. No renderer, artwork or runtime stylesheet is copied into this test.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const W=require('../kingdom-war.js');
const God=require('../god-valley-war-ui.js');
const GodRules=require('../god-valley-war-rules.cjs');
const ROOT=path.resolve(__dirname,'..');
const clone=value=>JSON.parse(JSON.stringify(value));
const CAPTAIN='qa-captain',MATE='qa-mate',OFFLINE='qa-offline';
const SOURCE='Componentes reais · dados de teste · sem conta online';

function fixtures(){
 const times=W.calendar(Date.parse('2026-12-05T17:00:00Z')),war=W.create(times);
 const person=(id,name,crew,leader,faction,level,classId,color)=>({id,name,crew,leader,faction,level,classId,
  crewName:crew==='rubra'?'Maré Rubra':crew==='azul'?'Guardiões Azuis':'Vento Livre',
  tag:crew==='rubra'?'MR':crew==='azul'?'GA':'VL',flag:color.repeat(256),online:true,available:true,joined:'qa-before-edition'});
 const people=Object.fromEntries([
  person(CAPTAIN,'Capitã Aurora','rubra',CAPTAIN,'pirate',90,'sword','e96f'),
  person(MATE,'Nauta Bento','rubra',CAPTAIN,'pirate',82,'brawler','e96f'),
  person('qa-healer','Médica Clara','rubra',CAPTAIN,'pirate',76,'healer','e96f'),
  person(OFFLINE,'Nauta Davi','rubra',CAPTAIN,'pirate',74,'gunner','e96f'),
  person('qa-marine','Comandante Azul','azul','qa-marine','marine',95,'sword','69df'),
  person('qa-revolution','Nauta Livre','vento','qa-revolution','revolutionary',88,'rogue','7c9f'),
 ].map(p=>[p.id,p]));
 const combat={checkArena(){},create(){return{};},step(){},view(){throw Error('Fixture must not enter combat.');}};
 for(const p of Object.values(people)){
  if(p.id===p.leader)W.execute(war,times.prepare+1000,p,{op:'register'});
  W.execute(war,times.prepare+1000,p,{op:'presence'});
 }
 W.execute(war,times.prepare+2000,people[CAPTAIN],{op:'roster',members:[CAPTAIN,MATE,'qa-healer',OFFLINE]});
 W.advance(war,times.start,people,combat);
 let now=times.start;
 for(const [id,territory]of[[CAPTAIN,'dawn'],['qa-marine','loguetown'],['qa-revolution','orange']]){
  W.execute(war,now,people[id],{op:'attack',territory,members:[id]});W.advance(war,now,people,combat);
  now+=W.rules.travel;W.advance(war,now,people,combat);
  W.execute(war,now,people[id],{op:'garrison',territory,members:[id]});
  now+=W.rules.travel;W.advance(war,now,people,combat);W.execute(war,now,people[id],{op:'confirm',territory});
 }
 people[OFFLINE].online=false;
 const godNow=Date.parse('2026-12-03T20:40:00Z'),calendar=GodRules.calendar(godNow),iso=ms=>new Date(ms).toISOString();
 const god={available:true,serverNow:iso(godNow),coins:45,registered:false,registration:null,canRegister:true,dailyParticipationLocked:false,
  policy:{maxPerFaction:GodRules.policy.capacityPerFaction,maxParticipants:GodRules.policy.capacityTotal,maxCoins:GodRules.policy.maxCoins,fragmentCost:GodRules.policy.hakiPrice},
  event:{id:calendar.id+':2',editionId:calendar.id,status:'registration',roomIndex:2,roomCount:3,
   counts:{pirate:4,marine:5,revolutionary:2,government:5},averages:{},bonus:{},scores:{},globalAverage:null,
   registrationOpensAt:iso(calendar.registrationOpensAt),startsAt:iso(calendar.startsAt),endsAt:iso(calendar.endsAt)},
  shop:[{branch:'observation',price:GodRules.policy.hakiPrice,name:'Fragmento de Haki da Observação'},
   {branch:'armament',price:GodRules.policy.hakiPrice,name:'Fragmento de Haki do Armamento'}],arena:null,reward:null};
 return {kingdom:{war,people,now,personId:CAPTAIN},god,godNow};
}

function validateFixtures(seed){
 const k=seed.kingdom,before=JSON.stringify(seed),view=W.project(k.war,k.now,k.people[k.personId],k.people,{});
 assert.equal(view.phase,'open');assert.equal(view.islands.length,9);assert.equal(view.crews.length,3);
 assert.equal(view.islands.filter(i=>i.confirmed).length,3);assert.equal(view.me.leader,true);
 assert.equal(view.roster.find(p=>p.id===MATE).state,'available');assert.equal(view.roster.find(p=>p.id===OFFLINE).online,false);
 const ready={available:true,controlled:true,factionId:'pirate',mapId:'lobby',hp:1000};
 const model=God.model(seed.god,ready,seed.godNow);
 assert.deepEqual([model.roomIndex,model.roomCount,model.total,model.capacity,model.limit],[2,3,16,20,5]);
 assert.equal(model.canRegister,true);assert.deepEqual(model.products.map(p=>[p.price,p.canBuy]),[[30,true],[30,true]]);
 assert.equal(God.model(seed.god,{...ready,factionId:'marine'},seed.godNow).canRegister,false);
 const reserved={...seed.god,registered:true,canRegister:false,dailyParticipationLocked:true,registration:{status:'registered',factionId:'pirate'}};
 assert.equal(God.model(reserved,ready,seed.godNow).canUnregister,true);
 assert.equal(God.model(reserved,ready,seed.godNow).products.every(p=>p.canBuy),true);
 God.render(seed.god,ready,'war',seed.godNow);God.render(seed.god,ready,'shop',seed.godNow);
 assert.equal(JSON.stringify(seed),before,'Rendering/projection must preserve the fixture data');
 const changed=clone(k);
 W.execute(changed.war,changed.now,changed.people[CAPTAIN],{op:'attack',territory:'loguetown',members:[MATE]});
 assert.equal(changed.war.islands.loguetown.queue.length,1);
 assert.deepEqual(changed.war.islands.loguetown.queue[0].members,[MATE]);
 return {kingdomCrews:view.crews.length,kingdomTerritories:view.islands.length,godRoom:model.roomIndex,godParticipants:model.total,godCoins:model.coins};
}

// This runs before the production component scripts. Only transport and its
// deterministic response data are substituted; all event handlers are real.
function installSession(seed){
 const copy=value=>JSON.parse(JSON.stringify(value)),listeners=new Set(),initial=copy(seed);
 const state={kingdom:copy(seed.kingdom),god:copy(seed.god),mail:[],commands:[],reads:[],hold:false,pendingRelease:null};
 const session={available:true,controlled:true,busy:false,pending:false,
  data:{character:{id:'qa-captain',factionId:'pirate'},online:{profile:{factionId:'pirate'},world:{mapId:'lobby'},battle:{hp:1000},godValley:state.god}},
  subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},
  async read(){for(const fn of listeners)fn();},
  async api(route){
   if(route!=='/v1/characters/qa-captain/kingdom-war')throw Error('Unexpected fixture request: '+route);
   state.reads.push(route);const k=state.kingdom;
   return copy(globalThis.MareKingdomWar.project(k.war,k.now,k.people[k.personId],k.people,{}));
  },
  async command(name,payload){
   state.commands.push({name,payload:copy(payload)});
   if(state.hold){state.hold=false;await new Promise(resolve=>state.pendingRelease=resolve);state.pendingRelease=null;}
   if(name==='war.execute'){
    const k=state.kingdom;globalThis.MareKingdomWar.execute(k.war,k.now,k.people[k.personId],payload);return;
   }
   if(name!=='godValley.execute')throw Error('Unexpected fixture command: '+name);
   const d=state.god;
   if(payload.op==='register'){
    if(!d.canRegister||d.registered)throw Error('Duplicate fixture registration');
    d.registered=true;d.canRegister=false;d.registration={status:'registered',factionId:'pirate'};d.event.counts.pirate++;
   }else if(payload.op==='unregister'){
    if(!d.registered)throw Error('Missing fixture reservation');
    d.registered=false;d.canRegister=true;d.dailyParticipationLocked=false;d.registration=null;d.event.counts.pirate--;
   }else if(payload.op==='buy'){
    const product=d.shop.find(p=>p.branch===payload.branch);
    if(!product||d.coins<product.price)throw Error('Invalid fixture purchase');
    d.coins-=product.price;state.mail.push({branch:product.branch,quantity:1,delivery:'Correio'});
   }else throw Error('Unexpected fixture operation: '+payload.op);
  },
 };
 globalThis.MareGameSession=session;
 globalThis.__warQA={state,session,
  snapshot:()=>JSON.stringify({kingdom:state.kingdom,god:state.god,mail:state.mail}),
  holdNextCommand(){state.hold=true;},
  release(){if(!state.pendingRelease)throw Error('No pending fixture command');state.pendingRelease();},
  scenario(kind){
   state.god=copy(initial.god);session.data.online.godValley=state.god;
   session.data.online.profile.factionId=kind==='full-faction'?'marine':'pirate';session.available=true;session.controlled=true;session.pending=false;
   if(kind==='account-locked'){state.god.canRegister=false;state.god.dailyParticipationLocked=true;}
   if(kind==='own-reservation'){
    state.god.registered=true;state.god.canRegister=false;state.god.dailyParticipationLocked=true;
    state.god.registration={status:'registered',factionId:'pirate'};state.god.event.counts.pirate=5;
   }
   if(kind==='pending')session.pending=true;
   for(const fn of listeners)fn();
  },
 };
}

function harness(base){
 const html=fs.readFileSync(path.join(ROOT,'index.html'),'utf8');
 const links=[...html.matchAll(/<link\b[^>]*\brel=["']stylesheet["'][^>]*>/g)].map(m=>m[0]);
 assert(links.some(link=>link.includes('rebrand-adventures.css')),'The real index must load the V4 event styles');
 const escape=text=>text.replaceAll('&','&amp;').replaceAll('"','&quot;');
 return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
  '<base href="'+escape(base.href)+'"><title>QA V4 · Guerras</title>'+links.join('\n')+
  '<style>#qaEvidence{position:fixed;inset:10px auto auto 12px;margin:0;color:#d8cba8;font:12px/1.4 system-ui;max-width:90vw}#qaControls{position:fixed;left:12px;bottom:12px;display:grid;gap:8px}#qaControls button{padding:8px}</style></head><body>'+
  '<main id="app"><div id="panelOverlay" class="hidden" aria-hidden="true"><div class="dialog"><div id="dialogBody"></div></div></div></main>'+
  '<p id="qaEvidence">'+SOURCE+'</p><section id="qaControls" aria-label="Controles da fixture">'+
  '<button type="button" id="modesMenuTrigger">Modos · fixture</button><div id="modesQuickMenu"><button type="button" id="goodValleyMenu">God Valley</button></div>'+
  '<button type="button" id="qaGodOpen" onclick="MareGodValleyWarUI.open()">Abrir God Valley · fixture</button></section>'+
  '<script src="hierarchy-system.js"></script><script src="kingdom-war.js"></script><script src="kingdom-war-ui.js"></script><script src="god-valley-war-ui.js"></script></body></html>';
}

async function checkDialog(page,dialog){
 const geometry=await dialog.evaluate(el=>{
  const r=el.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height,
   viewportWidth:innerWidth,viewportHeight:innerHeight,overflow:el.scrollWidth>el.clientWidth+1,
   pageOverflow:document.documentElement.scrollWidth>innerWidth+1,label:document.getElementById(el.getAttribute('aria-labelledby'))?.textContent};
 });
 assert(geometry.width>0&&geometry.height>0&&geometry.x>=-1&&geometry.y>=-1&&geometry.right<=geometry.viewportWidth+1&&geometry.bottom<=geometry.viewportHeight+1,JSON.stringify(geometry));
 assert(!geometry.overflow&&!geometry.pageOverflow,'Horizontal overflow: '+JSON.stringify(geometry));assert(geometry.label?.trim(),'Dialog must have an accessible name');
 const overflow=await dialog.locator('.war-header,.war-rank-layout,.gv-header,.gv-factions,.gv-faction,.gv-products,.gv-product').evaluateAll(nodes=>nodes.filter(el=>el.getClientRects().length&&el.scrollWidth>el.clientWidth+1).map(el=>el.className));
 assert.deepEqual(overflow,[],'Cards and headers must not have horizontal overflow');
 const unnamed=await dialog.locator('button').evaluateAll(nodes=>nodes.filter(el=>el.getClientRects().length&&!el.getAttribute('aria-label')&&!el.textContent.trim()).map(el=>el.outerHTML));
 assert.deepEqual(unnamed,[],'Visible controls must have accessible names');
 const id=await dialog.getAttribute('id');
 await page.waitForFunction(selector=>[...document.querySelector(selector).querySelectorAll('img')].every(img=>img.complete&&img.naturalWidth>0),id?'#'+id:'.kingdom-war',{timeout:20000});
 return geometry;
}

async function run(){
 const seed=fixtures(),summary=validateFixtures(seed);
 if(process.argv.includes('--validate-fixtures')){console.log('PASS wars fixtures',summary);return;}
 assert(process.env.MARE_TEST_URL,'Run through tests/run_honors_hd_browser.py with its development HTTP server');
 const base=new URL(process.env.MARE_TEST_URL);assert(['http:','https:'].includes(base.protocol));
 assert(['127.0.0.1','localhost','::1','[::1]'].includes(base.hostname),'The fixture must run on a local development server');
 const {chromium}=require('playwright'),out=process.env.MARE_QA_DIR||path.join(ROOT,'tmp','rebrand-wars');fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH}),manifest={source:SOURCE,fixtures:summary,captures:[]};
 try{
  for(const viewport of[{width:1366,height:900},{width:390,height:844}]){
   const kind=viewport.width>760?'desktop':'mobile',page=await browser.newPage({viewport,hasTouch:kind==='mobile'}),errors=[],bad=[],external=[];
   page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)bad.push([r.status(),r.url()]);});
   await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==base.origin||/\/(?:api|v1)\//.test(url.pathname)){external.push(url.href);return route.abort();}
    return route.continue();
   });
   const url=new URL('__qa-rebrand-wars.html',base);
   await page.route(url.href,route=>route.fulfill({status:200,contentType:'text/html',body:harness(base)}));
   await page.addInitScript(installSession,seed);await page.goto(url.href,{waitUntil:'load'});await page.evaluate(()=>document.fonts.ready);
   const snapshot=()=>page.evaluate(()=>__warQA.snapshot());
   const capture=async(id,name,dialog)=>{
    await dialog.evaluate(el=>el.scrollTop=0);const geometry=await checkDialog(page,dialog);
    const file=id+'-'+name+'-'+kind+'.png';await page.screenshot({path:path.join(out,file),animations:'disabled',fullPage:true});
    manifest.captures.push({hud:id,view:name,viewport,file,source:SOURCE,geometry});
    fs.writeFileSync(path.join(out,'rebrand-wars-manifest.json'),JSON.stringify(manifest,null,2)+'\n');
   };

   await page.locator('.war-entry').click();const kingdom=page.getByRole('dialog',{name:'Guerra dos Reinos'});
   await page.waitForFunction(()=>document.querySelectorAll('[data-war-island]').length===9);
   await kingdom.locator('[data-war-island=loguetown]').click();
   assert.equal(await kingdom.locator('[data-war-island]').count(),9);assert.equal(await kingdom.locator('.war-territory-heading h3').innerText(),'Loguetown');
   assert.match(await kingdom.locator('.war-map').evaluate(el=>getComputedStyle(el).backgroundImage),/east-blue-sea\.png/);
   assert.deepEqual(await page.evaluate(async()=>{const art=new Image();art.src=new URL('assets/ui/kingdom-war/east-blue-sea.png',document.baseURI).href;await art.decode();return[art.naturalWidth,art.naturalHeight];}),[1536,1024]);
   assert(await kingdom.locator('.war-header').evaluate(el=>el.querySelector('.war-tabs').getBoundingClientRect().top>=el.querySelector('.war-title').getBoundingClientRect().bottom),'Tabs occupy their own header row');
   const pristine=await snapshot();await capture('HUD079','guerra-reinos-mapa',kingdom);
   await kingdom.getByRole('button',{name:'Classificação',exact:true}).click();
   assert.equal(await kingdom.locator('[data-war-view=ranking]').getAttribute('aria-pressed'),'true');assert(await kingdom.locator('#kingdomWarMap').isHidden());
   assert.equal(await kingdom.locator('.war-rank-table li').count(),3);assert.equal(await kingdom.locator('.war-benefits li').count(),9);
   assert.match(await kingdom.locator('.war-rank-table').innerText(),/Domínio atual/);
   assert.match(await kingdom.locator('.war-coin').innerText(),/1 × Moeda do Comandante/);
   await capture('HUD080','guerra-reinos-classificacao',kingdom);
   await kingdom.getByRole('button',{name:'Mapa',exact:true}).click();await kingdom.locator('[data-war-island=shells]').click();await kingdom.locator('[data-war-island=loguetown]').click();
   assert.equal(await snapshot(),pristine,'Browsing map, selection and ranking must not change progress');
   assert.equal(await page.evaluate(()=>__warQA.state.commands.length),0);
   await kingdom.locator('[data-war-op=select-attack]').click();
   assert(await kingdom.locator('input[name=war-member][value="'+OFFLINE+'"]').isDisabled(),'Offline member stays disabled');
   assert(await kingdom.locator('input[name=war-member][value="'+CAPTAIN+'"]').isDisabled(),'Installed defender cannot be reused');
   await kingdom.locator('[data-war-op=apply]').click();assert.match(await kingdom.locator('.war-message').innerText(),/Selecione os membros/);
   assert.equal(await page.evaluate(()=>__warQA.state.commands.length),0,'Empty attack must never be sent');
   await kingdom.locator('input[name=war-member][value="'+MATE+'"]').check();await kingdom.locator('[data-war-op=apply]').click();
   await page.waitForFunction(()=>__warQA.state.commands.length===1);
   assert.deepEqual(await page.evaluate(()=>__warQA.state.commands[0]),{name:'war.execute',payload:{op:'attack',members:[MATE],territory:'loguetown'}});
   await page.waitForFunction(()=>document.querySelector('[data-war-op=cancel]'));
   await kingdom.getByRole('button',{name:'Fechar Guerra dos Reinos'}).click();assert(await kingdom.isHidden());

   await page.locator('#qaGodOpen').click();const god=page.getByRole('dialog',{name:'God Valley',exact:true});
   assert.equal(await god.locator('.gv-faction').count(),4);
   assert.equal(await god.locator('.gv-factions').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),kind==='desktop'?4:2);
   const occupancy=god.getByRole('progressbar',{name:'Participantes nesta sala'});
   assert.equal(await occupancy.getAttribute('aria-valuenow'),'16');assert.equal(await occupancy.getAttribute('aria-valuemax'),'20');
   assert.match(await god.locator('.gv-room-heading').innerText(),/Sala 2[\s\S]*3 salas/);
   assert.equal(await god.locator('.gv-wallet strong').innerText(),'45');assert(await god.locator('[data-god-valley-op=register]').isEnabled());
   assert(await page.locator('#godValleyWarHUD').isHidden(),'The permanent combat HUD is not part of these views');
   const beforeGod=await snapshot();await capture('HUD081','god-valley-guerra',god);
   const warTab=god.getByRole('tab',{name:'Guerra de facções'}),shopTab=god.getByRole('tab',{name:'Loja da facção'});
   await warTab.focus();await page.keyboard.press('End');assert.equal(await shopTab.getAttribute('aria-selected'),'true');assert.equal(await shopTab.getAttribute('tabindex'),'0');
   assert.equal(await god.locator('.gv-product').count(),2);assert.deepEqual(await god.locator('.gv-price').allTextContents(),['30','30']);
   assert.equal(await god.locator('[data-god-valley-buy]:enabled').count(),2);assert.equal(await god.getByText('Receba 1 fragmento pelo Correio.',{exact:true}).count(),2);
   await capture('HUD082','god-valley-loja',god);await page.keyboard.press('Home');assert.equal(await warTab.getAttribute('aria-selected'),'true');
   assert.equal(await snapshot(),beforeGod,'Changing God Valley tabs must preserve room, currency and rewards');
   await god.locator('.gv-rewards summary').click();assert(await god.locator('.gv-rewards').evaluate(el=>el.open));assert.match(await god.locator('.gv-rewards').innerText(),/limitado a 10 moedas/);
   await god.locator('[data-god-valley-op=register]').click();await page.waitForFunction(()=>__warQA.state.god.registered);
   await page.waitForFunction(()=>{const button=document.querySelector('[data-god-valley-op=unregister]');return button&&!button.disabled;});
   assert.equal(await occupancy.getAttribute('aria-valuenow'),'17');assert.match(await god.locator('.gv-message').innerText(),/Inscrição confirmada/);
   await god.locator('[data-god-valley-op=unregister]').click();await page.waitForFunction(()=>!__warQA.state.god.registered&&!!document.querySelector('[data-god-valley-op=register]'));
   assert.equal(await occupancy.getAttribute('aria-valuenow'),'16');assert.equal(await god.locator('.gv-wallet strong').innerText(),'45');
   await page.evaluate(()=>__warQA.scenario('full-faction'));assert(await god.locator('[data-god-valley-op=register]').isDisabled());assert.match(await god.locator('.gv-reason').innerText(),/5 vagas/);
   await page.evaluate(()=>__warQA.scenario('account-locked'));assert(await god.locator('[data-god-valley-op=register]').isDisabled());
   await shopTab.click();assert.equal(await god.locator('[data-god-valley-buy]:enabled').count(),2,'An account registration lock does not lock the shop');
   await page.evaluate(()=>__warQA.scenario('pending'));assert.equal(await god.locator('[data-god-valley-buy]:disabled').count(),2);
   await page.evaluate(()=>__warQA.scenario('own-reservation'));await warTab.click();assert(await god.locator('[data-god-valley-op=unregister]').isEnabled(),'The own reservation remains cancellable');
   await page.evaluate(()=>__warQA.scenario('ready'));await shopTab.click();await page.evaluate(()=>__warQA.holdNextCommand());
   await god.locator('[data-god-valley-buy=observation]').click();assert.equal(await god.locator('[data-god-valley-buy]:disabled').count(),2,'A pending purchase blocks both purchase buttons');
   await page.evaluate(()=>__warQA.release());await page.waitForFunction(()=>__warQA.state.god.coins===15&&!__warQA.state.pendingRelease);
   await page.waitForFunction(()=>document.querySelector('.gv-wallet strong')?.textContent==='15');
   assert.equal(await god.locator('[data-god-valley-buy]:disabled').count(),2);assert.equal(await god.getByText('Faltam 15 moedas.',{exact:true}).count(),2);
   assert.match(await god.locator('.gv-message').innerText(),/Fragmento enviado ao Correio/);
   assert.deepEqual(await page.evaluate(()=>__warQA.state.mail),[{branch:'observation',quantity:1,delivery:'Correio'}]);
   assert.deepEqual(await page.evaluate(()=>__warQA.state.commands.filter(c=>c.name==='godValley.execute').map(c=>c.payload)),[{op:'register'},{op:'unregister'},{op:'buy',branch:'observation'}]);
   await page.keyboard.press('Escape');assert(await god.isHidden());
   // Native dialog.close() hides the dialog before its queued close event
   // restores focus to the permanent menu trigger. Verify that final state.
   await page.waitForFunction(()=>document.activeElement.id==='modesMenuTrigger');
   assert.equal(await page.evaluate(()=>document.activeElement.id),'modesMenuTrigger');
   assert.deepEqual(external,[],'No API or external traffic is permitted');assert.deepEqual(bad,[],'All runtime styles and artwork must load');assert.deepEqual(errors,[]);
   await page.close();console.log('PASS wars components',kind,viewport);
  }
  fs.writeFileSync(path.join(out,'rebrand-wars-manifest.json'),JSON.stringify(manifest,null,2)+'\n');
 }finally{await browser.close();}
}
if(require.main===module)run().catch(error=>{console.error(error);process.exitCode=1;});
module.exports={fixtures,validateFixtures};
