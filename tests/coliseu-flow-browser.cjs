'use strict';
// Integrated UI + real replay renderer. Authentication/API are the only mocked
// boundary; the input JSON comes from the production simulator's browser gate.
// MARE_COLISEU_REPLAY=/path/authoritative-replay.json node tests/coliseu-flow-browser.cjs
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const http=require('node:http');
const {chromium}=require('playwright');
const rules=require('../coliseu-rules.js');
const sourceRoot=path.resolve(__dirname,'..');
const repo=path.resolve(__dirname,process.env.COLISEU_DIST==='1'?'../dist':'..');
const output=path.resolve(process.env.MARE_QA_DIR||path.join(os.tmpdir(),'mare-coliseu-flow'));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.cjs':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.png':'image/png','.gif':'image/gif','.webp':'image/webp','.jpg':'image/jpeg','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2'};

function stateFor(battle){
  const [player,opponent]=battle.actors,points=battle.pointsBefore??0;
  const self={...player,level:60,hierarchy:'Gladiador',power:4503,points,wins:10,losses:2,draws:0,elo:rules.elo(points),position:1};
  const rival={...opponent,level:60,hierarchy:'Gladiador',power:4401,elo:rules.elo(points)};
  return {serverNow:battle.startedAt,season:{id:'coliseu-1',name:'Temporada 1',startsAt:'2026-12-06T03:00:00Z',endsAt:'2027-01-31T03:00:00Z'},
    self,hall:{id:'44444444-4444-4444-8444-444444444444'},opponents:[rival],daily:{limit:10,used:0,remaining:10,resetsAt:'2026-12-07T03:00:00Z'},ranking:[self],
    history:[{id:battle.id,createdAt:battle.startedAt,opponent:rival,result:battle.result,pointDelta:battle.pointDelta,
      pointsAfter:battle.pointsAfter,durationMs:battle.durationMs}],rewards:rules.rewards,pendingRewards:[],activeMatch:null,policy:rules.policy};
}

async function markup(){
  // Select the isolated fixture's modules from the readable entry, while
  // serving their actual published bytes from repo (dist in the CI gate).
  const source=await fs.readFile(path.join(sourceRoot,'index.html'),'utf8');
  const scripts=[...source.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map(match=>match[1].split('?')[0]);
  const start=scripts.indexOf('attribute-rules.js'),end=scripts.indexOf('sprite-combat-v2.js');
  assert(start>=0&&end>start,'the gate uses the current production fruit stack');
  const modules=['world-ambient-motion.js','dressrosa-colosseum.js','coliseu-rules.js',...require('./helpers/player-v6-scripts.cjs')(sourceRoot),
    'combat-vfx-data.js','combat-vfx.js','social-ui.js',...scripts.slice(start,end+1),
    'fruit-body-aura-material.js','fruit-body-aura.js','combat-feedback.js','coliseu-arena.js','pvp-result.js','coliseu-ui.js'];
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<title>Coliseu — integração local</title><link rel="icon" href="data:,">'+
    ['ui-tokens.css','hud-event-theme.css','god-valley-war-ui.css','coliseu.css','hud-heading-theme.css','hud-scale.css','pvp-result.css'].map(file=>'<link rel="stylesheet" href="/'+file+'">').join('')+
    '<style>body{margin:0;background:#152125;color:#eadbb5;font:16px system-ui,sans-serif}#modesQuickMenu{padding:20px}button{cursor:pointer}</style>'+
    [...new Set(modules)].map(file=>'<script defer src="/'+file+'"></script>').join('')+
    '</head><body><button id="modesMenuTrigger">Modos</button><nav id="modesQuickMenu"></nav></body></html>';
}

async function main(){
  assert(process.env.MARE_COLISEU_REPLAY,'Set MARE_COLISEU_REPLAY to authoritative-replay.json from the arena browser gate.');
  const battle=JSON.parse(await fs.readFile(path.resolve(process.env.MARE_COLISEU_REPLAY),'utf8'));
  require('../coliseu-arena.js').validateReplay(battle);
  const state=stateFor(battle),html=await markup(),errors=[],failures=[],views=[];
  await fs.mkdir(output,{recursive:true});
  const server=http.createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');
    try{
      const pathname=new URL(req.url,'http://localhost').pathname;
      if(pathname==='/'){res.setHeader('Content-Type',types['.html']);res.end(html);return;}
      const file=path.resolve(repo,'.'+decodeURIComponent(pathname));
      if(!file.startsWith(repo+path.sep)){res.writeHead(403);res.end();return;}
      res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(await fs.readFile(file));
    }catch{res.writeHead(404);res.end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port;let browser;
  try{
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
    for(const viewport of [{width:1440,height:1000},{width:390,height:844},{width:320,height:740}]){
      const context=await browser.newContext({viewport,deviceScaleFactor:1,serviceWorkers:'block'}),page=await context.newPage();
      page.on('pageerror',error=>errors.push(error.message));
      page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
      page.on('response',response=>{if(response.status()>=400)failures.push({url:response.url(),status:response.status()});});
      page.on('request',request=>assert.equal(request.method(),'GET','the isolated gate never submits an account command'));
      await context.route('**/*',route=>route.request().url().startsWith(url+'/')?route.continue():route.abort());
      await page.addInitScript(({battle,state})=>{
        window.__qa={battle,state,commands:[],reads:[],creates:0,feedback:[]};
        const fillText=CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText=function(text,x,y,maxWidth){
          if(this.canvas.matches('.coliseu-viewer > canvas')&&/^[−+]/.test(text)){
            const transform=this.getTransform(),metrics=this.measureText(text),width=Math.min(metrics.width,maxWidth??Infinity);
            __qa.feedback.push({text,color:this.fillStyle,left:x*transform.a+transform.e,
              right:(x+width)*transform.a+transform.e,top:(y-metrics.actualBoundingBoxAscent)*transform.d+transform.f});
          }
          return fillText.apply(this,arguments);
        };
        window.MareGameSession={available:true,controlled:true,busy:false,pending:null,data:{character:{id:state.self.id}},
          subscribe(){return ()=>{};},
          async api(route){__qa.reads.push(route);return structuredClone(route.includes('/matches/')?battle:__qa.state);},
          async command(action,payload){
            __qa.commands.push({action,payload});await new Promise(resolve=>__qa.releaseChallenge=resolve);
            __qa.state.daily={...__qa.state.daily,used:1,remaining:9};return {coliseu:{matchId:battle.id}};
          }};
      },{battle,state});
      await page.goto(url+'/',{waitUntil:'networkidle'});
      await page.evaluate(()=>{
        const create=MareColiseuArena.create;
        MareColiseuArena.create=options=>{
          __qa.hiddenAtCreate=options.canvas.closest('.coliseu-viewer').hidden;
          __qa.viewer=create(options);__qa.creates++;return __qa.viewer;
        };
      });
      await page.locator('#coliseuMenu').click();
      await page.locator('.coliseu-hall-fight:not(:disabled)').waitFor();
      await page.locator('.coliseu-hall-fight').click();
      await page.waitForFunction(()=>typeof __qa.releaseChallenge==='function');
      assert.equal(await page.locator('#coliseuDialog').evaluate(dialog=>dialog.open),false);
      assert.equal(await page.locator('.coliseu-viewer').isVisible(),false);
      assert.equal(await page.locator('[data-coliseu-search-label]').innerText(),'Preparando combate');
      const search=await page.locator('.coliseu-match-status').boundingBox();
      assert(Math.abs(search.x+search.width/2-viewport.width/2)<2&&Math.abs(search.y+search.height/2-viewport.height/2)<2,'search is centered before the server responds');
      const suffix=viewport.width<500?'mobile-'+viewport.width:'desktop';
      await page.screenshot({path:path.join(output,'search-'+suffix+'.png')});
      await page.evaluate(()=>__qa.releaseChallenge());
      await page.locator('.coliseu-viewer:not([hidden])').waitFor({timeout:60000});
      await page.waitForFunction(()=>{
        const state=__qa.viewer?.snapshot(),canvas=document.querySelector('.coliseu-viewer > canvas'),rect=canvas.getBoundingClientRect();
        return state?.ready&&state.paintedActors===2&&rect.width>300&&rect.height>250&&
          canvas.width===Math.round(rect.width)&&canvas.height===Math.round(rect.height);
      },null,{timeout:45000});
      assert.equal(await page.evaluate(()=>__qa.hiddenAtCreate),true,'the regression exercises loading the real canvas while its stage is hidden');
      const geometry=await page.locator('.coliseu-viewer').evaluate(stage=>{
        const canvas=stage.querySelector(':scope > canvas'),r=stage.getBoundingClientRect(),c=canvas.getBoundingClientRect();
        return {stage:{x:r.x,y:r.y,width:r.width,height:r.height},canvas:{width:c.width,height:c.height,pixels:[canvas.width,canvas.height]},
          outsideDialog:!stage.closest('#coliseuDialog'),overflow:document.documentElement.scrollWidth>innerWidth};
      });
      assert.deepEqual(geometry.stage,{x:0,y:0,width:viewport.width,height:viewport.height});
      assert(geometry.outsideDialog&&!geometry.overflow,'the real stage fills the viewport without a modal or horizontal overflow');
      await page.locator('[data-coliseu-op="pause"]:visible').click();
      const paused=await page.evaluate(()=>__qa.viewer.snapshot().elapsedMs);
      await page.waitForTimeout(180);assert.equal(await page.evaluate(()=>__qa.viewer.snapshot().elapsedMs),paused);
      const special=await page.evaluate(()=>{
        const frame=__qa.battle.frames.find(frame=>{
          if(!frame.actors.some(actor=>actor.pose?.special||actor.pose?.skillIndex!=null))return false;
          const sample=MareColiseuArena.sampleReplay(__qa.battle,Math.min(__qa.battle.durationMs-1,frame.atMs+200));
          return ['damage','heal','energy'].every(type=>sample.events.some(event=>event.type===type&&event.ageMs<1000));
        });
        if(!frame)throw Error('The authoritative replay must contain a skill with confirmed damage and recovery receipts.');
        __qa.feedback.length=0;
        __qa.viewer.seek(Math.min(__qa.battle.durationMs-1,frame.atMs+200));
        return {...__qa.viewer.snapshot(),feedback:__qa.feedback,colors:{heal:MareCombatFeedback.style('heal').color,energy:MareCombatFeedback.style('energy').color}};
      });
      assert.equal(special.paintedActors,2);
      assert(special.feedback.some(label=>label.text.startsWith('−')),'the authoritative replay paints confirmed damage');
      for(const type of ['heal','energy'])assert(special.feedback.some(label=>label.color===special.colors[type]),'the authoritative replay paints confirmed '+type);
      for(const label of special.feedback){
        assert(!/^[+]0$/.test(label.text),'fractional recovery must never appear as zero');
        assert(label.left>=0&&label.right<=viewport.width&&label.top>=0,'feedback remains inside the arena: '+JSON.stringify(label));
      }
      await page.screenshot({path:path.join(output,'battle-'+suffix+'.png')});
      assert.equal(await page.locator('[data-coliseu-op="camera"]').count(),0);
      const fighterHealth=await page.locator('.coliseu-combatant-life').evaluateAll(elements=>elements.map(element=>Number(element.getAttribute('aria-valuenow'))));
      assert.deepEqual(fighterHealth,special.fighters.map(fighter=>fighter.hp),'HUD health follows the displayed frame');
      const healthLayout=await page.locator('.coliseu-stage-header').evaluate(header=>{
        const r=header.getBoundingClientRect();return [...header.querySelectorAll('[data-coliseu-fighter]')].map(fighter=>{
          const value=fighter.querySelector('[data-fighter-health]'),meter=fighter.querySelector('[role=meter]'),v=value.getBoundingClientRect(),m=meter.getBoundingClientRect();
          return {font:parseFloat(getComputedStyle(value).fontSize),text:value.textContent,accessible:meter.getAttribute('aria-valuetext'),
            width:m.width,overflow:value.scrollWidth>value.clientWidth+1,inside:v.left>=r.left&&v.right<=r.right&&v.bottom<=r.bottom};
        });
      });
      assert.equal(healthLayout.length,2,'one authoritative health meter per fighter');
      for(const health of healthLayout){assert(health.font>=12&&health.width>=80&&health.inside&&!health.overflow,'HP remains readable and inside its own panel: '+JSON.stringify(health));assert.equal(health.accessible,health.text);}
      await page.locator('[data-coliseu-op="speed"]:visible').click();
      assert.equal(await page.evaluate(()=>__qa.viewer.snapshot().speed),2);
      await page.locator('[data-coliseu-op="restart"]:visible').click();
      await page.waitForFunction(()=>__qa.viewer.snapshot().elapsedMs>=200&&__qa.viewer.snapshot().elapsedMs<1500);
      await page.locator('[data-coliseu-op="pause"]:visible').click();
      await page.evaluate(()=>__qa.viewer.seek(__qa.battle.durationMs-100));
      await page.locator('[data-coliseu-op="pause"]:visible').click();
      await page.waitForFunction(()=>__qa.viewer.snapshot().complete);
      assert.match(await page.locator('[data-coliseu-replay-result]').innerText(),/Vitória|Derrota|Empate/);
      assert.equal(await page.locator('[data-pvp-result]').isVisible(),true);
      await page.screenshot({path:path.join(output,'result-'+suffix+'.png')});
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('.coliseu-viewer').isVisible(),true,'dismissing the result preserves the replay stage');
      await page.locator('.coliseu-viewer > canvas').evaluate(canvas=>canvas.dataset.qaPersistent='true');
      await page.locator('[data-coliseu-op="back"]:visible').click();
      assert.equal(await page.evaluate(()=>__qa.viewer.snapshot().ready),false,'return disposes the real renderer and its animation loop');
      assert.equal(await page.locator('#coliseuDialog').evaluate(dialog=>dialog.open),true);
      await page.locator('[data-coliseu-tab="history"]').click();
      await page.locator('[data-coliseu-op="watch"]').first().click();
      await page.waitForFunction(()=>__qa.creates===2&&__qa.viewer.snapshot().paintedActors===2);
      assert.equal(await page.locator('.coliseu-viewer > canvas').getAttribute('data-qa-persistent'),'true');
      assert.equal(await page.evaluate(()=>__qa.commands.length),1,'watching history never submits another challenge');
      await page.keyboard.press('Escape');
      assert.equal(await page.evaluate(()=>MareColiseuUI.isOpen()),false);
      assert.equal(await page.evaluate(()=>__qa.viewer.snapshot().ready),false);
      views.push({viewport,geometry,healthLayout,feedback:special.feedback,hiddenCanvasResize:true,paintedActors:2,pause:true,seek:true,camera:true,speed:true,restart:true,result:true,history:true,dispose:true});
      await context.close();
    }
    assert.deepEqual(failures,[]);assert.deepEqual(errors,[]);
    const report={status:'passed',browser:'Chromium',publishedBuild:process.env.COLISEU_DIST==='1',
      scope:'Actual Coliseu UI, styles, portraits, Dressrosa map, fruit sprites/effects and replay renderer; isolated session/API responses; existing authoritative replay JSON',
      replay:{id:battle.id,durationMs:battle.durationMs,frames:battle.frames.length},views,errors,failures};
    await fs.writeFile(path.join(output,'flow-verification.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
  }catch(error){await fs.writeFile(path.join(output,'failure.json'),JSON.stringify({error:String(error),errors,failures},null,2));throw error;}
  finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
}
if(require.main===module)main().catch(error=>{console.error(error);process.exitCode=1;});
