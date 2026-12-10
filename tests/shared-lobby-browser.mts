import assert from 'node:assert/strict';
import {once} from 'node:events';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
import {createHash,X509Certificate} from 'node:crypto';
import {authDatabase,setFixtureVip} from './integration/auth-support.mjs';
import {createHttpServer} from '../apps/game-server/src/http.js';
import {createAuthHandler} from '../apps/game-server/src/auth/routes.js';
import {createDevGateway} from '../tools/dev-gateway.mjs';
declare global {var MareGameSession:any;var __mareDiagnostics:any;var __mareMotionSample:()=>{x:number};}
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const {movementSteps}=require('./helpers/movement-samples.cjs');
const {installPeerPixelProbe,armPeerComparison,preparePeerFrames,comparePeerFrames,assertAppliedPeerPosition}=require('./helpers/peer-visual-pixels.cjs');
const pixelProbeOptions={tracePreparation:process.env.MARE_QA_TRACE_PEER_PREPARATION==='1'};
// Sample the pose already presented by the game. Asking for the full debug
// snapshot each frame rebuilds unrelated diagnostics and samples the peers again.
const motionHook=`window.__mareMotionSample=()=>{
 const observedAt=performance.now();
 const fresh=scene==='lobby'&&sharedLobbyFrame&&observedAt-sharedLobbyFrame.received<=5000;
 const peer=fresh?sharedLobbyFrame.players[0]:null;
 return {observedAt,heroSampledAt:world.hero.onlineSampledAt??null,
  x:world.hero.x,y:world.hero.y,cx:camera.x,cy:camera.y,peer:peer?{x:peer.x,y:peer.y}:null};
};`;
const gameSource=await readFile(resolve(process.env.MARE_QA_STATIC_ROOT||'dist','game.js'),'utf8');
const hookAnchor='  window.__mareDiagnostics=';
assert.ok(gameSource.includes(hookAnchor),'motion probe has a stable injection point');
const instrumentedGame=gameSource.replace(hookAnchor,motionHook+'\n'+hookAnchor);
const installMotionProbe=(page:any)=>page.route('https://localhost:9445/game.js*',(route:any)=>route.fulfill({
 contentType:'application/javascript',body:instrumentedGame
}));

const out=process.env.MARE_QA_DIR||'tmp/shared-lobby-browser';await mkdir(out,{recursive:true});
const movementRequests:any[]=[];
const movementInputs:any[]=[];
const failureDiagnostics:object[]=[];
const diagnosticUrl=(value:string)=>{try{const url=new URL(value);return {origin:url.origin,path:url.pathname};}catch{return {path:value.split(/[?#]/)[0]};}};
const diagnosticMessage=(value:unknown)=>String(value)
 .replace(/https?:\/\/[^\s"'<>]+/g,value=>{const url=diagnosticUrl(value);return (url.origin??'')+url.path;})
 .replace(/\?[^\s"'<>)]*/g,'')
 .replace(/\b(?:Bearer\s+\S+|(?:token|password|authorization|cookie|csrf)["'\s:=]+[^\s,;}]*)/gi,'[redacted]')
 .slice(0,1200);
function traceFailureDiagnostics(page:any){
 const record=(entry:object)=>{if(failureDiagnostics.length<200)failureDiagnostics.push(entry);};
 page.on('pageerror',(error:any)=>record({message:diagnosticMessage(error.message)}));
 page.on('console',(message:any)=>{if(['error','warning'].includes(message.type()))record({message:diagnosticMessage(message.text())});});
 page.on('requestfailed',(request:any)=>record({...diagnosticUrl(request.url()),method:request.method(),message:diagnosticMessage(request.failure()?.errorText)}));
 page.on('response',(response:any)=>{
  const location=diagnosticUrl(response.url());
  if(response.status()>=400||location.path.startsWith('/v1/'))record({...location,status:response.status(),method:response.request().method()});
 });
}
function traceMovementRequests(page:any,side:string){
 if(!pixelProbeOptions.tracePreparation)return;
 const pending=new WeakMap<any,any>();
 page.on('request',(request:any)=>{
  if(!request.url().endsWith('/commands')||movementRequests.length>=500)return;
  const command=request.postDataJSON();if(!command?.action?.startsWith('world.'))return;
  const event={side,action:command.action,payload:command.payload,startedAt:Date.now()};
  movementRequests.push(event);pending.set(request,event);
 });
 page.on('response',async(response:any)=>{
  const event=pending.get(response.request());if(!event)return;
  event.responseAt=Date.now();event.status=response.status();
  const data=await response.json().catch(()=>null);event.finishedAt=Date.now();
  const world=data?.world??data?.online?.world;
  if(world)event.world={position:world.position,path:world.path,direction:world.direction,speed:world.speed,serverNow:world.serverNow,motionUntil:world.motionUntil};
  if(data?.error)event.error=data.error;
 });
 page.on('requestfailed',(request:any)=>{const event=pending.get(request);if(event)Object.assign(event,{finishedAt:Date.now(),failure:request.failure()?.errorText});});
}
await authDatabase(async f=>{
 const handler=createAuthHandler({service:f.service,vault:f.vault,origin:'https://localhost:9445',cookieSeconds:3600});
 const api=createHttpServer({isReady:async()=>true,handle:handler});api.listen(0,'127.0.0.1');await once(api,'listening');
 const cert=await readFile('infra/local/localhost.crt','utf8');
 const gateway=createDevGateway({key:await readFile('infra/local/localhost.key','utf8'),cert,staticRoot:resolve(process.env.MARE_QA_STATIC_ROOT||'dist'),onlineRoot:resolve('apps/account-client'),upstream:new URL(`http://127.0.0.1:${(api.address() as any).port}`)});
 let browser:any,context:any;const errors:string[]=[];
 try{
  // Local Windows runs can pin only the generated loopback fixture certificate.
  const pin=process.env.MARE_QA_PIN_LOOPBACK_TLS?createHash('sha256').update(new X509Certificate(cert).publicKey.export({type:'spki',format:'der'})).digest('base64'):null;
  gateway.listen(9445,'127.0.0.1');await once(gateway,'listening');browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:pin?[`--ignore-certificate-errors-spki-list=${pin}`]:[]});context=await browser.newContext({viewport:{width:1366,height:900}});await installPeerPixelProbe(context,pixelProbeOptions);const p=await context.newPage();p.on('dialog',async(d:any)=>{assert.equal(d.type(),'confirm');assert.match(d.message(),/Este personagem está sob controle/);await d.accept();});p.on('pageerror',(e:any)=>errors.push(e.stack||e.message));await context.addInitScript(()=>localStorage.setItem('mare-partida-save-v1','preserve-demo-final-acceptance'));
  await p.route(/^https?:\/\/(?!localhost:9445\/)/,(r:any)=>r.abort());
  traceFailureDiagnostics(p);
  await installMotionProbe(p);
  traceMovementRequests(p,'first-account');
  await p.goto('https://localhost:9445/online/');await p.locator('#email').fill('acceptance@example.invalid');await p.locator('#password').fill('Fixture password only 123');await p.locator('#login-submit').click();await p.locator('#characterName').fill('Navegante');await p.locator('#nextToClass').click();await p.locator('#classStep [data-class=sword]').click();await p.locator('#nextToAppearance').click();await p.locator('#createCharacter').click();await p.locator('[data-confirm-accept]').click();
  await p.waitForFunction(()=>globalThis.MareGameSession?.data?.online?.battle&&globalThis.__mareDiagnostics?.().map.navigation.ready);await p.waitForFunction(()=>globalThis.__mareDiagnostics().lobby96.visualState==='ready',null,{timeout:90000});
  const other=await browser.newContext({viewport:{width:1366,height:900}});await installPeerPixelProbe(other,pixelProbeOptions);const q=await other.newPage();
  traceFailureDiagnostics(q);
  await q.route(/^https?:\/\/(?!localhost:9445\/)/,(r:any)=>r.abort());q.on('pageerror',(e:any)=>errors.push(e.stack||e.message));
  await installMotionProbe(q);
  traceMovementRequests(q,'second-account');
  await q.goto('https://localhost:9445/online/');await q.locator('#email').fill('companion@example.invalid');await q.locator('#password').fill('Fixture password only 123');await q.locator('#login-submit').click();
  await q.locator('#characterName').fill('Companheiro');await q.locator('#nextToClass').click();await q.locator('#classStep [data-class=sword]').click();await q.locator('#nextToAppearance').click();await q.locator('#createCharacter').click();await q.locator('[data-confirm-accept]').click();
  await q.waitForFunction(()=>globalThis.MareGameSession?.controlled&&globalThis.MareGameSession.data.online.battle);
  for(const page of [p,q])await page.locator('#gameLoading').waitFor({state:'hidden',timeout:90000});
  for(const page of [p,q])await page.waitForFunction(()=>globalThis.__mareDiagnostics?.().sharedLobby?.players.length===1,null,{timeout:15000});
  for(const page of [p,q])await page.waitForFunction(()=>globalThis.__mareDiagnostics().sharedLobby.draws>0,null,{timeout:90000});
  // The welcome journal opens on entry and intentionally captures gameplay input.
  for(const page of [p,q]){
   const journal=page.locator('#panelOverlay[data-ui-panel="journal"]');
   if(await journal.isVisible()){
    await journal.locator('#closePanel').click();
    await journal.waitFor({state:'hidden'});
   }
  }
  if(process.env.MARE_QA_DUNGEON_PARTY==='1'){
   const cmd=(page:any,action:string,payload={})=>page.evaluate(({action,payload}:any)=>MareGameSession.command(action,payload),{action,payload});
   const session=(page:any)=>page.evaluate(()=>({id:MareGameSession.data.character.id,online:MareGameSession.data.online}));
   const a=await session(p),b=await session(q);
   await f.pool.query('UPDATE mare_game.character_progression SET level=20,gold=10000 WHERE character_id=ANY($1::uuid[])',[[a.id,b.id]]);
   await Promise.all([p,q].map(page=>page.evaluate(()=>MareGameSession.read(true))));
   await cmd(p,'party.create');await cmd(p,'party.invite',{name:'Companheiro'});
   await q.waitForFunction(()=>MareGameSession.data.online.party.invites.some((i:any)=>i.status==='pending'));
   const invite=(await session(q)).online.party.invites.find((i:any)=>i.status==='pending');
   await cmd(q,'party.respond',{inviteId:invite.id,accept:true});
   await p.waitForFunction(()=>MareGameSession.data.online.party.group.members.length===2);
   await cmd(p,'party.prepare',{kind:'dungeon',destination:'alvida'});
   const nonce=(await session(p)).online.party.group.preparation.nonce;
   await q.waitForFunction(()=>MareGameSession.data.online.party.group.preparation);
   await cmd(p,'party.ready',{nonce,ready:true});
   await q.evaluate(()=>MareGameSession.read(true));
   await cmd(q,'party.ready',{nonce,ready:true});
   await p.evaluate(()=>MareGameSession.read(true));await cmd(p,'party.start',{nonce});
   for(const page of [p,q])await page.waitForFunction(()=>MareGameSession.data.online.battle.partyInstanceId&&__mareDiagnostics().sharedLobby.players.length===1,null,{timeout:30000});
   const d=(await session(p)).online,newInstance=d.battle.partyInstanceId,enemy=d.battle.mobs[0];
   assert.equal((await session(q)).online.battle.partyInstanceId,newInstance);
   console.log('Two independent accounts in the same Alvida instance');
   await p.evaluate(()=>MareGameSession.read(true));await cmd(p,'battle.auto',{enabled:false});
   await q.evaluate(()=>MareGameSession.read(true));await cmd(q,'battle.auto',{enabled:false});
   const spawn=(await session(q)).online.world.position;
   const nav=require('../world-catalog.cjs').load().navigation(d.world.mapId);
   const destination=[[86,0],[-86,0],[0,86],[0,-86]].map(([dx,dy])=>({x:spawn.x+dx,y:spawn.y+dy})).find(point=>nav.walkable(point.x,point.y)&&nav.path(spawn,point).length);
   assert(destination,'destination reachable from the dungeon entrance');
   await cmd(q,'world.move',destination);
   for(const page of [p,q])await page.waitForFunction(({spawn,own}:any)=>{
    const subject=own?__mareDiagnostics().hero:__mareDiagnostics().sharedLobby.players.find((peer:any)=>peer.name==='Companheiro');
    return subject&&Math.hypot(subject.x-spawn.x,subject.y-spawn.y)>18;
   },{spawn,own:page===q},{timeout:15000});
   await cmd(q,'world.stop');
   await p.screenshot({path:resolve(out,'party-dungeon-movimento.png')});
   // Exercise the hidden-document lifecycle explicitly in headless Chromium.
   const [hide]=await Promise.all([
    p.waitForResponse((r:any)=>r.url().endsWith('/control/renew')&&r.request().postDataJSON()?.background===true),
    p.evaluate(()=>{
     Object.defineProperty(document,'hidden',{configurable:true,value:true});
     document.dispatchEvent(new Event('visibilitychange'));
    })
   ]);
   assert(hide.ok());
   await f.pool.query("UPDATE mare_game.party_members SET last_seen=clock_timestamp()-interval '25 seconds' WHERE character_id=$1",[a.id]);
   await q.evaluate(()=>MareGameSession.readFrame());
   assert((await session(q)).online.party.group.members.some((m:any)=>m.name==='Navegante'&&m.connected));
   await Promise.all([
    p.waitForResponse((r:any)=>r.url().endsWith('/online-state')&&r.ok()),
    p.evaluate(()=>{
     Reflect.deleteProperty(document,'hidden');
     document.dispatchEvent(new Event('visibilitychange'));
    })
   ]);
   assert.equal((await session(p)).online.battle.partyInstanceId,newInstance);
   await p.route('**/frame',(r:any)=>r.fulfill({status:503,json:{error:'fixture_unavailable'}}));
   await p.route('**/online-state',(r:any)=>r.fulfill({status:503,json:{error:'fixture_unavailable'}}));
   await p.waitForFunction(()=>__mareDiagnostics().sharedLobby.players.length===0,null,{timeout:12000});
   await p.unroute('**/frame');await p.unroute('**/online-state');
   await p.waitForFunction(()=>__mareDiagnostics().sharedLobby.players.length===1,null,{timeout:15000});
   assert.equal((await session(p)).online.battle.partyInstanceId,newInstance);
   console.log('Background lease, authoritative refresh and reconnection verified in the same room');
   await f.pool.query("UPDATE mare_game.character_world SET x=$2,y=$3,path='[]',direction='right',speed=0 WHERE character_id=$1",[b.id,enemy.x-24,enemy.y]);
   await f.pool.query("UPDATE mare_game.character_world SET x=$2,y=$3,path='[]',direction='left',speed=0 WHERE character_id=$1",[a.id,enemy.x+24,enemy.y]);
   await Promise.all([p,q].map(page=>page.evaluate(()=>MareGameSession.read(true))));
   await p.screenshot({path:resolve(out,'party-dungeon-duas-sessoes.png')});
   await cmd(q,'battle.target',{targetId:enemy.id});
   const east={key:'dungeon-leste',name:'Companheiro',action:'attack',direction:'east'};
   await preparePeerFrames(q,p,east);
   await armPeerComparison(q,p,east);
   await cmd(q,'battle.skill',{index:0});
   await p.evaluate(()=>MareGameSession.readFrame());
   const [own,remote]=await comparePeerFrames(q,p,'dungeon-leste',{timeout:30000});
   for(const [name,frame] of [['propria',own],['remota',remote]] as const)
    await writeFile(resolve(out,'party-ataque-'+name+'.png'),Buffer.from(frame.pixels.split(',')[1],'base64'));
   await cmd(p,'battle.target',{targetId:enemy.id});
   const west={key:'dungeon-oeste',name:'Navegante',action:'attack',direction:'west'};
   await preparePeerFrames(p,q,west);
   await armPeerComparison(p,q,west);
   await cmd(p,'battle.skill',{index:0});
   await q.evaluate(()=>MareGameSession.readFrame());
   const [,reciprocal]=await comparePeerFrames(p,q,'dungeon-oeste',{timeout:30000});
   await writeFile(resolve(out,'party-ataque-reciproco.png'),Buffer.from(reciprocal.pixels.split(',')[1],'base64'));
   await q.evaluate(()=>MareGameSession.read(true));await cmd(q,'party.leave');
   await p.waitForFunction(()=>__mareDiagnostics().sharedLobby.players.length===0,null,{timeout:15000});
   assert.deepEqual(errors,[]);
   console.log(JSON.stringify({instance:'compartilhada',movimento:true,animation:'Corte de Maré Leste',pixelsIguais:true,reconexao:true,limpeza:true,out}));
   return;
  }
  await setFixtureVip(f.pool,await q.evaluate(()=>globalThis.MareGameSession.data.character.id));
  await q.evaluate(()=>globalThis.MareGameSession.command('profile.appearance',{appearance:{...globalThis.MareGameSession.data.online.profile.appearance,hairColor:'green'}}));
  await p.waitForFunction(()=>globalThis.MareGameSession.data.online.lobby.players[0]?.appearance96.hairColor==='green');
  const southA={key:'a-idle',name:'Navegante',action:'idle',direction:'south',coat:6},southB={...southA,key:'b-idle',name:'Companheiro'};
  await Promise.all([armPeerComparison(p,q,southA),armPeerComparison(q,p,southB)]);
  const [aIdle,aRemote]=await comparePeerFrames(p,q,southA.key),[bIdle,bRemote]=await comparePeerFrames(q,p,southB.key);
  const manifestText=await readFile('hd-position-approved.json','utf8'),manifest=JSON.parse(manifestText);
  const manifestSha256=createHash('sha256').update(manifestText).digest('hex');
  assert.equal(aRemote.revision,manifest.revision);assert.equal(bRemote.revision,manifest.revision);
  assert.equal(aIdle.weapon,0);assert.equal(bIdle.weapon,0);assert.notEqual(aIdle.pixels,bIdle.pixels,'viewers must show each player’s own appearance');
  await writeFile(resolve(out,'applied-peer-positions-idle.json'),JSON.stringify(await Promise.all([p,q].map(page=>page.evaluate(()=>({
   configured:(globalThis as any).appliedPeerPositions,counters:(globalThis as any).peerPositionCounters,
   world:globalThis.__mareDiagnostics?.().lobby96?.worldVisual,peers:globalThis.__mareDiagnostics?.().sharedLobby?.displayed
  })))),null,2));
  // Configure names describe the original composer, while a shared raster may
  // serve another actor or requested action. Prove the offsets on the bundle
  // actually consumed by each exact world draw and its normalized pixel copy.
  const appliedPositions=[['Navegante',aIdle],['Navegante',aRemote],['Companheiro',bIdle],['Companheiro',bRemote]]
   .map(([name,frame])=>assertAppliedPeerPosition(frame,{name,revision:manifest.revision,manifestSha256}));
  await writeFile(resolve(out,'approved-position-draws.json'),JSON.stringify({manifestSha256,revision:manifest.revision,draws:appliedPositions},null,2));
  const coatId=await p.evaluate(()=>globalThis.MareGameSession.data.online.originalInventory.equipment.coat.id);
  await armPeerComparison(p,q,{...southA,key:'a-coat-removed',coat:null});
  await p.evaluate(()=>globalThis.MareGameSession.command('items.unequip',{slot:'coat'}));
  const [withoutCoat]=await comparePeerFrames(p,q,'a-coat-removed');assert.notEqual(withoutCoat.pixels,aIdle.pixels);
  await armPeerComparison(p,q,{...southA,key:'a-coat-restored'});
  await p.evaluate(itemId=>globalThis.MareGameSession.command('items.equip',{itemId}),coatId);
  const [restored]=await comparePeerFrames(p,q,'a-coat-restored');assert.equal(restored.pixels,aIdle.pixels);
  for(const [key,capture] of [['a-idle',aIdle],['a-observed',aRemote],['b-idle',bIdle],['b-observed',bRemote],['a-coat-removed',withoutCoat]])await writeFile(resolve(out,key+'.png'),Buffer.from(capture.pixels.split(',')[1],'base64'));
  console.log('Two isolated sessions: locally and remotely painted pixels match, shared approved offsets were applied and an equipment change was reflected in both views.');
  // Hidden load/status labels must not churn DOM on every animation frame.
  await p.waitForFunction(()=>document.querySelector('#worldLoading')?.getAttribute('data-state')==='ready');
  await p.evaluate(`(() => {
    window.statusMutations=0;
    window.statusObserver=new MutationObserver(records=>window.statusMutations+=records.length);
    window.statusObserver.observe(document.getElementById('worldLoading'),{subtree:true,childList:true,characterData:true,attributes:true});
  })()`);
  await p.waitForTimeout(1200);
  assert.equal(await p.evaluate('window.statusObserver.disconnect(); window.statusMutations'),0,'stable load labels do not rewrite DOM at frame rate');
  assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.characters')).rows[0].n,2);
  const before=await p.evaluate(()=>globalThis.__mareDiagnostics().sharedLobby.players[0]);
  assert.equal(before.name,'Companheiro');
  const mapId=await q.evaluate(()=>MareGameSession.data.online.world.mapId);
  const navigation=require('../world-catalog.cjs').load().navigation(mapId);
  const eastLimit={x:before.x,y:before.y};navigation.move(eastLimit,navigation.map.width,0);
  assert(eastLimit.x-before.x>80,'the first cold walk needs a reachable eastward stretch');
  await armPeerComparison(q,p,{...southB,key:'b-walking-east',action:'walk',direction:'east'});
  if(pixelProbeOptions.tracePreparation)movementInputs.push({key:'ArrowRight',state:'down',at:Date.now()});
  await q.keyboard.down('ArrowRight');
  let keepWalking=true,walkingKey='ArrowRight',walkingError:any;
  const sustainWalk=(async()=>{
   while(keepWalking){
    await q.waitForTimeout(150);if(!keepWalking)break;
    const hero=await q.evaluate(()=>globalThis.__mareDiagnostics().hero);
    const next=walkingKey==='ArrowRight'&&hero.x>=eastLimit.x-6?'ArrowLeft':
     walkingKey==='ArrowLeft'&&hero.x<=before.x+40?'ArrowRight':walkingKey;
    if(next===walkingKey)continue;
    // Preserve the first cold gesture, then reverse along the same corridor.
    // Holding one direction against a collider cannot exercise a walk pose.
    if(pixelProbeOptions.tracePreparation)movementInputs.push({key:walkingKey,state:'up',at:Date.now(),position:{x:hero.x,y:hero.y}});
    await q.keyboard.up(walkingKey);walkingKey=next;
    if(pixelProbeOptions.tracePreparation)movementInputs.push({key:walkingKey,state:'down',at:Date.now(),position:{x:hero.x,y:hero.y}});
    await q.keyboard.down(walkingKey);
   }
  })().catch(error=>{walkingError=error;});
  try{
   // The world loop consumes held input when the previous server command settles.
   // Observe the same peer on the other account before ending the input.
   await p.waitForFunction(({x,name}:{x:number;name:string})=>{
    const peer=globalThis.__mareDiagnostics().sharedLobby.players[0];
    return peer?.name===name&&Math.abs(peer.x-x)>20;
   },before,{timeout:30000});
   const [walking,observed]=await comparePeerFrames(q,p,'b-walking-east');
   assert.equal(observed.revision,manifest.revision);await writeFile(resolve(out,'b-walking-east.png'),Buffer.from(walking.pixels.split(',')[1],'base64'));
   await writeFile(resolve(out,'b-walking-east-diagnostics.json'),JSON.stringify(await Promise.all([q,p].map(page=>page.evaluate(()=>({
    side:(globalThis as any).peerProbeDiagnostics['b-walking-east']?.side,
    probe:(globalThis as any).peerProbeDiagnostics['b-walking-east'],world:MareGameSession.data.online.world,
    preparationEvents:(globalThis as any).peerPreparationEvents
   })))),null,2));
  }finally{
   keepWalking=false;await sustainWalk;
   if(pixelProbeOptions.tracePreparation)movementInputs.push({key:walkingKey,state:'up',at:Date.now()});
   await q.keyboard.up(walkingKey);
  }
  if(walkingError)throw walkingError;
  await q.evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
  await q.waitForFunction(()=>MareGameSession.available&&!MareGameSession.busy&&!MareGameSession.pending&&MareGameSession.data.online.world.path.length===0);
  const resumeDirection=await q.evaluate(()=>(globalThis as any).MarePaperDoll96Lobby.directionOf(MareGameSession.data.online.world.direction));
  await p.screenshot({path:resolve(out,'two-players-original-port.png')});console.log('two isolated accounts visible; authoritative movement rendered');
  await q.screenshot({path:resolve(out,'companion-view.png')});
  await p.route('**/online-state',(r:any)=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'fixture_unavailable'})}));
  await p.waitForFunction(()=>globalThis.__mareDiagnostics().sharedLobby.players.length===0);
  await armPeerComparison(q,p,{...southB,key:'b-after-resume',direction:resumeDirection});
  await p.unroute('**/online-state');
  const [afterResume]=await comparePeerFrames(q,p,'b-after-resume');
  assert.equal(afterResume.appearance.hairColor,'green');
  await writeFile(resolve(out,'b-after-resume.png'),Buffer.from(afterResume.pixels.split(',')[1],'base64'));
  console.log('The observer recovered after a failed snapshot and drew the same actor after the connection resumed.');
  if(process.env.MARE_QA_VISUAL_ONLY){assert.deepEqual(errors,[]);return;}
  // Reproduce the original stutter with real requests delayed by 100 ms.
  // Use a game-sized desktop viewport for the two simultaneous renderers.
  // The larger viewport and original art were exercised by the pixel checks above.
  await Promise.all([p,q].map(page=>page.setViewportSize({width:960,height:640})));
  await q.waitForTimeout(1000);
  for(const page of [p,q]){
    await page.route('**/v1/**',async(r:any)=>{await new Promise(resolve=>setTimeout(resolve,100));await r.continue();});
    await page.evaluate(`(() => {
      window.movementFrames=[]; window.captureMovement=true;
      function sample(t){
        if(!window.captureMovement)return;
        // RAF's nominal timestamp can precede this callback by a long task.
        window.movementFrames.push({t,...window.__mareMotionSample()});
        requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    })()`);
  }
  const views=[[p,true],[q,false]] as const;
  const minimumSteps=51;
  const midpoint=(before.x+eastLimit.x)/2;
  // Keep all samples. When a busy renderer provides too few regular frames in
  // one leg, continue walking in the clear corridor before judging motion.
  for(let leg=0;leg<4;leg++){
    const key=await q.evaluate(mid=>__mareMotionSample().x>mid?'ArrowLeft':'ArrowRight',midpoint);
    await q.keyboard.down(key);
    try{await q.waitForTimeout(4000);}finally{await q.keyboard.up(key);}
    await q.waitForTimeout(1400);
    const counts=await Promise.all(views.map(async([page,remote])=>
      movementSteps(await page.evaluate('window.movementFrames'),remote).length));
    if(counts.every(count=>count>=minimumSteps))break;
  }
  for(const [page,remote] of views){
    const frames=await page.evaluate('window.captureMovement=false; window.movementFrames');
    await writeFile(resolve(out,remote?'remote-motion.json':'own-motion.json'),JSON.stringify(frames));
    assert.ok(frames.every((f:any)=>Number.isFinite(f.observedAt)&&Number.isFinite(f.heroSampledAt)),'motion samples include observation and rendered-pose clocks');
    const steps=movementSteps(frames,remote);
    assert.ok(steps.length>=minimumSteps,`enough regular frames to evaluate motion: ${steps.length}/${minimumSteps}`);
    const positions=frames.map((f:any)=>remote?f.peer?.x:f.x).filter(Number.isFinite);
    assert.ok(Math.max(...positions)-Math.min(...positions)>30,'walking must really occur');
    const speed=Math.max(...steps.map((s:any)=>s.speed)),camera=Math.max(...steps.map((s:any)=>s.camera));
    console.log(JSON.stringify({movement:remote?'remote':'own',addedRequestDelayMs:100,maxPixelsPerMs:speed,maxCameraPixelsPerMs:camera}));
    assert.ok(speed<1,'no snapshot-sized jump in a regular animation frame');
    assert.ok(camera<1,'camera follows without a hard snapshot reset');
    await page.unroute('**/v1/**');
  }
  // Expire only a disposable fixture lease: reproduce returning from a suspended tab.
  const returningId=await p.evaluate(()=>globalThis.MareGameSession.data.character.id);
  const controlRoute=/\/v1\/characters\/[^/]+\/control(?:\/renew)?$/;
  let resumeRenewal!:()=>void;
  const pausedRenewal=new Promise<void>(resolve=>{resumeRenewal=resolve;});
  await p.route(controlRoute,async(r:any)=>{await pausedRenewal;await r.continue();});
  await f.pool.query("UPDATE mare_game.character_control SET expires_at=clock_timestamp()-interval '1 second' WHERE character_id=$1",[returningId]);
  await q.evaluate(()=>globalThis.MareGameSession.read(true));
  // A concurrent polling read can supersede the explicit read; await the rendered state.
  await q.waitForFunction(()=>globalThis.__mareDiagnostics().sharedLobby.players.length===0,null,{timeout:15000});
  resumeRenewal();await p.unroute(controlRoute);
  await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await q.waitForFunction(()=>globalThis.__mareDiagnostics().sharedLobby.players.length===1,null,{timeout:15000});
  console.log('returning tab recovers expired control and mutual presence without takeover');
  await q.waitForFunction(()=>globalThis.MareGameSession.available&&!globalThis.MareGameSession.busy&&!globalThis.MareGameSession.pending);
  await q.evaluate(()=>globalThis.MareGameSession.command('profile.appearance',{appearance:{...globalThis.MareGameSession.data.online.profile.appearance,hairColor:'green'}}));
  await p.waitForFunction(()=>globalThis.MareGameSession.data.online.lobby.players[0]?.appearance96.hairColor==='green');
  await q.waitForFunction(()=>globalThis.MareGameSession.available&&!globalThis.MareGameSession.busy&&!globalThis.MareGameSession.pending);
  let limited=0;for(const page of [p,q])page.on('response',(r:any)=>{if(r.status()===429)limited++;});
  for(let turn=0;turn<22;turn++){const key=turn%2?'ArrowLeft':'ArrowRight',old=turn%2?'ArrowRight':'ArrowLeft';for(const page of [p,q]){await page.keyboard.up(old);await page.keyboard.down(key);}await p.waitForTimeout(3000);}
  for(const page of [p,q]){await page.keyboard.up('ArrowLeft');await page.keyboard.up('ArrowRight');}
  // Let keyup reach the game loop, then await the confirmed stop before travel.
  for(const page of [p,q]){
    await page.evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
    await page.waitForFunction(()=>globalThis.MareGameSession.available&&!globalThis.MareGameSession.busy&&!globalThis.MareGameSession.pending&&globalThis.MareGameSession.data.online.world.path.length===0);
  }
  console.log('sustained two-player rate-limit responses',limited);assert.equal(limited,0,'normal two-player walking must fit the shared gateway budget');
  await q.waitForFunction(()=>globalThis.MareGameSession.available&&!globalThis.MareGameSession.busy&&!globalThis.MareGameSession.pending);
  console.log('travel start');await q.evaluate(()=>globalThis.MareGameSession.command('world.travel',{islandId:'dawn'}));
  await p.waitForFunction(()=>globalThis.__mareDiagnostics().sharedLobby.players.length===0);
  console.log('return start');
  await q.waitForFunction(()=>{
    const session=globalThis.MareGameSession;
    const mapReady=document.getElementById('worldLoading')?.dataset.state==='ready';
    if(!mapReady||session.data?.online.world.mapId!=='dawn'||!session.available||!session.controlled||session.busy||session.pending)return false;
    return session.command('world.return',{}).then(()=>true);
  },null,{timeout:90000});
  await p.waitForFunction(()=>globalThis.__mareDiagnostics().sharedLobby.players.length===1);
  await q.evaluate(()=>globalThis.MareGameSession.logout());await p.waitForFunction(()=>globalThis.__mareDiagnostics().sharedLobby.players.length===0);
  assert.equal(await p.evaluate(()=>localStorage.getItem('mare-partida-save-v1')),'preserve-demo-final-acceptance');
  if(errors.length)console.log('browser errors',errors);assert.deepEqual(errors,[]);await other.close();console.log(JSON.stringify({result:'passed',transport:'trusted local HTTPS',backend:'real Node and isolated PostgreSQL',provider:'fixture without emails',flows:['two accounts','original map and dolls','server movement','travel and return','logout removes peer','demo save preserved']}));
 }catch(error){
  await writeFile(resolve(out,'failure-diagnostics.json'),JSON.stringify(failureDiagnostics,null,2));
  // Keep the original Playwright call site even when a page has stopped painting.
  const pages=browser?.contexts().flatMap((c:any)=>c.pages())??[];
  await Promise.allSettled(pages.map(async(page:any,i:number)=>{
   const state=await page.locator('html').evaluate(()=>{
    const d=globalThis.__mareDiagnostics?.(),session=globalThis.MareGameSession;
    const load=document.querySelector('#worldLoading');
    return {path:location.pathname,document:document.readyState,focus:document.activeElement?.tagName,
     available:session?.available,controlled:session?.controlled,busy:session?.busy,
     map:d?.map?.id,navigation:d?.map?.navigation,worldLoading:load?.getAttribute('data-state'),
     visualState:d?.lobby96?.visualState,renderer:d?.lobby96?.renderer,draws:d?.sharedLobby?.draws,
     peers:d?.sharedLobby?.players?.map((peer:{x:number;y:number})=>({x:peer.x,y:peer.y})),
     hero:d?.hero&&{x:d.hero.x,y:d.hero.y,direction:d.hero.direction,walking:d.hero.walking,gait:d.hero.gait},
     serverPosition:session?.data?.online?.world?.position,serverWorld:session?.data?.online?.world,
     worldVisual:d?.lobby96?.worldVisual,peerVisual:d?.sharedLobby?.displayed,
     pendingProbes:(globalThis as any).peerProbes,capturedProbes:Object.keys((globalThis as any).peerCaptures??{}),
     probeDiagnostics:(globalThis as any).peerProbeDiagnostics,preparationEvents:(globalThis as any).peerPreparationEvents,
     appliedPeerPositions:(globalThis as any).appliedPeerPositions,positionCounters:(globalThis as any).peerPositionCounters,
     capturedPositionProofs:Object.fromEntries(Object.entries((globalThis as any).peerCaptures??{}).map(([key,frame]:[string,any])=>[key,{
      actorId:frame.actorId,actorName:frame.actorName,source:frame.source,action:frame.action,direction:frame.direction,positions:frame.positions
     }]))};
   },undefined,{timeout:3000}).catch(()=>({unresponsive:true}));
   await writeFile(resolve(out,'failure-page-'+(i+1)+'.json'),JSON.stringify(state,null,2));
   await page.screenshot({path:resolve(out,i===0?'failure.png':'failure-page-'+(i+1)+'.png'),timeout:5000});
  }));
  throw error;
 }finally{if(pixelProbeOptions.tracePreparation)await Promise.all([
  writeFile(resolve(out,'movement-commands.json'),JSON.stringify(movementRequests,null,2)),
  writeFile(resolve(out,'movement-inputs.json'),JSON.stringify(movementInputs,null,2))
 ]);await context?.close();await browser?.close();gateway.closeAllConnections();api.closeAllConnections();await Promise.all([new Promise<void>(r=>gateway.close(()=>r())),new Promise<void>(r=>api.close(()=>r()))]);}
});
