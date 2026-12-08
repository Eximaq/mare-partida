/* Real minigame controls and replay engine; the only fake boundary is reward saving. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const out = process.env.MARE_QA_DIR || path.join(root, 'tmp/profession-daily-ui');
const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (pathname === '/') {
    res.setHeader('Content-Type', 'text/html');
    return res.end(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
      <link rel="stylesheet" href="/profession-daily.css"><style>body{margin:0;background:#101413;color:#efe6d3}#host{max-width:1200px;margin:24px auto;padding:12px;box-sizing:border-box}button,input{font:inherit}@media(max-width:600px){#host{margin:0;padding:8px}}</style>
      <main id="host"></main><script src="/profession-daily-rules.js"></script><script src="/profession-daily-ui.js"></script>
      <script>window.saved=[];window.closed=0;window.mount=function(profession,saveMode='success',actions=[]){
        window.controller?.destroy();window.saved=[];window.closed=0;
        window.saveMode=saveMode;window.releaseSave=null;
        window.challenge=MareProfessionDailyRules.createChallenge(profession,20261208);
        window.controller=MareProfessionDailyUI.create({host:document.querySelector('#host'),profession,seed:20261208,actions,
          onComplete:async(actions,result)=>{saved.push({actions,result});if(window.saveMode==='reject')throw new Error('Conexão interrompida');if(window.saveMode==='pending')await new Promise(resolve=>{window.releaseSave=resolve;});return {completed:true,awardedXp:window.saveMode==='max-level'?0:50};},onClose:()=>{closed++;controller.destroy();}});
      };</script></html>`);
  }
  const file = path.resolve(root, '.' + decodeURIComponent(pathname));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.statusCode = 404; return res.end('Missing'); }
  const types = { '.js':'text/javascript', '.css':'text/css', '.webp':'image/webp', '.png':'image/png', '.woff2':'font/woff2' };
  res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});

async function mount(page, profession, saveMode) {
  await page.evaluate(({profession,saveMode}) => mount(profession, saveMode), {profession,saveMode});
  await page.locator('.pd-game').waitFor();
  return page.evaluate(() => challenge);
}
async function completed(page, profession) {
  await page.waitForFunction(() => saved.length === 1);
  const result = await page.evaluate(() => ({count:saved.length, result:MareProfessionDailyRules.verifySolution(challenge.profession,challenge.seed,saved[0].actions)}));
  assert.equal(result.count, 1, profession + ' must submit its solution once');
  assert.equal(result.result.valid, true, profession + ' UI must produce a valid replay');
  assert.equal(result.result.completed, true, profession + ' UI must complete the actual challenge');
  await page.locator('[data-pd-complete]').waitFor();
  await page.waitForFunction(()=>/\+50\s*XP/i.test(document.querySelector('[data-pd-complete]')?.textContent||''));
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => saved.length), 1, 'completion must not be resubmitted by an extra key');
}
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
      await page.locator('[data-pd-order="'+({open:'advance',incoming:'protect',overrun:'retreat'}[lane.threat])+'"]').click();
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
  const queue=[{at:c.start,mask:0,cost:0,route:[]}],best=new Map();
  while(queue.length) {
    queue.sort((a,b)=>a.cost-b.cost);const s=queue.shift();
    if(s.at===c.goal&&s.mask===3)return s.route;
    const origin=c.cells[s.at];
    for(const next of c.cells) {
      const dx=next.x-origin.x,dy=next.y-origin.y;
      if(Math.abs(dx)+Math.abs(dy)!==1||next.kind==='storm')continue;
      const direction=dx>0?'east':dx<0?'west':dy>0?'south':'north';
      const opposite={east:'west',west:'east',north:'south',south:'north'};
      const cost=s.cost+(next.kind==='current'&&next.direction===opposite[direction]?2:1);
      const checkpoint=c.checkpoints.indexOf(next.id),mask=checkpoint<0?s.mask:s.mask|1<<checkpoint;
      const key=next.id+':'+mask;if(cost>c.budget||(best.has(key)&&best.get(key)<=cost))continue;
      best.set(key,cost);queue.push({at:next.id,mask,cost,route:[...s.route,next.id]});
    }
  }
  throw new Error('No route through the challenge');
}
async function solveNavigator(page, c) {
  for(const cell of routeThrough(c))await page.locator('[data-pd-cell="'+cell+'"]').click();
  await page.locator('[data-pd-action="confirm"]').click();
}

(async()=>{
  fs.mkdirSync(out,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  try {
    await page.goto('http://127.0.0.1:'+server.address().port);
    assert.equal(await page.evaluate(()=>typeof window.MareProfessionDailyUI?.create),'function','The playable profession UI must be available');
    const c=await mount(page,'doctor');
    await page.screenshot({path:path.join(out,'doctor-desktop.png')});
    assert.equal(await page.locator('[data-pd-action="seal"]').isEnabled(),false,'An unfinished medical kit cannot be sealed');
    await page.locator('[data-pd-item="'+c.rounds[0].needs[0]+'"]').focus();await page.keyboard.press('Enter');
    await page.locator('[data-pd-slot="0"]').focus();await page.keyboard.press('Enter');
    assert.equal(await page.locator('[data-pd-slot="0"]').getAttribute('data-filled'),'true','Keyboard must place the selected item');
    await page.evaluate(()=>{const savedState=controller.snapshot();if(!Array.isArray(savedState.actions)||savedState.actions.length!==1)throw new Error('snapshot must contain the actual input transcript');mount('doctor','success',savedState.actions);});
    assert.equal(await page.locator('[data-pd-slot="0"]').getAttribute('data-filled'),'true','Reopening must restore the partially completed kit from its replay');
    assert.equal(await page.evaluate(()=>controller.snapshot().actions.length),1,'Replaying a snapshot must not duplicate player actions');
    await page.locator('[data-pd-action="restart"]').click();
    assert.equal(await page.locator('[data-pd-slot="0"]').getAttribute('data-filled'),'false','Restart must reset the actual puzzle');
    await solveDoctor(page,c);await completed(page,'doctor');
    for(const [profession,solve] of [['command',solveCommand],['cook',solveCook],['carpenter',solveCarpenter],['navigator',solveNavigator]]){
      const challenge=await mount(page,profession);await page.screenshot({path:path.join(out,profession+'-desktop.png')});
      await solve(page,challenge);await completed(page,profession);
    }
    await mount(page,'doctor','reject');await solveDoctor(page,await page.evaluate(()=>challenge));
    await page.locator('[data-pd-action="retry-save"]').waitFor();
    assert.match(await page.locator('[data-pd-status]').innerText(),/Conexão|registrar/,'Save failure must remain actionable');
    assert.equal(await page.evaluate(()=>saved.length),1,'A rejected save must not automatically resubmit');
    await page.evaluate(()=>{window.saveMode='success';});
    await page.locator('[data-pd-action="retry-save"]').click();
    await page.waitForFunction(()=>saved.length===2);
    await page.waitForFunction(()=>/\+50\s*XP/i.test(document.querySelector('[data-pd-complete]')?.textContent||''));
    assert.deepEqual(await page.evaluate(()=>saved[0].actions),await page.evaluate(()=>saved[1].actions),'Explicit retry must preserve the exact completed solution');
    await page.locator('[data-pd-action="close"]').first().click();
    assert.equal(await page.locator('.pd-game').count(),0,'Closing must remove the controller and its controls');
    await mount(page,'doctor','max-level');await solveDoctor(page,await page.evaluate(()=>challenge));
    await page.waitForFunction(()=>saved.length===1);
    await page.waitForFunction(()=>/nível máximo|\+?0\s*XP/i.test(document.querySelector('[data-pd-complete]')?.textContent||''));
    assert.doesNotMatch(await page.locator('[data-pd-complete]').innerText(),/\+50\s*XP/i,'The result must use awardedXp from the receipt, including the profession level cap');
    await mount(page,'doctor','pending');await solveDoctor(page,await page.evaluate(()=>challenge));
    await page.waitForFunction(()=>typeof window.releaseSave==='function');
    assert.doesNotMatch(await page.locator('.pd-result').innerText(),/recompensa (registrada|recebida)|\+50\s*XP/i,'An unresolved save must not show XP as awarded');
    await page.evaluate(()=>window.releaseSave());
    await page.waitForFunction(()=>/\+50\s*XP/i.test(document.querySelector('[data-pd-complete]')?.textContent||''));
    // Inspect real animation timelines, so a static mockup cannot satisfy the default experience.
    await page.emulateMedia({reducedMotion:'no-preference'});
    for(const profession of ['doctor','command','cook','carpenter','navigator']){
      await mount(page,profession);
      const active=await page.locator('.pd-game').evaluate(element=>element.getAnimations({subtree:true}).filter(animation=>animation.playState==='running'&&animation.effect?.getComputedTiming().duration>0).length);
      assert(active>0,profession+' must keep its playfield animated by default');
      await page.waitForTimeout(180);
      const advanced=await page.locator('.pd-game').evaluate(element=>element.getAnimations({subtree:true}).some(animation=>animation.playState==='running'&&animation.currentTime>80));
      assert(advanced,profession+' animation must advance over real frames');
      await page.locator('[data-pd-action="motion"]').click();
      const stillRunning=await page.locator('.pd-game').evaluate(element=>element.getAnimations({subtree:true}).filter(animation=>animation.playState==='running'&&animation.effect?.getComputedTiming().iterations===Infinity).length);
      assert.equal(stillRunning,0,profession+' pause control must stop the actual ambient animation');
    }
    await page.emulateMedia({reducedMotion:'reduce'});
    for(const profession of ['doctor','command','cook','carpenter','navigator']){
      await mount(page,profession);
      const loops=await page.locator('.pd-game').evaluate(element=>element.getAnimations({subtree:true}).filter(animation=>animation.playState==='running'&&animation.effect?.getComputedTiming().iterations===Infinity&&animation.effect?.getComputedTiming().duration>1).length);
      assert.equal(loops,0,profession+' must respect reduced motion without hiding its controls');
    }
    for(const viewport of [{width:390,height:844},{width:844,height:390}]){
      await page.setViewportSize(viewport);
      for(const profession of ['doctor','command','cook','carpenter','navigator']){
        await mount(page,profession);
        const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
        assert.equal(overflow,false,profession+' must not overflow horizontally at '+viewport.width+'px');
        const buttons=await page.locator('.pd-game button').evaluateAll(nodes=>nodes.filter(n=>!n.disabled&&n.offsetWidth&&n.offsetHeight).map(n=>({label:n.getAttribute('aria-label')||n.textContent,w:n.getBoundingClientRect().width,h:n.getBoundingClientRect().height})));
        assert(buttons.every(b=>b.w>=35&&b.h>=35),'Active controls remain usable at '+viewport.width+'px: '+JSON.stringify(buttons.filter(b=>b.w<35||b.h<35)));
        if(viewport.width===390)await page.screenshot({path:path.join(out,profession+'-mobile.png'),fullPage:true});
      }
    }
    assert.deepEqual(errors,[],'Minigame controllers must run without browser errors');
    console.log('PASS: all five actual puzzles, keyboard placement, replay validation, resumable snapshots, completion once, confirmed receipt XP, explicit save retry, teardown, live/paused/reduced animation, portrait and landscape controls.');
  } finally {await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);if(server.listening)server.close();process.exitCode=1;});
