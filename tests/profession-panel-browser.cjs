'use strict';
// Real panel, chooser, help and puzzles. Only authenticated transport and the
// containing game's permanent-choice confirmation are replaced at boundaries.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),out=process.env.MARE_QA_DIR;
const choices=[
 {id:'doctor',name:'Médico',benefit:'Até +15% de vida recuperada por poções',benefitEffect:'de vida recuperada por poções'},
 {id:'command',name:'Oficial de Comando',benefit:'Até +10% de XP de combate',benefitEffect:'de XP de combate'},
 {id:'cook',name:'Cozinheiro',benefit:'Até +10% de Vitalidade',benefitEffect:'de Vitalidade'},
 {id:'carpenter',name:'Carpinteiro',benefit:'Até −25% de Berry no custo de obras',benefitEffect:'de Berry no custo de obras'},
 {id:'navigator',name:'Navegador',benefit:'Até +25% de Berry obtidos de monstros',benefitEffect:'de Berry obtidos de monstros'}
];
const fixture={crew:{group:null},profession:{profession:null,level:7,experience:6140,levelStartXp:5400,nextLevelXp:7000,choices,week:null,
 daily:{available:false,dayKey:'2026-12-10',serverNow:1796925600000,nextResetAt:1796958000000,rewardXp:50,completed:false,score:0,earnedXp:0,awardedXp:0,outcome:null,attempt:null}}};
const styles=['ui-tokens.css','styles.css','ui-nautical.css','ui-components.css','crew-ui.css','crew-workspace.css','hud-event-theme.css','profession-panel.css','profession-daily.css','hud-context-help.css'];
const scripts=['crew-flag.js','crew-ui.js','notification-system.js','hud-context-help.js','profession-daily-rules.js','profession-daily-ui.js','profession-panel.js'];
const html='<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+styles.map(src=>'<link rel="stylesheet" href="/'+src+'">').join('')+'<body><main id="app"><div id="panelOverlay" class="hud-density profession-mode"><section class="dialog"><header><h2>Minha Profissão</h2></header><div id="dialogBody"></div></section></div><output id="professionBadge"></output></main>'+scripts.map(src=>'<script src="/'+src+'"></script>').join('')+'</body></html>';
const server=http.createServer((req,res)=>{const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(pathname==='/'){res.writeHead(200,{'content-type':'text/html; charset=utf-8'});return res.end(html);}const file=path.resolve(root,'.'+pathname);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end();}res.writeHead(200,{'content-type':({'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);});
async function chooseItem(page,item,slot){await page.locator('[data-pd-item="'+item+'"]').click();await page.locator('[data-pd-slot="'+slot+'"]').click();await page.waitForFunction(()=>document.querySelector('.pd-game')?.dataset.pending==='false');}
async function solveDoctor(page,c,startRound=0,startSlot=0){for(let round=startRound;round<3;round++){for(let slot=round===startRound?startSlot:0;slot<3;slot++)await chooseItem(page,c.rounds[round].needs[slot],slot);await page.locator('[data-pd-action="seal"]').click();await page.waitForFunction(()=>document.querySelector('.pd-game')?.dataset.pending==='false');}}
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port);
  await page.evaluate(data=>{
   window.serverData=structuredClone(data);window.sent=[];window.reads=0;window.listeners=new Set();window.holdStep=false;window.loseStep=false;
   window.settle=function(state){const d=serverData.profession.daily;if(d.completed)return;d.completed=true;d.outcome=state.phase;d.score=state.score;d.earnedXp=d.attempt.version===1?(state.phase==='complete'?50:0):Math.floor(state.score/2);d.awardedXp=d.earnedXp;serverData.profession.experience+=d.awardedXp;};
   window.client={available:true,controlled:true,busy:false,pending:null,data:{character:{id:'character-one'},online:{crewAvailable:true}},subscribe(fn){listeners.add(fn);fn();return()=>listeners.delete(fn);},async command(action,payload){
    sent.push({action,payload});const d=serverData.profession.daily;
    if(action==='crew.profession'){if(serverData.profession.profession)throw Error('Already chosen');serverData.profession.profession=payload.profession;d.available=true;return {};}
    if(action==='profession.daily.start'){d.attempt||={id:'22222222-2222-4222-8222-222222222222',seed:20261208,startedAt:d.serverNow,version:2,revision:0,actions:[]};return {professionDaily:structuredClone(d)};}
    if(payload.attemptId!==d.attempt.id)throw Error('Wrong attempt');
    if(action==='profession.daily.step'){
     if(payload.sequence!==d.attempt.actions.length)throw Error('Unexpected sequence');
     const proof=MareProfessionDailyRules.verifySolution(serverData.profession.profession,d.attempt.seed,[...d.attempt.actions,payload.action],d.attempt.version);
     if(!proof.valid)throw Error('Invalid step');
     if(holdStep)await new Promise(resolve=>window.releaseStep=resolve);
     d.attempt.actions.push(structuredClone(payload.action));d.attempt.revision=d.attempt.actions.length;d.score=proof.score;d.earnedXp=d.attempt.version===1?0:Math.floor(proof.score/2);d.outcome=proof.state.phase;
     if(proof.finished||proof.completed)settle(proof.state);
     if(loseStep){loseStep=false;throw Error('Resposta interrompida');}
    }else if(action==='profession.daily.finish'){
     // An official abandonment is derived from the saved transcript, including v1.
     if('actions' in payload)throw Error('Abandonment must not submit a legacy proof');
     const c=MareProfessionDailyRules.createChallenge(serverData.profession.profession,d.attempt.seed,d.attempt.version),proof=MareProfessionDailyRules.verifySolution(serverData.profession.profession,d.attempt.seed,d.attempt.actions,d.attempt.version);
     settle(MareProfessionDailyRules.finalizeState(c,proof.state,'abandoned'));
    }else throw Error('Unexpected command');
    return {professionDaily:structuredClone(d)};
   }};
   const notices=MareNotifications.create();window.mountPanel=function(){window.panel?.dispose();window.panel=MareProfessionPanel.create({client,read:async()=>{reads++;return structuredClone(serverData);},confirm:(title,message,accept)=>{window.review={title,message};window.acceptProfession=accept;},onData:({profession})=>{notices.update({professionDaily:profession?.daily});document.querySelector('#professionBadge').textContent=notices.state.profession;}});panel.open(document.querySelector('#dialogBody'));};mountPanel();
  },fixture);
  await page.locator('[data-crew-action="profession-preview"][data-value="doctor"]').waitFor();
  assert.equal(await page.locator('[data-profession-start]').count(),0,'No invented profession before the permanent choice');
  await page.locator('[data-crew-action="profession-confirm"]').click();assert.equal(await page.evaluate(()=>sent.length),0,'Permanent choice needs the existing confirmation');
  assert.match(await page.evaluate(()=>review.message),/Médico/);await page.evaluate(()=>acceptProfession());await page.locator('[data-profession-start]').waitFor();
  assert.equal(await page.locator('[data-crew-action="profession-preview"]').count(),0);assert.equal(await page.locator('#professionBadge').innerText(),'1');
  assert.match(await page.locator('[data-profession-summary]').innerText(),/740 \/ 1.600/,'Level progress uses the actual interval');
  await page.locator('[data-hud-help="profession-overview-help"]').click();await page.locator('#hudContextHelp').waitFor({state:'visible'});assert.equal(await page.evaluate(()=>sent.length),1,'Reading the rules does not consume a daily attempt');
  await page.keyboard.press('Escape');assert.equal(await page.locator('[data-hud-help="profession-overview-help"]').evaluate(el=>el===document.activeElement),true);
  await page.locator('[data-profession-start]').click();await page.locator('.pd-game').waitFor();
  const c=await page.evaluate(()=>MareProfessionDailyRules.createChallenge('doctor',20261208,2));
  await chooseItem(page,c.rounds[0].needs[0],0);
  await page.evaluate(()=>{window.gameNode=document.querySelector('.pd-game');panel.open(document.querySelector('#dialogBody'));panel.update(structuredClone(serverData));for(const fn of listeners)fn();});
  assert.equal(await page.evaluate(()=>gameNode===document.querySelector('.pd-game')),true,'Unchanged server reads must keep the running puzzle DOM');
  // A read with a later timestamp but an earlier revision cannot undo an ACK.
  await page.evaluate(()=>{const stale=structuredClone(serverData);stale.profession.daily.serverNow+=2000;stale.profession.daily.attempt.actions=[];stale.profession.daily.attempt.revision=0;panel.update(stale);});
  assert.equal(await page.locator('[data-pd-slot="0"]').getAttribute('data-filled'),'true');
  await page.evaluate(()=>mountPanel());await page.locator('[data-profession-start]').click();await page.locator('.pd-game').waitFor();
  assert.equal(await page.locator('[data-pd-slot="0"]').getAttribute('data-filled'),'true','A recreated panel restores only persisted progress');assert.equal(await page.evaluate(()=>sent.filter(c=>c.action==='profession.daily.start').length),1);assert.equal(await page.locator('[data-pd-action="restart"]').count(),0);
  await page.evaluate(()=>holdStep=true);await page.locator('[data-pd-item="'+c.rounds[0].needs[1]+'"]').click();await page.locator('[data-pd-slot="1"]').click();await page.waitForFunction(()=>typeof releaseStep==='function');
  assert.equal(await page.locator('[data-pd-slot="1"]').getAttribute('data-filled'),'false','No optimistic progress before server confirmation');await page.evaluate(()=>{holdStep=false;releaseStep();});await page.waitForFunction(()=>document.querySelector('[data-pd-slot="1"]')?.dataset.filled==='true');
  await page.evaluate(()=>loseStep=true);await chooseItem(page,c.rounds[0].needs[2],2);
  assert.equal(await page.locator('[data-pd-slot="2"]').getAttribute('data-filled'),'true','GET reconciles an action saved before a lost reply');assert.doesNotMatch(await page.locator('[data-pd-status]').innerText(),/interrompida/,'A confirmed reconciliation must not show a transport failure');
  await page.locator('[data-pd-action="seal"]').click();await page.waitForFunction(()=>document.querySelector('.pd-game')?.dataset.pending==='false');await solveDoctor(page,c,1);
  await page.locator('[data-pd-complete]').waitFor();await page.waitForFunction(()=>document.querySelector('#professionBadge').textContent==='0');assert.match(await page.locator('[data-pd-complete]').innerText(),/\+50 XP/);assert.equal(await page.evaluate(()=>serverData.profession.experience),6190);assert.equal(await page.evaluate(()=>sent.filter(c=>c.action==='profession.daily.finish').length),0,'Terminal step auto-settles without a second claim');
  await page.locator('[data-pd-action="close"]').first().click();await page.locator('[data-profession-completed]').waitFor();assert.equal(await page.locator('[data-profession-start]').count(),0);
  await page.evaluate(()=>{const stale=structuredClone(serverData);stale.profession.daily.completed=false;stale.profession.daily.awardedXp=0;panel.update(stale);});assert.equal(await page.locator('[data-profession-completed]').count(),1,'A stale read cannot erase a settled daily result');
  // In-flight legacy attempts still use saved-step abandonment, including zero work.
  for(const actions of [[],[{type:'place',slot:0,item:'bandage'}]]){
   await page.evaluate(({data,actions})=>{serverData=structuredClone(data);serverData.profession.profession='doctor';serverData.profession.daily.available=true;serverData.profession.daily.attempt={id:'33333333-3333-4333-8333-333333333333',seed:0,startedAt:data.profession.daily.serverNow,version:1,revision:actions.length,actions};mountPanel();},{data:fixture,actions});
   await page.locator('[data-profession-start]').click();await page.locator('[data-pd-action="end"]').click();await page.locator('[data-pd-action="confirm-end"]').click();await page.locator('[data-pd-complete]').waitFor({timeout:4000});
   assert.match(await page.locator('[data-pd-complete]').innerText(),/Nenhum XP/);assert.deepEqual(await page.evaluate(()=>sent.at(-1).payload),{attemptId:'33333333-3333-4333-8333-333333333333'});
  }
  await page.evaluate(data=>{serverData=structuredClone(data);serverData.profession.profession='doctor';const c=MareProfessionDailyRules.createChallenge('doctor',0,1),actions=[...Array.from({length:20},()=>({type:'place',slot:0,item:'herbs'})),...c.rounds.flatMap(r=>[...r.needs.map((item,slot)=>({type:'place',slot,item})),{type:'seal'}])];serverData.profession.daily={...data.profession.daily,available:true,completed:true,score:0,earnedXp:50,awardedXp:50,outcome:'complete',attempt:{id:'legacy-completed',seed:0,version:1,revision:actions.length,actions}};mountPanel();},fixture);
  await page.locator('[data-profession-completed]').waitFor();assert.match(await page.locator('[data-profession-completed]').innerText(),/\+50 XP/);assert.doesNotMatch(await page.locator('[data-profession-completed]').innerText(),/sem progresso/,'A legacy completion receipt is not presented as no valid work');
  // Capture the real HUD for all professions, with no demonstration controls.
  if(out)fs.mkdirSync(out,{recursive:true});
  for(const choice of choices){
   await page.evaluate(({data,id})=>{serverData=structuredClone(data);serverData.profession.profession=id;serverData.profession.daily.available=true;mountPanel();},{data:fixture,id:choice.id});await page.locator('[data-profession-start]').waitFor();
   for(const [width,height] of [[1440,900],[390,844],[320,700]]){await page.setViewportSize({width,height});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'HUD fits '+choice.id+' '+width);assert.equal(await page.locator('#dialogBody').evaluate(el=>el.scrollWidth>el.clientWidth+1),false);if(out)await page.screenshot({path:path.join(out,'hud-'+choice.id+'-'+width+'.png')});}
  }
  // Eligibility follows monotonic server time, never a manipulated wall clock.
  await page.evaluate(()=>{Date.now=()=>1;const expiring=structuredClone(serverData);expiring.profession.daily.nextResetAt=expiring.profession.daily.serverNow+700;panel.update(expiring);serverData.profession.daily={...serverData.profession.daily,dayKey:'2026-12-11',serverNow:1796958000000,nextResetAt:1797044400000,completed:false,score:0,earnedXp:0,awardedXp:0,attempt:null};});
  await page.waitForFunction(()=>panel.daily?.dayKey==='2026-12-11',{timeout:6000});assert.equal(await page.locator('#professionBadge').innerText(),'1');
  await page.evaluate(()=>{client.available=false;for(const fn of listeners)fn();});assert.equal(await page.locator('[data-profession-start]').isDisabled(),true);
  await page.evaluate(()=>{client.available=true;for(const fn of listeners)fn();});await page.waitForFunction(()=>!document.querySelector('[data-profession-start]')?.disabled);
  await page.evaluate(()=>{panel.dispose();window.demo=MareProfessionPanel.create({client:null});demo.open(document.querySelector('#dialogBody'));});assert.match(await page.locator('#dialogBody').innerText(),/online/i);assert.equal(await page.locator('[data-profession-start],[data-crew-action="profession-confirm"]').count(),0);assert.equal(await page.evaluate(()=>listeners.size),0);assert.deepEqual(errors,[]);
  console.log('PASS profession panel: choice confirmation, help without attempt, authoritative ACK/reconciliation, durable resume, stale revision guard, no restart, terminal auto-credit, v1 abandonment, level interval, five profession HUDs, reset/reconnect and honest offline state.');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
