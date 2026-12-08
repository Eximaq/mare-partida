'use strict';
// Shipped game and session client; HTTP fixtures replace only the remote server.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const forge=require('../forge-system.js'),catalog=require('../item-catalog.js').create({forge,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')});
const chars=require('../character-system.js'),birth=require('../character-catalog.js').create({characters:chars});
const character={id:'11111111-1111-4111-8111-111111111111',name:'Navegante',classId:'sword',factionId:'pirate'};
const allocated={strength:0,dexterity:0,vitality:0,intelligence:0,spirit:0};
const make=(def,id)=>forge.normalizeItem({def,id,level:1,plus:0,rarity:'common',locked:false,obtainedAt:1},catalog.items,()=>0);
const original={catalogId:'original-game-v1',inventory:[],equipment:Object.fromEntries([...catalog.inventorySlotsLeft,...catalog.inventorySlotsRight].map(k=>[k,null])),potions:4,materials:3,forgeVersion:4,forgeSeq:0,forgeHistory:[]};
original.equipment.weapon=make(0,'server-weapon');original.equipment.coat=make(6,'server-coat');
const stats=chars.derive({classId:'sword',level:2,attributes:allocated},birth.classes.sword,birth.factions.pirate,forge.aggregate(original.equipment,catalog.items));
const maps=require('../world-catalog.cjs').load(),engine=require('../world-battle.cjs');
const wire={state:{characterId:character.id,version:1,level:2,experience:'80',gold:'120'},originalInventory:original,inventory:{items:[],equipped:{weapon:null,armor:null}},itemCatalog:[],attributes:{allocated,available:5},progression:{xpIntoLevel:'0',xpForNextLevel:'80'},journey:{started:false},hunt:{status:'locked'},combat:{status:'locked',playerHp:stats.maxHP,playerMaxHp:stats.maxHP},combatPreview:{rulesetId:'original-character-v1',stats,maxHp:stats.maxHP},crewAvailable:true,
 world:{rulesetId:'original-world-v1',rulesHash:maps.rulesHash,mapId:'dawn',area:'beach',position:{...maps.maps.dawn.spawn},path:[],speed:162.2,direction:'front',serverNow:new Date().toISOString(),motionUntil:new Date().toISOString()},battle:engine.create('beach',stats,Date.now(),()=>.5)};
const profession={profession:'doctor',level:2,experience:140,levelStartXp:100,nextLevelXp:250,choices:[{id:'doctor',name:'Médico',benefit:'Até +15% de vida recuperada por poções',benefitEffect:'de vida recuperada por poções'}],week:null,
 daily:{available:true,dayKey:'2026-12-08',serverNow:1796752800000,nextResetAt:1796785200000,rewardXp:50,completed:false,awardedXp:0,attempt:null}};
const sent=[],proofs=require('../profession-daily-rules.js'),war=require('../kingdom-war.js');
const server=http.createServer((req,res)=>{
 const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 const file=path.join(root,pathname==='/'||pathname==='/game'?'index.html':pathname.slice(1));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
 const type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.json':'application/json','.woff2':'font/woff2'}[path.extname(file)]||'application/octet-stream';
 res.writeHead(200,{'content-type':type});
 if(file.endsWith('index.html'))res.end(fs.readFileSync(file,'utf8').replace('<script defer src="game.js','<script defer src="/apps/account-client/game-session.js"></script><script defer src="/apps/account-client/game-ui.js"></script><script defer src="game.js'));
 else fs.createReadStream(file).pipe(res);
});
async function section(page){await page.locator('#characterMenuTrigger').click();await page.locator('[data-character-section="profession"]').click();}
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/tmp/chromium',args:['--no-sandbox']});
 try{
  const context=await browser.newContext({viewport:{width:1366,height:900},reducedMotion:'reduce'}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await context.addInitScript(()=>localStorage.setItem('mare-partida-save-v1','preserve-profession-demo'));
  await page.route('https://**/*',r=>r.abort());
  await page.route('**/v1/**',async route=>{
   const url=new URL(route.request().url());let body={};
   if(url.pathname==='/v1/me')body={character};
   else if(url.pathname==='/v1/auth/csrf')body={csrfToken:'local-fixture'};
   else if(url.pathname.endsWith('/online-state'))body=wire;
   else if(url.pathname.endsWith('/kingdom-war'))body=war.project(null,Date.now());
   else if(url.pathname.endsWith('/crew'))body=url.searchParams.get('view')==='identity'?{identity:null}:{crew:{group:null},profession};
   else if(url.pathname.endsWith('/control')||url.pathname.endsWith('/renew'))body={epoch:1,token:'x'.repeat(43)};
   else if(url.pathname.endsWith('/commands')){
    const request=route.request().postDataJSON();sent.push(request);
    if(request.action==='profession.daily.start'){
     assert.deepEqual(request.payload,{});profession.daily.attempt||={id:'22222222-2222-4222-8222-222222222222',seed:0,startedAt:profession.daily.serverNow,version:1};wire.state.version++;
    }else if(request.action==='profession.daily.finish'){
     assert.equal(request.payload.attemptId,profession.daily.attempt.id);
     assert.equal(proofs.verifySolution('doctor',0,request.payload.actions).completed,true);
     if(!profession.daily.completed){profession.experience+=50;profession.daily.completed=true;profession.daily.awardedXp=50;wire.state.version++;}
    }else throw Error('Opening or playing the profession must not send '+request.action);
    body={professionDaily:profession.daily};
   }else return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'fixture_unavailable'})});
   await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
  });
  await page.goto('http://127.0.0.1:'+server.address().port+'/game');
  assert.equal(await page.locator('[data-character-section="profession"]').count(),1,'Character must have the Minha Profissão shortcut');
  await page.waitForFunction(()=>window.MareGameSession?.controlled&&window.__mareDiagnostics?.().map.navigation.ready,null,{timeout:90000});
  await page.locator('#gameLoading').waitFor({state:'hidden',timeout:90000});
  if(await page.locator('#kaizokuGuide').isVisible())await page.locator('[data-kaizoku-guide=skip]').click();
  await page.waitForFunction(()=>NotificationManager.state.profession===1);
  await section(page);await page.locator('[data-profession-start]').waitFor();
  assert.equal(await page.locator('#dialogTitle').textContent(),'Minha Profissão');
  if(process.env.MARE_QA_DIR){fs.mkdirSync(process.env.MARE_QA_DIR,{recursive:true});await page.screenshot({path:path.join(process.env.MARE_QA_DIR,'profession-character-available.png')});}
  await page.locator('[data-profession-start]').click();await page.locator('.pd-game').waitFor();
  if(process.env.MARE_QA_DIR)await page.screenshot({path:path.join(process.env.MARE_QA_DIR,'profession-game-doctor-desktop.png')});
  await page.locator('[data-pd-item="bandage"]').click();await page.locator('[data-pd-slot="0"]').click();
  await page.evaluate(()=>window.professionGameNode=document.querySelector('.pd-game'));
  wire.state.version++;
  await page.evaluate(()=>MareGameSession.read(true));
  assert.equal(await page.evaluate(()=>professionGameNode===document.querySelector('.pd-game')),true,'Server updates must keep the same running game');
  assert.equal(await page.locator('[data-pd-slot="0"]').getAttribute('data-filled'),'true','Server updates must preserve puzzle progress');
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.locator('#dialogBody').evaluate(el=>el.scrollWidth>el.clientWidth+1),false,'The live minigame fits inside the narrow game HUD');
  if(process.env.MARE_QA_DIR)await page.screenshot({path:path.join(process.env.MARE_QA_DIR,'profession-game-doctor-mobile.png')});
  await page.setViewportSize({width:1366,height:900});
  await page.locator('#closePanel').click();assert.equal(await page.locator('.pd-game').count(),0,'Closing removes the live game and animations');
  await section(page);await page.locator('[data-profession-start]').click();await page.locator('.pd-game').waitFor();
  assert.equal(await page.locator('[data-pd-slot="0"]').getAttribute('data-filled'),'true','Continuar restores this attempt without another start request');
  assert.equal(sent.filter(c=>c.action==='profession.daily.start').length,1);
  await page.locator('[data-pd-action="restart"]').click();
  for(const needs of [['bandage','vial','manual'],['herbs','bandage','splint'],['vial','herbs','manual']]){
   for(let slot=0;slot<3;slot++){await page.locator('[data-pd-item="'+needs[slot]+'"]').click();await page.locator('[data-pd-slot="'+slot+'"]').click();}
   await page.locator('[data-pd-action="seal"]').click();
  }
  await page.locator('[data-pd-complete]').waitFor();await page.waitForFunction(()=>NotificationManager.state.profession===0);
  assert.equal(profession.experience,190);assert.equal(sent.filter(c=>c.action==='profession.daily.finish').length,1);
  await page.locator('[data-pd-action="close"]').first().click();await page.locator('[data-profession-completed]').waitFor();
  const out=process.env.MARE_QA_DIR;if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,'profession-character-desktop.png')});}
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.locator('#dialogBody').evaluate(el=>el.scrollWidth>el.clientWidth+1),false,'The shipped dialog fits a narrow screen');
  if(out)await page.screenshot({path:path.join(out,'profession-character-mobile.png')});
  await page.locator('#closePanel').click();await page.reload();await page.waitForFunction(()=>window.NotificationManager?.state.profession===0&&window.__mareDiagnostics?.().map.navigation.ready,null,{timeout:90000});
  await page.locator('#gameLoading').waitFor({state:'hidden',timeout:90000});
  if(await page.locator('#kaizokuGuide').isVisible())await page.locator('[data-kaizoku-guide=skip]').click();
  await section(page);await page.locator('[data-profession-completed]').waitFor();
  assert.equal(await page.evaluate(()=>localStorage.getItem('mare-partida-save-v1')),'preserve-profession-demo');
  assert(sent.every(c=>c.action.startsWith('profession.daily.')),'The profession never interrupts the hunt or sends other gameplay commands');
  assert.deepEqual(errors,[]);
  console.log('PASS: shipped Character menu, pending badge, online start/finish, stable live puzzle under server updates, close/resume, saved completion after reload, mobile fit and no hunt/demo mutation.');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
