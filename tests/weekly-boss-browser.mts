import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir,writeFile} from 'node:fs/promises';
import {generate} from 'selfsigned';
import {X509Certificate,createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
import {authDatabase} from './integration/auth-support.mjs';
import {createHttpServer} from '../apps/game-server/src/http.js';
import {createAuthHandler} from '../apps/game-server/src/auth/routes.js';
import {warmWorldCatalog} from '../apps/game-server/src/world-warmup.js';
import {createDevGateway} from '../tools/dev-gateway.mjs';
import {tickWeeklyBosses} from '../apps/game-server/src/characters/weekly-boss-worker.js';
declare global {var MareGameSession:any;var __mareDiagnostics:any;var __weeklyTextureDraws:string[];}
const require=createRequire(import.meta.url),{chromium}=require('playwright'),out=process.env.MARE_QA_DIR||'tmp/weekly-boss-browser';await mkdir(out,{recursive:true});
const firearm=process.env.MARE_QA_FIREARM==='1',visualTimeout=Number(process.env.MARE_QA_VISUAL_TIMEOUT_MS??60000);
assert(Number.isFinite(visualTimeout)&&visualTimeout>=60000&&visualTimeout<=300000);
const {installPeerPixelProbe}=require('./helpers/peer-visual-pixels.cjs');
const {captureWeeklyNorth}=require('./helpers/weekly-firearm-probe.cjs');
const {preparePostOnboarding}=require('./helpers/post-onboarding-browser.cjs');
const {closeInitialJournal}=require('./helpers/close-initial-journal.cjs');
await authDatabase(async f=>{
 for(const [email,name,slot]of [['owner@example.invalid','AlmiranteTeste',1],['collaborator@example.invalid','ColaboradorTeste',2],['player@example.invalid','JogadorTeste',0]] as const){const l=await f.service.login(email,'fixture');await f.service.createCharacter(l.token,{name,classId:firearm&&slot===1?'gunner':'sword',factionId:'pirate'});if(slot)await f.pool.query('INSERT INTO mare_game.weekly_boss_operators(account_id,slot) VALUES($1,$2)',[(await f.service.me(l.token)).account.id,slot]);}
 const errors:string[]=[],workerErrors:string[]=[],missing:string[]=[],diagnostics:Record<string,unknown>[]=[];let flight:Promise<unknown>|null=null;
 const recordDiagnostic=(entry:Record<string,unknown>)=>{if(diagnostics.length===80)diagnostics.shift();diagnostics.push(entry);};
 const diagnosticPath=(url:string)=>{try{return new URL(url).pathname.slice(0,240);}catch{return null;}};
 function diagnoseService<T extends (...args:any[])=>Promise<unknown>>(phase:'me'|'onlineState',method:T):T{
  return (async(...args:Parameters<T>)=>{
   const started=performance.now();
   try{return await method(...args);}catch(error){
    const detail=error as {name?:unknown;code?:unknown}|null;
    const name=typeof detail?.name==='string'&&/^[A-Za-z][A-Za-z0-9_]{0,79}$/.test(detail.name)?detail.name:'UnknownError';
    const code=typeof detail?.code==='string'&&/^[A-Za-z0-9_]{1,80}$/.test(detail.code)?detail.code:null;
    recordDiagnostic({kind:'service',phase,durationMs:Math.round(performance.now()-started),name,code});throw error;
   }
  }) as T;
 }
 f.service.me=diagnoseService('me',f.service.me.bind(f.service));
 f.service.onlineState=diagnoseService('onlineState',f.service.onlineState.bind(f.service));
 warmWorldCatalog();
 const handler=createAuthHandler({service:f.service,vault:f.vault,origin:'https://localhost:9445',cookieSeconds:3600}),api=createHttpServer({isReady:async()=>true,handle:handler});api.listen(0,'127.0.0.1');await once(api,'listening');
 const certificate=await generate([{name:'commonName',value:'localhost'}],{
  extensions:[{name:'basicConstraints',cA:false},{name:'keyUsage',digitalSignature:true,keyEncipherment:true},
   {name:'extKeyUsage',serverAuth:true},{name:'subjectAltName',altNames:[{type:2,value:'localhost'},{type:7,ip:'127.0.0.1'}]}]
 });
 const spki=new X509Certificate(certificate.cert).publicKey.export({format:'der',type:'spki'});
 const localPin=createHash('sha256').update(spki).digest('base64');
 const gateway=createDevGateway({key:certificate.private,cert:certificate.cert,staticRoot:resolve('dist'),onlineRoot:resolve('apps/account-client'),upstream:new URL(`http://127.0.0.1:${(api.address() as any).port}`)});gateway.listen(9445,'127.0.0.1');await once(gateway,'listening');
 const timer=setInterval(()=>{if(!flight)flight=tickWeeklyBosses(f.pool).catch(e=>workerErrors.push(e.message)).finally(()=>{flight=null;});},120);
 let browser:any;const pages:any[]=[];
 try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox','--ignore-certificate-errors-spki-list='+localPin],env:{...process.env,HOME:process.env.MARE_QA_BROWSER_HOME||process.env.HOME}});
  async function login(email:string){
   const context=await browser.newContext({viewport:{width:1366,height:900}});if(firearm)await installPeerPixelProbe(context);const p=await context.newPage();pages.push(p);p.on('pageerror',(e:any)=>errors.push(e.message));p.on('response',(r:any)=>{if(r.status()===404&&/weekly-boss|akainu/.test(r.url()))missing.push(r.url());});p.on('dialog',(d:any)=>d.accept());await p.route(/^https?:\/\/(?!localhost:9445\/)/,(r:any)=>r.abort());
   const page=pages.length-1,observedSnapshots=new Set<string>();
   p.on('response',(response:any)=>{
    const pathname=diagnosticPath(response.url());if(!pathname?.startsWith('/v1/'))return;
    const statePath=/^\/v1\/characters\/([^/]+)\/online-state$/.exec(pathname);
    if(response.status()===200&&(pathname==='/v1/me'||statePath)&&!observedSnapshots.has(pathname)){
     observedSnapshots.add(pathname);
     void response.json().then((body:any)=>{
      const c=body?.character,s=body?.state;
      const validity=pathname==='/v1/me'
       ?{characterPresent:!!c,idValid:typeof c?.id==='string'&&/^[a-f0-9-]{36}$/.test(c.id),classValid:['sword','brawler','gunner','rogue','cyborg','strategist','healer'].includes(c?.classId),nameIsString:typeof c?.name==='string'}
       :{statePresent:!!s,characterMatchesRequest:s?.characterId===statePath?.[1],versionValid:Number.isSafeInteger(s?.version)&&s.version>=0,levelValid:Number.isInteger(s?.level)&&s.level>=1&&s.level<=2147483647,goldValid:/^\d{1,19}$/.test(s?.gold),experienceValid:/^\d{1,19}$/.test(s?.experience)};
      recordDiagnostic({kind:'api_validation',page,pathname,method:response.request().method(),status:200,validity});
     }).catch(()=>recordDiagnostic({kind:'api_validation',page,pathname,status:200,code:'non_json_response'}));
     return;
    }
    if(response.status()<400)return;
    const entry={kind:'api',page,pathname,method:response.request().method(),status:response.status(),code:null as string|null};recordDiagnostic(entry);
    void response.json().then((body:any)=>{entry.code=typeof body?.error==='string'&&/^[a-z][a-z0-9_]{0,79}$/.test(body.error)?body.error:'unclassified_error';}).catch(()=>{entry.code='non_json_error_response';});
   });
   p.on('requestfailed',(request:any)=>recordDiagnostic({kind:'requestfailed',page,pathname:diagnosticPath(request.url()),method:request.method(),code:request.failure()?.errorText?.match(/(?:net::)?ERR_[A-Z0-9_]+/)?.[0]||'request_failed'}));
   p.on('console',(message:any)=>{
    if(message.type()!=='error')return;
    const text=message.text(),pathname=diagnosticPath(message.location().url||''),code=text.match(/\b(?:invalid_server_state|authentication_required|session_expired|session_changed|control_conflict|csrf_rejected|world_rules_changed|TypeError|SyntaxError|ReferenceError|TimeoutError|AbortError)\b/)?.[0];
    const status=Number(text.match(/status of ([45]\d{2})\b/)?.[1]);
    if(code||pathname?.startsWith('/v1/')||pathname==='/game.js'||pathname==='/online/game-session.js')recordDiagnostic({kind:'console',page,pathname,code:code||'console_error',...(Number.isFinite(status)?{status}: {})});
   });
   await preparePostOnboarding(context);
   await context.addInitScript(()=>{localStorage.setItem('mare-partida-save-v1','sentinel-weekly-test');performance.setResourceTimingBufferSize(10000);globalThis.__weeklyTextureDraws=[];const original=CanvasRenderingContext2D.prototype.drawImage;CanvasRenderingContext2D.prototype.drawImage=function(...args:any[]){const src=args[0]?.src;if(typeof src==='string'&&(src.includes('/assets/weekly-boss/admirals/')||src.includes('/assets/skills-remake-v4/weekly-magma-'))&&!globalThis.__weeklyTextureDraws.includes(src))globalThis.__weeklyTextureDraws.push(src);return (original as any).apply(this,args);};});
   await p.goto('https://localhost:9445/online/');await p.locator('#email').fill(email);await p.locator('#password').fill('Fixture password only 123');await p.locator('#login-submit').click();await p.waitForFunction(()=>globalThis.MareGameSession?.controlled&&globalThis.MareGameSession.data?.online?.battle,null,{timeout:60000});await p.waitForFunction(()=>globalThis.__mareDiagnostics?.().lobby96.worldVisual?.state==='ready',null,{timeout:visualTimeout});
   if(!await p.locator('#panelOverlay[data-ui-panel=journal]').isVisible()){
    await p.locator('#captainMenuTrigger').click();
    await p.locator('[data-captain-section=journal]').click();
   }
   await closeInitialJournal(p,{onRecovery:(state:Record<string,unknown>)=>{recordDiagnostic({kind:'journal_click_completion_recovered',page,state});console.log('Journal click completed in app despite automation timeout',page,JSON.stringify(state));}});return p;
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
  for(const page of [p,q])await page.waitForFunction(()=>__mareDiagnostics().lobby96.worldVisual?.state==='ready',null,{timeout:Math.max(90000,visualTimeout)});
  const firearmReport=firearm?await captureWeeklyNorth({pool:f.pool,owner:p,observer:q,eventId:id,out,timeout:visualTimeout}):null;
  await p.waitForFunction(()=>MareGameSession.data.online.battle.mobs[0]?.action?.kind==='aoe',null,{timeout:30000});
  await p.screenshot({path:resolve(out,'aoe-warning-real-game.png')});await p.waitForTimeout(1550);await p.screenshot({path:resolve(out,'aoe-impact-real-game.png')});
  const resources=await p.evaluate(()=>performance.getEntriesByType('resource').filter(r=>r.name.includes('/assets/weekly-boss/admirals/')).map(r=>r.name));const draws=await p.evaluate(()=>globalThis.__weeklyTextureDraws);console.log('Weekly texture requests',resources,'actual canvas draws',draws);assert(resources.length>=2,'real sprite textures must be requested');assert(draws.some((s:string)=>s.includes('/vfx/meteor.webp')||s.includes('/vfx/magma_eruption.webp')||s.includes('/skills-remake-v4/weekly-magma-eruption-32.webp')||s.includes('/skills-remake-v4/weekly-magma-meteor-32-v2.webp')),'real area texture must be drawn');assert(draws.some((s:string)=>/-(idle|walk|attack|special_area)\.webp/.test(s)),'real body texture must be drawn');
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
  await writeFile(resolve(out,'report.json'),JSON.stringify({passed:true,accounts:3,sharedOperators:2,privateEvent:true,noPublicSpawn:true,noRewards:true,noMissingAssets:true,desktop:[1366,900],mobile:[390,844],resources,draws,firearm:firearmReport},null,2));console.log('::notice::Weekly browser passed: three real sessions, shared boss, private isolation, AoE, reconnect, cancellation, desktop/mobile and save sentinel.');
 }catch(error){for(let i=0;i<pages.length;i++){await pages[i].screenshot({path:resolve(out,`failure-${i}.png`)}).catch(()=>{});const diagnostic=await pages[i].evaluate(()=>({visibility:document.visibilityState,map:globalThis.__mareDiagnostics?.().map?.id,lobby96:globalThis.__mareDiagnostics?.().lobby96,weekly:globalThis.MareGameSession?.data?.online?.weeklyBoss,draws:globalThis.__weeklyTextureDraws,body:document.body.innerText.slice(0,2500)})).catch(()=>null);console.log('Browser fixture state',i,JSON.stringify(diagnostic));}await writeFile(resolve(out,'failure.json'),JSON.stringify({error:String(error),errors,workerErrors,missing,diagnostics},null,2));console.log('::error::'+String(error));throw error;}
 finally{clearInterval(timer);if(flight)await flight;await browser?.close();await new Promise<void>(r=>gateway.close(()=>r()));await new Promise<void>(r=>api.close(()=>r()));}
});
