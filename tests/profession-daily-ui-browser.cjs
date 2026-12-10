/* Real controls and deterministic replay; transport is held/rejected at its boundary. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),out=process.env.MARE_QA_DIR||path.join(root,'tmp/profession-daily-ui');
const html=`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/profession-daily.css"><link rel="stylesheet" href="/hud-context-help.css"><style>body{margin:0;background:#101413;color:#efe6d3}#host{max-width:960px;margin:15px auto;padding:12px;box-sizing:border-box}button,input{font:inherit}@media(max-width:600px){#host{margin:0;padding:8px}}</style>
<main id="host"></main><script src="/hud-context-help.js"></script><script src="/profession-daily-rules.js"></script><script src="/profession-daily-ui.js"></script><script>
window.mount=function(profession,mode='success',initial=[]){
 window.controller?.destroy();window.mode=mode;window.accepted=structuredClone(initial);window.finishes=0;window.releaseStep=null;
 window.challenge=MareProfessionDailyRules.createChallenge(profession,20261208,2);
 window.daily=()=>{const proof=MareProfessionDailyRules.verifySolution(profession,20261208,accepted,2);return {available:true,dayKey:'2026-12-10',serverNow:1796925600000,nextResetAt:1796958000000,rewardXp:50,completed:proof.finished,score:proof.score,earnedXp:proof.awardedXp,awardedXp:proof.finished&&mode!=='max-level'?proof.awardedXp:0,outcome:proof.state.phase,attempt:{id:'22222222-2222-4222-8222-222222222222',version:2,seed:20261208,startedAt:1796925600000,revision:accepted.length,actions:structuredClone(accepted)}};};
 window.controller=MareProfessionDailyUI.create({host:document.querySelector('#host'),profession,seed:20261208,version:2,actions:accepted,
  onAction:async(action,sequence)=>{
   if(sequence!==accepted.length)throw Error('Unexpected sequence');
   if(window.mode==='reject-step')throw Error('Conexão interrompida');
   if(window.mode==='hold-step')await new Promise(resolve=>window.releaseStep=resolve);
   const next=[...accepted,action],proof=MareProfessionDailyRules.verifySolution(profession,20261208,next,2);if(!proof.valid)throw Error('Invalid action');accepted=next;return daily();
  },
  onComplete:async(actions,proof,{voluntary})=>{finishes++;if(window.mode==='reject-finish')throw Error('Conexão interrompida');const state=voluntary?MareProfessionDailyRules.finalizeState(challenge,proof.state,'abandoned'):proof.state;return {...daily(),completed:true,score:state.score,earnedXp:Math.floor(state.score/2),awardedXp:mode==='max-level'?0:Math.floor(state.score/2),outcome:state.phase};},
  onClose:()=>controller.destroy()
 });
};</script></html>`;
const server=http.createServer((req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname;if(pathname==='/'){res.setHeader('Content-Type','text/html');return res.end(html);}const file=path.resolve(root,'.'+decodeURIComponent(pathname));if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end();}res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);});
async function mount(page,profession,mode='success',actions=[]){await page.evaluate(({profession,mode,actions})=>mount(profession,mode,actions),{profession,mode,actions});await page.locator('.pd-game').waitFor();return page.evaluate(()=>challenge);}
async function completed(page,profession){await page.locator('[data-pd-complete]').waitFor();assert.match(await page.locator('[data-pd-complete]').innerText(),/\+50\s*XP/);assert.equal(await page.evaluate(()=>controller.snapshot().state.phase),'complete',profession+' must complete the real puzzle');assert.equal(await page.evaluate(()=>finishes),0,'A terminal step receipt must not send a second finish');assert.equal(await page.locator('[data-pd-action="restart"]').count(),0);}
async function solveDoctor(page, c) {
  for (const [roundIndex, round] of c.rounds.entries()) {
    for (let slot=0; slot<round.needs.length; slot++) {
      await page.locator('[data-pd-item="'+round.needs[slot]+'"]').click();
      await page.locator('[data-pd-slot="'+slot+'"]').click();
    }
    await page.locator('[data-pd-action="seal"]').click();
    if(roundIndex<c.rounds.length-1)assert.equal(await page.evaluate(()=>!!document.activeElement?.closest('.pd-game')),true,'Advancing to the next kit must preserve keyboard focus inside the game');
  }
}
async function solveCommand(page, c) {
  for (const round of c.rounds) {
    for (const lane of round.lanes) {
      await page.locator('[data-pd-unit="'+lane.id+'"]').click();
      await page.locator('[data-pd-order="'+(lane.enemies+(lane.reinforcements||0)>lane.allies+(lane.cover||0)?'retreat':lane.cargo&&lane.enemies+(lane.reinforcements||0)>0?'protect':'advance')+'"]').click();
    }
    await page.locator('[data-pd-action="execute"]').click();
  }
}
async function solveCook(page, c) {
  for (const round of c.rounds) {
    for (const id of round.ingredients) await page.locator('[data-pd-ingredient="'+id+'"]').click();
    const range = page.locator('[data-pd-heat]');
    await range.fill(String(Math.floor((round.heat.min+round.heat.max)/2)));
    await range.dispatchEvent('input');
    await page.locator('[data-pd-action="cook"]').click();
    await page.locator('[data-pd-action="serve"]').click();
  }
}
function shapeKey(cells) { const xs=cells.map(v=>v[0]),ys=cells.map(v=>v[1]);return cells.map(([x,y])=>[x-Math.min(...xs),y-Math.min(...ys)]).sort((a,b)=>a[1]-b[1]||a[0]-b[0]).map(v=>v.join(',')).join(';'); }
function rotate(cells) { return cells.map(([x,y])=>[-y,x]); }
async function solveCarpenter(page, c) {
  const used=new Set();
  for(const slot of c.slots) {
    let match;
    for(const piece of c.pieces.filter(p=>!used.has(p.id))) {
      let cells=piece.cells;
      for(let rotation=0;rotation<4;rotation++,cells=rotate(cells))if(shapeKey(cells)===shapeKey(slot.cells)){match={piece,rotation};break;}
      if(match)break;
    }
    assert(match,'Every visible slot must have a playable piece');
    used.add(match.piece.id);
    await page.locator('[data-pd-piece="'+match.piece.id+'"]').click();
    for(let i=0;i<match.rotation;i++)await page.locator('[data-pd-action="rotate"]').click();
    await page.locator('[data-pd-slot="'+slot.id+'"]').click();
    await page.locator('[data-pd-action="fit"]').click();
  }
}
function routeThrough(c) {
  // Independent shortest-path search; current penalties are part of the displayed puzzle.
  const queue=[{at:c.start,next:0,cost:0,route:[]}],best=new Map();
  while(queue.length) {
    queue.sort((a,b)=>a.cost-b.cost);const s=queue.shift();
    if(s.at===c.goal&&s.next===2)return s.route;
    const origin=c.cells[s.at];
    for(const next of c.cells) {
      const dx=next.x-origin.x,dy=next.y-origin.y;
      if(Math.abs(dx)+Math.abs(dy)!==1||next.kind==='storm')continue;
      const direction=dx>0?'east':dx<0?'west':dy>0?'south':'north';
      const opposite={east:'west',west:'east',north:'south',south:'north'};
      const cost=s.cost+(next.kind==='current'&&next.direction===opposite[direction]?2:1);
      const nextCheckpoint=s.next+(next.id===c.checkpoints[s.next]?1:0);
      const key=next.id+':'+nextCheckpoint;if(cost>c.budget||(best.has(key)&&best.get(key)<=cost))continue;
      best.set(key,cost);queue.push({at:next.id,next:nextCheckpoint,cost,route:[...s.route,next.id]});
    }
  }
  throw new Error('No route through the challenge');
}
async function solveNavigator(page, c) {
  for(const cell of routeThrough(c))await page.locator('[data-pd-cell="'+cell+'"]').click();
  await page.locator('[data-pd-action="confirm"]').click();
}
async function mountLegacy(page,profession,initial){
 await page.evaluate(({profession,initial})=>{
  controller.destroy();window.accepted=structuredClone(initial);window.challenge=MareProfessionDailyRules.createChallenge(profession,0,1);
  const snapshot=()=>{const p=MareProfessionDailyRules.verifySolution(profession,0,accepted,1);return {completed:p.completed,score:p.score,earnedXp:p.completed?50:0,awardedXp:p.completed?50:0,outcome:p.state.phase,attempt:{id:'legacy',version:1,seed:0,revision:accepted.length,actions:structuredClone(accepted)}};};
  window.controller=MareProfessionDailyUI.create({host:document.querySelector('#host'),profession,seed:0,version:1,actions:accepted,onAction:async(action,sequence)=>{if(sequence!==accepted.length)throw Error('Unexpected legacy sequence');const p=MareProfessionDailyRules.verifySolution(profession,0,[...accepted,action],1);if(!p.valid)throw Error('Invalid legacy action');accepted.push(action);return snapshot();},onComplete:async()=>snapshot()});
  controller.update(snapshot());
 },{profession,initial});return page.evaluate(()=>challenge);
}

(async()=>{
 fs.mkdirSync(out,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto('http://127.0.0.1:'+server.address().port);
  const c=await mount(page,'doctor','hold-step');
  await page.locator('[data-pd-item="'+c.rounds[0].needs[0]+'"]').click();await page.locator('[data-pd-slot="0"]').click();
  assert.equal(await page.evaluate(()=>controller.snapshot().actions.length),0,'Unconfirmed input cannot alter the accepted transcript');
  assert.equal(await page.locator('[data-pd-slot="0"]').getAttribute('data-filled'),'false','Success cannot appear before the server acknowledges');
  assert.equal(await page.locator('[data-pd-action="seal"]').isDisabled(),true,'A pending decision blocks the next decision');
  await page.evaluate(()=>{mode='success';releaseStep();});await page.waitForFunction(()=>controller.snapshot().actions.length===1);
  await page.evaluate(()=>{controller.restart?.();});assert.equal(await page.evaluate(()=>controller.snapshot().actions.length),1,'An official attempt cannot erase accepted progress through restart');
  assert.equal(await page.locator('[data-pd-action="restart"]').count(),0);
  await page.evaluate(()=>mount('doctor','success',accepted));assert.equal(await page.locator('[data-pd-slot="0"]').getAttribute('data-filled'),'true','Reopening reconstructs the accepted decision');
  await solveDoctor(page,c);await completed(page,'doctor');
  for(const [profession,solve] of [['command',solveCommand],['cook',solveCook],['carpenter',solveCarpenter],['navigator',solveNavigator]]){const challenge=await mount(page,profession);await solve(page,challenge);await completed(page,profession);}
  const retry=await mount(page,'doctor','reject-step');await page.locator('[data-pd-item="'+retry.rounds[0].needs[0]+'"]').click();await page.locator('[data-pd-slot="0"]').click();await page.locator('[data-pd-action="retry-step"]').waitFor();
  assert.equal(await page.evaluate(()=>controller.snapshot().actions.length),0,'Rejected transport cannot fake progress');
  await page.evaluate(()=>mode='success');await page.locator('[data-pd-action="retry-step"]').click();await page.waitForFunction(()=>controller.snapshot().actions.length===1);
  const partial=await mount(page,'doctor');for(let slot=0;slot<3;slot++){await page.locator('[data-pd-item="'+partial.rounds[0].needs[slot]+'"]').click();await page.locator('[data-pd-slot="'+slot+'"]').click();}await page.locator('[data-pd-action="seal"]').click();
  await page.locator('[data-pd-action="end"]').click();assert.equal(await page.evaluate(()=>finishes),0,'Opening the end confirmation cannot consume the attempt');await page.locator('[data-pd-action="cancel-end"]').click();assert.equal(await page.locator('[data-pd-complete]').count(),0);await page.locator('[data-pd-action="end"]').click();await page.locator('[data-pd-action="confirm-end"]').click();await page.locator('[data-pd-complete]').waitFor();
  assert.match(await page.locator('[data-pd-complete]').innerText(),/\+16 XP/,'One perfect third gives 33 percent and 16 XP');assert.match(await page.locator('.pd-score').innerText(),/33/);
  await mount(page,'doctor');for(let i=0;i<3;i++)await page.locator('[data-pd-action="seal"]').click();await page.locator('[data-pd-complete]').waitFor();assert.match(await page.locator('[data-pd-complete]').innerText(),/Nenhum XP/);assert.doesNotMatch(await page.locator('[data-pd-complete]').innerText(),/nível máximo/,'Zero effort must not be described as max level');
  const capped=await mount(page,'doctor','max-level');await solveDoctor(page,capped);await page.locator('[data-pd-complete]').waitFor();assert.match(await page.locator('[data-pd-complete]').innerText(),/nível máximo/);
  const legacyMoves=Array.from({length:6},()=>[{type:'sail',cell:29},{type:'sail',cell:28}]).flat();
  const legacyChart=await mountLegacy(page,'navigator',legacyMoves);
  assert.equal(await page.locator('[data-pd-action="undo"]').count(),1,'A saved v1 route keeps its original undo action');
  for(let i=0;i<12;i++)await page.locator('[data-pd-action="undo"]').click();
  assert.equal(await page.evaluate(()=>controller.snapshot().actions.length),24,'Legacy undo appends decisions without deleting saved history');
  assert.equal(await page.evaluate(()=>controller.snapshot().state.energyUsed),0);
  await solveNavigator(page,legacyChart);await page.locator('[data-pd-complete]').waitFor();assert.match(await page.locator('[data-pd-complete]').innerText(),/\+50 XP/);
  const legacyDoctor=await page.evaluate(()=>MareProfessionDailyRules.createChallenge('doctor',0,1));
  const lowScoreComplete=[...Array.from({length:20},()=>({type:'place',slot:0,item:'herbs'})),...legacyDoctor.rounds.flatMap(r=>[...r.needs.map((item,slot)=>({type:'place',slot,item})),{type:'seal'}])];
  await mountLegacy(page,'doctor',lowScoreComplete);await page.locator('[data-pd-complete]').waitFor();
  assert.match(await page.locator('[data-pd-complete]').innerText(),/Atividade concluída/);assert.match(await page.locator('[data-pd-complete]').innerText(),/\+50 XP/);assert.doesNotMatch(await page.locator('[data-pd-complete]').innerText(),/sem progresso/,'Legacy completion with 50 XP is not zero progress even if its old score is zero');
  for(const [width,height] of [[1280,900],[390,844],[320,700]]){await page.setViewportSize({width,height});for(const profession of ['doctor','command','cook','carpenter','navigator']){await mount(page,profession);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,profession+' fits '+width+'px');assert.equal(await page.locator('[data-pd-action="restart"]').count(),0);if(profession==='navigator')assert.equal(await page.locator('[data-pd-action="undo"]').count(),0);await page.screenshot({path:path.join(out,profession+'-'+width+'.png')});}}
  await page.locator('[data-hud-help="profession-game-help"]').click();assert.equal(await page.locator('#hudContextHelp').isVisible(),true);await page.keyboard.press('Escape');assert.equal(await page.locator('#hudContextHelp').isVisible(),false);assert.equal(await page.locator('[data-hud-help="profession-game-help"]').evaluate(el=>el===document.activeElement),true);
  assert.deepEqual(errors,[]);console.log('PASS profession minigames: acknowledged steps, no restart, replay, five perfect solutions, partial/zero/capped rewards, retry transport, explicit finish confirmation, desktop/mobile fit and accessible help.');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
