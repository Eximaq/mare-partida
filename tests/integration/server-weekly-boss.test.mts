import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {itemTradeRestriction} from '../../apps/game-server/src/characters/item-negotiability.js';
import {authDatabase} from './auth-support.mjs';
import {authHttpDatabase} from './online-http-support.mjs';
import {openScheduledFixture} from './weekly-boss-schedule-support.mjs';
async function actor(f:any){
 const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
 const c=await f.service.createCharacter(login.token,{name:'Weekly '+randomUUID().slice(0,8),classId:'sword',factionId:'pirate'});
 const lease=await f.service.acquireControl(login.token,c.id),read=()=>f.service.onlineState(login.token,c.id);
 const input=async(action:string,payload:any={})=>({requestId:randomUUID(),expectedVersion:(await read()).state.version,action,payload,control:{epoch:lease.epoch,token:lease.token}});
 const send=(v:any)=>f.service.command(login.token,c.id,v),doit=async(action:string,payload:any={})=>send(await input(action,payload));
 for(const action of ['items.initialize','world.initialize','battle.start'])await doit(action);
 return {c,login,lease,read,input,send,doit,event:(p:any)=>doit('weeklyBoss.execute',p)};
}
async function operator(f:any,a:any,slot:number){
 const r=await f.pool.query("SELECT to_regclass('mare_game.weekly_boss_operators') present");assert(r.rows[0].present,'weekly boss operator storage must exist');
 const account=(await f.service.me(a.login.token)).account.id;
 await f.pool.query('INSERT INTO mare_game.weekly_boss_operators(account_id,slot) VALUES($1,$2)',[account,slot]);return account;
}
const config={mapId:'marineford',spawn:{x:600,y:600},entry:{x:760,y:600},maxPlayers:4,minLevel:1,durationMinutes:60,balanceApproved:true,profile:{hp:10000,attack:50,defense:0,magicDefense:0,speed:80,reach:65,attackSec:2,aoeCooldown:8,aoeRadius:120,aoeWindup:1,aoeMultiplier:1.6,level:50,leash:480}};
test('weekly boss is disabled and ordinary accounts cannot activate or test it',async()=>authDatabase(async f=>{
 const a=await actor(f),v=await a.read();assert(v.weeklyBoss,'weekly boss projection must exist');assert.equal(v.weeklyBoss.canManage,false);assert.equal(v.weeklyBoss.current,null);assert.equal(v.weeklyBoss.events.length,0);assert(!v.battle.mobs.some((m:any)=>m.weeklyBossId));
 await assert.rejects(a.event({op:'test'}),{code:'weekly_boss_operator_required'});
 await assert.rejects(a.event({op:'activate',revision:1}),{code:'weekly_boss_operator_required'});
}));
test('official activation rejects a blocked Marineford spawn even for an authorized operator',async()=>authDatabase(async f=>{
 const a=await actor(f);await operator(f,a,1);const r=await a.event({op:'configure',revision:1,config});assert.equal(r.weeklyBoss.revision,2);
 await assert.rejects(a.event({op:'activate',revision:2}),{code:'weekly_boss_spawn_blocked'});
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.weekly_boss_events')).rows[0].n,0);
}));
test('a scheduled browser fixture keeps the live clock and produces a real area attack',async()=>authDatabase(async f=>{
 const a=await actor(f);await operator(f,a,1);
 // Use a high-level fighter so the fixed basic hits do not end the encounter before the AoE.
 await f.pool.query('UPDATE mare_game.character_progression SET level=180 WHERE character_id=$1',[a.c.id]);
 const settings={...config,spawn:{x:1536,y:1280},entry:{x:1536,y:1824},profile:{...config.profile,leash:700,aoeCooldown:7,aoeWindup:1.2}};
 await a.event({op:'configure',bossId:'akainu',revision:1,config:settings});
 const id=await openScheduledFixture(f.pool,'akainu');
 const {rows:[event]}=await f.pool.query('SELECT *,clock_timestamp() now FROM mare_game.weekly_boss_events WHERE id=$1',[id]);
 assert.equal(event.status,'active');
 const boss=event.simulation.mobs[0],now=event.now.getTime();
 for(const clock of ['nextPunchAt','nextAoeAt','nextSpecialAt']){
  assert(boss[clock]>=now-2000&&boss[clock]<=now+7000,clock+' must follow the live fixture clock');
 }
 await a.event({op:'join',eventId:id});
 const view=await a.read();view.battle.hp=view.combatPreview.maxHp;view.battle.auto=false;view.battle.autoSkills=false;
 await f.pool.query('UPDATE mare_game.character_battles SET simulation=$2 WHERE character_id=$1',[a.c.id,view.battle]);
 await f.pool.query("UPDATE mare_game.character_world SET x=$2,y=$3,path='[]',speed=0 WHERE character_id=$1",[a.c.id,boss.x,boss.y+80]);
 const {tickWeeklyBosses}=await import('../../apps/game-server/src/characters/weekly-boss-worker.js');
 const deadline=performance.now()+12000;let area:any=null;
 while(performance.now()<deadline){
  await delay(150);await tickWeeklyBosses(f.pool);
  const current=(await f.pool.query('SELECT simulation FROM mare_game.weekly_boss_events WHERE id=$1',[id])).rows[0].simulation.mobs[0].action;
  if(current?.kind==='aoe'&&current.impacted&&current.hitIds?.[a.c.id]){area=current;break;}
 }
 assert(area,'the authoritative worker must cast and resolve the real area attack under the live clock');
 const after=await a.read();
 assert.equal(after.battle.weeklyLastImpact,area.id,'the actor must process that same area impact');
 assert(after.battle.hp<view.battle.hp,'the real combat pipeline must apply the area damage');
}));
test('two operators share one private test boss, public users cannot see it, cancel restores the original port',async()=>authHttpDatabase(async f=>{
 const a=await actor(f),b=await actor(f),outsider=await actor(f);await operator(f,a,1);await operator(f,b,2);
 await assert.rejects(a.event({op:'test',bossId:'aokiji'}),{code:'weekly_boss_config_required'});
 await f.pool.query("UPDATE mare_game.weekly_boss_settings SET config=$1 WHERE boss_id='akainu'",[config]);
 await assert.rejects(a.event({op:'test',bossId:'akainu'}),{code:'weekly_boss_config_required'});
 await a.event({op:'configure',bossId:'aokiji',revision:1,config});
 const command=await a.input('weeklyBoss.execute',{op:'test',bossId:'aokiji'}),first=await a.send(command);await a.send(command);const id=first.weeklyBoss.eventId;assert(id);
 await b.event({op:'join',eventId:id});const av=await a.read(),bv=await b.read();assert.equal(av.battle.weeklyBossInstanceId,id);assert.equal(bv.battle.weeklyBossInstanceId,id);assert.equal(av.battle.mobs.length,1);assert.equal(av.battle.mobs[0].weeklyBossId,'aokiji');assert.deepEqual(av.battle.mobs,bv.battle.mobs);
 assert.equal((await outsider.read()).weeklyBoss.events.length,0);await assert.rejects(outsider.event({op:'join',eventId:id}),{code:'weekly_boss_event_unavailable'});
 await a.event({op:'cancel',eventId:id,version:1});for(const who of [a,b]){const v=await who.read();assert.equal(v.world.mapId,'lobby');assert.equal(v.battle.weeklyBossInstanceId,undefined);assert.equal(v.weeklyBoss.current,null);}
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.weekly_boss_victories')).rows[0].n,0);
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.weekly_boss_events')).rows[0].n,1);
},'weekly'));
test('operator authority and controller leases are checked before replaying administrative receipts',async()=>authDatabase(async f=>{
 const a=await actor(f),account=await operator(f,a,1);await a.event({op:'configure',bossId:'kizaru',revision:1,config});const command=await a.input('weeklyBoss.execute',{op:'test',bossId:'kizaru'});await a.send(command);
 await f.pool.query('DELETE FROM mare_game.weekly_boss_operators WHERE account_id=$1',[account]);await assert.rejects(a.send(command),{code:'weekly_boss_operator_required'});
}));
test('private boss victory cannot mint XP, Berry, profession progress or weekly reward rights',async()=>authDatabase(async f=>{
 const a=await actor(f);await operator(f,a,1);await a.event({op:'configure',bossId:'akainu',revision:1,config});const before=await a.read(),r=await a.event({op:'test',bossId:'akainu'}),id=r.weeklyBoss.eventId;
 const row=(await f.pool.query('SELECT simulation FROM mare_game.weekly_boss_events WHERE id=$1',[id])).rows[0],room=row.simulation,m=room.mobs[0];m.hp=1;m.nextPunchAt=Date.now()+1e8;m.nextAoeAt=Date.now()+1e8;
 await f.pool.query('UPDATE mare_game.weekly_boss_events SET simulation=$2 WHERE id=$1',[id,JSON.stringify(room)]);
 const v=await a.read();v.battle.auto=false;v.battle.autoSkills=false;await f.pool.query('UPDATE mare_game.character_battles SET simulation=$2 WHERE character_id=$1',[a.c.id,JSON.stringify(v.battle)]);
 await f.pool.query("UPDATE mare_game.character_world SET x=$2,y=$3,path='[]',speed=0 WHERE character_id=$1",[a.c.id,m.x-20,m.y]);
 const {tickWeeklyBosses}=await import('../../apps/game-server/src/characters/weekly-boss-worker.js');
 let status='active';
 for(let attempt=0;attempt<12&&status==='active';attempt++){
  // The real worker may roll a miss. Queue another attack only while the fight is active.
  await f.pool.query("UPDATE mare_game.character_battles SET simulation=jsonb_set(simulation,'{pending}',$2) WHERE character_id=$1",[a.c.id,JSON.stringify({targetId:m.id,remaining:0})]);
  await f.pool.query("UPDATE mare_game.weekly_boss_events SET tick_at=clock_timestamp()-interval '150 milliseconds' WHERE id=$1",[id]);
  await tickWeeklyBosses(f.pool);
  status=(await f.pool.query('SELECT status FROM mare_game.weekly_boss_events WHERE id=$1',[id])).rows[0].status;
 }
 assert.equal(status,'won');
 const after=await a.read();assert.equal(after.state.gold,before.state.gold);assert.equal(after.state.experience,before.state.experience);
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.weekly_boss_victories')).rows[0].n,0);assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.weekly_boss_entitlements')).rows[0].n,0);
}));

test('official reward receipts record every individual outcome and deliver each fragment once after retry',async()=>authDatabase(async f=>{
 const actors=await Promise.all([actor(f),actor(f),actor(f)]);
 const account=await operator(f,actors[0],1),eventId=randomUUID();
 const ids=actors.map(a=>a.c.id).sort();
 await f.pool.query(`INSERT INTO mare_game.weekly_boss_events
   (id,mode,status,map_id,cycle_key,config,simulation,created_by,closes_at,ended_at)
   VALUES($1,'official','won','marineford',CURRENT_DATE,$2,'{}',$3,
     clock_timestamp()+interval '1 hour',clock_timestamp())`,[eventId,config,account]);
 for(const id of ids)await f.pool.query(
  'INSERT INTO mare_game.weekly_boss_victories(event_id,character_id,damage,healing,combat_ms) VALUES($1,$2,100,0,10000)',
  [eventId,id]
 );
 const {grantWeeklyBossLoot}=await import('../../apps/game-server/src/characters/weekly-boss-loot.js');
 const grant=async(random:()=>number)=>{
  const client=await f.pool.connect();
  try{await client.query('BEGIN');await grantWeeklyBossLoot(client,eventId,ids,random);await client.query('COMMIT');}
  catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
 };
 const draws=[0,0,0,.5,0,.9,.5,.5];
 await grant(()=>{assert(draws.length);return draws.shift()!;});
 assert.equal(draws.length,0);
 const read=()=>f.pool.query('SELECT rank_b,haki FROM mare_game.weekly_boss_loot WHERE event_id=$1 ORDER BY character_id',[eventId]);
 assert.deepEqual((await read()).rows,[
  {rank_b:true,haki:'armament'},{rank_b:false,haki:'observation'},{rank_b:false,haki:null},
 ]);
 const mail=()=>f.pool.query('SELECT character_id,attachments FROM mare_game.social_mail WHERE source_id=$1 ORDER BY character_id',[eventId]);
 const delivered=(await mail()).rows;
 assert.deepEqual(delivered.map(row=>[row.character_id,row.attachments.length]),[[ids[0],2],[ids[1],1]]);
 assert(delivered.every(row=>row.attachments.every((item:any)=>itemTradeRestriction(item)===null&&(item.quantity??item.qty)===1)));
 await grant(()=>{throw Error('retry must reuse all persisted outcomes');});
 assert.deepEqual((await mail()).rows,delivered);
}));

test('official Marineford combat persists loot outcomes only for credited participants',async()=>authDatabase(async f=>{
 const [a,b,observer]=await Promise.all([actor(f),actor(f),actor(f)]);
 await operator(f,a,1);
 const marineford={...config,spawn:{x:1536,y:1280},entry:{x:1536,y:1448}};
 await a.event({op:'configure',bossId:'kizaru',revision:1,config:marineford});
 const id=await openScheduledFixture(f.pool,'kizaru');
 for(const who of [a,b,observer])await who.event({op:'join',eventId:id});
 const {tickWeeklyBosses}=await import('../../apps/game-server/src/characters/weekly-boss-worker.js');
 const {rows:[{simulation:room}]}=await f.pool.query('SELECT simulation FROM mare_game.weekly_boss_events WHERE id=$1',[id]);
 const mob=room.mobs[0];
 assert.deepEqual((await a.read()).weeklyBoss.current.damageRanking,[]);
 mob.hp=1;mob.nextPunchAt=Date.now()+1e8;mob.nextAoeAt=Date.now()+1e8;
 assert.equal(mob.maxHP,300000);
 // Official eligibility requires 0.1% of the boss’s maximum HP, not its remaining HP.
 room.contributions[a.c.id]={damage:350,healing:0,combatMs:11000};
 room.contributions[b.c.id]={damage:500,healing:0,combatMs:11000};
 room.contributions[observer.c.id]={damage:299,healing:0,combatMs:11000};
 await f.pool.query('UPDATE mare_game.weekly_boss_events SET simulation=$2 WHERE id=$1',[id,room]);
 const expectedRanking=[{name:b.c.name,damage:500},{name:a.c.name,damage:350},{name:observer.c.name,damage:299}];
 assert.deepEqual((await a.read()).weeklyBoss.current.damageRanking,expectedRanking);
 assert.deepEqual((await f.service.onlineFrame(a.login.token,a.c.id)).weeklyBoss?.current?.damageRanking,expectedRanking);
 for(const who of [a,b]){
  const v=await who.read();
  v.battle.auto=false;v.battle.autoSkills=false;
  await f.pool.query('UPDATE mare_game.character_battles SET simulation=$2 WHERE character_id=$1',[who.c.id,v.battle]);
  await f.pool.query("UPDATE mare_game.character_world SET x=$2,y=$3,path='[]',speed=0 WHERE character_id=$1",[who.c.id,mob.x+20,mob.y]);
 }
 const read=()=>f.pool.query('SELECT character_id,rank_b,haki FROM mare_game.weekly_boss_loot WHERE event_id=$1 ORDER BY character_id',[id]);
 for(let retry=0;retry<12;retry++){
  for(const who of [a,b])await f.pool.query(
   "UPDATE mare_game.character_battles SET simulation=jsonb_set(simulation,'{pending}',$2) WHERE character_id=$1",
   [who.c.id,JSON.stringify({targetId:mob.id,remaining:0})]
  );
  await f.pool.query("UPDATE mare_game.weekly_boss_events SET tick_at=clock_timestamp()-interval '150 milliseconds' WHERE id=$1",[id]);
  await tickWeeklyBosses(f.pool);
  if((await read()).rowCount===2)break;
 }
 const receipts=(await read()).rows;
 assert.deepEqual(receipts.map(row=>row.character_id),[a.c.id,b.c.id].sort());
 assert.equal((await f.pool.query('SELECT status FROM mare_game.weekly_boss_events WHERE id=$1',[id])).rows[0].status,'won');
 assert.deepEqual((await a.read()).weeklyBoss.current.damageRanking,[]);
 await tickWeeklyBosses(f.pool);
 assert.deepEqual((await read()).rows,receipts);
}));

test('each of the three public admiral encounters admits ordinary players at level one',async()=>authDatabase(async f=>{
 const [admin,a,b]=await Promise.all([actor(f),actor(f),actor(f)]);
 await operator(f,admin,1);
 const official={...config,minLevel:100,spawn:{x:850,y:950},entry:{x:850,y:1310}};
 const opened=new Set();
 let revision=1;
 for(const bossId of ['akainu','aokiji','kizaru']){
  await admin.event({op:'configure',bossId,revision,config:official});revision++;
  const eventId=await openScheduledFixture(f.pool,bossId);
  opened.add(eventId);
  for(const player of [a,b]){
   assert.equal((await player.read()).weeklyBoss.events[0].minLevel,1);
   await player.event({op:'join',eventId});
   assert.equal((await player.read()).battle.weeklyBossInstanceId,eventId);
  }
  const event=(await admin.read()).weeklyBoss.events.find((e:any)=>e.id===eventId);
  await admin.event({op:'cancel',eventId,version:event.version});
  await assert.rejects(a.event({op:'join',eventId}),{code:'weekly_boss_event_unavailable'});
 }
 assert.equal(opened.size,3);
}));

test('two ordinary players share the Seven Blades arena only during its public window',async()=>authHttpDatabase(async f=>{
 const [a,b]=await Promise.all([actor(f),actor(f)]);
 const {openDailySwords}=await import('../../apps/game-server/src/characters/daily-sword-event.js');
 const conn=await f.pool.connect();
 let id:string;
 try{
  const opened=new Date('2026-12-01T23:12:00Z'),closed=new Date('2026-12-01T22:59:59Z');
  await assert.rejects(openDailySwords(conn,a.c.id,closed),{code:'sword_event_closed'});
  await conn.query('BEGIN');
  id=(await openDailySwords(conn,a.c.id,opened)).id;
  assert.equal((await openDailySwords(conn,b.c.id,opened)).id,id);
  await conn.query("UPDATE mare_game.weekly_boss_events SET opened_at=clock_timestamp()+interval '5 minutes',closes_at=clock_timestamp()+interval '10 minutes' WHERE id=$1",[id]);
  await conn.query('COMMIT');
 }catch(error){await conn.query('ROLLBACK');throw error;}finally{conn.release();}
 await assert.rejects(a.event({op:'join',eventId:id}),{code:'weekly_boss_event_unavailable'});
 await f.pool.query("UPDATE mare_game.weekly_boss_events SET opened_at=clock_timestamp()-interval '1 minute' WHERE id=$1",[id]);
 for(const player of [a,b]){
  await player.event({op:'join',eventId:id});
  const view=await player.read();
  assert.equal(view.weeklyBoss.current.mapId,'arena-espadachins');
  assert.equal(view.battle.weeklyBossInstanceId,id);
 }
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.weekly_boss_members WHERE event_id=$1',[id])).rows[0].n,2);
 const views=await Promise.all([a.read(),b.read()]);
 for(const view of views)assert.deepEqual(view.weeklyBoss.peers.map((p:any)=>p.id).sort(),[a.c.id,b.c.id].sort());
 await a.event({op:'leave'});assert.equal((await a.read()).weeklyBoss.current,null);
 await a.event({op:'join',eventId:id});assert.equal((await a.read()).weeklyBoss.current.id,id);
},'swords'));
