// Disposable loopback fixture. Measures real HTTP + PostgreSQL, not browser FPS.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomUUID,createHash} from 'node:crypto';
import {monitorEventLoopDelay} from 'node:perf_hooks';
import {readFile,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {authDatabase} from '../../tests/integration/auth-support.mjs';
import {openScheduledFixture} from '../../tests/integration/weekly-boss-schedule-support.mjs';
import {createHttpServer} from '../../apps/game-server/src/http.js';
import {createAuthHandler} from '../../apps/game-server/src/auth/routes.js';
import {tickWeeklyBosses} from '../../apps/game-server/src/characters/weekly-boss-worker.js';
import {openDailySwords} from '../../apps/game-server/src/characters/daily-sword-event.js';
import {readBattle,storeBattle} from '../../apps/game-server/src/characters/battle.js';
import {readWorld,storeWorld} from '../../apps/game-server/src/characters/world.js';

const scenario=process.env.MARE_SHARED_LOAD_SCENARIO??'weekly';
assert(['weekly','swords','weekly-projection'].includes(scenario));
const starterClass=process.env.MARE_SHARED_LOAD_CLASS??'sword';
assert(['sword','gunner'].includes(starterClass));
assert(!process.env.MARE_LOAD_TARGET,'This fixture never accepts an external target');
const counts=(process.env.MARE_SHARED_LOAD_COUNTS??'1,10,16').split(',').map(Number);
assert(counts.length&&counts.every(n=>Number.isSafeInteger(n)&&n>0&&n<=100));
const seconds=Number(process.env.MARE_SHARED_LOAD_SECONDS??10);
assert(Number.isFinite(seconds)&&seconds>=5&&seconds<=60);
const period=750; // The foreground game-client read period, with one request in flight per client.
const sleep=(ms:number)=>new Promise(resolve=>setTimeout(resolve,Math.max(0,ms)));
const percentile=(values:number[],p:number)=>values.length?[...values].sort((a,b)=>a-b)[Math.min(values.length-1,Math.ceil(values.length*p)-1)]!:0;
const stats=(values:number[])=>({p50:+percentile(values,.5).toFixed(2),p95:+percentile(values,.95).toFixed(2),p99:+percentile(values,.99).toFixed(2),max:+Math.max(0,...values).toFixed(2)});
const reports:any[]=[];
const runtimeFiles=['apps/game-server/src/auth/service.ts','apps/game-server/src/characters/weekly-boss.ts','apps/game-server/src/characters/weekly-boss-worker.ts','apps/game-server/src/characters/combat-inputs.ts','apps/game-server/src/characters/peer-appearance.ts','apps/game-server/src/characters/world.ts','world-battle.cjs','fruit-visuals.cjs','weekly-boss-battle.cjs','weekly-boss-rules.cjs','daily-sword-battle.cjs','akainu-combat.js','weekly-admirals.js'];
const runtimeHash=async(file:string)=>{
 try{return createHash('sha256').update(await readFile(file)).digest('hex');}
 catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return null;throw error;}
};
const provenance={head:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),dirtyRuntime:!!execFileSync('git',['diff','--name-only','HEAD','--',...runtimeFiles],{encoding:'utf8'}).trim(),runtimeSha256:Object.fromEntries(await Promise.all(runtimeFiles.map(async file=>[file,await runtimeHash(file)])))};
Object.assign(provenance,{runnerSha256:createHash('sha256').update(await readFile(new URL(import.meta.url))).digest('hex')});

async function actor(f:any,index:number){
 const login=await f.service.login(`shared-${index}-${randomUUID()}@example.invalid`,'fixture');
 const character=await f.service.createCharacter(login.token,{name:`Load ${index}`,classId:starterClass,factionId:'pirate'});
 const control=await f.service.acquireControl(login.token,character.id);
 let version=(await f.service.characterState(login.token,character.id)).version;
 const command=async(action:string,payload:unknown={})=>{
  const result=await f.service.command(login.token,character.id,{requestId:randomUUID(),expectedVersion:version,action,payload,control});
  version=result.state.version;return result;
 };
 for(const action of ['items.initialize','world.initialize','battle.start'])await command(action);
 const initialized=await f.service.onlineState(login.token,character.id),weapon=initialized.originalInventory?.equipment?.weapon?.def;
 assert.equal(weapon,starterClass==='gunner'?4:0,'the measured actor must keep its ordinary starter weapon');
 version=initialized.state.version;
 return {id:character.id,login,control,command,weapon};
}

// This path is explicit fixture injection, never a successful public admission.
// It is used ONLY to profile presentation above the existing weekly-boss cap;
// the authoritative worker is disabled and the report says so.
async function syntheticMember(f:any,player:any,event:any){
 const client=await f.pool.connect();
 try{
  await client.query('BEGIN');
  const at=(await client.query('SELECT clock_timestamp() now')).rows[0].now;
  const battle=await readBattle(client,player.id),world=await readWorld(client,player.id,at);
  await client.query('INSERT INTO mare_game.weekly_boss_members(character_id,event_id,control_epoch,return_world,return_battle) VALUES($1,$2,$3,$4,$5)',[player.id,event.id,player.control.epoch,world,battle]);
  Object.assign(battle,{area:event.map_id,weeklyBossInstanceId:event.id,weeklyBossTest:false,mobs:event.simulation.mobs,auto:false});
  await storeBattle(client,player.id,battle,false);
  await storeWorld(client,player.id,{...world!,mapId:event.map_id,area:event.map_id,position:{...event.config.entry},path:[],speed:0,direction:'back',serverNow:at.toISOString(),motionUntil:at.toISOString()});
  await client.query('UPDATE mare_game.character_battles SET tick_at=$2,control_epoch=$3 WHERE character_id=$1',[player.id,at,player.control.epoch]);
  await client.query('COMMIT');
 }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}

for(const count of counts)await authDatabase(async f=>{
 const setupStart=performance.now(),players:any[]=[];
 for(let first=0;first<count;first+=4)players.push(...await Promise.all(Array.from({length:Math.min(4,count-first)},(_,i)=>actor(f,first+i))));
 const admin=players[0]!,account=(await f.service.me(admin.login.token)).account.id;
 await f.pool.query('INSERT INTO mare_game.weekly_boss_operators(account_id,slot) VALUES($1,1)',[account]);
 let eventId:string;
 if(scenario==='swords'){
  const client=await f.pool.connect();
  try{
   await client.query('BEGIN');
   const event=await openDailySwords(client,admin.id,new Date('2026-12-01T23:12:00Z'));eventId=event.id;
   await client.query("UPDATE mare_game.weekly_boss_events SET opened_at=clock_timestamp()-interval '1 minute',closes_at=clock_timestamp()+interval '10 minutes' WHERE id=$1",[eventId]);
   await client.query('COMMIT');
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
 }else{
  const config={mapId:'marineford',spawn:{x:1536,y:1280},entry:{x:1536,y:1824},maxPlayers:16,minLevel:1,durationMinutes:60,balanceApproved:true,
   profile:{hp:10000,attack:50,defense:0,magicDefense:0,speed:80,reach:65,attackSec:2,aoeCooldown:8,aoeRadius:120,aoeWindup:1,aoeMultiplier:1.6,level:50,leash:700}};
  await admin.command('weeklyBoss.execute',{op:'configure',bossId:'akainu',revision:1,config});
  eventId=await openScheduledFixture(f.pool,'akainu');
 }
 const event=(await f.pool.query('SELECT * FROM mare_game.weekly_boss_events WHERE id=$1',[eventId])).rows[0];
 const admissionMs:number[]=[];let admitted=0,injected=0,admissionError:string|null=null;
 for(const player of players){
  const start=performance.now();
  try{await player.command('weeklyBoss.execute',{op:'join',eventId});admitted++;}
  catch(error){
   admissionError=(error as any).code??String(error);
   if(scenario==='weekly-projection'&&admissionError==='weekly_boss_full'){await syntheticMember(f,player,event);injected++;}
   else{reports.push({scenario,clients:count,admitted,injected,admissionError,measured:false});return;}
  }
  admissionMs.push(performance.now()-start);
 }
 const workerEnabled=scenario!=='weekly-projection';
 // Only the fixture's HP/attack values prevent the tiny starter characters
 // from ending the measurement. The real cadence, skills and damage code run.
 const boss=event.simulation.mobs[0];boss.hp=boss.maxHP=boss.profile.hp=1e9;boss.attack=boss.profile.attack=1;
 await f.pool.query('UPDATE mare_game.weekly_boss_events SET simulation=$2,tick_at=clock_timestamp() WHERE id=$1',[eventId,event.simulation]);
 await f.pool.query("UPDATE mare_game.app_sessions SET provider_valid_until=clock_timestamp()+interval '20 minutes',idle_expires_at=clock_timestamp()+interval '20 minutes'");
 await f.pool.query("UPDATE mare_game.character_control SET expires_at=clock_timestamp()+interval '20 minutes'");
 if(workerEnabled)for(const [index,player] of players.entries()){
  // Start the measured fight in range; admission itself was measured above.
  await f.pool.query("UPDATE mare_game.character_world SET x=$2,y=$3,path='[]',speed=0 WHERE character_id=$1",[player.id,boss.x+(index%4)*8,boss.y+40+Math.floor(index/4)%4*4]);
  await player.command('battle.auto',{enabled:true});
 }
 const handler=createAuthHandler({service:f.service,vault:f.vault,origin:'https://localhost:9443',cookieSeconds:3600,trustedProxyIp:'127.0.0.1'});
 const server=createHttpServer({isReady:async()=>true,handle:handler});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const base=`http://127.0.0.1:${(server.address() as any).port}`;
 const times:number[]=[],bytes:number[]=[],ages:number[]=[],workerMs:number[]=[],statuses:Record<string,number>={};
 const peerIds=new Set(players.map(p=>p.id));
 let malformed=0,poseFrames=0,northPoseFrames=0,workerRuns=0,workerAdvanced=0,workerFailed=0,workerSkipped=0,missedPeriods=0,stopping=false,workerFlight:Promise<void>|undefined;
 const receivedNorthAttacks=new Set<string>();
 const tick=()=>{
  if(stopping||!workerEnabled)return;if(workerFlight){workerSkipped++;return;}
  workerFlight=(async()=>{
   const start=performance.now();workerRuns++;
   try{
    const before=(await f.pool.query('SELECT tick_at FROM mare_game.weekly_boss_events WHERE id=$1',[eventId])).rows[0].tick_at.getTime();
    await tickWeeklyBosses(f.pool);
    const after=(await f.pool.query('SELECT tick_at FROM mare_game.weekly_boss_events WHERE id=$1',[eventId])).rows[0].tick_at.getTime();
    if(after>before)workerAdvanced++;
   }catch{workerFailed++;}finally{workerMs.push(performance.now()-start);}
  })().finally(()=>{workerFlight=undefined;});
 };
 const frame=async(index:number,record=true)=>{
  const player=players[index]!,start=performance.now();
  const response=await fetch(`${base}/v1/characters/${player.id}/frame`,{headers:{cookie:`__Host-mare_session=${player.login.token}`,'x-mare-client-ip':`10.77.0.${index+1}`},signal:AbortSignal.timeout(15000)});
  const body=await response.text(),elapsed=performance.now()-start;
  if(record){statuses[response.status]=(statuses[response.status]??0)+1;times.push(elapsed);bytes.push(Buffer.byteLength(body));}
  if(response.ok){
   const value=JSON.parse(body),peers=value.weeklyBoss?.peers??[];
   if(value.characterId!==player.id||peers.length!==count||peers.some((p:any)=>!peerIds.has(p.id)))malformed++;
   if(record&&Number.isFinite(value.simulationAgeMs))ages.push(value.simulationAgeMs);
   if(record&&peers.some((p:any)=>p.attackPose||p.attackPoses?.length))poseFrames++;
   if(record){
    let north=false;
    for(const peer of peers)for(const pose of [peer.attackPose,...(peer.attackPoses??[])].filter(Boolean))if(['back','north'].includes(pose.direction)){
     north=true;receivedNorthAttacks.add(peer.id+':'+pose.startedAt);
    }
    if(north)northPoseFrames++;
   }
  }
  return elapsed;
 };
 const firstFrameMs=await frame(0,false),warmFrameMs=await frame(0,false),setupMs=performance.now()-setupStart;
 const staged=(await f.pool.query('SELECT clock_timestamp() now,tick_at FROM mare_game.weekly_boss_events WHERE id=$1',[eventId])).rows[0];
 const staging={beforeMeasurementTickAgeMs:staged.now.getTime()-staged.tick_at.getTime(),alignedAfterSetup:workerEnabled};
 if(workerEnabled){
  // There is no worker during fixture construction. Start its clock only after
  // every admitted actor is positioned/activated and both warm reads finish;
  // otherwise the real >2s pause guard can cancel auto before measurement.
  await f.pool.query('UPDATE mare_game.weekly_boss_events SET tick_at=$2 WHERE id=$1',[eventId,staged.now]);
  await f.pool.query('UPDATE mare_game.character_battles SET tick_at=$2 WHERE character_id=ANY($1::uuid[])',[players.map(p=>p.id),staged.now]);
 }
 const loopDelay=monitorEventLoopDelay({resolution:10});loopDelay.enable();
 const memoryBefore=process.memoryUsage().rss,cpu=process.cpuUsage(),start=performance.now(),end=start+seconds*1000;
 const timer=setInterval(tick,100);tick();
 try{
  await Promise.all(players.map(async(_,index)=>{
   let next=start+index*period/count;
   while(next<end){
    await sleep(next-performance.now());if(performance.now()>=end)break;
    try{await frame(index);}catch{statuses.network=(statuses.network??0)+1;}
    next+=period;
    if(performance.now()-next>period){const missed=Math.floor((performance.now()-next)/period);missedPeriods+=missed;next+=missed*period;}
   }
  }));
  await sleep(end-performance.now());
  stopping=true;clearInterval(timer);await workerFlight;loopDelay.disable();
  const elapsed=performance.now()-start,cpuUsed=process.cpuUsage(cpu);
  const activity=(await f.pool.query("SELECT count(*)::int total,count(*) FILTER(WHERE (simulation->>'hp')::float8>0)::int alive,count(*) FILTER(WHERE simulation->>'auto'='true')::int auto,sum(COALESCE((simulation->'metrics'->>'damage')::float8,0)) damage,max((simulation->>'seq')::int) max_sequence,min((simulation->'metrics'->>'seconds')::float8) min_seconds,max((simulation->'metrics'->>'seconds')::float8) max_seconds FROM mare_game.character_battles WHERE character_id=ANY($1::uuid[])",[players.map(p=>p.id)])).rows[0];
  const firstBattle=(await f.pool.query('SELECT simulation FROM mare_game.character_battles WHERE character_id=$1',[players[0].id])).rows[0].simulation;
  activity.sample={auto:firstBattle.auto,pending:!!firstBattle.pending,attackEvents:firstBattle.events.filter((e:any)=>e.type==='attack').length,damageEvents:firstBattle.events.filter((e:any)=>e.type==='damage').length};
  const rewards=(await f.pool.query('SELECT count(*)::int n FROM mare_game.weekly_boss_victories WHERE event_id=$1',[eventId])).rows[0].n;
  assert.equal(rewards,0,'the fixture must not mint victory rewards');
  const report={scenario,clients:count,admitted,injected,admissionError,workerEnabled,measured:true,fixture:{starterClass:'sword',bossHp:1e9,bossAttack:1,placedInMeleeRange:workerEnabled},setupMs:+setupMs.toFixed(2),admissionMs:stats(admissionMs),firstFrameMs:+firstFrameMs.toFixed(2),warmFrameMs:+warmFrameMs.toFixed(2),durationSeconds:+(elapsed/1000).toFixed(2),pollPeriodMs:period,requests:times.length,statuses,malformed,poseFrames,missedPeriods,httpMs:stats(times),payloadBytes:stats(bytes),bytesPerSecond:Math.round(bytes.reduce((sum,n)=>sum+n,0)*1000/elapsed),simulationAgeMs:stats(ages),worker:{runs:workerRuns,advanced:workerAdvanced,failed:workerFailed,skipped:workerSkipped,ms:stats(workerMs)},activity,eventLoopMs:{p95:+(loopDelay.percentile(95)/1e6).toFixed(2),p99:+(loopDelay.percentile(99)/1e6).toFixed(2)},rssMiB:{before:+(memoryBefore/1048576).toFixed(2),after:+(process.memoryUsage().rss/1048576).toFixed(2)},cpuCorePercent:Math.round((cpuUsed.user+cpuUsed.system)/elapsed/10),budget:{httpP95Ms:250,simulationAgeP95Ms:1000},withinBudget:percentile(times,.95)<=250&&(!workerEnabled||percentile(ages,.95)<=1000),correct:malformed===0&&workerFailed===0&&(!workerEnabled||activity.damage>0)&&Object.keys(statuses).every(status=>status==='200')};
  Object.assign(report,{staging,sustainedCombat:workerEnabled?activity.auto===count&&activity.min_seconds>=elapsed/1000*.7:null,northPoseFrames,distinctReceivedNorthAttacks:receivedNorthAttacks.size});
  report.fixture.starterClass=starterClass;
  Object.assign(report.fixture,{weapon:players[0].weapon});
  reports.push(report);console.log(JSON.stringify(report));
 }finally{stopping=true;clearInterval(timer);await workerFlight;loopDelay.disable();server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));}
});
const report={label:process.env.MARE_SHARED_LOAD_LABEL??'working-tree',revision:provenance.head,provenance,node:process.version,platform:process.platform,kind:'real loopback HTTP clients and PostgreSQL; no rendered browser',executionModel:'HTTP client generators, request handler and tickWeeklyBosses share one Node process; CPU includes the generator and does not model production worker threads',reports};
if(process.env.MARE_SHARED_LOAD_REPORT){assert.match(process.env.MARE_SHARED_LOAD_REPORT,/^(tmp|infra[\\/]local)[\\/][\w\\/.-]+\.json$/);await writeFile(process.env.MARE_SHARED_LOAD_REPORT,JSON.stringify(report,null,2)+'\n');}
console.log(JSON.stringify(report));
if(reports.some(r=>r.measured&&(!r.correct||r.sustainedCombat===false)))process.exitCode=2;
