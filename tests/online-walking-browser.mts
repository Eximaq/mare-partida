// Isolated PostgreSQL and real battle worker; fixture identity only, no hosted accounts.
import {createSimulationPool} from '../apps/game-server/src/simulation-pool.js';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
import {authDatabase} from './integration/auth-support.mjs';
import {createHttpServer} from '../apps/game-server/src/http.js';
import {createAuthHandler} from '../apps/game-server/src/auth/routes.js';
import {createDevGateway} from '../tools/dev-gateway.mjs';
declare global {var MareGameSession:any;var __mareDiagnostics:any;}
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const out=process.env.MARE_QA_DIR||'tmp/online-walking';await mkdir(out,{recursive:true});
await authDatabase(async f=>{
 const handler=createAuthHandler({service:f.service,vault:f.vault,origin:'https://localhost:9445',cookieSeconds:3600});
 const api=createHttpServer({isReady:async()=>true,handle:handler});api.listen(0,'127.0.0.1');await once(api,'listening');
 const gateway=createDevGateway({key:await readFile('infra/local/localhost.key','utf8'),cert:await readFile('infra/local/localhost.crt','utf8'),staticRoot:resolve(process.env.MARE_QA_STATIC_ROOT||'dist'),onlineRoot:resolve('apps/account-client'),upstream:new URL(`http://127.0.0.1:${(api.address() as any).port}`)});
 let simulations:any;let browser:any,context:any;const errors:string[]=[];
 try{
  gateway.listen(9445,'127.0.0.1');await once(gateway,'listening');browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});context=await browser.newContext({viewport:{width:1366,height:900}});const p=await context.newPage();p.on('dialog',async(d:any)=>{assert.equal(d.type(),'confirm');assert.match(d.message(),/Este personagem está sob controle/);await d.accept();});p.on('pageerror',(e:any)=>errors.push(e.stack||e.message));await context.addInitScript(()=>localStorage.setItem('mare-partida-save-v1','preserve-demo-final-acceptance'));
  await p.route(/^https?:\/\/(?!localhost:9445\/)/,(r:any)=>r.abort());
  await p.goto('https://localhost:9445/online/');await p.locator('#email').fill('acceptance@example.invalid');await p.locator('#password').fill('Fixture password only 123');await p.locator('#login-submit').click();await p.locator('#characterName').fill('Navegante');await p.locator('#nextToClass').click();await p.locator('#classStep [data-class=sword]').click();await p.locator('#nextToAppearance').click();await p.locator('#createCharacter').click();await p.locator('[data-confirm-accept]').click();
  await p.waitForFunction(()=>globalThis.MareGameSession?.data?.online?.battle&&globalThis.__mareDiagnostics?.().map.navigation.ready);await p.waitForFunction(()=>globalThis.__mareDiagnostics().lobby96.worldVisual?.state==='ready',null,{timeout:90000});


  simulations=createSimulationPool({databaseUrl:f.pool.options.connectionString!,counts:{solo:2,party:1},workerUrl:new URL('../apps/game-server/dist/simulation-worker.js',import.meta.url)});await simulations.start();
  await p.waitForFunction(()=>!MareGameSession.busy&&!MareGameSession.pending);
  await p.evaluate(()=>MareGameSession.command('world.travel',{islandId:'dawn'}));
  await p.waitForFunction(()=>__mareDiagnostics().map.id==='dawn'&&__mareDiagnostics().map.navigation.ready);
  await p.waitForFunction(()=>__mareDiagnostics().lobby96.worldVisual?.state==='ready'&&Number.isFinite(__mareDiagnostics().onlineSampledAt),null,{timeout:90000});
  await p.waitForFunction(()=>/^\d+ ms$/.test(document.querySelector('#onlinePerformance strong')?.textContent||'')&&/^\d+ FPS$/.test(document.querySelector('#onlinePerformance span')?.textContent||''));
  await p.evaluate(()=>{
   const probe=globalThis.monsterProbe={frames:0,moves:0,sliding:0,rewinds:0,actors:new Map()};
   for(const renderer of [globalThis.MareNewIslandArt,globalThis.MareEmberRenderer]){
    const draw=renderer.monster;
    renderer.monster=function(ctx,m,...args){
     const drawn=draw.call(this,ctx,m,...args);
     if(drawn&&m.alive){
      const previous=probe.actors.get(m.id);
      const moved=previous&&Math.hypot(m.x-previous.x,m.y-previous.y)>.01;
      probe.frames++;
      if(moved){probe.moves++;if(!m.moving)probe.sliding++;}
      if(previous&&m.emberElapsed<previous.phase-.01)probe.rewinds++;
      probe.actors.set(m.id,{x:m.x,y:m.y,phase:m.emberElapsed,moves:(previous?.moves||0)+(moved?1:0)});
     }
     return drawn;
    };
   }
  });
  assert.equal(await p.evaluate(()=>Number.isFinite(__mareDiagnostics().onlineSampledAt)),true,'motion probes need the time associated with the drawn pose');
  let compactReads=0;p.on('response',r=>{if(r.url().endsWith('/frame')&&r.status()===200)compactReads++;});
  const captures=[];
  for(const mapId of ['lobby','dawn']){
   await p.waitForFunction(()=>!MareGameSession.busy&&!MareGameSession.pending);
   await p.evaluate(id=>MareGameSession.command(id==='lobby'?'world.return':'world.travel',id==='lobby'?{}:{islandId:'dawn'}),mapId);
   await p.waitForFunction(id=>__mareDiagnostics().map.id===id&&__mareDiagnostics().map.navigation.ready,mapId);
   await p.waitForFunction(()=>__mareDiagnostics().lobby96.worldVisual?.state==='ready',null,{timeout:90000});
   const screen=await p.evaluate(()=>{const d=__mareDiagnostics(),r=document.querySelector('#worldCanvas').getBoundingClientRect();return {x:d.hero.x,y:d.hero.y,camera:d.camera,rect:{x:r.x,y:r.y,width:r.width,height:r.height}};});
   const nav=require('../world-catalog.cjs').load().navigation(mapId);
   let target:any;
   for(const [dx,dy] of [[0,-280],[300,0],[-300,0],[0,280],[200,-250],[220,-120],[-200,-140],[140,150]]){
    const q={x:screen.x+dx,y:screen.y+dy};if(!nav.walkable(q.x,q.y)||!nav.path(screen,q).length)continue;
    const free=await p.evaluate(q=>{const d=__mareDiagnostics(),c=d.camera,r=document.querySelector('#worldCanvas').getBoundingClientRect(),x=r.x+(q.x-Math.round(c.x))*r.width/c.width,y=r.y+(q.y-Math.round(c.y))*r.height/c.height;return document.elementFromPoint(x,y)?.id==='worldCanvas'&&!d.mobs.some(m=>Math.hypot(m.x-q.x,m.y-30-q.y)<55)&&(d.scene!=='lobby'||!d.npcs.some(n=>Math.hypot(n.x-q.x,n.y-30-q.y)<55));},q);
    if(free){target=q;break;}
   }
   assert(target);
   await p.route('**/v1/**',async(r:any)=>{try{await new Promise(resolve=>setTimeout(resolve,250));await r.continue();}catch{errors.push('delayed_request_failed');}});
   await p.evaluate(`window.clickAt=null;window.addEventListener('pointerdown',()=>window.clickAt=performance.now(),{capture:true,once:true});window.motion=[];window.captureMotion=true;function capture(t){if(!window.captureMotion)return;const d=__mareDiagnostics(),s=MareGameSession.data.online;window.motion.push({clickAt:window.clickAt,t:d.onlineSampledAt,x:d.hero.x,y:d.hero.y,world:s.world,auto:s.battle.auto,stats:{manual:d.stats.moveSpeed,auto:d.stats.huntSpeed}});requestAnimationFrame(capture)}requestAnimationFrame(capture);`);
   const canvas=await p.locator('#worldCanvas').boundingBox();
   await p.mouse.click(canvas.x+(target.x-Math.round(screen.camera.x))*canvas.width/screen.camera.width,canvas.y+(target.y-Math.round(screen.camera.y))*canvas.height/screen.camera.height);
   // Sample the full speed window even on browsers that reach the goal early.
   await p.waitForTimeout(5000);
   await p.waitForFunction(goal=>{
    const hero=__mareDiagnostics().hero;
    return Math.hypot(hero.x-goal.x,hero.y-goal.y)<2;
   },target,{timeout:20000});
   const meter=await p.evaluate(()=>MareGameSession.network);
   assert.ok(meter.rttMs>=240,'HTTP ping includes injected 250ms network delay');
   assert.match(await p.locator('#onlinePerformance strong').innerText(),/^\d+ ms$/);
   assert.match(await p.locator('#onlinePerformance span:not(#lobbyChannel)').innerText(),/^\d+ FPS$/);
   assert.equal(await p.locator('#onlinePerformance > :not(#lobbyChannel)').count(),2);
   captures.push({kind:'click',mapId,target,frames:await p.evaluate('window.captureMotion=false;window.motion')});
   await p.unroute('**/v1/**');
  }
  await p.waitForFunction(()=>!MareGameSession.busy&&!MareGameSession.pending);
  await p.evaluate(()=>MareGameSession.command('battle.auto',{enabled:true}));
  await p.evaluate(`window.motion=[];window.captureMotion=true;function capture(t){if(!window.captureMotion)return;const d=__mareDiagnostics(),s=MareGameSession.data.online;window.motion.push({t:d.onlineSampledAt,x:d.hero.x,y:d.hero.y,world:s.world,auto:s.battle.auto,stats:{manual:d.stats.moveSpeed,auto:d.stats.huntSpeed}});requestAnimationFrame(capture)}requestAnimationFrame(capture);`);
  await p.waitForTimeout(18000);
  captures.push({kind:'auto',frames:await p.evaluate('window.captureMotion=false;window.motion')});
  // Dawn monsters are neutral until hit. A swordsman who stays in melee range
  // gives the monster no reason to walk once it reaches attack distance.
  const engaged=await p.waitForFunction(()=>{
   const b=MareGameSession.data.online.battle;
   return b.mobs.find(m=>m.id===b.targetId&&m.alive&&m.engaged&&m.hp>m.maxHP/2)?.id;
  },null,{timeout:30000});
  const pursuerId=await engaged.jsonValue();
  // A loot credit can advance the server version between a frame and a command.
  // Refresh the authoritative snapshot and retry only an explicitly rejected intent.
  async function pursuitCommand(action:string,payload:Record<string,unknown>){
   await p.evaluate(async({action,payload})=>{
    for(let attempt=1;;attempt++){
     await MareGameSession.read(true);
     try{await MareGameSession.command(action,payload);return;}
     catch(error){if(error.code!=='state_version_conflict'||attempt>=3)throw error;}
    }
   },{action,payload});
  }
  await pursuitCommand('battle.auto',{enabled:false});
  for(const run of captures){
   const frames=run.frames;
   // While the click request is in flight the client predicts the first 750 ms
   // with the actor's manual speed. An idle frame still reports server speed 0.
   function stepSpeed(a:any,b:any){
    const serverSpeed=Math.max(a.world.speed,b.world.speed);
    if(run.kind!=='click'||serverSpeed>0||b.clickAt==null||b.t<b.clickAt||a.t>=b.clickAt+750)return serverSpeed;
    return Math.max(a.stats.manual,b.stats.manual);
   }
   let travel=0,maxWindowSpeed=0,windows=0;
   for(let i=1;i<frames.length;i++){
    const a=frames[i-1],b=frames[i],dt=b.t-a.t,d=Math.hypot(b.x-a.x,b.y-a.y),speed=stepSpeed(a,b);
    // Snapshot callbacks may advance presentation between RAF probes. Individual deltas use
    // the existing 100ms resumed-frame cap; sustained velocity is checked below at 300ms.
    travel+=d;assert.ok(d<=speed*Math.max(dt,100)/1000+3,run.kind+' must not teleport beyond a bounded render step');
    let distance=0,limit=0;
    for(let j=i;j>0&&b.t-frames[j-1].t<=350;j--){const x=frames[j-1],y=frames[j];distance+=Math.hypot(y.x-x.x,y.y-x.y);limit+=stepSpeed(x,y)*(y.t-x.t)/1000;if(b.t-x.t>=300){windows++;assert.ok(distance<=limit+3,run.kind+' must not sprint to catch up');maxWindowSpeed=Math.max(maxWindowSpeed,distance*1000/(b.t-x.t));break;}}
   }
   assert.ok(travel>50,run.kind+' must actually move');assert.ok(windows>20,'enough measured windows for a speed assertion');
   if(run.kind==='click'){const end=frames.at(-1);assert.ok(Math.hypot(end.x-run.target.x,end.y-run.target.y)<2,'distant click must eventually arrive by walking');}
   console.log(JSON.stringify({kind:run.kind,map:run.mapId,maxWindowSpeed,passed:true}));
  }
  await p.waitForFunction(()=>{
   const {battle,world}=MareGameSession.data.online;
   return !battle.pending&&!battle.skillJob&&(battle.actionLockUntil||0)<=Date.parse(world.serverNow);
  });
  const {hero,mob}=await p.evaluate(id=>{
   const {battle,world}=MareGameSession.data.online;
   return {hero:world.position,mob:battle.mobs.find(m=>m.id===id&&m.alive&&m.engaged)};
  },pursuerId);
  assert.ok(mob,'the retreat needs a living pursuer');
  const nav=require('../world-catalog.cjs').load().navigation('dawn');
  const retreat=Array.from({length:8},(_,i)=>({
   x:Math.round(hero.x+640*Math.cos(i*Math.PI/4)),y:Math.round(hero.y+640*Math.sin(i*Math.PI/4))
  })).filter(point=>nav.walkable(point.x,point.y)&&nav.path(hero,point).length)
     .sort((a,b)=>Math.hypot(b.x-mob.x,b.y-mob.y)-Math.hypot(a.x-mob.x,a.y-mob.y))[0];
  assert.ok(retreat,'Dawn has a navigable retreat from the engaged monster');
  const start=await p.evaluate(id=>globalThis.monsterProbe.actors.get(id)?.moves||0,pursuerId);
  await pursuitCommand('world.move',retreat);
  await p.waitForFunction(({id,start})=>
   (globalThis.monsterProbe.actors.get(id)?.moves||0)-start>100,
   {id:pursuerId,start},{timeout:30000,polling:250});
  const stats=await p.evaluate(()=>{
   const {frames,moves,sliding,rewinds}=globalThis.monsterProbe;
   return {monsterFrames:frames,moves,sliding,phaseRewinds:rewinds};
  });
  console.log(JSON.stringify(stats));
  assert.ok(stats.moves>100,'real monster movement observed');
  assert.equal(stats.sliding,0,'moving monsters animate their steps');
  assert.equal(stats.phaseRewinds,0,'walk animation clock never rewinds on snapshots');
  const disconnected=/\/(?:online-state|frame)$/;await p.route(disconnected,(r:any)=>r.abort());await p.evaluate(()=>MareGameSession.read(true).catch(()=>{}));
  await p.waitForFunction(()=>document.querySelector('#onlinePerformance strong')?.textContent==='— ms',null,{timeout:5000});
  await p.unroute(disconnected);await p.evaluate(()=>MareGameSession.read(true));
  // Polling and the one-second meter have independent clocks. Assert recovery
  // itself with a bound, rather than assuming both complete in a fixed 1100ms.
  await p.waitForFunction(()=>MareGameSession.available&&/^\d+ ms$/.test(document.querySelector('#onlinePerformance strong')?.textContent||''),null,{timeout:10000});
  assert.ok(compactReads>5,'current server advertises compact frames, renderer consumes them');
  assert.deepEqual(errors,[]);assert.equal(await p.evaluate(()=>localStorage.getItem('mare-partida-save-v1')),'preserve-demo-final-acceptance');await p.screenshot({path:resolve(out,'combat.png')});
  await p.setViewportSize({width:640,height:900});
  await p.waitForFunction(()=>MareGameSession.available&&Number.isFinite(__mareDiagnostics().hero.x),null,{timeout:10000});
  await p.screenshot({path:resolve(out,'combat-narrow.png')});assert.deepEqual(errors,[]);
  console.log('Mouse routes in lobby/dawn and automatic chase passed with real backend/worker in desktop/narrow viewports; demo preserved.');
 }catch(error){await context?.pages()[0]?.screenshot({path:resolve(out,'failure.png')}).catch(()=>{});throw error;}finally{await simulations?.stop();await context?.close();await browser?.close();gateway.closeAllConnections();api.closeAllConnections();await Promise.all([new Promise<void>(r=>gateway.close(()=>r())),new Promise<void>(r=>api.close(()=>r()))]);}
});
