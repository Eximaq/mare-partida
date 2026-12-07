import assert from 'node:assert/strict';
import {once} from 'node:events';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
import {authDatabase} from './integration/auth-support.mjs';
import {createHttpServer} from '../apps/game-server/src/http.js';
import {createAuthHandler} from '../apps/game-server/src/auth/routes.js';
import {createDevGateway} from '../tools/dev-gateway.mjs';
import {tickWeeklyBosses} from '../apps/game-server/src/characters/weekly-boss-worker.js';
declare global {var MareGameSession:any;var __mareDiagnostics:any;var __weeklyTextureDraws:string[];}
const require=createRequire(import.meta.url),{chromium}=require('playwright'),out=process.env.MARE_QA_DIR||'tmp/weekly-boss-browser';await mkdir(out,{recursive:true});
await authDatabase(async f=>{
 for(const [email,name,slot]of [['owner@example.invalid','AlmiranteTeste',1],['collaborator@example.invalid','ColaboradorTeste',2],['player@example.invalid','JogadorTeste',0]] as const){const l=await f.service.login(email,'fixture');await f.service.createCharacter(l.token,{name,classId:'sword',factionId:'pirate'});if(slot)await f.pool.query('INSERT INTO mare_game.weekly_boss_operators(account_id,slot) VALUES($1,$2)',[(await f.service.me(l.token)).account.id,slot]);}
 const handler=createAuthHandler({service:f.service,vault:f.vault,origin:'https://localhost:9445',cookieSeconds:3600}),api=createHttpServer({isReady:async()=>true,handle:handler});api.listen(0,'127.0.0.1');await once(api,'listening');
 const gateway=createDevGateway({key:await readFile('infra/local/localhost.key','utf8'),cert:await readFile('infra/local/localhost.crt','utf8'),staticRoot:resolve('dist'),onlineRoot:resolve('apps/account-client'),upstream:new URL(`http://127.0.0.1:${(api.address() as any).port}`)});gateway.listen(9445,'127.0.0.1');await once(gateway,'listening');
 const errors:string[]=[],workerErrors:string[]=[],missing:string[]=[];let flight:Promise<unknown>|null=null;
 const timer=setInterval(()=>{if(!flight)flight=tickWeeklyBosses(f.pool).catch(e=>workerErrors.push(e.message)).finally(()=>{flight=null;});},120);
 let browser:any;const pages:any[]=[];
 try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox'],env:{...process.env,HOME:process.env.MARE_QA_BROWSER_HOME||process.env.HOME}});
  async function login(email:string){
   const context=await browser.newContext({viewport:{width:1366,height:900}}),p=await context.newPage();pages.push(p);p.on('pageerror',(e:any)=>errors.push(e.message));p.on('response',(r:any)=>{if(r.status()===404&&/weekly-boss|akainu/.test(r.url()))missing.push(r.url());});p.on('dialog',(d:any)=>d.accept());await p.route(/^https?:\/\/(?!localhost:9445\/)/,(r:any)=>r.abort());
   await context.addInitScript(()=>{localStorage.setItem('mare-partida-save-v1','sentinel-weekly-test');performance.setResourceTimingBufferSize(10000);globalThis.__weeklyTextureDraws=[];const original=CanvasRenderingContext2D.prototype.drawImage;CanvasRenderingContext2D.prototype.drawImage=function(...args:any[]){const src=args[0]?.src;if(typeof src==='string'&&src.includes('/assets/weekly-boss/admirals/')&&!globalThis.__weeklyTextureDraws.includes(src))globalThis.__weeklyTextureDraws.push(src);return (original as any).apply(this,args);};});
   await p.goto('https://localhost:9445/online/');await p.locator('#email').fill(email);await p.locator('#password').fill('Fixture password only 123');await p.locator('#login-submit').click();await p.waitForFunction(()=>globalThis.MareGameSession?.controlled&&globalThis.MareGameSession.data?.online?.battle,null,{timeout:60000});await p.waitForFunction(()=>globalThis.__mareDiagnostics?.().lobby96.worldVisual?.state==='ready',null,{timeout:60000});
   await p.locator('#gameLoading').waitFor({state:'hidden'});
   const journal=p.locator('#panelOverlay[data-ui-panel="journal"]');
   if(await journal.isVisible()){
    await journal.locator('#closePanel').click();
    await journal.waitFor({state:'hidden'});
   }
   return p;
  }
  const p=await login('owner@example.invalid'),q=await login('collaborator@example.invalid'),r=await login('player@example.invalid');
  await r.locator('#modesMenuTrigger').click();await r.locator('#weeklyBossMenu').click();assert(await r.locator('#weeklyBossDialog [data-weekly-op=join]').isDisabled());await r.locator('[data-weekly-close]').click();
  await p.locator('#captainMenuTrigger').click();
  await p.locator('#weeklyBossAdminMenu').click();
  const admin=p.locator('#weeklyBossAdminDialog');
  await admin.waitFor();
  assert.equal(await admin.locator('[data-weekly-op=activate]').count(),0,'official starts are owned by the server calendar');
  assert(await admin.locator('[data-weekly-op=test]').isDisabled());
  await p.screenshot({path:resolve(out,'admin-closed.png')});
  await p.evaluate(async()=>{await MareGameSession.command('weeklyBoss.execute',{op:'configure',bossId:'akainu',revision:1,config:{mapId:'marineford',spawn:{x:600,y:600},entry:{x:790,y:600},maxPlayers:4,minLevel:1,durationMinutes:60,balanceApproved:true,profile:{hp:10000,attack:2,defense:0,magicDefense:0,speed:75,reach:65,attackSec:2,aoeCooldown:8,aoeRadius:120,aoeWindup:1,aoeMultiplier:1.6,level:50,leash:600}}});await MareGameSession.read();});
  await p.locator('[data-weekly-op=test]').click();await p.waitForFunction(()=>globalThis.__mareDiagnostics().map.id==='quest-dungeons'&&globalThis.__mareDiagnostics().mobs.some((m:any)=>m.name==='Akainu'),null,{timeout:20000});
  const id=await p.evaluate(()=>MareGameSession.data.online.weeklyBoss.current.id);
  await q.locator('#captainMenuTrigger').click();await q.locator('#weeklyBossAdminMenu').click();await q.locator(`[data-weekly-op=join][data-event="${id}"]`).click();
  for(const page of [p,q])await page.waitForFunction(()=>globalThis.__mareDiagnostics().sharedLobby.players.length===1,null,{timeout:20000});
  assert.equal(await p.locator('#locationName').textContent(),'Akainu · Teste privado');
  await r.locator('#modesMenuTrigger').click();await r.locator('#weeklyBossMenu').click();assert(await r.locator('#weeklyBossDialog [data-weekly-op=join]').isDisabled());assert.equal(await r.locator('#weeklyBossDialog [data-event="'+id+'"]').count(),0,'private event cannot leak into ordinary account UI');await r.locator('[data-weekly-close]').click();
  const row=(await f.pool.query('SELECT simulation FROM mare_game.weekly_boss_events WHERE id=$1',[id])).rows[0],room=row.simulation;room.mobs[0].attack=room.mobs[0].profile.attack=1;await f.pool.query('UPDATE mare_game.weekly_boss_events SET simulation=$2 WHERE id=$1',[id,JSON.stringify(room)]);
  // Index/portrait readiness is earlier than publication of the playable world.
  for(const page of [p,q])await page.waitForFunction(()=>__mareDiagnostics().lobby96.worldVisual?.state==='ready',null,{timeout:90000});
  await p.waitForFunction(()=>MareGameSession.data.online.battle.mobs[0]?.action?.kind==='aoe',null,{timeout:30000});
  await p.screenshot({path:resolve(out,'aoe-warning-real-game.png')});await p.waitForTimeout(1550);await p.screenshot({path:resolve(out,'aoe-impact-real-game.png')});
  const resources=await p.evaluate(()=>performance.getEntriesByType('resource').filter(r=>r.name.includes('/assets/weekly-boss/admirals/')).map(r=>r.name));const draws=await p.evaluate(()=>globalThis.__weeklyTextureDraws);console.log('Weekly texture requests',resources,'actual canvas draws',draws);assert(resources.length>=2,'real sprite textures must be requested');assert(draws.some((s:string)=>s.includes('/vfx/meteor.webp')||s.includes('/vfx/magma_eruption.webp')),'real area texture must be drawn');assert(draws.some((s:string)=>/-(idle|walk|attack|special_area)\.webp/.test(s)),'real body texture must be drawn');
  const hp=await p.evaluate(()=>MareGameSession.data.online.battle.mobs[0].hp);await q.reload();await q.waitForFunction(()=>globalThis.MareGameSession?.data?.online?.weeklyBoss?.current,null,{timeout:30000});assert.equal(await q.evaluate(()=>MareGameSession.data.online.weeklyBoss.current.id),id);assert(await q.evaluate(()=>MareGameSession.data.online.battle.mobs[0].hp)<=hp);
  await p.setViewportSize({width:390,height:844});await p.locator('#captainMenuTrigger').click();await p.locator('#weeklyBossAdminMenu').click();await p.screenshot({path:resolve(out,'admin-mobile.png')});assert(await p.locator('#weeklyBossAdminDialog').evaluate((d:any)=>{const b=d.getBoundingClientRect();return b.width<=390&&b.x>=0&&b.right<=390;}));
  // The live worker and both heartbeats can hold a peer lock or advance the
  // character version between render and click. Retry only explicit conflicts,
  // through the same UI, and require a successful authoritative receipt.
  let cancelled=false;
  for(let attempt=0;attempt<4&&!cancelled;attempt++){
   const [response]=await Promise.all([p.waitForResponse((r:any)=>r.url().endsWith('/commands')&&r.request().postDataJSON()?.action==='weeklyBoss.execute'&&r.request().postDataJSON()?.payload?.op==='cancel'),p.locator('[data-weekly-op=cancel]').click()]);
   const receipt=await response.json();cancelled=response.ok();
   if(!cancelled){
    console.log('Weekly cancellation response',response.status(),receipt.error);
    assert.equal(response.status(),409);assert(['party_member_busy','state_version_conflict'].includes(receipt.error),'Unexpected cancellation error: '+receipt.error);
    await p.waitForFunction(()=>!MareGameSession.busy);await p.evaluate(()=>MareGameSession.read());await p.waitForTimeout(300);
   }
  }
  assert(cancelled,'Cancellation must be accepted by the server');
  for(const page of [p,q])await page.waitForFunction(()=>MareGameSession.data.online.world.mapId==='lobby'&&!MareGameSession.data.online.battle.weeklyBossInstanceId,null,{timeout:20000});
  for(const page of pages)assert.equal(await page.evaluate(()=>localStorage.getItem('mare-partida-save-v1')),'sentinel-weekly-test');
  for(const table of ['weekly_boss_victories','weekly_boss_entitlements'])assert.equal((await f.pool.query(`SELECT count(*)::int n FROM mare_game.${table}`)).rows[0].n,0);
  assert.deepEqual(errors,[]);assert.deepEqual(workerErrors,[]);assert.deepEqual(missing,[]);
  await writeFile(resolve(out,'report.json'),JSON.stringify({passed:true,accounts:3,sharedOperators:2,privateEvent:true,noPublicSpawn:true,noRewards:true,noMissingAssets:true,desktop:[1366,900],mobile:[390,844],resources,draws},null,2));console.log('::notice::Weekly browser passed: three real sessions, shared boss, private isolation, AoE, reconnect, cancellation, desktop/mobile and save sentinel.');
 }catch(error){for(let i=0;i<pages.length;i++){await pages[i].screenshot({path:resolve(out,`failure-${i}.png`)}).catch(()=>{});const diagnostic=await pages[i].evaluate(()=>({map:globalThis.__mareDiagnostics?.().map?.id,weekly:globalThis.MareGameSession?.data?.online?.weeklyBoss,draws:globalThis.__weeklyTextureDraws,body:document.body.innerText.slice(0,2500)})).catch(()=>null);console.log('Browser fixture state',i,JSON.stringify(diagnostic));}await writeFile(resolve(out,'failure.json'),JSON.stringify({error:String(error),errors,workerErrors,missing},null,2));console.log('::error::'+String(error));throw error;}
 finally{clearInterval(timer);if(flight)await flight;await browser?.close();await new Promise<void>(r=>gateway.close(()=>r()));await new Promise<void>(r=>api.close(()=>r()));}
});
