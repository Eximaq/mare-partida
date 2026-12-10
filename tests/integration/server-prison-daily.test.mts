import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authDatabase} from './auth-support.mjs';
import {tickWorldBattles} from '../../apps/game-server/src/characters/battle.js';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),P=require('../../prison-system.js');
async function actor(f:any){
 const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
 const c=await f.service.createCharacter(login.token,{name:'Prison '+randomUUID().slice(0,8),classId:'sword',factionId:'pirate'}),lease=await f.service.acquireControl(login.token,c.id);
 const read=()=>f.service.onlineState(login.token,c.id);
 const input=async(action:string,payload:any={})=>({requestId:randomUUID(),expectedVersion:(await read()).state.version,action,payload,control:{epoch:lease.epoch,token:lease.token}});
 const send=(value:any)=>f.service.command(login.token,c.id,value),doit=async(action:string,payload:any={})=>send(await input(action,payload));
 for(const action of ['items.initialize','world.initialize','battle.start'])await doit(action);
 return {c,read,input,send,doit};
}
async function seed(f:any,a:any,day:string,highest=40){
 const p=P.migrate({}).impelDown;Object.assign(p,{cleared:highest,dailyCleared:highest,dailyStart:1,day,claimed:Array.from({length:highest},(_,i)=>i+1)});
 await f.pool.query('INSERT INTO mare_game.character_prison(character_id,state) VALUES($1,$2) ON CONFLICT(character_id) DO UPDATE SET state=EXCLUDED.state',[a.c.id,JSON.stringify(p)]);
}
async function kill(f:any,a:any){
 const before=await a.read(),b=before.battle,m=b.mobs[0],old=before.prison.dailyCleared;
 Object.assign(m,{hp:1,defense:0,attackClock:999,hasMatoMark:true,matoMarkUntil:Date.now()+60000});b.pending={targetId:m.id,remaining:0};b.auto=false;b.autoSkills=false;
 await f.pool.query('UPDATE mare_game.character_world SET x=$2,y=$3 WHERE character_id=$1',[a.c.id,m.x-20,m.y]);
 await f.pool.query("UPDATE mare_game.character_battles SET simulation=$2,tick_at=clock_timestamp()-interval '150 milliseconds' WHERE character_id=$1",[a.c.id,JSON.stringify(b)]);
 for(let i=0;i<10;i++){
  await tickWorldBattles(f.pool);const after=await a.read();if(after.prison.dailyCleared>old)return after;
  await f.pool.query("UPDATE mare_game.character_battles SET simulation=jsonb_set(simulation,'{pending}',$2),tick_at=clock_timestamp()-interval '150 milliseconds' WHERE character_id=$1",[a.c.id,JSON.stringify({targetId:m.id,remaining:0})]);
 }
 throw Error('Prison fixture did not land a hit');
}
test('server resets from the permanent record and persists today only once on preparation and reload',async()=>authDatabase(async f=>{
 const a=await actor(f),yesterday=P.dayAt(Date.now()-86400000);await seed(f,a,yesterday);
 const ready=await a.read();assert.equal(ready.prison.cleared,40);assert.equal(ready.prison.dailyCleared,29);assert.equal(ready.prison.dailyStart,30);
 await assert.rejects(a.doit('prison.enter',{floor:29}),{code:'prison_floor_locked'});await assert.rejects(a.doit('prison.enter',{floor:41}),{code:'prison_floor_locked'});
 const prepare=await a.input('prison.prepare',{floor:30});await Promise.all([a.send(prepare),a.send(prepare)]);
 const prepared=await a.read();assert.equal(prepared.prison.encounter.floor,30);assert.equal(prepared.prison.day,P.dayAt(Date.now()));
 await a.doit('prison.enter',{floor:30});const won=await kill(f,a);assert.equal(won.prison.cleared,40);assert.equal(won.prison.dailyCleared,30);assert(won.prison.claimed.includes(30));
 await a.doit('world.return');const reloaded=await a.read();assert.equal(reloaded.prison.dailyCleared,30);assert.equal(reloaded.prison.cleared,40);
 await assert.rejects(a.doit('prison.enter',{floor:30}),{code:'prison_floor_locked'});await a.doit('prison.prepare',{floor:31});assert.equal((await a.read()).prison.encounter.floor,31);
 await f.pool.query("UPDATE mare_game.character_prison SET state=jsonb_set(state,'{day}',to_jsonb($2::text)) WHERE character_id=$1",[a.c.id,yesterday]);
 assert.equal((await a.read()).prison.dailyCleared,29,'another day still starts at 30, not 20');
}));
test('a repeated floor credits one daily box and a failed receipt rolls back progress, reward and encounter',async()=>authDatabase(async f=>{
 const a=await actor(f);await seed(f,a,P.dayAt(Date.now()-86400000));await a.doit('prison.enter',{floor:30});const before=await a.read();
 await f.pool.query("CREATE FUNCTION mare_game.reject_daily_prison() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture'; END $$; CREATE TRIGGER reject_daily_prison BEFORE INSERT ON mare_game.character_commands FOR EACH ROW EXECUTE FUNCTION mare_game.reject_daily_prison()");
 await assert.rejects(kill(f,a),{code:'battle_tick_failed'});let after=await a.read();assert.equal(after.prison.dailyCleared,29);assert.equal(after.prison.cleared,40);assert.deepEqual(after.originalInventory,before.originalInventory);assert(after.battle.mobs[0].alive);
 await f.pool.query('DROP TRIGGER reject_daily_prison ON mare_game.character_commands');after=await kill(f,a);
 assert.equal(after.prison.dailyCleared,30);assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.prison_floors WHERE character_id=$1',[a.c.id])).rows[0].n,1);assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.prison_milestones WHERE character_id=$1',[a.c.id])).rows[0].n,1);
 await assert.rejects(a.doit('prison.claim',{floor:30}),{code:'prison_milestone_unavailable'});
}));
test('old unclaimed rewards survive daily reset and a concurrent claim never duplicates the box',async()=>authDatabase(async f=>{
 const a=await actor(f);await seed(f,a,P.dayAt(Date.now()-86400000));await a.doit('prison.enter',{floor:30});
 const o=await a.read(),item=o.originalInventory.inventory[0];await f.pool.query('UPDATE mare_game.game_inventory SET inventory=$2 WHERE character_id=$1',[a.c.id,JSON.stringify(Array.from({length:250},(_,i)=>({...item,id:'daily-fixture-'+i})))]);
 await kill(f,a);await a.doit('world.return');
 // The immutable completion is moved to yesterday only by the administrative test fixture.
 const yesterday=P.dayAt(Date.now()-86400000);await f.pool.query('UPDATE mare_game.prison_floors SET cycle_day=$2 WHERE character_id=$1',[a.c.id,yesterday]);
 await f.pool.query("UPDATE mare_game.character_prison SET state=jsonb_set(state,'{day}',to_jsonb($2::text)) WHERE character_id=$1",[a.c.id,yesterday]);
 const ready=await a.read();assert.equal(ready.prison.dailyCleared,29);assert.deepEqual(ready.prison.pendingClaims,[{floor:30,day:yesterday}]);
 await a.doit('items.sell',{itemId:'daily-fixture-0'});const claim=await a.input('prison.claim',{floor:30});const responses=await Promise.all([a.send(claim),a.send(claim)]);assert.deepEqual(responses[0],responses[1]);
 const after=await a.read();assert.equal(after.prison.dailyCleared,29);assert.equal(after.prison.pendingClaims.length,0);assert(!after.prison.claimed.includes(30),'yesterday reward must not consume today reward');
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.prison_milestones WHERE character_id=$1',[a.c.id])).rows[0].n,1);
 await a.doit('prison.enter',{floor:30});await kill(f,a);assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.prison_milestones WHERE character_id=$1',[a.c.id])).rows[0].n,2);
}));
