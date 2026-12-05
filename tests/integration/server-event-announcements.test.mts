import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authDatabase} from './auth-support.mjs';
import {readCachedEventAnnouncements,readEventAnnouncements} from '../../apps/game-server/src/characters/event-announcements.js';

async function readAt(f:any,at:string){
 const client=await f.pool.connect();
 try{return await readEventAnnouncements(client,new Date(at));}finally{client.release();}
}
async function official(f:any,opened:string,closes:string){
 const who=await actor(f),id=randomUUID(),account=(await f.service.me(who.login.token)).account.id;
 await f.pool.query(`INSERT INTO mare_game.weekly_boss_events
  (id,mode,status,map_id,cycle_key,config,simulation,created_by,opened_at,closes_at)
  VALUES($1,'official','active','marineford','2026-12-06',$2,'{}',$3,$4,$5)`,
  [id,{admiralId:'akainu'},account,new Date(opened),new Date(closes)]);
 return id;
}

async function actor(f:any){
 const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
 const character=await f.service.createCharacter(login.token,{name:'Notice '+randomUUID().slice(0,8),classId:'sword',factionId:'pirate'});
 return {login,character};
}

test('an official opening reaches ordinary players in full state and compact frames without joining the arena',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f),id=randomUUID(),privateId=randomUUID();
 const account=(await f.service.me(a.login.token)).account.id;
 await f.pool.query(`INSERT INTO mare_game.weekly_boss_events
  (id,mode,status,map_id,cycle_key,config,simulation,created_by,opened_at,closes_at)
  VALUES($1,'official','active','marineford',CURRENT_DATE,$2,$3,$4,clock_timestamp()-interval '1 second',clock_timestamp()+interval '1 hour')`,
  [id,{admiralId:'akainu',maxPlayers:16,minLevel:1},{mobs:[{name:'Akainu',hp:100,maxHP:100}]},account]);
 await f.pool.query(`INSERT INTO mare_game.weekly_boss_events
  (id,mode,status,map_id,cycle_key,config,simulation,created_by,opened_at,closes_at)
  VALUES($1,'test','active','marineford',CURRENT_DATE,$2,$3,$4,clock_timestamp()-interval '1 hour',clock_timestamp()+interval '1 hour')`,
  [privateId,{admiralId:'aokiji',maxPlayers:16,minLevel:1},{mobs:[{name:'Aokiji',hp:100,maxHP:100}]},account]);
 for(const who of [a,b]){
  const full:any=await f.service.onlineState(who.login.token,who.character.id);
  const frame:any=await f.service.onlineFrame(who.login.token,who.character.id);
  for(const snapshot of [full,frame]){
   assert.ok(snapshot.eventAnnouncements,'the server must project public event announcements');
   const notice=snapshot.eventAnnouncements.items.find((item:any)=>item.id==='weekly-boss:'+id);
   assert.ok(notice,'a nonparticipant must receive the public opening');
   assert.equal(notice.bossId,'akainu');
   assert.equal(notice.destination,'weekly-boss');
   assert.equal(notice.available,true);
   assert.equal(notice.expiresAt-notice.openedAt,10_000);
   assert(!snapshot.eventAnnouncements.items.some((item:any)=>item.id==='weekly-boss:'+privateId),'private rehearsal must remain private');
   assert.equal(snapshot.eventAnnouncements.badges.weeklyBoss,1);
  }
  assert.equal(full.weeklyBoss.current,null);
 }
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.weekly_boss_members')).rows[0].n,0);
}));

test('opening identity and expiry survive reconnection and early closure; an active tab badge outlives the banner',async()=>authDatabase(async f=>{
 const id=await official(f,'2026-12-06T21:00:00-03:00','2026-12-06T22:00:00-03:00');
 const first=await readAt(f,'2026-12-06T21:00:00-03:00');
 const original=first.items.find(x=>x.id==='weekly-boss:'+id)!;
 assert.ok(original);
 assert.equal(original.expiresAt-original.openedAt,10_000);
 const late=(await readAt(f,'2026-12-06T21:00:09.999-03:00')).items.find(x=>x.id===original.id)!;
 assert.equal(late.expiresAt,original.expiresAt);
 const expired=await readAt(f,'2026-12-06T21:00:10-03:00');
 assert(!expired.items.some(x=>x.id===original.id));
 assert.equal(expired.badges.weeklyBoss,1,'banner expiry does not close the boss or erase an available tab');
 const reconnect=await readAt(f,'2026-12-06T21:30:00-03:00');
 assert(!reconnect.items.some(x=>x.id===original.id));assert.equal(reconnect.badges.weeklyBoss,1);
 await f.pool.query("UPDATE mare_game.weekly_boss_events SET status='won',ended_at=opened_at+interval '5 seconds' WHERE id=$1",[id]);
 const won=await readAt(f,'2026-12-06T21:00:05-03:00');
 const notice=won.items.find(x=>x.id===original.id)!;
 assert.equal(notice.expiresAt,original.expiresAt);assert.equal(notice.phase,'won');assert.equal(notice.available,false);
 assert.equal(won.badges.weeklyBoss,0);
 await f.pool.query("UPDATE mare_game.weekly_boss_events SET status='cancelled' WHERE id=$1",[id]);
 const cancelled=(await readAt(f,'2026-12-06T21:00:06-03:00')).items.find(x=>x.id===original.id)!;
 assert.equal(cancelled.phase,'cancelled');assert.equal(cancelled.expiresAt,original.expiresAt);
}));

test('Seven Blades announces only its first ten seconds while its tab badge follows the existing calendar',async()=>authDatabase(async f=>{
 assert(!(await readAt(f,'2026-12-05T19:59:59-03:00')).items.some(x=>x.destination==='sword-event'));
 const opened=await readAt(f,'2026-12-05T20:00:00-03:00'),notice=opened.items.find(x=>x.destination==='sword-event')!;
 assert.ok(notice);assert.equal(notice.available,true);assert.equal(opened.badges.swordEvent,1);
 assert.equal(notice.expiresAt-notice.openedAt,10_000);
 const late=await readAt(f,'2026-12-05T20:00:09.999-03:00');
 assert.equal(late.items.find(x=>x.id===notice.id)!.expiresAt,notice.expiresAt);
 for(const at of ['2026-12-05T20:00:10-03:00','2026-12-05T20:30:00-03:00']){
  const ongoing=await readAt(f,at);
  assert(!ongoing.items.some(x=>x.id===notice.id));assert.equal(ongoing.badges.swordEvent,1);
 }
 for(const at of ['2026-12-05T21:00:00-03:00','2026-12-06T00:30:00-03:00']){
  const closed=await readAt(f,at);
  assert(!closed.items.some(x=>x.id===notice.id));assert.equal(closed.badges.swordEvent,0);
 }
 assert.equal((await f.pool.query("SELECT count(*)::int n FROM mare_game.weekly_boss_events WHERE map_id='arena-espadachins'")).rows[0].n,0,'displaying a calendar never creates an arena');
}));

test('God Valley availability aggregates all rooms and never announces a nonexistent battle as active',async()=>authDatabase(async f=>{
 const registration=await readAt(f,'2026-12-05T17:30:00-03:00');
 const original=registration.items.find(x=>x.destination==='god-valley')!;
 assert.equal(original.phase,'registration');assert.equal(registration.badges.godValley,1);
 assert.equal(original.expiresAt-original.openedAt,10_000);
 const expired=await readAt(f,'2026-12-05T17:30:10-03:00');
 assert(!expired.items.some(x=>x.id===original.id));assert.equal(expired.badges.godValley,1);
 const empty=await readAt(f,'2026-12-05T18:05:00-03:00');
 assert(!empty.items.some(x=>x.id===original.id));assert.equal(empty.badges.godValley,0);
 await f.pool.query(`INSERT INTO mare_game.god_valley_events(id,edition_id,room_index,state) VALUES
  ('god-valley:2026-12-05:room:1','god-valley:2026-12-05',1,'{"phase":"cancelled"}'),
  ('god-valley:2026-12-05:room:2','god-valley:2026-12-05',2,'{"phase":"active"}')`);
 const active=await readAt(f,'2026-12-05T18:05:00-03:00');
 assert(!active.items.some(x=>x.id===original.id));assert.equal(active.badges.godValley,1);
 const ended=await readAt(f,'2026-12-05T18:20:00-03:00');
 assert(!ended.items.some(x=>x.id===original.id));assert.equal(ended.badges.godValley,0);
 assert(!(await readAt(f,'2026-12-05T22:30:00-03:00')).items.some(x=>x.id===original.id));
}));

test('simultaneous public notices retain their own windows and Kingdom War keeps the Bastião calendar',async()=>authDatabase(async f=>{
 await official(f,'2026-12-05T17:30:00-03:00','2026-12-05T19:00:00-03:00');
 const preparation=await readAt(f,'2026-12-05T13:45:00-03:00');
 const war=preparation.items.find(x=>x.destination==='kingdom-war')!;
 assert.equal(war.phase,'prepare');assert.match(war.label,/Bastião/);assert.equal(preparation.badges.kingdomWar,1);
 assert.equal(war.expiresAt-war.openedAt,10_000);
 const expired=await readAt(f,'2026-12-05T13:45:10-03:00');
 assert(!expired.items.some(x=>x.id===war.id));assert.equal(expired.badges.kingdomWar,1);
 const waiting=await readAt(f,'2026-12-05T14:05:00-03:00');
 assert(!waiting.items.some(x=>x.id===war.id),'starting combat must not replay the opening notice');
 assert.equal(waiting.badges.kingdomWar,0);
 await f.pool.query(`INSERT INTO mare_game.kingdom_war_editions(id,state) VALUES('2026-12-05','{"phase":"prepare"}')`);
 assert.equal((await readAt(f,'2026-12-05T14:05:00-03:00')).badges.kingdomWar,0,'the clock alone cannot confirm a territorial battle');
 await f.pool.query(`UPDATE mare_game.kingdom_war_editions SET state='{"phase":"open"}' WHERE id='2026-12-05'`);
 assert.equal((await readAt(f,'2026-12-05T14:05:00-03:00')).badges.kingdomWar,1);
 const simultaneous=await readAt(f,'2026-12-05T17:30:05-03:00');
 assert.deepEqual(new Set(simultaneous.items.map(x=>x.destination)),new Set(['weekly-boss','god-valley']));
 assert.equal(simultaneous.badges.kingdomWar,0);
 assert.equal(simultaneous.badges.weeklyBoss,1);assert.equal(simultaneous.badges.godValley,1);
 const later=await readAt(f,'2026-12-05T17:30:10-03:00');
 assert.equal(later.items.length,0);assert.equal(later.badges.weeklyBoss,1);assert.equal(later.badges.godValley,1);
 assert(!(await readAt(f,'2026-12-05T18:45:00-03:00')).items.some(x=>x.id===war.id));
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.kingdom_war_attendance')).rows[0].n,0);
}));

test('a shared cache cannot replay an expired opening to a newly connected player',async()=>authDatabase(async f=>{
 const id=await official(f,'2026-12-06T21:00:00-03:00','2026-12-06T22:00:00-03:00');
 const client=await f.pool.connect(),scope={};let queries=0;
 const counted={query:(...args:any[])=>{queries++;return (client.query as any)(...args);}} as any;
 try{
  const first=await readCachedEventAnnouncements(counted,scope,new Date('2026-12-06T21:00:09.800-03:00'));
  assert(first.items.some(x=>x.id==='weekly-boss:'+id));
  const initialQueries=queries,at=new Date('2026-12-06T21:00:10.010-03:00');
  const reconnect=await readCachedEventAnnouncements(counted,scope,at);
  assert.equal(queries,initialQueries,'expiry is projected without repeating public queries');
  assert.equal(reconnect.serverNow,at.getTime());
  assert(!reconnect.items.some(x=>x.id==='weekly-boss:'+id));
  assert.equal(reconnect.badges.weeklyBoss,1);
 }finally{client.release();}
}));

test('public frame projection shares reads within one database pool and refreshes without crossing database scopes',async()=>authDatabase(async f=>{
 const client=await f.pool.connect(),scope={};let queries=0;
 const counted={query:(...args:any[])=>{queries++;return (client.query as any)(...args);}} as any;
 try{
  const at=new Date('2026-12-05T17:35:00-03:00');
  const first=await readCachedEventAnnouncements(counted,scope,at),initialQueries=queries;
  assert(initialQueries>0);
  const batch=await Promise.all(Array.from({length:50},()=>readCachedEventAnnouncements(counted,scope,at)));
  assert.equal(queries,initialQueries,'fifty players share one public projection instead of multiplying database reads');
  for(const snapshot of batch)assert.deepEqual(snapshot,first);
  const later=await readCachedEventAnnouncements(counted,scope,new Date(at.getTime()+501));
  assert.equal(later.serverNow,at.getTime()+501);assert.equal(queries,initialQueries*2);
  await readCachedEventAnnouncements(counted,{},at);
  assert.equal(queries,initialQueries*3,'a separate database/pool never receives another pool\'s cache');
 }finally{client.release();}
}));
