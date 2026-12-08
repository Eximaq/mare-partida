'use strict';
// Real panel, profession chooser and puzzles. Only authenticated transport and
// the containing game's confirmation surface are replaced at their boundaries.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const choices=[
 {id:'doctor',name:'Médico',benefit:'Até +15% de vida recuperada por poções',benefitEffect:'de vida recuperada por poções'},
 {id:'command',name:'Oficial de Comando',benefit:'Até +10% de XP de combate',benefitEffect:'de XP de combate'},
 {id:'cook',name:'Cozinheiro',benefit:'Até +10% de Vitalidade',benefitEffect:'de Vitalidade'},
 {id:'carpenter',name:'Carpinteiro',benefit:'Até −25% de Berry no custo de obras',benefitEffect:'de Berry no custo de obras'},
 {id:'navigator',name:'Navegador',benefit:'Até +25% de Berry obtidos de monstros',benefitEffect:'de Berry obtidos de monstros'}
];
const fixture={crew:{group:null},profession:{profession:null,level:1,experience:0,levelStartXp:0,nextLevelXp:100,choices,week:null,
 daily:{available:false,dayKey:'2026-12-08',serverNow:1796752800000,nextResetAt:1796785200000,rewardXp:50,completed:false,awardedXp:0,attempt:null}}};
const styles=['ui-tokens.css','styles.css','ui-nautical.css','ui-components.css','crew-ui.css','crew-workspace.css','hud-event-theme.css','profession-panel.css','profession-daily.css'];
const scripts=['crew-flag.js','crew-ui.js','notification-system.js','profession-daily-rules.js','profession-daily-ui.js','profession-panel.js'];
const html='<!doctype html><html lang="pt-BR"><meta name="viewport" content="width=device-width,initial-scale=1">'+styles.map(src=>'<link rel="stylesheet" href="/'+src+'">').join('')+'<body><main id="app"><div id="panelOverlay" class="hud-density profession-mode"><section class="dialog"><header><h2>Minha Profissão</h2></header><div id="dialogBody"></div></section></div><output id="professionBadge"></output></main>'+scripts.map(src=>'<script src="/'+src+'"></script>').join('')+'</body></html>';
const server=http.createServer((req,res)=>{
 const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 if(pathname==='/'){res.writeHead(200,{'content-type':'text/html; charset=utf-8'});res.end(html);return;}
 const file=path.resolve(root,'.'+pathname);
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
 const type={'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'}[path.extname(file)]||'application/octet-stream';
 res.writeHead(200,{'content-type':type});fs.createReadStream(file).pipe(res);
});
async function solveDoctor(page){
 for(const needs of [['bandage','vial','manual'],['herbs','bandage','splint'],['vial','herbs','manual']]){
  for(let slot=0;slot<3;slot++){await page.locator('[data-pd-item="'+needs[slot]+'"]').click();await page.locator('[data-pd-slot="'+slot+'"]').click();}
  await page.locator('[data-pd-action="seal"]').click();
 }
}
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/tmp/chromium',args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+server.address().port);
  assert.equal(await page.evaluate(()=>typeof window.MareProfessionPanel?.create),'function','Minha Profissão must expose a live, server-connected panel');
  await page.evaluate(data=>{
   const offline={available:false,controlled:false,data:{character:{id:'snapshot-guard'},online:{crewAvailable:true}}};
   window.snapshotPanel=MareProfessionPanel.create({client:offline});snapshotPanel.open(document.querySelector('#dialogBody'));
   const complete=structuredClone(data);complete.profession.profession='doctor';complete.profession.experience=50;
   complete.profession.daily={...complete.profession.daily,available:true,completed:true,awardedXp:50,serverNow:complete.profession.daily.serverNow+10000,attempt:{id:'22222222-2222-4222-8222-222222222222',seed:0,startedAt:complete.profession.daily.serverNow,version:1}};
   snapshotPanel.update(complete);
   const stale=structuredClone(data);stale.profession.profession='doctor';stale.profession.daily.available=true;snapshotPanel.update(stale);
  },fixture);
  assert.equal(await page.locator('[data-profession-completed]').count(),1,'An earlier crew read cannot undo a confirmed daily receipt');
  await page.evaluate(()=>snapshotPanel.dispose());
  await page.evaluate(data=>{
   window.serverData=data;window.sent=[];window.reads=0;window.listeners=new Set();window.holdFinish=true;window.failFinish=false;
   window.client={available:true,controlled:true,busy:false,pending:null,data:{character:{id:'character-one'},online:{crewAvailable:true}},
    subscribe(fn){listeners.add(fn);fn();return()=>listeners.delete(fn);},
    async command(action,payload){
     sent.push({action,payload});
     if(action==='crew.profession'){if(serverData.profession.profession)throw Error('Already chosen');serverData.profession.profession=payload.profession;serverData.profession.daily.available=true;return {};}
     if(action==='profession.daily.start'){serverData.profession.daily.attempt||={id:'22222222-2222-4222-8222-222222222222',seed:0,startedAt:serverData.profession.daily.serverNow,version:1};return {professionDaily:structuredClone(serverData.profession.daily)};}
     if(action!=='profession.daily.finish')throw Error('Unexpected command');
     const result=MareProfessionDailyRules.verifySolution(serverData.profession.profession,0,payload.actions);
     if(!result.valid||!result.completed||payload.attemptId!==serverData.profession.daily.attempt.id)throw Error('Invalid proof');
     if(failFinish){failFinish=false;throw Error('Conexão interrompida. Tente registrar novamente.');}
     if(holdFinish)await new Promise(resolve=>window.releaseFinish=resolve);
     if(!serverData.profession.daily.completed)serverData.profession.experience+=50;
     serverData.profession.daily.completed=true;serverData.profession.daily.awardedXp=50;
     return {professionDaily:structuredClone(serverData.profession.daily)};
    }};
   const notices=MareNotifications.create();
   window.panel=MareProfessionPanel.create({client,
    read:async()=>{reads++;return structuredClone(serverData);},
    confirm:(title,message,accept)=>{window.review={title,message};window.acceptProfession=accept;},
    onData:({profession})=>{notices.update({professionDaily:profession?.daily});document.querySelector('#professionBadge').textContent=notices.state.profession;}
   });
   panel.open(document.querySelector('#dialogBody'));
  },fixture);
  await page.locator('[data-crew-action="profession-preview"][data-value="doctor"]').waitFor();
  assert.equal(await page.locator('[data-profession-start]').count(),0,'An unchosen character must not get a daily task for an invented profession');
  await page.locator('[data-crew-action="profession-confirm"]').click();
  assert.equal(await page.evaluate(()=>sent.length),0,'A permanent profession needs the existing confirmation step');
  assert.match(await page.evaluate(()=>review.message),/Médico/);
  await page.evaluate(()=>acceptProfession());
  await page.locator('[data-profession-start]').waitFor();
  assert.equal(await page.locator('[data-crew-action="profession-preview"]').count(),0,'Only the selected profession remains playable');
  assert.equal(await page.locator('#professionBadge').innerText(),'1');
  assert.match(await page.locator('[data-profession-summary]').innerText(),/Médico/);
  await page.locator('[data-profession-start]').click();
  await page.locator('.pd-game').waitFor();
  await page.evaluate(()=>{window.gameNode=document.querySelector('.pd-game');panel.open(document.querySelector('#dialogBody'));for(const fn of listeners)fn();});
  assert.equal(await page.evaluate(()=>gameNode===document.querySelector('.pd-game')),true,'Routine updates cannot recreate a running puzzle');
  await solveDoctor(page);
  await page.waitForFunction(()=>typeof releaseFinish==='function');
  assert.equal(await page.locator('#professionBadge').innerText(),'1','Solving locally does not remove a server-pending task');
  assert.equal(await page.locator('[data-pd-complete]').count(),0,'Success must wait for the server receipt');
  await page.evaluate(()=>releaseFinish());
  await page.locator('[data-pd-complete]').waitFor();
  await page.waitForFunction(()=>document.querySelector('#professionBadge').textContent==='0');
  assert.equal(await page.evaluate(()=>serverData.profession.experience),50);
  await page.locator('[data-pd-action="close"]').first().click();
  await page.locator('[data-profession-completed]').waitFor();
  assert.equal(await page.locator('[data-profession-start]').count(),0,'A confirmed task cannot be replayed for another reward');
  assert.match(await page.locator('[data-profession-summary]').innerText(),/50/);
  for(const [width,height] of [[390,844],[844,390]]){
   await page.setViewportSize({width,height});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'Profession panel fits '+width+'px');
  }
  // Daily eligibility follows server time plus a monotonic delta, never Date.now().
  await page.evaluate(()=>{
   Date.now=()=>1;
   const expiring=structuredClone(serverData);expiring.profession.daily.nextResetAt=expiring.profession.daily.serverNow+900;panel.update(expiring);
   serverData.profession.daily={...serverData.profession.daily,dayKey:'2026-12-09',serverNow:1796785200000,nextResetAt:1796871600000,completed:false,awardedXp:0,attempt:null};
  });
  await page.locator('[data-profession-start]').waitFor({timeout:6000});
  assert.equal(await page.locator('#professionBadge').innerText(),'1','The next server day restores the pending marker');
  await page.evaluate(()=>{client.available=false;for(const fn of listeners)fn();});
  assert.equal(await page.locator('[data-profession-start]').isDisabled(),true,'Offline sessions cannot send a new attempt');
  await page.evaluate(()=>{serverData.profession.daily.completed=true;serverData.profession.daily.awardedXp=50;client.available=true;for(const fn of listeners)fn();});
  await page.locator('[data-profession-completed]').waitFor();
  await page.evaluate(()=>{panel.close();panel.dispose();window.demo=MareProfessionPanel.create({client:null});demo.open(document.querySelector('#dialogBody'));});
  assert.match(await page.locator('#dialogBody').innerText(),/online/i);
  assert.equal(await page.locator('[data-profession-start],[data-crew-action="profession-confirm"]').count(),0,'The demo does not invent a character profession or grant XP');
  assert.equal(await page.evaluate(()=>listeners.size),0,'Disposing releases the online subscription');
  assert.deepEqual(errors,[]);
  console.log('PASS: real chooser confirmation, selected profession only, server attempt/replay/receipt, stable game DOM, daily reset, reconnect, responsive panel and honest demo.');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
