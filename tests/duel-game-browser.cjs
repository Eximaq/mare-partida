'use strict';
// Shipped game/HUD/renderer in Chromium. Authentication and transport are
// fixtures; combat and public effects use production code, not a fake canvas.
// node --import tsx tests/duel-game-browser.cjs (DUEL_DIST=1, CHROME_PATH)
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http');
const {chromium}=require('playwright');
const E=require('../world-battle.cjs'),D=require('../duel-combat.cjs'),T=require('../talent-system.js');
const forge=require('../forge-system.js'),characters=require('../character-system.js');
const catalog=require('../item-catalog.js').create({forge,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')});
const birth=require('../character-catalog.js').create({characters}),appearance=require('../character-appearance.js');
const maps=require('../world-catalog.cjs').load(),layout=require('../dressrosa-colosseum-map-data.js');
const SELF='11111111-1111-4111-8111-111111111111',PEER='22222222-2222-4222-8222-222222222222',INVITE='33333333-3333-4333-8333-333333333333';
const fruitId='akuma_mera_mera',character={id:SELF,name:'Atirador do Duelo',classId:'gunner',factionId:'pirate'},rival={...character,id:PEER,name:'Rival do Duelo'};
const allocated={strength:0,dexterity:0,vitality:0,intelligence:0,spirit:0};
const item=(def,id)=>forge.normalizeItem({id,def,level:30,plus:0,rarity:'common',potential:50,locked:false},catalog.items,()=>.5);
const equipment=Object.fromEntries([...catalog.inventorySlotsLeft,...catalog.inventorySlotsRight].map(key=>[key,null]));
for(const [slot,def] of Object.entries({weapon:4,coat:6,legs:21,boots:8,gloves:25}))equipment[slot]=item(def,'duel-'+slot);
const fruitDef=catalog.items.findIndex(value=>value.fruitId===fruitId);
equipment.akuma_no_mi={id:'duel-fruit',def:fruitDef,type:'akuma_no_mi',fruitId,level:1,plus:0,rarity:'supreme',locked:false};
const stats=characters.derive({...character,level:80,attributes:allocated},birth.classes.gunner,birth.factions.pirate,forge.aggregate(equipment,catalog.items));
Object.assign(stats,{maxHP:20000,maxEnergy:2000,healthRegen:0,vitalityHealthRegen:0,vitalityRegenRate:0});
const preferences={autoHealthPotion:false,autoManaPotion:false,hideHeadgear:false};
const input=person=>({...person,level:80,stats:{...stats},baseStats:{...stats},fruitId,build:T.empty(),haki:{unlocked:false},preferences:{...preferences},potions:40,manaPotions:40,outfit:{appearance96:appearance.defaults,equipment}});
const output=path.resolve(process.env.MARE_QA_DIR||path.join(os.tmpdir(),'mare-duel-game')),visualOnly=process.env.DUEL_VISUAL_ONLY==='1';
const repo=path.resolve(__dirname,'..'),publicRoot=path.join(repo,process.env.DUEL_DIST==='1'?'dist':'.');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.zip':'application/zip'};
async function serve(){
 if(process.env.MARE_TEST_URL)return {url:process.env.MARE_TEST_URL,close:async()=>{}};
 const server=http.createServer(async(request,response)=>{
  response.setHeader('X-Content-Type-Options','nosniff');
  try{
   const relative=decodeURIComponent(new URL(request.url,'http://localhost').pathname).replace(/^\/+/,'')||'index.html';
   if(relative.split('/').includes('..')){response.writeHead(403);response.end();return;}
   // The online adapter is deployed separately from the Pages game.
   const online=['apps/account-client/game-session.js','apps/account-client/game-ui.js','apps/account-client/game.css'].includes(relative),beta=/^online\/art\/beta-(?:button|thanks)\.png$/.test(relative);
   const file=path.resolve(online||beta?repo:publicRoot,beta?relative.replace(/^online\//,'apps/account-client/'):relative);
   if(!file.startsWith((online||beta?repo:publicRoot)+path.sep)){response.writeHead(403);response.end();return;}
   const bytes=await fs.promises.readFile(file);response.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});response.end(bytes);
  }catch{response.writeHead(404);response.end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 return {url:'http://127.0.0.1:'+server.address().port+'/',close:()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();})};
}
async function main(){
 const pub=await import('../apps/game-server/src/characters/peer-appearance.ts');
 let room=null,version=1,incoming=[],outgoing=[],result=null,round=0;
 const commands=[],accepted=[],rejected=[],errors=[],missing=[],httpErrors=[],unexpected=[],records=[],readiness=[],navigation=[];
 const lobbyBattle=E.create(null,stats,Date.now(),()=>.5);lobbyBattle.auto=false;
 const world=(actor,now,mapId=layout.id)=>({rulesetId:'original-world-v1',rulesHash:maps.rulesHash,mapId,area:null,position:{x:actor.hero.x,y:actor.hero.y},path:[],speed:162.2,direction:actor.hero.direction,serverNow:new Date(now).toISOString(),motionUntil:new Date(now).toISOString()});
 // Use the actual private-data whitelist and peer projection without adding a
 // production export solely for this transport fixture.
 const serverSource=fs.readFileSync(path.join(repo,'apps/game-server/src/characters/duel.ts'),'utf8');
 const projectionStart=serverSource.indexOf('function visualEvents('),projectionEnd=serverSource.indexOf('export async function readDuel(',projectionStart),worldStart=serverSource.indexOf('function worldFor('),worldEnd=serverSource.indexOf('async function project(',worldStart);
 assert(projectionStart>=0&&projectionEnd>projectionStart&&worldStart>=0&&worldEnd>worldStart);
 const projectionCode=require('node:module').stripTypeScriptTypes(serverSource.slice(worldStart,worldEnd)+serverSource.slice(projectionStart,projectionEnd),{mode:'strip'});
 const projectors=require('node:vm').runInNewContext(projectionCode+';({publicActor,worldFor})',{mapId:layout.id,maps:()=>maps,combat:()=>D,...pub});
 function start(rules,{countdown=false}={}){
  const now=Date.now();round++;room=D.create(SELF,PEER,now,{[SELF]:input(character),[PEER]:input(rival)},rules);
  Object.assign(room,{id:'44444444-4444-4444-8444-'+String(round).padStart(12,'0'),phase:countdown?'countdown':'active',startsAt:now+(countdown?3000:-1000),endsAt:now+(countdown?303000:300000)});
  Object.assign(room.actors[SELF].hero,{x:1536,y:1270,direction:'back'});Object.assign(room.actors[PEER].hero,{x:1716,y:1270,direction:'back'});
  for(const actor of Object.values(room.actors)){actor.battle.duelInstanceId=room.id;actor.battle.hp=actor.hp=stats.maxHP*.65;actor.battle.energy=actor.energy=stats.maxEnergy*.6;}
  incoming=[];outgoing=[];result=null;version++;
 }
 function advance(){if(room){try{const now=Date.now();if(room.phase==='countdown'&&now>=room.startsAt)room.phase='active';D.step(room,now,()=>Infinity,()=>.5);}catch(error){errors.push('Fixture simulation: '+error.message);}}}
 function publicPeer(actor,now){return projectors.publicActor(actor,room,new Date(now));}
 function duel(now){return {available:true,serverNow:new Date(now).toISOString(),incoming,outgoing,result,self:room?{id:SELF,stats:D.context(room,SELF,now).stats}:null,arena:room?{id:room.id,mapId:layout.id,phase:room.phase,startsAt:new Date(room.startsAt).toISOString(),endsAt:new Date(room.endsAt).toISOString(),rules:room.rules,selfId:SELF,opponentId:PEER}:null,peers:room?Object.values(room.actors).map(a=>publicPeer(a,now)):[]};}
 function wire(){
  advance();const now=Date.now(),actor=room?.actors[SELF],battle=structuredClone(actor?.battle||lobbyBattle);battle.mobs=[];battle.auto=false;battle.autoSkills=false;
  const w=actor?projectors.worldFor(actor,new Date(now),room):world({hero:{...maps.maps.lobby.spawn,direction:'front'}},now,'lobby');
  return {state:{characterId:SELF,version,level:80,experience:'80',gold:'120'},originalInventory:{catalogId:'original-game-v1',inventory:[],warehouse:[],equipment,potions:40-(actor?.consumedPotions.health||0),manaPotions:40-(actor?.consumedPotions.energy||0),materials:3,forgeVersion:4,forgeSeq:0,forgeHistory:[]},
   inventory:{items:[],equipped:{weapon:null,armor:null}},itemCatalog:[],attributes:{allocated,available:0},progression:{xpIntoLevel:'80',xpForNextLevel:'500'},
   profile:{rulesetId:'original-profile-v1',identity:character,appearance:appearance.defaults,preferences,createdAt:'2026-12-06T12:00:00Z'},
   combatPreview:{rulesetId:'original-character-v1',stats,maxHp:stats.maxHP},journey:{started:false},hunt:{status:'locked'},combat:{status:'locked'},
   talents:{rulesetId:'original-talents-v1',revision:0,earned:2,spent:0,available:2,build:T.empty()},fruits:{rulesetId:'original-fruits-v1',registered:[fruitId]},
   battle,world:w,lobby:{players:[]},party:{group:null,invites:[]},duel:duel(now),socialAvailable:false,sync:{protocol:2},simulationAgeMs:0};
 }
 async function routeApi(route){
  const p=new URL(route.request().url()).pathname,request=route.request();let body={};
  if(p==='/v1/me')body={character};else if(p==='/v1/auth/csrf')body={csrfToken:'duel-ui-fixture'};
  else if(p.endsWith('/game-catalog'))body=catalog;else if(p.endsWith('/online-state'))body=wire();
  else if(p.endsWith('/frame')){const state=wire();body={protocol:2,characterId:SELF,version,serverNow:new Date().toISOString(),world:state.world,battle:state.battle,lobby:state.lobby,duel:state.duel,partyMotion:{group:null},simulationAgeMs:0};}
  else if(p.endsWith('/duel'))body=duel(Date.now());else if(p.endsWith('/control')||p.endsWith('/renew'))body={epoch:1,token:'x'.repeat(43)};
  else if(p.endsWith('/commands')){
   const command=request.postDataJSON();commands.push(command);advance();assert.equal(command.expectedVersion,version,'the client uses the last confirmed version');
   const {action,payload}=command;
   if(action==='duel.execute'&&payload.op==='invite'){assert.deepEqual(Object.keys(payload).sort(),['op','rules','targetId']);outgoing=[{id:INVITE,challenger:character,target:rival,rules:payload.rules,expiresAt:new Date(Date.now()+60000).toISOString()}];body={duel:{inviteId:INVITE}};}
   else if(action==='duel.execute'&&payload.op==='cancel')outgoing=[];
   else if(action==='duel.execute'&&payload.op==='respond'){assert.equal(payload.inviteId,INVITE);if(payload.accept)start(incoming[0].rules,{countdown:true});else incoming=[];body={duel:{matchId:room?.id}};}
   else if(action==='duel.execute'&&payload.op==='leave'){result={matchId:room.id,winnerId:PEER,result:'loss',reason:'surrender',finishedAt:new Date().toISOString()};room=null;}
   else if(action==='potions.use'){
    assert(room.rules.allowPotions,'forbidden potion must not leave the browser');const actor=room.actors[SELF],kind=payload.kind==='mana'?'mana':'health';
    const applied=E.applyBattlePotion(actor.battle,kind,kind==='mana'?stats.maxEnergy:stats.maxHP,Date.now(),0,0);if(applied.error)return route.fulfill({status:409,json:{error:applied.error}});
    actor.consumedPotions[kind==='mana'?'energy':'health']++;actor.hp=actor.battle.hp;actor.energy=actor.battle.energy;
   }else{assert(room,'combat commands require the fixture arena');const at=Date.now(),b=room.actors[SELF].battle,before={at,tick:room.tick,attackClock:b.attackClock,actionLockUntil:b.actionLockUntil,nextBasicAt:b.nextBasicAt,pending:b.pending,skillJob:b.skillJob,cooldowns:[...b.cooldowns],targetId:b.targetId,energy:b.energy};const actionResult=D.act(room,SELF,command,at);if(actionResult.error){rejected.push({action,payload,error:actionResult.error,before});return route.fulfill({status:409,json:{error:actionResult.error}});}if(['world.move','world.stop'].includes(action))navigation.push({action,at,duringAction:!!before.pending||!!before.skillJob||before.actionLockUntil>at});}
   accepted.push(command);version++;
  }else if(p.endsWith('/referrals'))body={registered:0,qualified:0,claimed:[],link:null};
  else if(p.endsWith('/kingdom-war'))body=require('../kingdom-war.js').project(null,Date.now(),character,{},null);
  else{unexpected.push(p);return route.fulfill({status:404,json:{error:'fixture_route_unavailable'}});}
  return route.fulfill({status:200,json:body});
 }
 fs.mkdirSync(output,{recursive:true});const host=await serve(),url=host.url;
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--disable-dev-shm-usage','--renderer-process-limit=1','--disable-gpu']}).catch(async error=>{await host.close();throw error;});
 const timer=setInterval(advance,50),context=await browser.newContext({viewport:{width:1366,height:900},serviceWorkers:'block'}),page=await context.newPage();
 const count=action=>accepted.filter(c=>c.action===action).length,attacks=()=>accepted.filter(c=>c.action==='duel.execute'&&c.payload.op==='attack').length;
 const expect=async(predicate,message)=>{const until=Date.now()+15000;while(!predicate()){if(Date.now()>until)throw Error(message);await new Promise(resolve=>setTimeout(resolve,25));}};
 const load=async()=>{await page.evaluate(async()=>{await MareGameSession.load(true);});};
 const clickRival=async()=>{
  const point=await page.evaluate(peerId=>{const d=__mareDiagnostics(),m=d.mobs.find(m=>m.id===peerId),r=document.getElementById('worldCanvas').getBoundingClientRect();return {x:r.x+(m.x-Math.round(d.camera.x))*r.width/d.camera.width,y:r.y+(m.y-42-Math.round(d.camera.y))*r.height/d.camera.height};},PEER);
  await page.mouse.click(point.x,point.y);
 };
 const releaseFocus=async()=>{await page.waitForFunction(()=>MareGameSession.available&&MareGameSession.controlled&&!MareGameSession.busy&&!MareGameSession.pending);await page.evaluate(()=>{document.activeElement?.blur?.();return new Promise(resolve=>requestAnimationFrame(resolve));});};
 const combatReady=async label=>{
  const began=Date.now(),b=room.actors[SELF].battle;
  const server={attackClock:b.attackClock,actionLockRemaining:Math.max(0,(b.actionLockUntil||0)-began),pending:!!b.pending,skillJob:!!b.skillJob,fruitJob:!!b.fruit?.job,cooldowns:[...b.cooldowns]};
  const client=await page.evaluate(()=>{const d=__mareDiagnostics();return {actionLocked:d.testActionLocked,moveWorking:d.testMoveWorking,actionRemaining:Math.max(0,(d.testActionUntil||0)-d.testWorldTime),basic:!!d.combat,busy:MareGameSession.busy,pending:!!MareGameSession.pending};});
  // A confirmed command may still have a wind-up or a buffered visual lock.
  // Wait for those actual gates, rather than guessing from a fixed pause.
  await expect(()=>{const a=room.actors[SELF].battle;return !a.pending&&!a.skillJob&&!a.fruit?.job&&a.attackClock<=0&&(a.actionLockUntil||0)<=Date.now()&&(a.nextBasicAt||0)<=Date.now();},'previous authoritative action is still running');
  await page.waitForFunction(()=>{const d=__mareDiagnostics(),s=MareGameSession;return !d.testActionLocked&&!d.testMoveWorking&&s.available&&s.controlled&&!s.busy&&!s.pending;});
  await releaseFocus();readiness.push({label,matchId:room.id,server,client,waitedMs:Date.now()-began});
 };
 try{
  page.on('pageerror',error=>errors.push(error.message));page.on('console',message=>{if(message.type()==='error')void Promise.all(message.args().map(arg=>arg.evaluate(value=>value?.stack||String(value)))).then(parts=>errors.push((parts.length?parts.join('\n'):message.text())+' '+message.location().url));});
  page.on('response',response=>{if(response.status()>=400){httpErrors.push({status:response.status(),path:new URL(response.url()).pathname});if(/\.(?:js|json|zip|png|webp)(?:\?|$)/.test(response.url()))missing.push(new URL(response.url()).pathname);}});
  await context.addInitScript(()=>localStorage.setItem('mare-partida-save-v1','preserve-demo-duel'));
  await page.route('https://**/*',r=>r.abort());await page.route('**/v1/**',async route=>{try{await routeApi(route);}catch(error){errors.push('API fixture: '+error.stack);await route.fulfill({status:500,json:{error:'fixture_assertion_failed'}});}});
  await page.route(url,async route=>{const response=await route.fetch(),source=await response.text(),scripts='<link rel="stylesheet" href="/apps/account-client/game.css"><script defer src="/apps/account-client/game-session.js"></script><script defer src="/apps/account-client/game-ui.js"></script>';await route.fulfill({response,body:source.includes('account-client/game-session.js')?source:source.replace(/<script defer src="game\.js/,scripts+'<script defer src="game.js')});});
  await page.route('**/game.js*',async route=>{
   const response=await route.fetch(),source=await response.text();
   const instrumentation=String.raw`window.__duelQA={native:[],nativeMisses:[],prepared:[],muzzles:[],projectiles:[],fruit:[],images:[],pointer:[],intents:[]};
    document.addEventListener('pointerdown',event=>{__duelQA.pointer.push({target:event.target.id,tag:event.target.tagName,x:event.clientX,y:event.clientY,busy:MareGameSession.busy,pending:MareGameSession.pending,controlled:MareGameSession.controlled});if(__duelQA.pointer.length>40)__duelQA.pointer.shift();},true);
    const __duelCreate=MarePlayerVisual.create;MarePlayerVisual.create=options=>{const doll=__duelCreate(options),draw=doll.drawPeer;doll.drawPeer=(ctx,p,pose)=>{const painted=draw(ctx,p,pose),shown=doll.peerVisual().displayed.find(row=>row.id===p.id);if(pose.action!=='idle'&&!shown?.exact){__duelQA.nativeMisses.push({id:p.id,action:pose.action,direction:pose.direction,progress:pose.progress,painted,state:shown?.state,requested:shown?.requested?.action});if(__duelQA.nativeMisses.length>120)__duelQA.nativeMisses.shift();}if(painted&&shown?.exact){__duelQA.native.push({id:p.id,action:shown.requested.action,direction:shown.requested.direction,progress:pose.progress,exact:true});if(__duelQA.native.length>500)__duelQA.native.shift();}return painted;};const request=doll.requestWorldVisual;doll.requestWorldVisual=(player,pose,flags)=>{const entry=request(player,pose,flags);if(flags?.peer){const row={id:player.id,action:pose.action,direction:pose.direction,state:entry.state,at:performance.now()};__duelQA.prepared.push(row);entry.promise?.then(()=>{row.state=entry.state;row.elapsed=performance.now()-row.at;});}return entry;};const origin=doll.projectileOrigin;doll.projectileOrigin=(player,hero,pose,...rest)=>{const point=origin(player,hero,pose,...rest);__duelQA.muzzles.push({id:player?.id,hero:{x:hero.x,y:hero.y},direction:pose?.direction,point});if(__duelQA.muzzles.length>500)__duelQA.muzzles.shift();return point;};return doll;};
    const __duelRecordProjectile=(p,painted)=>{if(painted){__duelQA.projectiles.push({peerId:__duelQA.peerDrawingId||null,kind:p.kind,x:p.x,y:p.y,origin:p.origin,phase:p.phase});if(__duelQA.projectiles.length>500)__duelQA.projectiles.shift();}return painted;};
    const __duelProjectile=MareCombatVfx.drawProjectile;MareCombatVfx.drawProjectile=(ctx,p,...rest)=>__duelRecordProjectile(p,__duelProjectile(ctx,p,...rest));
    const __duelClassProjectile=MareClassWeaponVfx.projectile;MareClassWeaponVfx.projectile=(ctx,p,...rest)=>__duelRecordProjectile(p,__duelClassProjectile(ctx,p,...rest));
    if(window.MareDuelPeerCombat){const create=MareDuelPeerCombat.create;MareDuelPeerCombat.create=(...args)=>{const renderer=create(...args),draw=renderer.draw;renderer.draw=(ctx,peer,...rest)=>{__duelQA.peerDrawingId=peer.id;try{return draw(ctx,peer,...rest);}finally{__duelQA.peerDrawingId=null;}};return renderer;};}
    const __duelFruit=MarePeerFruitArt.draw;MarePeerFruitArt.draw=(ctx,v,actor,...rest)=>{const painted=__duelFruit(ctx,v,actor,...rest);if(v?.fruitId){__duelQA.fruit.push({id:actor.id,fruitId:v.fruitId});if(__duelQA.fruit.length>500)__duelQA.fruit.shift();}return painted;};
    const __duelImage=CanvasRenderingContext2D.prototype.drawImage;CanvasRenderingContext2D.prototype.drawImage=function(image,...args){const result=__duelImage.call(this,image,...args);if(image?.src?.includes('/assets/akuma/')||image?.src?.includes('/assets/skills-remake-v4/')){const name=new URL(image.src).pathname;if(!__duelQA.images.includes(name))__duelQA.images.push(name);}return result;};`+'\n';
   const diagnostics='window.__mareDiagnostics=()=>({';assert(source.includes(diagnostics));
   const observed=source.replace(diagnostics,diagnostics+'testArea:game?.area,testActionLocked:actionLocked(),testMoveWorking:onlineMoveWorking,testActionUntil:session?.onlineActionUntil,testWorldTime:world.time,');
   await route.fulfill({response,body:instrumentation+observed});
  });
  await page.goto(url);await page.waitForFunction(()=>window.MareGameSession?.controlled&&window.GameDuel?.invite&&window.__mareDiagnostics);
  const previousArea=await page.evaluate(()=>__mareDiagnostics().testArea);
  const skip=page.locator('[data-kaizoku-guide=skip]');if(await skip.isVisible())await skip.click();
  await page.evaluate(person=>GameDuel.invite(person),rival);
  await page.locator('#duelDialog input[name=allowPotions][value=false]').check();await page.locator('#duelDialog input[name=allowAkuma][value=true]').check();await page.locator('#duelDialog button[type=submit]').click();
  await expect(()=>outgoing.length===1,'outbound invitation was not submitted');assert.deepEqual(outgoing[0].rules,{allowPotions:false,allowAkuma:true});
  await page.locator('[data-duel-cancel]').click();await expect(()=>outgoing.length===0,'outbound invitation was not cancelled');
  incoming=[{id:INVITE,challenger:rival,target:character,rules:{allowPotions:visualOnly,allowAkuma:visualOnly},expiresAt:new Date(Date.now()+60000).toISOString()}];await load();await page.locator('[data-duel-accept]').click();
  await page.waitForFunction(()=>__mareDiagnostics().map.id==='dressrosa-colosseum'&&__mareDiagnostics().map.navigation.ready,null,{timeout:90000});
  await page.waitForFunction(()=>document.querySelector('#worldLoading')?.dataset.state==='ready',null,{timeout:90000});
  console.log('READY: accepted invitation and Dressrosa map.');
  for(const [allowPotions,allowAkuma] of visualOnly?[]:[[false,false],[true,false],[false,true],[true,true]]){
   if(round>1||allowPotions||allowAkuma){start({allowPotions,allowAkuma});await load();}
   await page.waitForFunction(r=>GameDuel.controls(MareGameSession.data.online).canAttack&&GameDuel.controls(MareGameSession.data.online).allowPotions===r.allowPotions&&GameDuel.controls(MareGameSession.data.online).allowAkuma===r.allowAkuma,{allowPotions,allowAkuma});
   const before=commands.length;await new Promise(resolve=>setTimeout(resolve,850));assert.equal(commands.length,before,'the duel remains idle without manual intent');assert.equal(await page.evaluate(()=>__mareDiagnostics().autoPlay),false);
   await page.evaluate(()=>document.getElementById('autoToggle').dispatchEvent(new MouseEvent('click',{bubbles:true})));
   assert(!commands.slice(before).some(c=>c.action==='battle.auto'&&c.payload.enabled),'auto is blocked even for dispatched button events');
   assert.equal(await page.locator('#skill1').isDisabled(),!allowAkuma);assert.equal(await page.locator('#usePotion').isDisabled(),!allowPotions);
   assert.equal(await page.locator('[data-duel-attack]').count(),0,'combat has no intermediate Attack HUD');
   let n=attacks();await combatReady('direct rival click');await clickRival();await expect(()=>attacks()===n+1,'a direct rival click starts the attack');
   await expect(()=>room.actors[SELF].battle.attackClock<=0&&room.actors[SELF].battle.actionLockUntil<=Date.now(),'attack did not complete');
   n=attacks();await combatReady('Space');await page.keyboard.press('Space');await expect(()=>attacks()===n+1,'Space manual attack');
   await page.evaluate(()=>document.body.dispatchEvent(new KeyboardEvent('keydown',{key:' ',repeat:true,bubbles:true})));await new Promise(resolve=>setTimeout(resolve,850));assert.equal(attacks(),n+1,'holding Space must not repeat attacks');
   await expect(()=>room.actors[SELF].battle.attackClock<=0&&room.actors[SELF].battle.actionLockUntil<=Date.now(),'attack animation still locked');
   await combatReady('rival click');
   n=attacks();await clickRival();await expect(()=>attacks()===n+1,'clicking the actual rival submits an attack');
   await expect(()=>room.actors[SELF].battle.actionLockUntil<=Date.now(),'canvas attack animation still locked');
   const skillCount=count('battle.skill');await combatReady('class shortcut');await page.keyboard.press('4');await expect(()=>count('battle.skill')===skillCount+1,'class skill remains available in all terms');await expect(()=>room.actors[SELF].battle.actionLockUntil<=Date.now(),'class animation still locked');
   const fruitCount=count('fruit.cast');
   if(allowAkuma){await combatReady('Akuma button');await page.locator('#skill1').click();await expect(()=>count('fruit.cast')===fruitCount+1,'allowed Akuma button');await expect(()=>room.actors[SELF].battle.actionLockUntil<=Date.now(),'fruit animation still locked');await combatReady('Akuma shortcut');await page.keyboard.press('2');await expect(()=>count('fruit.cast')===fruitCount+2,'allowed Akuma shortcut');}
   else{await page.evaluate(()=>document.getElementById('skill1').dispatchEvent(new MouseEvent('click',{bubbles:true})));await releaseFocus();await page.keyboard.press('1');assert.equal(count('fruit.cast'),fruitCount,'disabled Akuma cannot leave the browser');}
   const potionCount=count('potions.use');
   if(allowPotions){await page.locator('#usePotion').click();await expect(()=>count('potions.use')===potionCount+1,'allowed health potion button');await releaseFocus();room.actors[SELF].battle.potionReadyAt=0;room.actors[SELF].battle.energy=200;await load();await releaseFocus();await page.waitForFunction(()=>!document.getElementById('useManaPotion').disabled);await page.keyboard.press('e');await expect(()=>count('potions.use')===potionCount+2,'allowed mana potion shortcut');}
   else{await page.evaluate(()=>document.getElementById('usePotion').dispatchEvent(new MouseEvent('click',{bubbles:true})));await releaseFocus();await page.keyboard.press('q');await page.keyboard.press('e');assert.equal(count('potions.use'),potionCount,'disabled potions cannot leave the browser');}
   records.push({allowPotions,allowAkuma,manualAttacks:attacks(),classSkills:count('battle.skill'),fruitCasts:count('fruit.cast'),potions:count('potions.use')});console.log('PASS rules: '+JSON.stringify(records.at(-1)));
  }
  await combatReady('walking during a manual attack');
  const movementStart=navigation.length,attackStart=attacks(),origin={...room.actors[SELF].hero};
  // Actual keyboard handlers in one event turn: the arrow arrives while the
  // attack receipt is pending, then the session must send only fresh movement.
  await page.evaluate(()=>{
   for(const [type,key] of [['keydown',' '],['keyup',' '],['keydown','ArrowDown']])document.body.dispatchEvent(new KeyboardEvent(type,{key,bubbles:true}));
  });
  await expect(()=>attacks()===attackStart+1&&navigation.slice(movementStart).some(m=>m.action==='world.move'),'movement follows the pending manual attack');
  assert(navigation.slice(movementStart).some(m=>m.action==='world.move'&&m.duringAction),'movement must be accepted while attack preparation/recovery is active');
  await expect(()=>room.actors[SELF].hero.y>origin.y+5,'the authoritative actor walks during the strike');
  const walking=await page.evaluate(()=>new Promise(resolve=>{
   const samples=[],started=performance.now();
   function sample(at){
    const d=__mareDiagnostics(),previous=samples.at(-1);
    samples.push({at,x:d.hero.x,y:d.hero.y,walkable:d.walkable});
    if((previous&&d.hero.y>previous.y)||at-started>=2000)resolve(samples);
    else requestAnimationFrame(sample);
   }
   requestAnimationFrame(sample);
  }));
  assert(walking.some((p,i)=>i&&p.y>walking[i-1].y),'the displayed hero moves between server responses');
  assert(walking.every(p=>p.walkable),'walking stays on navigable ground');
  await page.evaluate(()=>document.body.dispatchEvent(new KeyboardEvent('keyup',{key:'ArrowDown',bubbles:true})));
  await expect(()=>navigation.slice(movementStart).some(m=>m.action==='world.stop'),'releasing the arrow sends stop');
  assert.equal(attacks(),attackStart+1,'navigation cannot enqueue repeated attacks');
  records.push({manualMovement:{commands:navigation.slice(movementStart),samples:walking}});
  Object.assign(room.actors[SELF].hero,{x:1536,y:1110});Object.assign(room.actors[PEER].hero,{x:1536,y:1270,direction:'back'});await load();
  await page.waitForFunction(id=>__duelQA.native.some(v=>v.id===id&&v.direction==='north'),PEER,{timeout:90000});await page.waitForFunction(()=>GameDuel.controls(MareGameSession.data.online).canAttack);
  room.actors[PEER].battle.attackClock=0;room.actors[PEER].battle.actionLockUntil=0;await page.evaluate(()=>{__duelQA.projectiles=[];__duelQA.fruit=[];__duelQA.images=[];});
  assert(D.act(room,PEER,{action:'duel.execute',payload:{op:'attack',targetId:SELF}},Date.now()).ok);
  await page.waitForFunction(id=>__duelQA.native.some(v=>v.id===id&&v.action==='attack'&&v.direction==='north'&&v.progress>0),PEER,{timeout:15000});
  const northAttack=await page.evaluate(id=>__duelQA.native.find(v=>v.id===id&&v.action==='attack'&&v.direction==='north'&&v.progress>0),PEER);
  await page.waitForFunction(id=>__duelQA.projectiles.some(v=>v.peerId===id&&v.kind==='gunner'),PEER,{timeout:15000});
  const northProjectile=await page.evaluate(id=>__duelQA.projectiles.find(v=>v.peerId===id&&v.kind==='gunner'),PEER),nativeMuzzle=await page.evaluate(id=>__duelQA.muzzles.find(v=>v.id===id&&v.point)||null,PEER);
  assert.deepEqual(northProjectile.origin,nativeMuzzle?{x:nativeMuzzle.point.x,y:nativeMuzzle.point.y}:{x:1549,y:1243},'native muzzle or the canonical local weapon offset');
  await expect(()=>room.actors[PEER].battle.actionLockUntil<=Date.now(),'remote attack did not release');assert(D.act(room,PEER,{action:'fruit.cast',payload:{key:'1'}},Date.now()).ok);
  await page.waitForFunction(id=>__duelQA.fruit.some(v=>v.id===id&&v.fruitId==='akuma_mera_mera')&&[MareRankSReworkData.fireFist.image,'assets/skills-remake-v4/mera-fire-fist48.webp'].some(src=>__duelQA.images.includes(new URL(src,location.href).pathname)),PEER,{timeout:15000});
  await page.screenshot({path:path.join(output,'duel-game-desktop.png')});
  const layouts=[];
  for(const viewport of [{width:390,height:844},{width:844,height:390}]){
   await page.setViewportSize(viewport);await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   layouts.push(await page.evaluate(()=>{
    const rect=selector=>{const e=document.querySelector(selector);if(!e||!e.getClientRects().length)return null;const r=e.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
    const hud=rect('#duelHud'),obstacles=['.hud-vitals','#hudActionBlock','#mainMenu','#floatingChat.hud-open','#chatCornerToggle:not(.is-open)'].map(selector=>({selector,rect:rect(selector)})).filter(o=>o.rect);
    return {viewport:{width:innerWidth,height:innerHeight},hud,obstacles,overlap:obstacles.filter(o=>hud.left<o.rect.right&&hud.right>o.rect.left&&hud.top<o.rect.bottom&&hud.bottom>o.rect.top).map(o=>o.selector)};
   }));
   await page.screenshot({path:path.join(output,viewport.width===390?'duel-game-mobile.png':'duel-game-landscape.png')});
  }
  for(const measured of layouts){assert(measured.hud.left>=0&&measured.hud.right<=measured.viewport.width&&measured.hud.top>=0&&measured.hud.bottom<=measured.viewport.height,'duel controls fit the viewport');assert.deepEqual(measured.overlap,[],'HUD cannot cover vitals, skills, navigation or chat');}
  await page.locator('[data-duel-leave]').click();await page.locator('[data-duel-confirm-leave]').click();
  await expect(()=>room===null,'surrender was not submitted');
  await page.waitForFunction(()=>__mareDiagnostics().scene==='lobby'&&__mareDiagnostics().map.id==='lobby'&&!GameDuel.active()&&document.getElementById('duelHud').hidden);
  const returned=await page.evaluate(()=>({area:__mareDiagnostics().testArea,map:__mareDiagnostics().map.id,scene:__mareDiagnostics().scene,duelActive:document.body.classList.contains('duel-active'),blocked:document.querySelectorAll('[data-duel-blocked]').length,reservedHud:document.documentElement.style.getPropertyValue('--duel-hud-height')}));
  assert.deepEqual(returned,{area:previousArea,map:'lobby',scene:'lobby',duelActive:false,blocked:0,reservedHud:''},'leaving restores the lobby and previous PvE area without duel controls or layout reservations');
  await page.screenshot({path:path.join(output,'duel-game-return.png')});
  assert.equal(await page.evaluate(()=>localStorage.getItem('mare-partida-save-v1')),'preserve-demo-duel');assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);assert.deepEqual([...new Set(missing)],[],'all requested production art/modules are available');
  fs.writeFileSync(path.join(output,'duel-game-report.json'),JSON.stringify({status:'passed',visualOnly,scope:'Production game and simulator; fixture authentication/transport, not authenticated E2E',records,northAttack,northProjectile,nativeMuzzle,layouts,returned,readiness,rejected,httpErrors,commands:commands.map(c=>({action:c.action,payload:c.payload})),visuals:await page.evaluate(()=>__duelQA)},null,2));
  console.log('PASS: invitation/acceptance, Dressrosa, '+(visualOnly?'targeted visuals':'four rule combinations and manual controls')+', remote north pose/projectile/fireFist, mobile/landscape, return to lobby and offline save.');
 }catch(error){
  await page.screenshot({path:path.join(output,'duel-game-failure.png')}).catch(()=>{});
  fs.writeFileSync(path.join(output,'duel-game-failure.json'),JSON.stringify({error:error.stack,errors,missing,unexpected,records,readiness,rejected,httpErrors,commands:commands.map(c=>({action:c.action,payload:c.payload})),browser:await page.evaluate(()=>({diagnostics:window.__mareDiagnostics?.(),duel:window.MareGameSession?.data?.online.duel,visuals:window.__duelQA})).catch(()=>null)},null,2));throw error;
 }finally{clearInterval(timer);await context.close();await browser.close();await host.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
