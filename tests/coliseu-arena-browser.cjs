'use strict';
// Real browser presentation gate. The replay comes from the production combat
// engine and projector with isolated character inputs; no account is mutated.
// Run with node --import tsx tests/coliseu-arena-browser.cjs.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const http=require('node:http');
const {chromium}=require('playwright');
const sourceRoot=path.resolve(__dirname,'..');
const root=path.resolve(__dirname,process.env.COLISEU_DIST==='1'?'../dist':'..');
const nativeAppearance=process.env.COLISEU_NATIVE==='1';
const fruitAppearance=process.env.COLISEU_FRUIT==='1';
const output=process.env.MARE_QA_DIR||path.join(os.tmpdir(),'mare-coliseu-arena');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.png':'image/png','.json':'application/json','.jpg':'image/jpeg','.webp':'image/webp'};

async function replay(){
  const {projectColiseuActor}=await import('../apps/game-server/src/characters/coliseu.ts');
  const {getGameCatalog}=await import('../apps/game-server/src/gameplay/catalog.ts');
  const C=require('../coliseu-combat.cjs'),E=require('../world-battle.cjs'),characters=require('../character-system.js'),forge=require('../forge-system.js');
  const actors=[{id:'qa-pirate',name:'Coruja',classId:'sword',factionId:'pirate',appearance96:{gender:'masculino'},
    equipment:{weapon:{def:0},visual_completo:{def:246}}},
    {id:'qa-marine',name:'Aurora',classId:'brawler',factionId:'marine',appearance96:{gender:'masculino'},
    equipment:{weapon:{def:2},visual_completo:{def:251}}}];
  if(nativeAppearance){
    actors[0].appearance96=require('../character-appearance.js').normalize({});
    actors[0].equipment={weapon:{def:0},coat:{def:6},boots:{def:8}};
  }
  if(fruitAppearance){
    actors[0].fruitId='akuma_tori_phoenix';
    actors[1].fruitId='akuma_mera_mera';
  }
  const inputs=Object.fromEntries(actors.map(actor=>{
    const stats=characters.derive({classId:actor.classId,level:60},E.catalog.classes[actor.classId],E.catalog.factions[actor.factionId],forge.aggregate(actor.equipment,getGameCatalog().items));
    // Keep the isolated visual fixture alive long enough to cover the full
    // Phoenix special and Mera's unarmed cast; combat still uses production rules.
    if(fruitAppearance){stats.maxHP=7000;stats.maxEnergy=2000;}
    return [actor.id,{...actor,level:60,stats,baseStats:structuredClone(stats),build:require('../talent-system.js').empty(),
      haki:{unlocked:false},preferences:{autoHealthPotion:true,autoManaPotion:true},potions:999}];
  }));
  let seed=104729;const startedAt='2026-12-06T12:00:00Z';
  const fight=C.simulate(actors[0].id,actors[1].id,inputs,{startedAt:Date.parse(startedAt),
    rng:()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296),project:projectColiseuActor});
  assert(fight.frames.some(f=>f.actors.some(a=>a.pose)),'authoritative replay contains attack poses');
  assert(fight.frames.some(f=>f.events.some(e=>e.type==='damage')),'authoritative replay contains confirmed impacts');
  const cast=fight.frames.find(f=>f.actors.some(a=>a.id===actors[0].id&&(fruitAppearance?a.pose?.special:a.pose?.skillIndex!=null)));
  assert(cast,'the visual fixture reaches an authoritative '+(fruitAppearance?'Zoan special':'class skill'));
  const start=cast.actors.find(a=>a.id===actors[0].id).pose;
  const follow=fight.frames.find(f=>f.atMs>=cast.atMs+200)?.actors.find(a=>a.id===actors[0].id);
  assert(follow?.hp>0&&follow.pose?.startedAt===start.startedAt,'the recorded skill remains visible across frames for its declared duration');
  const pointDelta=fight.result==='draw'?0:fight.result==='win'?10:-10;
  return {id:'local-visual-qa',...fight,actors,startedAt,pointDelta,pointsBefore:1150,pointsAfter:1150+pointDelta};
}

function html(battle){
  let modules=['world-ambient-motion.js','dressrosa-colosseum.js','coliseu-rules.js','headgear-visibility.js','character-appearance.js',
    'luffy-animation.js','visual-completo-luffy.js','coby-animation.js','visual-completo-coby.js','visual-completo-renderer.js',
    'combat-vfx-data.js','combat-vfx.js','paper-doll-96-lobby.js','coliseu-arena.js'];
  if(nativeAppearance){
    // The readable entry declares the module list; the server below still
    // executes the published module bytes when COLISEU_DIST=1.
    const source=require('node:fs').readFileSync(path.join(sourceRoot,'index.html'),'utf8');
    const scripts=[...source.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map(m=>m[1].split('?')[0]);
    // Normal Pages omits these four review-only tools from both HTML and dist.
    const reviewTools=new Set(['player-rework-test.js','player-rework-weapons.js','player-rework-accessory-pilot.js','player-rework-accessory-test.js']);
    const avatar=scripts.slice(scripts.indexOf('headgear-visibility.js'),scripts.indexOf('paper-doll-96-lobby.js')+1)
      .filter(file=>file!=='character-studio.js'&&!reviewTools.has(file));
    assert(avatar.includes('player-rework-native-hd.js'),'native gate uses the current production NativeHD stack');
    modules=['world-ambient-motion.js','dressrosa-colosseum.js','coliseu-rules.js','character-system.js','character-catalog.js',
      'faction-sprites.js','faction-assets.js','combat-animation.js','combat-registry.js','combat-assets.js',...avatar,'combat-vfx-data.js','combat-vfx.js','coliseu-arena.js'];
  }
  if(fruitAppearance){
    const source=require('node:fs').readFileSync(path.join(sourceRoot,'index.html'),'utf8');
    const scripts=[...source.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map(m=>m[1].split('?')[0]);
    const start=scripts.indexOf('attribute-rules.js'),end=scripts.indexOf('sprite-combat-v2.js');
    assert(start>=0&&end>start,'fruit gate uses the current production fruit stack');
    const fruit=scripts.slice(start,end+1);
    modules=[...modules.filter(file=>file!=='coliseu-arena.js'),...fruit,'fruit-body-aura.js','coliseu-arena.js'];
  }
  return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Coliseu — teste visual local</title><link rel="icon" href="data:,">
  <style>*{box-sizing:border-box}body{margin:0;background:#080b10;color:#e9e3d7;font:15px system-ui,sans-serif;padding:16px}main{max-width:1180px;margin:auto;border:1px solid #b1904d;background:#13151bdc;border-radius:12px;overflow:hidden}header{padding:17px 22px;border-bottom:1px solid #b1904d66;display:flex;align-items:center;justify-content:space-between;gap:12px}h1{font:700 24px Georgia,serif;margin:0;color:#e4ce96}small{font-size:12px;color:#bbb8b2}canvas{display:block;width:100%;height:min(65vh,660px);background:#17252b}footer{padding:14px;display:flex;flex-wrap:wrap;align-items:center;gap:8px}button{font:600 13px system-ui;color:#ead7a4;border:1px solid #9a7c46;background:#22212b;border-radius:5px;padding:10px 12px;cursor:pointer}button:focus-visible{outline:2px solid #fff8d4}#status{flex:1 0 190px;color:#c6c4bf;font-size:13px}.rule{font-size:12px;color:#aaa9a6;padding:0 16px 16px;margin:0}@media(max-width:500px){body{padding:8px}header{padding:14px;display:block}h1{font-size:20px}header small{display:block;margin-top:8px}canvas{height:54vh}footer{padding:10px}button{padding:10px}}
  </style><main><header><h1>Liga do Coliseu</h1><small>Coliseu de Dressrosa · Combate automático</small></header><canvas id="arena" aria-label="Reprodução do combate automático"></canvas><footer><span id="status" role="status">Preparando a arena…</span><button id="play">Assistir</button><button id="pause">Pausar reprodução</button><button id="speed">2×</button><button id="replay">Rever</button></footer><p class="rule">Reprodução local de teste. Os controles alteram somente a visualização.</p></main>
  ${modules.map(file=>'<script src="/'+file+'"></script>').join('')}
  <script>const battle=${JSON.stringify(battle).replace(/</g,'\\u003c')};
  window.qa={ended:0,before:JSON.stringify(battle),battle,formDraws:[],fruitLayers:[],auras:[]};
  if(${fruitAppearance}){
    const drawForm=MareSpriteCombatV2.draw;MareSpriteCombatV2.draw=(ctx,key,x,y,options)=>{const painted=drawForm(ctx,key,x,y,options);if(painted){qa.formDraws.push({key,action:options.action,direction:options.direction,progress:options.progress});if(qa.formDraws.length>80)qa.formDraws.shift();}return painted;};
    const drawFruit=MareRankA.draw;MareRankA.draw=(ctx,state,time,enemies,layer,...rest)=>{const result=drawFruit(ctx,state,time,enemies,layer,...rest);qa.fruitLayers.push({layer,time,jobs:state.rankS?.jobs?.map(job=>job.kind)||[]});if(qa.fruitLayers.length>80)qa.fruitLayers.shift();return result;};
    const aura=MareFruitBodyAura;window.MareFruitBodyAura={...aura,draw(ctx,id,x,y,time,...rest){const drawn=aura.draw(ctx,id,x,y,time,...rest);if(drawn){qa.auras.push({id,time});if(qa.auras.length>80)qa.auras.shift();}return drawn;}};
  }
  const createDoll=MarePaperDoll96Lobby.create;MarePaperDoll96Lobby.create=options=>{const doll=createDoll(options);qa.doll=doll;return doll;};
  const status=document.querySelector('#status');
  const viewer=qa.viewer=MareColiseuArena.create({canvas:document.querySelector('#arena'),onState(s){qa.state=s;status.textContent=s.error||(s.loading?'Preparando a arena…':s.complete?({win:'Vitória',loss:'Derrota',draw:'Empate'}[battle.result])+' · '+battle.pointDelta+' pontos':(s.elapsedMs/1000).toFixed(1)+' / '+(s.durationMs/1000).toFixed(1)+' s');},onEnded(){qa.ended++;}});
  viewer.load(battle).then(()=>qa.loaded=true).catch(e=>{qa.error=e.message;status.textContent=e.message;});
  document.querySelector('#play').onclick=()=>viewer.play();document.querySelector('#pause').onclick=()=>viewer.pause();
  document.querySelector('#speed').onclick=()=>viewer.setSpeed(2);
  document.querySelector('#replay').onclick=()=>{viewer.seek(0);viewer.play();};</script></html>`;
}

async function nativePixels(page){
  return page.evaluate(()=>{
    const sample=MareColiseuArena.sampleReplay(qa.battle,qa.viewer.snapshot().elapsedMs);
    const actor=sample.actors.find(a=>a.id==='qa-pirate'),pose=actor.pose;
    const action=pose?(pose.weaponless?'attack-unarmed':pose.skillIndex!=null?'skill':'attack'):actor.hero.moving?'walk':'idle';
    const canvas=document.createElement('canvas');canvas.width=384;canvas.height=384;
    const ctx=canvas.getContext('2d'),player={...actor,id:qa.battle.id+':'+actor.id};
    const drawn=qa.doll.drawPeer(ctx,player,{scene:'hunt',action,direction:pose?.direction||actor.hero.direction,
      time:sample.elapsedMs/1000,progress:pose?.progress??null,clipStartedAt:pose?.startedAt,
      weaponless:pose?.weaponless,freeHandPower:pose?.weaponless,skillIndex:pose?.skillIndex,classId:actor.classId,x:192,y:320});
    const rgba=ctx.getImageData(0,0,canvas.width,canvas.height).data;let pixels=0;
    for(let index=3;index<rgba.length;index+=4)if(rgba[index]>0)pixels++;
    return {drawn,pixels,peer:qa.doll.peerVisual().displayed.find(p=>p.id===player.id)};
  });
}

async function main(){
  const started=Date.now();
  await fs.mkdir(output,{recursive:true});const errors=[],failures=[],views=[],battle=await replay();
  await fs.writeFile(path.join(output,'authoritative-replay.json'),JSON.stringify(battle)+'\n');
  const server=http.createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');
    const pathname=new URL(req.url,'http://localhost').pathname;
    if(pathname==='/__coliseu-visual'){res.writeHead(200,{'content-type':mime['.html']});res.end(html(battle));return;}
    const file=path.resolve(root,'.'+decodeURIComponent(pathname));
    if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
    try{const bytes=await fs.readFile(file);res.writeHead(200,{'content-type':mime[path.extname(file)]||'application/octet-stream'});res.end(bytes);}
    catch{res.writeHead(404);res.end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port;let browser;
  try{
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
    for(const viewport of nativeAppearance?[{width:1366,height:900}]:[{width:1366,height:900},{width:390,height:844}]){
      const context=await browser.newContext({viewport,deviceScaleFactor:1,serviceWorkers:'block'}),page=await context.newPage();
      page.on('pageerror',error=>errors.push(error.message));
      page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
      page.on('response',response=>{if(response.status()>=400)failures.push({url:response.url(),status:response.status()});});
      page.on('request',request=>assert.equal(request.method(),'GET','viewer never submits combat commands'));
      await context.route('**/*',route=>route.request().url().startsWith(url+'/')?route.continue():route.abort());
      await page.goto(url+'/__coliseu-visual');
      await page.waitForFunction(()=>qa.loaded||qa.error,null,{timeout:60000});
      assert.equal(await page.evaluate(()=>qa.error||null),null);
      assert.equal(await page.evaluate(()=>typeof MareColiseuRules.elo),'function','published rules execute with nosniff');
      await page.waitForFunction(()=>qa.viewer.snapshot().paintedActors===2,null,{timeout:45000});
      const geometry=await page.evaluate(()=>({page:document.documentElement.scrollWidth,width:innerWidth,
        canvas:document.querySelector('canvas').getBoundingClientRect().width}));
      assert(geometry.page<=geometry.width,'viewport has no horizontal overflow');
      assert(geometry.canvas>=300&&geometry.canvas<=viewport.width);
      await page.screenshot({path:path.join(output,viewport.width<500?'combat-start-mobile.png':'combat-start-desktop.png')});
      await page.locator('#play').click();
      await page.waitForFunction(()=>qa.viewer.snapshot().elapsedMs>=400);
      await page.locator('#pause').click();
      const paused=await page.evaluate(()=>qa.viewer.snapshot().elapsedMs);
      await page.waitForTimeout(180);
      assert.equal(await page.evaluate(()=>qa.viewer.snapshot().elapsedMs),paused);
      if(nativeAppearance){
        await page.waitForFunction(()=>qa.doll.peerVisual().displayed.some(p=>p.id.endsWith(':qa-pirate')&&p.exact&&p.requested.action==='walk'),null,{timeout:15000}).catch(async error=>{
          await fs.writeFile(path.join(output,'native-walk-state.json'),JSON.stringify(await page.evaluate(()=>({viewer:qa.viewer.snapshot(),peers:qa.doll.peerVisual(),renderer:qa.doll.snapshot()})),null,2));throw error;
        });
        await page.screenshot({path:path.join(output,'native-walk-desktop.png')});
        const walk=await nativePixels(page);
        assert(walk.drawn&&walk.pixels>200&&walk.peer.exact,'normal actor paints real opaque walking pixels');
        views.push({nativeWalk:walk});
      }
      await page.evaluate(fruit=>{
        const cast=qa.battle.frames.find(f=>f.actors.some(a=>a.id==='qa-pirate'&&(fruit?a.pose?.special:a.pose?.skillIndex!=null)));
        qa.viewer.seek(Math.min(qa.battle.durationMs-1,cast.atMs+200));
      },fruitAppearance);
      const poses=await page.evaluate(()=>({luffy:MareLuffyVisual.snapshot().last,coby:MareCobyVisual.snapshot().last}));
      assert(!poses.luffy?.held&&!poses.coby?.held,'recorded attack and walk clips must be prepared before playback');
      if(nativeAppearance){
        await page.waitForFunction(()=>qa.doll.peerVisual().displayed.some(p=>p.id.endsWith(':qa-pirate')&&p.exact&&['attack','skill'].includes(p.requested.action)),null,{timeout:15000}).catch(async error=>{
          await fs.writeFile(path.join(output,'native-attack-state.json'),JSON.stringify(await page.evaluate(()=>({viewer:qa.viewer.snapshot(),peers:qa.doll.peerVisual(),renderer:qa.doll.snapshot()})),null,2));throw error;
        });
        const probe=await nativePixels(page),native=probe.peer;
        assert(probe.drawn&&probe.pixels>200&&native.exact,'normal actor paints real opaque attack pixels');
        assert(native.coverage.length>0,'native actor has approved HD render coverage');
        assert(native.coverage.every(c=>!c.omitted.length&&!c.unsupported.length),'the tested normal equipment has complete approved coverage');
        views.push({nativeActor:native,pixels:probe.pixels,appearance:battle.actors[0].appearance96,equipment:battle.actors[0].equipment});
      }
      if(fruitAppearance){
        const shown=await page.evaluate(()=>({forms:qa.formDraws,layers:qa.fruitLayers,auras:qa.auras,state:qa.viewer.snapshot(),
          sample:MareColiseuArena.sampleReplay(qa.battle,qa.viewer.snapshot().elapsedMs)}));
        assert.equal(shown.state.paintedActors,2,'both fruit users remain visible');
        assert(shown.forms.some(draw=>draw.key==='phoenix'&&draw.action==='dash'&&draw.direction==='east'),'Phoenix Flame uses the authored directional special');
        assert(shown.layers.some(draw=>draw.jobs.length&&draw.layer==='back')&&shown.layers.some(draw=>draw.jobs.length&&draw.layer==='front'),'recorded fruit effects draw in both depth layers');
        assert(shown.auras.some(aura=>aura.id==='akuma_tori_phoenix')&&shown.auras.some(aura=>aura.id==='akuma_mera_mera'),'body auras follow both the Zoan and the human fruit user');
        await page.screenshot({path:path.join(output,viewport.width<500?'fruit-special-mobile.png':'fruit-special-desktop.png')});
        const punchAt=battle.frames.find(frame=>frame.actors.some(actor=>actor.id==='qa-marine'&&actor.pose?.weaponless));
        assert(punchAt,'the Mera user has an authoritative unarmed fruit pose');
        const unarmed=await page.evaluate(at=>{qa.viewer.seek(at+100);return {last:MareCobyVisual.snapshot().last,
          sample:MareColiseuArena.sampleReplay(qa.battle,qa.viewer.snapshot().elapsedMs).actors.find(actor=>actor.id==='qa-marine')};},punchAt.atMs);
        await fs.writeFile(path.join(output,'fruit-unarmed-state.json'),JSON.stringify(unarmed,null,2));
        assert(unarmed.sample.pose?.weaponless&&unarmed.last?.action==='cast_palm_shared'&&unarmed.last.loadout==='brawler_bare'&&!unarmed.last.held,
          'the fruit cast uses the authored free-hand palm with no held weapon');
        views.push({fruitForms:shown.forms.slice(-4),fruitLayers:shown.layers.slice(-4),unarmed});
      }
      await page.screenshot({path:path.join(output,viewport.width<500?'combat-mobile.png':'combat-desktop.png')});
      await page.locator('#speed').click();await page.locator('#play').click();
      await page.waitForFunction(()=>qa.ended===1,null,{timeout:Math.max(10000,Math.ceil(battle.durationMs/2)+5000)});
      assert.equal(await page.evaluate(()=>qa.before===JSON.stringify(qa.battle)),true,'server replay remains immutable');
      assert.equal(await page.evaluate(()=>qa.viewer.snapshot().elapsedMs),battle.durationMs);
      await page.locator('#replay').click();await page.waitForFunction(()=>qa.viewer.snapshot().elapsedMs>=200);
      await page.evaluate(()=>qa.viewer.dispose());
      assert.equal(await page.evaluate(()=>qa.viewer.snapshot().ready),false);
      views.push({viewport,geometry,actualSprites:true,pause:true,speed:true,combatCamera:true,replay:true,dispose:true});
      await context.close();
    }
    assert.deepEqual(errors,[]);assert.deepEqual(failures,[]);
    const report={status:'passed',browser:'Chromium',scope:'Real Dressrosa renderer, '+(fruitAppearance?'current Phoenix sprite pack with body aura, advanced Phoenix/Mera effects and Coby free-hand cast':nativeAppearance?'approved NativeHD default appearance with weapon0/coat6/boots8 and existing Coby':'existing Luffy/Coby')+' via the production presentation stack, coliseu-combat simulation and projectColiseuActor; isolated character inputs; no account API session',
      publishedBuild:process.env.COLISEU_DIST==='1',nativeAppearance,fruitAppearance,elapsedSeconds:(Date.now()-started)/1000,replay:{durationMs:battle.durationMs,frames:battle.frames.length,result:battle.result},views,errors,failures};
    await fs.writeFile(path.join(output,'browser-verification.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
  }catch(error){await fs.writeFile(path.join(output,'failure.json'),JSON.stringify({error:String(error),errors,failures},null,2));throw error;}
  finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
}
if(require.main===module)main().catch(error=>{console.error(error);process.exitCode=1;});
