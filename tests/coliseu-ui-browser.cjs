'use strict';
// Real Chromium smoke of the shipped HUD. The authenticated API and battle
// viewer are test boundaries; combat rendering is exercised by its own suite.
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {chromium}=require('playwright');
const R=require('../coliseu-rules.js');
const repo=path.resolve(__dirname,'..');
const output=path.resolve(process.env.MARE_QA_DIR||path.join(os.tmpdir(),'mare-coliseu-ui'));
const SELF='11111111-1111-4111-8111-111111111111',MATCH='22222222-2222-4222-8222-222222222222';
const names=['Akagami','Aurora','Kuro','Atlas','Brasa','Lótus','Orion','Tora','Cobalto','Nox'];
const factionIds=['pirate','marine','revolutionary','government'];
const self={id:SELF,name:'Coruja',classId:'sword',factionId:'pirate',level:120,hierarchy:'Shichibukai',power:128450,points:1160,wins:172,losses:60,draws:0,elo:R.elo(1160),position:14,appearance96:{gender:'masculino'},equipment:{weapon:{def:0},visual_completo:{def:246}}};
const ranking=Array.from({length:30},(_,i)=>({id:'player-'+i,name:names[i%10]+(i>9?' '+(i+1):''),classId:['sword','strategist','rogue','cyborg','brawler','healer','gunner'][i%7],factionId:factionIds[i%4],level:184-i,hierarchy:['Yonkou (Imperador)','Almirante','Chefe de Gabinete','Comandante Aegis Zero'][i%4],power:284350-i*6140,points:2890-i*60,wins:364-i*7,elo:R.elo(2890-i*60),position:i+1,appearance96:{gender:'masculino'},equipment:{weapon:{def:0},visual_completo:{def:i%2?251:246}}}));
const hallId='44444444-4444-4444-8444-444444444444';
const opponents=ranking.slice(0,5).map((p,i)=>({...p,id:'33333333-3333-4333-8333-33333333333'+i,power:124000+i*1000,points:1120+i*10,elo:R.elo(1120+i*10),available:true}));
const state={hall:{id:hallId},opponents,serverNow:'2026-12-06T15:00:00Z',season:{id:'coliseu-1',name:'Temporada 1',startsAt:'2026-12-06T03:00:00Z',endsAt:'2027-01-31T03:00:00Z'},self,daily:{limit:10,used:2,remaining:8,resetsAt:'2026-12-07T03:00:00Z'},ranking,history:ranking.slice(0,10).map((opponent,i)=>({id:i?String(i):MATCH,createdAt:new Date(Date.parse('2026-12-06T14:00:00Z')-i*900000).toISOString(),opponent,result:i%3?'win':'loss',pointDelta:i%3?(i===4?5:10):-10,pointsAfter:1160,durationMs:12000})),rewards:R.rewards,pendingRewards:[],activeMatch:null,policy:R.policy};
const portraitModules=['headgear-visibility.js','character-appearance.js','luffy-animation.js','visual-completo-luffy.js','coby-animation.js','visual-completo-coby.js','visual-completo-renderer.js','paper-doll-96-lobby.js','social-ui.js'];
const html='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/ui-tokens.css"><link rel="stylesheet" href="/hud-event-theme.css"><link rel="stylesheet" href="/god-valley-war-ui.css"><link rel="stylesheet" href="/coliseu.css"><style>body{margin:0;background:#152125;font:16px sans-serif}#modesQuickMenu{padding:20px}button{cursor:pointer}</style>'+portraitModules.map(file=>'<script defer src="/'+file+'"></script>').join('')+'<script defer src="/coliseu-rules.js"></script><script defer src="/coliseu-ui.js"></script></head><body><button id="modesMenuTrigger">Modos</button><nav id="modesQuickMenu"></nav></body></html>';
const types={'.js':'text/javascript','.cjs':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.svg':'image/svg+xml'};
async function run(){
  await fs.mkdir(output,{recursive:true});
  const server=createServer(async(req,res)=>{try{const pathname=new URL(req.url,'http://localhost').pathname;if(pathname==='/'){res.setHeader('Content-Type','text/html');res.end(html);return;}if(pathname==='/favicon.ico'){res.writeHead(204);res.end();return;}const file=path.resolve(repo,'.'+decodeURIComponent(pathname));if(!file.startsWith(repo+path.sep))throw Error('path');res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(await fs.readFile(file));}catch{res.writeHead(404);res.end();}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try{
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
    const page=await browser.newPage({viewport:{width:1440,height:1000},deviceScaleFactor:1});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(({state,SELF,MATCH})=>{
      window.__settledCommands=0;window.__worldKeys=[];window.__worldPointer=0;window.addEventListener('keydown',e=>{if(['w','1','q'].includes(e.key))window.__worldKeys.push(e.key);});window.__coliseuState=state;try{window.__coliseuState=JSON.parse(sessionStorage.getItem('qa-coliseu-state')||'null')||state;}catch{}window.__commands=[];window.__reads=[];window.__viewerLoads=[];window.__viewerPlayed=[];
      window.MareGameSession={available:true,controlled:true,busy:false,pending:null,data:{character:{id:SELF}},subscribe(fn){window.__notifySession=fn;return ()=>{};},
        async api(url){window.__reads.push(url);if(url.includes('/matches/')){const id=url.split('/').at(-1);if(window.__deferReplay===id)await new Promise(resolve=>window.__finishReplay=resolve);if(window.__replayFailure===id)throw Object.assign(Error('HTTP failure'),{code:'service_unavailable'});return {id,mapId:'dressrosa-colosseum',result:'win',pointDelta:10,durationMs:12000};}const faction=new URL(url,'https://qa.test').searchParams.get('faction'),snapshot=structuredClone(window.__coliseuState);return {...snapshot,ranking:snapshot.ranking.filter(p=>!faction||faction==='all'||p.factionId===faction).map((p,i)=>({...p,position:i+1}))};},
        async command(action,payload){window.__commands.push({action,payload});if(window.__noOpponent)throw Object.assign(Error('no match'),{code:'coliseu_no_opponent'});if(window.__deferCommand)await new Promise(resolve=>window.__finishCommand=resolve);else await new Promise(resolve=>setTimeout(resolve,100));window.__coliseuState.daily={...state.daily,used:3,remaining:7};window.__settledCommands++;return {coliseu:{matchId:MATCH}};}};
      window.MareColiseuArena={create(options){let battleId;const status={ready:false,loading:false,playing:false,elapsedMs:0,durationMs:12000,speed:1,fighters:[]};window.__finishViewer=()=>{status.elapsedMs=status.durationMs;status.playing=false;options.onState(status);options.onEnded?.(status);};return {async load(battle){battleId=battle.id;window.__viewerLoads.push(battle.id);status.ready=true;options.onState(status);return true;},play(){window.__viewerPlayed.push(battleId);status.playing=true;options.onState(status);},pause(){status.playing=false;options.onState(status);},seek(ms){status.elapsedMs=ms;options.onState(status);},setSpeed(speed){status.speed=speed;options.onState(status);},dispose(){status.ready=false;status.playing=false;options.onState(status);}};}};
    },{state,SELF,MATCH});
    await page.goto('http://127.0.0.1:'+server.address().port,{waitUntil:'networkidle'});
    await page.locator('#coliseuMenu').click();await page.locator('.coliseu-hall-fight:not(:disabled)').first().waitFor();
    assert.match(await page.locator('.coliseu-current-elo').innerText(),/Ouro II/i);
    assert.match(await page.locator('.coliseu-daily').innerText(),/8 \/ 10/);
    assert.equal(await page.locator('.coliseu-hall-row').count(),5);
    assert.equal(await page.locator('.coliseu-hall-row [data-coliseu-portrait]').count(),5);
    await page.waitForFunction(()=>{const c=document.querySelector('[data-coliseu-portrait]');return c?.dataset.ready&&c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>0);},null,{timeout:45000});
    await page.locator('#coliseuDialog').screenshot({path:path.join(output,'arena-desktop.png')});
    const oldPortrait=await page.locator('[data-portrait-kind="self"]').evaluate(c=>c.toDataURL());
    const readsBefore=await page.evaluate(()=>{window.__coliseuState.self.equipment.visual_completo.def=251;return window.__reads.length;});
    await page.waitForFunction(count=>window.__reads.length>count,readsBefore,{timeout:12000});
    await page.waitForFunction(before=>document.querySelector('[data-coliseu-portrait]').toDataURL()!==before,oldPortrait,{timeout:15000});
    assert(await page.locator('[data-portrait-kind="self"]').evaluate(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>0)),'updated Coby portrait has visible pixels');
    for(const [tab,file] of [['ranking','ranking-desktop.png'],['history','historico-desktop.png'],['rewards','recompensas-desktop.png']]){
      await page.locator('[data-coliseu-tab="'+tab+'"]').click();
      if(tab==='ranking'){assert.equal(await page.locator('.coliseu-table tbody tr').count(),10);assert.equal(await page.locator('.coliseu-table canvas').count(),10);assert.equal(await page.locator('.coliseu-self-rank canvas').count(),1);assert.equal(await page.locator('[data-coliseu-faction]').count(),5);}
      if(tab==='rewards'){assert.equal(await page.locator('.coliseu-reward').count(),7);assert.equal(await page.locator('.coliseu-skin-pending').count(),3);assert.equal(await page.locator('.coliseu-skin-preview').count(),0);}
      await page.locator('#coliseuDialog').screenshot({path:path.join(output,file)});
    }
    await page.locator('[data-coliseu-tab="ranking"]').click();await page.locator('[data-coliseu-faction="marine"]').click();
    await page.waitForFunction(()=>document.querySelectorAll('.coliseu-table tbody tr').length===8);
    assert.equal(await page.locator('.coliseu-table tbody .coliseu-player-name:not([data-faction="marine"])').count(),0);
    await page.locator('[data-coliseu-tab="arena"]').click();
    await page.evaluate(()=>window.__noOpponent=true);await page.locator('.coliseu-hall-fight').nth(3).click();
    await page.waitForFunction(()=>document.querySelector('[data-coliseu-search-message]').textContent.includes('adversário compatível'));
    assert.equal(await page.locator('#coliseuDialog').evaluate(d=>d.open),false,'search closes the League immediately, including a failed search');
    await page.locator('[data-coliseu-op="back"]:visible').click();
    assert.match(await page.locator('.coliseu-daily').innerText(),/8 \/ 10/);
    await page.evaluate(()=>{window.__noOpponent=false;window.__deferCommand=true;});
    await page.locator('.coliseu-hall-fight').nth(3).evaluate(button=>{button.click();button.click();});
    await page.waitForFunction(()=>typeof window.__finishCommand==='function');
    assert.equal(await page.locator('#coliseuDialog').evaluate(d=>d.open),false);
    assert.equal(await page.locator('.coliseu-match-status').isVisible(),true);
    assert.equal(await page.locator('[data-coliseu-search-label]').innerText(),'Preparando combate');
    const searchBox=await page.locator('.coliseu-match-status').boundingBox();assert(Math.abs(searchBox.x+searchBox.width/2-720)<2&&Math.abs(searchBox.y+searchBox.height/2-500)<2,'search indicator is centered over the game');
    await page.screenshot({path:path.join(output,'busca-desktop.png')});
    await page.evaluate(()=>document.getElementById('modesMenuTrigger').addEventListener('pointerdown',()=>window.__worldPointer++));
    await page.mouse.click(15,10);await page.keyboard.press('w');
    assert.equal(await page.evaluate(()=>window.__worldPointer),0,'search blocks pointer actions on the lobby underneath');
    assert.deepEqual(await page.evaluate(()=>window.__worldKeys),[],'search never propagates combat or movement shortcuts to the world');
    await page.evaluate(()=>{window.__deferCommand=false;window.__finishCommand();});
    await page.locator('.coliseu-viewer:not([hidden])').waitFor();
    await page.waitForFunction(()=>window.__viewerLoads.length===1);
    assert.equal(await page.evaluate(()=>window.__commands.length),2,'one failure plus one successful challenge; double click is not two attempts');
    assert.deepEqual(await page.evaluate(()=>window.__commands[1].payload),{op:'challenge',hallId,opponentId:opponents[3].id});
    assert.equal(await page.locator('.coliseu-viewer').evaluate(el=>!el.closest('#coliseuDialog')),true,'battle occupies its own playfield outside the tabbed dialog');
    const stageBox=await page.locator('.coliseu-viewer').boundingBox();assert.equal(stageBox.width,1440);assert.equal(stageBox.height,1000);
    const retainedCanvas=await page.locator('.coliseu-viewer > canvas').evaluate(el=>{el.dataset.qaIdentity='persistent';return true;});assert(retainedCanvas);
    await page.locator('[data-coliseu-op="back"]:visible').click();
    await page.locator('[data-coliseu-tab="history"]').click();await page.locator('[data-coliseu-op="watch"]').first().click();
    assert.equal(await page.locator('.coliseu-viewer > canvas').getAttribute('data-qa-identity'),'persistent');
    await page.locator('[data-coliseu-op="back"]:visible').click();
    // A second replay must never reuse the first fight while its request is
    // pending or failed. Recovery must load the explicitly requested opponent.
    await page.locator('[data-coliseu-tab="history"]').click();
    const playedBefore=await page.evaluate(()=>{window.__deferReplay='1';window.__replayFailure='1';return window.__viewerPlayed.length;});
    await page.locator('[data-match="1"]').click();await page.waitForFunction(()=>typeof window.__finishReplay==='function');
    assert.equal(await page.locator('[data-coliseu-op="pause"]').isEnabled(),false,'previous replay is unavailable during a new request');
    assert.equal(await page.locator('.coliseu-viewer > canvas').isVisible(),false,'previous fight is not displayed during loading');
    await page.evaluate(()=>window.__finishReplay());
    await page.waitForFunction(()=>document.querySelector('[data-coliseu-search-message]').textContent.includes('Não foi possível'));
    assert.equal(await page.locator('[data-coliseu-op="pause"]').isEnabled(),false,'failed replay cannot resume the previous fight');
    assert.equal(await page.locator('.coliseu-viewer > canvas').isVisible(),false);
    await page.locator('[data-coliseu-op="pause"]').evaluate(b=>b.click());
    assert.equal(await page.evaluate(()=>window.__viewerPlayed.length),playedBefore);
    await page.locator('[data-coliseu-op="back"]:visible').click();await page.locator('[data-coliseu-tab="history"]').click();
    await page.evaluate(()=>{window.__deferReplay=null;window.__replayFailure=null;});await page.locator('[data-match="1"]').click();
    await page.waitForFunction(()=>window.__viewerPlayed.at(-1)==='1');assert.equal(await page.locator('.coliseu-viewer > canvas').isVisible(),true);
    await page.locator('[data-coliseu-op="back"]:visible').click();await page.locator('[data-coliseu-tab="ranking"]').click();
    assert.match(await page.locator('.coliseu-self-rank').innerText(),/Sua posição geral · 14ª/);
    const oldCountdown=await page.locator('[data-season-countdown]').innerText();assert.match(oldCountdown,/^\d{2,}D\d{2}:\d{2}:\d{2}$/);
    await page.locator('.coliseu-table tbody tr').first().evaluate(row=>row.dataset.qaRetained='true');
    await page.waitForFunction(before=>document.querySelector('[data-season-countdown]').textContent!==before,oldCountdown,{timeout:2500});
    assert.equal(await page.locator('.coliseu-table tbody tr').first().getAttribute('data-qa-retained'),'true','second ticks preserve table rows and portraits');
    const help=page.getByRole('button',{name:'Sobre o poder no ranking'});
    await help.focus();await page.getByRole('tooltip').waitFor({state:'visible'});
    assert.match(await page.getByRole('tooltip').innerText(),/Poder registrado na última participação.*O pareamento usa o poder atual/s);
    await page.keyboard.press('Escape');assert.equal(await page.getByRole('tooltip').isVisible(),false);assert.equal(await page.locator('#coliseuDialog').evaluate(d=>d.open),true,'Escape closes power help first');
    await page.setViewportSize({width:390,height:844});
    for(const tab of ['arena','ranking','history','rewards']){
      await page.locator('[data-coliseu-tab="'+tab+'"]').click();
      const box=await page.locator('#coliseuDialog').boundingBox();assert(box.x>=0&&box.x+box.width<=391,'dialog remains inside narrow viewport');
      await page.locator('#coliseuDialog').screenshot({path:path.join(output,tab+'-mobile.png')});
      const overflow=await page.evaluate(()=>{const dialog=document.querySelector('#coliseuDialog'),right=dialog.getBoundingClientRect().right;return {scroll:dialog.scrollWidth,client:dialog.clientWidth,elements:[...dialog.querySelectorAll('*')].filter(el=>el.getBoundingClientRect().right>right&&!el.closest('.coliseu-table-wrap')).map(el=>[el.tagName,el.className,el.getBoundingClientRect().right])};});
      assert.equal(overflow.scroll<=overflow.client+1,true,'only tables scroll horizontally: '+tab+' '+JSON.stringify(overflow));
      if(tab==='ranking'){
        await page.getByRole('button',{name:'Sobre o poder no ranking'}).click();await page.getByRole('tooltip').waitFor({state:'visible'});
        const helpBox=await page.getByRole('tooltip').boundingBox();assert(helpBox.x>=0&&helpBox.x+helpBox.width<=390,'power explanation stays readable on a narrow viewport');await page.locator('#coliseuDialog').screenshot({path:path.join(output,'ranking-power-help-mobile.png')});await page.keyboard.press('Escape');
      }
    }
    // Fresh page during a fight shows the previous rating. Finishing its visual
    // replay at 2x reveals the result across reloads without unlocking quota.
    await page.evaluate(({MATCH})=>{
      const s=window.__coliseuState;s.self={...s.self,points:1200,elo:window.MareColiseuRules.elo(1200),wins:173};
      s.history[0]={...s.history[0],id:MATCH,createdAt:s.serverNow,result:'win',pointDelta:10,pointsAfter:1200};
      s.activeMatch={id:MATCH,seasonId:s.season.id,pointsBefore:1190,startedAt:s.serverNow,durationMs:12000,endsAt:new Date(Date.parse(s.serverNow)+12000).toISOString()};
      sessionStorage.setItem('mare-coliseu-viewed-v1',JSON.stringify(Array.from({length:45},(_,i)=>'old-'+i)));
      sessionStorage.setItem('qa-coliseu-state',JSON.stringify(s));
    },{MATCH});
    await page.reload({waitUntil:'networkidle'});await page.locator('#coliseuMenu').click();
    await page.waitForFunction(()=>document.querySelector('.coliseu-current-elo')?.textContent.includes('90 / 100'));
    assert.match(await page.locator('.coliseu-profile').innerText(),/172 vitórias/);
    await page.locator('[data-coliseu-tab="history"]').click();assert.match(await page.locator('.coliseu-table tbody tr').first().innerText(),/Em andamento/);
    await page.locator('[data-coliseu-tab="arena"]').click();await page.locator('[data-coliseu-op="watch"]').click();
    await page.waitForFunction(()=>window.__viewerPlayed.length===1);await page.locator('[data-coliseu-op="speed"]').click();await page.evaluate(()=>window.__finishViewer());
    assert.match(await page.locator('[data-coliseu-replay-result]').innerText(),/Vitória.*\+10/);
    const viewed=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('mare-coliseu-viewed-v1')));assert.equal(viewed.length,30);assert.equal(viewed[0],MATCH,'the bounded presentation cache stores the watched match without any combat outcome');
    await page.reload({waitUntil:'networkidle'});await page.locator('#coliseuMenu').click();
    await page.waitForFunction(()=>document.querySelector('.coliseu-current-elo > .coliseu-elo')?.textContent==='Ouro I');
    assert.equal(await page.locator('.coliseu-hall-fight').nth(3).isEnabled(),false,'watching at 2x does not unlock a new challenge early');
    assert.match(await page.locator('.coliseu-opponent-hall').innerText(),/resultado está disponível/i);
    await page.locator('[data-coliseu-tab="history"]').click();assert.match(await page.locator('.coliseu-table tbody tr').first().innerText(),/Vitória.*\+10/s);
    await page.locator('[data-coliseu-tab="arena"]').focus();await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('[data-coliseu-tab="ranking"]').getAttribute('aria-selected'),'true');
    await page.keyboard.press('Escape');assert.equal(await page.locator('#coliseuDialog').evaluate(el=>el.open),false);
    await page.waitForFunction(()=>document.activeElement.id==='modesMenuTrigger');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'modesMenuTrigger','closing the dialog restores focus to the visible menu trigger');
    // Dismissing search never reopens a late receipt; the result stays in history.
    await page.evaluate(()=>{window.__coliseuState.activeMatch=null;window.__deferCommand=true;window.__finishCommand=null;window.MareColiseuUI.open();});
    await page.locator('.coliseu-hall-fight:not(:disabled)').first().waitFor();
    const beforeDismiss=await page.evaluate(()=>({loads:window.__viewerLoads.length,settled:window.__settledCommands}));
    await page.locator('.coliseu-hall-fight').nth(3).click();await page.waitForFunction(()=>typeof window.__finishCommand==='function');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(()=>MareColiseuUI.isOpen()),false);
    await page.evaluate(()=>{window.__deferCommand=false;window.__finishCommand();});
    await page.waitForFunction(count=>window.__settledCommands>count,beforeDismiss.settled);
    await page.evaluate(()=>new Promise(requestAnimationFrame));
    assert.equal(await page.evaluate(()=>window.__viewerLoads.length),beforeDismiss.loads);
    assert.equal(await page.evaluate(()=>MareColiseuUI.isOpen()),false,'late challenge receipt cannot reopen dismissed presentation');
    assert.equal(await page.locator('.coliseu-input-shield').isVisible(),false);
    // Account changes are observed during a replay read even with the League closed.
    await page.evaluate(()=>{window.MareColiseuUI.open();window.__deferReplay='1';window.__finishReplay=null;});
    await page.locator('[data-coliseu-tab="history"]').click();await page.locator('[data-match="1"]').click();
    await page.waitForFunction(()=>typeof window.__finishReplay==='function');
    const beforeSwitch=await page.evaluate(()=>window.__viewerLoads.length);
    await page.evaluate(()=>{window.MareGameSession.data={character:{id:'new-owner'}};window.__notifySession();window.__finishReplay();});
    await page.evaluate(()=>new Promise(requestAnimationFrame));
    assert.equal(await page.evaluate(()=>window.__viewerLoads.length),beforeSwitch);
    assert.equal(await page.evaluate(()=>MareColiseuUI.isOpen()),false);
    assert.equal(await page.evaluate(()=>MareColiseuUI.combatLocked()),false,'stale account presentation leaves no input or combat lock');
    assert.equal(await page.locator('.coliseu-input-shield').isVisible(),false);
    await page.keyboard.press('w');assert.deepEqual(await page.evaluate(()=>window.__worldKeys),['w'],'world keyboard input is restored after leaving the presentation');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({ok:true,viewports:['1440×1000','390×844'],checks:['tabs','server data','Top30 pagination','faction filter','global position','absolute wins','real portraits beside ranking/history/self identities','server-time countdown without replacing rows','centered search closes tabs','search blocks lobby keyboard and pointer input','dismissed responses never reopen','account switch releases stage/input locks','full playfield outside tabbed dialog','pending skins','quota preserved on rejection','double-click','persistent viewer canvas','replay pending/error/retry','power tooltip keyboard/touch','active replay reload','watched result survives reload without unlocking challenge','keyboard','narrow viewport'],screenshots:output}));
  }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
