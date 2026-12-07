import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createHash,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {authDatabase} from './integration/auth-support.mjs';
import {createHttpServer} from '../apps/game-server/src/http.js';
import {createAuthHandler} from '../apps/game-server/src/auth/routes.js';
import {warmWorldCatalog} from '../apps/game-server/src/world-warmup.js';
import {createDevGateway} from '../tools/dev-gateway.mjs';
import {tickWeeklyBosses} from '../apps/game-server/src/characters/weekly-boss-worker.js';

// Authenticated HTTP and authoritative PostgreSQL combat with the production
// compositor in two small pages. This deliberately does not claim full-game UI.
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const {fixtureHTML}=require('./online-firearm-observers-browser.cjs');
const {installAuthenticatedWeeklyVisual}=require('./helpers/weekly-authenticated-visual.cjs');
const out=resolve(process.env.MARE_QA_DIR||'tmp/weekly-firearm-authenticated');
const origin='https://localhost:9446';await mkdir(out,{recursive:true});
declare global {var MareGameSession:any;var weeklyAuthenticatedVisualQA:any;}

await authDatabase(async f=>{
 const actors:any[]=[];
 for(const [index,role]of ['owner','observer'].entries()){
  const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
  const character=await f.service.createCharacter(login.token,{name:role==='owner'?'Mosquete autenticado':'Observador autenticado',classId:'gunner',factionId:'pirate'});
  await f.pool.query('INSERT INTO mare_game.weekly_boss_operators(account_id,slot) VALUES($1,$2)',[(await f.service.me(login.token)).account.id,index+1]);
  actors.push({role,login,id:character.id});
 }
 const ownerId=actors[0].id,html:Record<string,string>={};
 const publishedIndex=await readFile('dist/index.html','utf8');
 const publishedScripts=new Map([...publishedIndex.matchAll(/<script[^>]* src="([^"]+)"/g)].map(match=>[match[1]!.split('?')[0]!,match[1]!]));
 for(const role of ['owner','observer']){
  const scripts=`<script src="/online/game-session.js"></script><script>(${installAuthenticatedWeeklyVisual.toString()})(${JSON.stringify(role)},async()=>{const session=MareGameSession;const frame=await session.api('/v1/characters/'+session.data.character.id+'/frame');const player=frame.weeklyBoss?.peers.find(p=>p.id===${JSON.stringify(ownerId)});return {player,attackPoses:player?.attackPoses,impacts:player?.impacts,serverNow:frame.serverNow,protocol:frame.protocol,version:frame.version};},{ownerId:${JSON.stringify(ownerId)}});</script>`;
  html[role]=(await fixtureHTML(role,{install:false})).replace(/<script src="\/([^"]+)"><\/script>/g,(_tag:string,src:string)=>{
   if(src==='apps/account-client/game-ui.js')return '<script src="/online/game-ui.js"></script>';
   const published=publishedScripts.get(src.split('?')[0]!);
   return published?'<script src="/'+published+'"></script>':'';
  }).replace('</html>',scripts+'</html>');
 }
 warmWorldCatalog();
 const api=createHttpServer({isReady:async()=>true,handle:createAuthHandler({service:f.service,vault:f.vault,origin,cookieSeconds:3600})});
 api.listen(0,'127.0.0.1');await once(api,'listening');
 const gateway=createDevGateway({key:await readFile('infra/local/localhost.key','utf8'),cert:await readFile('infra/local/localhost.crt','utf8'),staticRoot:resolve('dist'),onlineRoot:resolve('apps/account-client'),upstream:new URL('http://127.0.0.1:'+(api.address() as any).port)});
 const serve=gateway.listeners('request')[0]!;gateway.removeListener('request',serve as any);
 gateway.on('request',(request,response)=>{const role=request.url==='/__owner'?'owner':request.url==='/__observer'?'observer':null;if(role){response.writeHead(200,{'content-type':'text/html; charset=utf-8'}).end(html[role]);return;}(serve as any)(request,response);});
 gateway.listen(9446,'127.0.0.1');await once(gateway,'listening');
 const errors:string[]=[],workerErrors:string[]=[],missing:string[]=[],pages:any[]=[],contexts:any[]=[];
 let browser:any,flight:Promise<unknown>|null=null,worker:ReturnType<typeof setInterval>|undefined;
 const command=(page:any,action:string,payload:unknown={})=>page.evaluate(async({action,payload}:any)=>MareGameSession.command(action,payload),{action,payload});
 const read=(page:any)=>page.evaluate(()=>MareGameSession.read());
 const renewals:ReturnType<typeof setInterval>[]=[];
 try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox']});
  for(const actor of actors){
   const context=await browser.newContext({viewport:{width:1000,height:820},ignoreHTTPSErrors:true});contexts.push(context);
   await context.addCookies([{name:'__Host-mare_session',value:actor.login.token,url:origin,httpOnly:true,secure:true,sameSite:'Strict'}]);
   await context.addInitScript(()=>localStorage.setItem('mare-partida-save-v1','sentinel-authenticated-firearm'));
   const page=await context.newPage();pages.push(page);page.setDefaultTimeout(90000);
   page.on('pageerror',(error:any)=>errors.push(error.message));
   page.on('response',(response:any)=>{if(response.status()>=400)missing.push(new URL(response.url()).pathname+':'+response.status());});
   await page.route('**/*',(route:any)=>route.request().url().startsWith(origin+'/')||route.request().url().startsWith('data:')?route.continue():route.abort());
   await page.goto(origin+'/__'+actor.role);
   await page.evaluate(async()=>{await MareGameSession.load();await MareGameSession.acquire();});
   for(const action of ['items.initialize','world.initialize','battle.start'])await command(page,action);
   renewals.push(setInterval(()=>{void page.evaluate(()=>MareGameSession.renew(false)).catch((error:any)=>errors.push('renew: '+error.message));},5000));
  }
  const [owner,observer]=pages;
  await command(owner,'weeklyBoss.execute',{op:'configure',bossId:'akainu',revision:1,config:{mapId:'marineford',spawn:{x:600,y:600},entry:{x:790,y:600},maxPlayers:4,minLevel:1,durationMinutes:60,balanceApproved:true,profile:{hp:10000,attack:2,defense:0,magicDefense:0,speed:75,reach:65,attackSec:2,aoeCooldown:8,aoeRadius:120,aoeWindup:1,aoeMultiplier:1.6,level:50,leash:600}}});
  await command(owner,'weeklyBoss.execute',{op:'test',bossId:'akainu'});await read(owner);
  const eventId=await owner.evaluate(()=>MareGameSession.data.online.weeklyBoss.current.id);
  await command(observer,'weeklyBoss.execute',{op:'join',eventId});await Promise.all(pages.map(read));
  const room=(await f.pool.query('SELECT simulation FROM mare_game.weekly_boss_events WHERE id=$1',[eventId])).rows[0].simulation;
  room.mobs[0].attack=room.mobs[0].profile.attack=1;
  await f.pool.query('UPDATE mare_game.weekly_boss_events SET simulation=$2 WHERE id=$1',[eventId,room]);
  // Run the real worker while assets warm, then issue the target command. A
  // fixture with no worker during preparation would trigger its >2s pause guard.
  worker=setInterval(()=>{if(!flight)flight=tickWeeklyBosses(f.pool).catch(error=>workerErrors.push(error.message)).finally(()=>{flight=null;});},120);
  await Promise.all(pages.map(page=>page.evaluate(()=>weeklyAuthenticatedVisualQA.start())));
  const boss=(await f.pool.query('SELECT simulation FROM mare_game.weekly_boss_events WHERE id=$1',[eventId])).rows[0].simulation.mobs[0];
  await f.pool.query("UPDATE mare_game.character_world SET x=$2,y=$3,path='[]',speed=0 WHERE character_id=$1",[ownerId,boss.x,boss.y+170]);
  await read(owner);await command(owner,'battle.target',{targetId:boss.id});
  const summaries=()=>Promise.all(pages.map(page=>page.evaluate(()=>weeklyAuthenticatedVisualQA.summary())));
  async function commonShots(count:number,exclude:string[]=[]){
   const deadline=Date.now()+60000;
   while(Date.now()<deadline){
    const [a,b]=await summaries();assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
    const keys=Object.keys(a.captures).filter(key=>b.captures[key]&&!exclude.includes(key));
    if(keys.length>=count)return {keys:keys.slice(0,count),a,b};
    await owner.waitForTimeout(200);
   }
   throw Error('The two authenticated clients did not draw enough matching confirmed north attacks');
  }
  const first=await commonShots(2),records:any[]=[];
  async function record(result:any,phase:string){
   for(const key of result.keys){
    const a=result.a.captures[key],b=result.b.captures[key];
    assert.equal(a.png,b.png,'same server attack at phase .42 must have identical local and observed pixels');
    assert.deepEqual(a.equipment,b.equipment);assert.equal(a.equipment.weapon.def,4);assert.equal(a.equipment.coat.def,6);
    assert.deepEqual(a.appearance96,b.appearance96);assert.equal(a.startedAt,b.startedAt);
    const filename=`${phase}-${key}`;
    for(const [side,capture]of [['local',a],['observer',b]] as const)await writeFile(resolve(out,filename+'-'+side+'.png'),Buffer.from(capture.png.split(',')[1],'base64'));
    records.push({phase,startedAt:a.startedAt,duration:a.duration,direction:a.direction,normalizedProgress:a.normalizedProgress,pixelCount:a.pixelCount,sha256:createHash('sha256').update(Buffer.from(a.png.split(',')[1],'base64')).digest('hex')});
   }
  }
  await record(first,'before-reload');
  clearInterval(renewals[1]);await observer.evaluate(()=>weeklyAuthenticatedVisualQA.stop());
  await observer.reload();
  // A fresh document must explicitly resume its existing live lease with the
  // server's current epoch, exactly as the shipped control-takeover action does.
  await observer.evaluate(async()=>{await MareGameSession.load();await MareGameSession.acquire(true);});
  renewals[1]=setInterval(()=>{void observer.evaluate(()=>MareGameSession.renew(false)).catch((error:any)=>errors.push('renew: '+error.message));},5000);
  assert.equal(await observer.evaluate(()=>MareGameSession.data.online.weeklyBoss.current.id),eventId);
  await command(observer,'weeklyBoss.execute',{op:'leave'});await read(observer);assert.equal(await observer.evaluate(()=>MareGameSession.data.online.weeklyBoss.current),null);
  await command(observer,'weeklyBoss.execute',{op:'join',eventId});await read(observer);
  await observer.evaluate(()=>weeklyAuthenticatedVisualQA.start());
  await record(await commonShots(1,first.keys),'after-reentry');
  const damage=Number((await f.pool.query("SELECT simulation->'metrics'->>'damage' damage FROM mare_game.character_battles WHERE character_id=$1",[ownerId])).rows[0].damage);
  assert(damage>0,'the authoritative combat worker must confirm real damage');
  for(const [index,page]of pages.entries()){
   assert.equal(await page.evaluate(()=>localStorage.getItem('mare-partida-save-v1')),'sentinel-authenticated-firearm');
   await page.screenshot({path:resolve(out,index===0?'authenticated-owner.png':'authenticated-observer.png')});
  }
  assert.deepEqual(errors,[]);assert.deepEqual(workerErrors,[]);assert.deepEqual(missing,[]);
  const final=await summaries();
  await writeFile(resolve(out,'report.json'),JSON.stringify({passed:true,scope:'Two isolated Chromium contexts, real authenticated HTTP, production compositor, authoritative local PostgreSQL combat; small component pages, not full-game UI',accounts:2,weapon:4,coat:6,damage,reloaded:true,leftAndReentered:true,records,clients:final.map(({captures,...summary}:any)=>summary),errors,workerErrors,missing},null,2)+'\n');
  console.log('Authenticated weekly firearm passed: '+records.length+' matching real north attacks, including after observer reload/reentry.');
 }catch(error){
  const state=await Promise.all(pages.map(page=>page.evaluate(()=>weeklyAuthenticatedVisualQA.summary()).catch(()=>null)));
  await writeFile(resolve(out,'failure.json'),JSON.stringify({error:String(error),errors,workerErrors,missing,state},null,2)+'\n');throw error;
 }finally{
  clearInterval(worker);for(const renewal of renewals)clearInterval(renewal);if(flight)await flight;
  await browser?.close();gateway.closeAllConnections();await new Promise<void>(done=>gateway.close(()=>done()));api.closeAllConnections();await new Promise<void>(done=>api.close(()=>done()));
 }
});
