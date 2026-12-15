import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {authDatabase} from './auth-support.mjs';
import * as battle from '../../apps/game-server/src/characters/battle.js';
let actorSequence=0;
async function actor(service:any,classId="sword"){const login=await service.login(randomUUID()+'@example.invalid','fixture'),c=await service.createCharacter(login.token,{name:'Hunter '+(++actorSequence),classId,factionId:'pirate'});let lease=await service.acquireControl(login.token,c.id);const read=()=>service.onlineState(login.token,c.id),input=async(action:string,payload={})=>({requestId:randomUUID(),action,payload,expectedVersion:(await read()).state.version,control:{epoch:lease.epoch,token:lease.token}}),send=(v:any)=>service.command(login.token,c.id,v);await send(await input('items.initialize'));await send(await input('world.initialize'));return {login,c,read,input,send,setLease:(l:any)=>lease=l};}
test('battle is opt-in, preserves prior progress, starts once and isolates other accounts',async()=>authDatabase(async({service,pool})=>{
 const a=await actor(service),b=await actor(service),before=await a.read();
 const start=await a.input('battle.start'),receipt=await a.send(start);assert.deepEqual(await a.send(start),receipt);
 await a.send(await a.input('world.travel',{islandId:'dawn'}));const o=await a.read();
 assert.equal(o.battle.area,'beach');assert.equal(o.battle.mobs.length,14);assert.equal(o.state.gold,before.state.gold);assert.deepEqual(o.originalInventory,before.originalInventory);
 const idle=JSON.stringify(o.battle.mobs.map((m:any)=>[m.id,m.x,m.y,m.hp]));
 const prev='e950b44c1ff96ed4ccb16311842b4fb113a8bd63edf1c064159d8c90741bc7b0';
 await pool.query(`UPDATE mare_game.character_battles SET
  simulation=jsonb_set(jsonb_set(simulation,'{rulesHash}',to_jsonb($2::text)),'{mobs,0,patrolClock}','0'),
  tick_at=clock_timestamp()-interval '250 milliseconds' WHERE character_id=$1`,[a.c.id,prev]);
 await battle.tickWorldBattles(pool);
 const walking=await a.read();assert.equal(walking.battle.auto,false);
 assert.notEqual(JSON.stringify(walking.battle.mobs.map((m:any)=>[m.id,m.x,m.y,m.hp])),idle);
 assert(walking.battle.mobs.every((m:any,i:number)=>m.hp===o.battle.mobs[i].hp&&!m.engaged));
 assert.equal(walking.battle.hp,o.battle.hp);
 await assert.rejects(service.command(b.login.token,a.c.id,await a.input('battle.auto',{enabled:true}) as any),{code:'character_not_found'});
 await assert.rejects(a.send(await a.input('battle.target',{targetId:randomUUID()})),{code:'battle_target_missing'});
 const old=await a.input('battle.auto',{enabled:true});await a.send(old);a.setLease(await service.acquireControl(a.login.token,a.c.id,old.control.epoch));
 await assert.rejects(a.send(old),{code:'control_conflict'});assert.equal((await a.read()).battle.auto,false);
 assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.character_battles')).rows[0].n,1);
}));
test('first victory claims once and preserves entitlement with a full bag; travel preserves respawn deadlines',async()=>authDatabase(async({service,pool})=>{
 const a=await actor(service);await a.send(await a.input('battle.start'));await a.send(await a.input('world.travel',{islandId:'dawn'}));let o=await a.read();
 await assert.rejects(a.send(await a.input('battle.first')),{code:'battle_first_unavailable'});
 o.battle.hunts.areas.beach.bosses=1;o.battle.hunts.areas.beach.respawns['beach-cais-0']=Date.now()+30000;
 await pool.query('UPDATE mare_game.character_battles SET simulation=$1',[JSON.stringify(o.battle)]);
 const inventory=o.originalInventory.inventory;
 const full=Array.from({length:250},()=>({...inventory[0],id:randomUUID()}));await pool.query('UPDATE mare_game.game_inventory SET inventory=$1',[JSON.stringify(full)]);
 await assert.rejects(a.send(await a.input('battle.first')),{code:'inventory_full'});assert.equal((await a.read()).battle.hunts.areas.beach.firstRewardClaimed,false);
 assert.deepEqual((await a.read()).battle.rewardTotals,o.battle.rewardTotals,'a rejected reward cannot advance expedition totals');
 await pool.query('UPDATE mare_game.game_inventory SET inventory=$1',[JSON.stringify(inventory)]);
 const previousGold=BigInt(o.state.gold),first=await a.input('battle.first'),receipt=await a.send(first);assert.deepEqual(await a.send(first),receipt);
 o=await a.read();assert.equal(BigInt(o.state.gold),previousGold+300n);assert.equal(o.originalInventory.inventory.length,inventory.length+1);assert.equal(o.battle.hunts.areas.beach.firstRewardClaimed,true);
 const rewardTotals=o.battle.rewardTotals;
 assert.deepEqual(rewardTotals,{gold:'300',xp:'0',lastRequestId:first.requestId},'the replayed first reward is counted once');
 await assert.rejects(a.send(await a.input('battle.first')),{code:'battle_first_unavailable'});
 await a.send(await a.input('world.return'));assert.deepEqual((await a.read()).battle.rewardTotals,rewardTotals);
 await a.send(await a.input('world.travel',{islandId:'dawn'}));o=await a.read();assert.equal(o.battle.mobs.some((m:any)=>m.spawnId==='beach-cais-0'),false);assert.equal(o.battle.hunts.areas.beach.firstRewardClaimed,true);
 assert.deepEqual(o.battle.rewardTotals,rewardTotals,'travel preserves the authoritative reward cursor');
}));
test('skills, potions and equipment obey living battle state without a second HP wallet',async()=>authDatabase(async({service,pool})=>{
 const a=await actor(service);await a.send(await a.input('battle.start'));await a.send(await a.input('world.travel',{islandId:'dawn'}));let o=await a.read();
 const b=o.battle,m=b.mobs[0];b.hp=20;m.patrolClock=100;m.engaged=true;
 await pool.query('UPDATE mare_game.character_battles SET simulation=$1',[JSON.stringify(b)]);
 await a.send(await a.input('potions.use'));o=await a.read();assert(o.battle.hp>20);assert.equal(o.originalInventory.potions,3);
 await assert.rejects(a.send(await a.input('items.unequip',{slot:'weapon'})),{code:'equipment_during_combat'});
 await pool.query('UPDATE mare_game.character_world SET x=$1,y=$2',[m.x-25,m.y]);await a.send(await a.input('battle.target',{targetId:m.id}));
 const energy=(await a.read()).battle.energy;await a.send(await a.input('battle.skill',{index:0}));assert.equal((await a.read()).battle.energy,energy-17);
 await assert.rejects(a.send(await a.input('battle.skill',{index:0})),{code:'battle_skill_unavailable'});
}));
test('worker advances only authorized server time, serializes kills and atomically awards original loot',async()=>authDatabase(async({service,pool})=>{
 assert.equal(typeof (battle as any).tickWorldBattles,'function');const tick=()=>(battle as any).tickWorldBattles(pool);
 const a=await actor(service,'strategist');await a.send(await a.input('battle.start'));await a.send(await a.input('world.travel',{islandId:'dawn'}));
 let o=await a.read();const m=o.battle.mobs[0];
 await pool.query('UPDATE mare_game.character_world SET x=$2,y=$3 WHERE character_id=$1',[a.c.id,m.x-25,m.y]);
 await a.send(await a.input('battle.target',{targetId:m.id}));
 // Isolated PostgreSQL fixture: a near-death monster makes the transactional race deterministic.
 o=await a.read();o.battle.mobs[0].hp=1;o.battle.mobs[0].patrolClock=100;
 const worn=o.originalInventory.equipment.weapon;
 o.battle.pending={targetId:m.id,remaining:.01,wear:{id:randomUUID(),owner:a.c.id,ids:[worn.id],confirmed:false}};o.battle.attackClock=1;
 await pool.query("UPDATE mare_game.character_battles SET simulation=$2,tick_at=clock_timestamp()-interval '250 milliseconds' WHERE character_id=$1",[a.c.id,JSON.stringify(o.battle)]);
 await Promise.all([tick(),tick()]);const after=await a.read();
 assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.world_battle_rewards')).rows[0].n,1);
 assert.equal(after.contracts.progress['dawn-patrol'],1,'concurrent worker retries cannot duplicate contract progress');
 assert.equal(after.originalInventory.equipment.weapon.durability,99999);
 assert.equal(after.battle.equipmentCondition.values[worn.id],99999);
 assert(BigInt(after.state.experience)>BigInt(o.state.experience));assert(BigInt(after.state.gold)>BigInt(o.state.gold));
 const rewardTotals=after.battle.rewardTotals;
 assert.equal(rewardTotals.gold,(BigInt(after.state.gold)-BigInt(o.state.gold)).toString());
 assert.equal(rewardTotals.xp,(BigInt(after.state.experience)-BigInt(o.state.experience)).toString());
 assert.equal(rewardTotals.lastRequestId,(await pool.query('SELECT request_id FROM mare_game.world_battle_rewards WHERE character_id=$1',[a.c.id])).rows[0].request_id);
 assert.deepEqual((await service.onlineFrame(a.login.token,a.c.id)).battle.rewardTotals,rewardTotals,'the lightweight frame publishes the same committed totals');
 const xp=after.state.experience;await tick();assert.equal((await a.read()).state.experience,xp);assert.equal((await a.read()).contracts.progress['dawn-patrol'],1);
 assert.deepEqual((await a.read()).battle.rewardTotals,rewardTotals,'repeating the worker cannot count the same reward twice');
 await pool.query('UPDATE mare_game.character_progression SET gold=gold+17 WHERE character_id=$1',[a.c.id]);
 assert.deepEqual((await a.read()).battle.rewardTotals,rewardTotals,'unrelated wallet credits are not expedition rewards');
 const snapshot=(await pool.query('SELECT simulation,tick_at FROM mare_game.character_battles')).rows;
 await a.read();await a.read();assert.deepEqual((await pool.query('SELECT simulation,tick_at FROM mare_game.character_battles')).rows,snapshot,'GET never advances simulation');
 await service.logout(a.login.token,'all');await tick();assert.deepEqual((await pool.query('SELECT simulation,tick_at FROM mare_game.character_battles')).rows,snapshot);
}));
test('an online hunter keeps auto enabled through a brief worker delay and an empty spawn cycle',async()=>authDatabase(async({service,pool})=>{
 const tick=()=>battle.tickWorldBattles(pool),a=await actor(service);
 await a.send(await a.input('battle.start'));
 await a.send(await a.input('world.travel',{islandId:'dawn'}));
 await a.send(await a.input('battle.auto',{enabled:true}));
 const before=await a.read(),sim=before.battle;
 const respawns=sim.hunts.areas.beach.respawns;
 const spawnId=sim.mobs[0].spawnId;
 for(const mob of sim.mobs)respawns[mob.spawnId]=Date.now()+60000;
 sim.targetId=sim.mobs[0].id;
 sim.pending={targetId:sim.targetId,remaining:.01};
 sim.mobs=[];
 const write=(value:any,interval:string)=>pool.query(`UPDATE mare_game.character_battles
  SET simulation=$2,tick_at=clock_timestamp()-$3::interval WHERE character_id=$1`,[a.c.id,JSON.stringify(value),interval]);
 await write(sim,'4 seconds');
 await tick();
 let view=await a.read();
 assert.equal(view.battle.auto,true);
 assert.equal(view.battle.pending,null);
 assert.equal(view.battle.targetId,null);
 assert.equal(view.state.experience,before.state.experience);

 await a.send(await a.input('battle.target',{targetId:null}));
 await write((await a.read()).battle,'250 milliseconds');
 await tick();
 view=await a.read();
 assert.equal(view.battle.auto,true);
 assert.equal(view.battle.mobs.length,0);

 view.battle.hunts.areas.beach.respawns[spawnId]=0;
 await write(view.battle,'250 milliseconds');
 await tick();
 view=await a.read();
 assert.equal(view.battle.auto,true);
 assert.equal(view.battle.targetId,view.battle.mobs.find((mob:any)=>mob.spawnId===spawnId).id);

 await a.send(await a.input('battle.auto',{enabled:false}));
 await write((await a.read()).battle,'4 seconds');
 await tick();
 assert.equal((await a.read()).battle.auto,false);
}));
test('expired manual control or provider and restart gaps block rewards; reward write failure rolls back the whole tick',async()=>authDatabase(async({service,pool})=>{
 const tick=()=>(battle as any).tickWorldBattles(pool),a=await actor(service,'strategist');await a.send(await a.input('battle.start'));await a.send(await a.input('world.travel',{islandId:'dawn'}));await a.send(await a.input('battle.auto',{enabled:true}));
 await pool.query("UPDATE mare_game.character_battles SET tick_at=clock_timestamp()-interval '1 hour'");await tick();let o=await a.read();assert.equal(o.battle.auto,true,'rebasing a valid hunt preserves the toggle without granting missed rewards');assert.equal(o.state.experience,'0');
 const m=o.battle.mobs[0];await pool.query('UPDATE mare_game.character_world SET x=$2,y=$3 WHERE character_id=$1',[a.c.id,m.x-25,m.y]);
 await a.send(await a.input('battle.target',{targetId:m.id}));o=await a.read();o.battle.mobs[0].hp=1;o.battle.mobs[0].patrolClock=100;o.battle.pending={targetId:m.id,remaining:.01};o.battle.attackClock=1;
 await pool.query("UPDATE mare_game.character_battles SET simulation=$1,tick_at=clock_timestamp()-interval '250 milliseconds'",[JSON.stringify(o.battle)]);
 const before=(await pool.query('SELECT * FROM mare_game.character_battles')).rows;
 await pool.query('ALTER TABLE mare_game.world_battle_rewards ADD CONSTRAINT reject_reward_test CHECK(false) NOT VALID');await assert.rejects(tick());
 assert.deepEqual((await pool.query('SELECT * FROM mare_game.character_battles')).rows,before);assert.equal((await a.read()).state.experience,'0');
 assert.deepEqual((await a.read()).battle.rewardTotals,o.battle.rewardTotals,'a rolled-back reward cannot leave a HUD credit behind');
 await pool.query('ALTER TABLE mare_game.world_battle_rewards DROP CONSTRAINT reject_reward_test');
 await pool.query("UPDATE mare_game.app_sessions SET provider_valid_until=clock_timestamp()-interval '1 second'");await tick();assert.deepEqual((await pool.query('SELECT * FROM mare_game.character_battles')).rows,before);
 await pool.query("UPDATE mare_game.app_sessions SET provider_valid_until=clock_timestamp()+interval '1 minute'");
 // Ordinary auto hunts retain their valid session after the interactive lease expires.
 // Manual combat still requires that lease; keep the pending strike to test the boundary.
 await pool.query("UPDATE mare_game.character_battles SET simulation=jsonb_set(simulation,'{auto}','false'::jsonb)");
 const manualBefore=(await pool.query('SELECT * FROM mare_game.character_battles')).rows;
 await pool.query("UPDATE mare_game.character_control SET expires_at=clock_timestamp()-interval '1 second'");await tick();assert.deepEqual((await pool.query('SELECT * FROM mare_game.character_battles')).rows,manualBefore);
}));
test('one invalid battle rolls back without starving another account in the worker batch',async()=>authDatabase(async({service,pool})=>{
 const a=await actor(service),b=await actor(service);
 for(const owner of [a,b]){await owner.send(await owner.input('battle.start'));await owner.send(await owner.input('world.travel',{islandId:'dawn'}));}
 await pool.query("UPDATE mare_game.character_battles SET simulation=jsonb_set(simulation,'{rulesHash}',to_jsonb('outdated'::text)),tick_at=clock_timestamp()-interval '1 second' WHERE character_id=$1",[a.c.id]);
 await pool.query("UPDATE mare_game.character_battles SET tick_at=clock_timestamp()-interval '250 milliseconds' WHERE character_id=$1",[b.c.id]);
 const before=(await pool.query('SELECT character_id,simulation,tick_at FROM mare_game.character_battles')).rows;
 await assert.rejects(battle.tickWorldBattles(pool));
 const after=(await pool.query('SELECT character_id,simulation,tick_at FROM mare_game.character_battles')).rows;
 assert.deepEqual(after.find(r=>r.character_id===a.c.id),before.find(r=>r.character_id===a.c.id),'invalid battle must remain unchanged');
 assert(after.find(r=>r.character_id===b.c.id).tick_at>before.find(r=>r.character_id===b.c.id).tick_at,'another account must still advance');
}));


test('world advertises chase speed during auto and restores walking speed after the explicit stop',async()=>authDatabase(async({service,pool})=>{
 const a=await actor(service);await a.send(await a.input('battle.start'));await a.send(await a.input('world.travel',{islandId:'dawn'}));
 await a.send(await a.input('battle.auto',{enabled:true}));
 await pool.query("UPDATE mare_game.character_battles SET tick_at=clock_timestamp()-interval '250 milliseconds' WHERE character_id=$1",[a.c.id]);
 await battle.tickWorldBattles(pool);const auto=await a.read();
 assert.equal(auto.world.speed,auto.combatPreview.stats.huntSpeed,'presentation must receive the actual authoritative chase speed');
 const w=auto.world;await a.send(await a.input('world.move',w.position));
 assert.equal((await a.read()).battle.auto,true,'a navigation packet cannot change the toggle');
 await a.send(await a.input('battle.auto',{enabled:false}));
 await a.send(await a.input('world.move',w.position));const manual=await a.read();
 assert.equal(manual.battle.auto,false);assert.equal(manual.world.speed,manual.combatPreview.stats.moveSpeed);
}));


test('solo auto progresses without an interactive lease and stops on logout',async()=>authDatabase(async({service,pool})=>{
 const a=await actor(service);
 await a.send(await a.input('battle.start'));
 await a.send(await a.input('world.travel',{islandId:'dawn'}));
 await a.send(await a.input('battle.auto',{enabled:true}));
 const stale=async()=>{
   const {rows}=await pool.query("UPDATE mare_game.character_battles SET tick_at=clock_timestamp()-interval '300 milliseconds' WHERE character_id=$1 RETURNING tick_at",[a.c.id]);
   return rows[0].tick_at.getTime();
 };
 const lastTick=async()=>{
   const {rows}=await pool.query("SELECT tick_at FROM mare_game.character_battles WHERE character_id=$1",[a.c.id]);
   return rows[0].tick_at.getTime();
 };
 await pool.query("UPDATE mare_game.character_control SET expires_at=clock_timestamp()-interval '10 minutes' WHERE character_id=$1",[a.c.id]);
 const before=await stale();
 await battle.tickWorldBattles(pool);
 assert((await lastTick())>before);
 assert.equal((await a.read()).battle.auto,true);
 await service.logout(a.login.token,'local');
 const after=await stale();
 await battle.tickWorldBattles(pool);
 assert.equal(await lastTick(),after);
}));
