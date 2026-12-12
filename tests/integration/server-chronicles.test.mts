import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdtemp,copyFile,readdir,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {authDatabase} from './auth-support.mjs';
import {applyMigrations} from '../../apps/game-server/src/db/migrations.js';
import {completeChroniclesEncounter} from '../../apps/game-server/src/characters/chronicles-rewards.js';
import {tickChroniclesBattles} from '../../apps/game-server/src/characters/chronicles-worker.js';
import {readCharacterState} from '../../apps/game-server/src/characters/state.js';
import {awardWorldLoot} from '../../apps/game-server/src/gameplay/inventory.js';
const require=createRequire(import.meta.url);

async function actor(f:any,level=60,classId='sword'){
 const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
 const character=await f.service.createCharacter(login.token,{name:'Chronicle '+randomUUID().slice(0,8),classId,factionId:'pirate'});
 const lease=await f.service.acquireControl(login.token,character.id),id=character.id;
 const read=()=>f.service.onlineState(login.token,id);
 const input=async(action:string,payload:any={})=>({requestId:randomUUID(),expectedVersion:(await read()).state.version,action,payload,control:{epoch:lease.epoch,token:lease.token}});
 const send=(command:any)=>f.service.command(login.token,id,command);
 const doit=async(action:string,payload:any={})=>send(await input(action,payload));
 await doit('items.initialize');
 await f.pool.query('UPDATE mare_game.character_progression SET level=$2 WHERE character_id=$1',[id,level]);
 await doit('world.initialize');await doit('battle.start');
 const stone={id:randomUUID(),def:262,level:1,plus:0,locked:false,obtainedAt:Date.now(),rarity:'legendary',qty:2};
 await f.pool.query("UPDATE mare_game.game_inventory SET inventory=inventory||$2::jsonb WHERE character_id=$1",[id,JSON.stringify([stone])]);
 return {id,character,login,lease,stone,read,input,send,doit,event:(p:any)=>doit('chronicles.execute',p)};
}
const quantity=(v:any)=>v.originalInventory.inventory.filter((i:any)=>i.def===262).reduce((n:number,i:any)=>n+(i.qty??1),0);
async function prepare(a:any,guardianId='benn-beckman'){await a.event({op:'prepare',guardianId});return (await a.read()).chronicles.encounter;}
async function start(a:any,others:any[]=[],guardianId='benn-beckman'){const room=await prepare(a,guardianId);for(const who of [a,...others])await who.event({op:'ready',nonce:room.nonce,ready:true});await a.event({op:'start',nonce:room.nonce});return (await a.read()).chronicles.encounter;}
async function party(a:any,b:any){await a.doit('party.create');await a.doit('party.invite',{name:b.character.name});const v=await b.read();await b.doit('party.respond',{inviteId:v.party.invites[0].id,accept:true});}
async function settle(f:any,id:string,contributions:any,random:()=>number){
 const c=await f.pool.connect();try{await c.query('BEGIN');const row=(await c.query('SELECT *,clock_timestamp() now FROM mare_game.chronicles_encounters WHERE id=$1 FOR UPDATE',[id])).rows[0];
 row.simulation.contributions=contributions;row.simulation.mobs[0].hp=0;row.simulation.mobs[0].alive=false;
 await completeChroniclesEncounter(c,row,row.simulation,'won',row.now,random);await c.query('COMMIT');
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}

test('Chronicles worker reads the Party support assignment and heals through real navigable movement',async()=>authDatabase(async f=>{
 const leader=await actor(f,40),support=await actor(f,40,'healer');await party(leader,support);
 await leader.doit('party.member',{memberId:support.id,role:'support'});
 await leader.doit('party.configure',{targetPolicy:'same'});
 const encounter=await start(leader,[support]);
 const row=(await f.pool.query('SELECT simulation FROM mare_game.chronicles_encounters WHERE id=$1',[encounter.id])).rows[0];
 const boss=row.simulation.mobs[0];boss.speed=0;boss.chronicles.nextBasic=Date.now()+60000;
 for(const key of Object.keys(boss.chronicles.cooldowns))boss.chronicles.cooldowns[key]=Date.now()+60000;
 await f.pool.query('UPDATE mare_game.chronicles_encounters SET simulation=$2::jsonb WHERE id=$1',[encounter.id,JSON.stringify(row.simulation)]);
 for(const who of [leader,support]){
  const b=(await f.pool.query('SELECT simulation FROM mare_game.character_battles WHERE character_id=$1',[who.id])).rows[0].simulation;
  b.auto=who===support;b.autoSkills=true;b.attackClock=100;b.pending=null;b.skillJob=null;b.actionLockUntil=0;delete b.nextSkillDecision;
  if(who===leader)b.hp=20;
  await f.pool.query('UPDATE mare_game.character_battles SET simulation=$2::jsonb WHERE character_id=$1',[who.id,JSON.stringify(b)]);
  await f.pool.query("UPDATE mare_game.character_world SET x=$2,y=680,path='[]',speed=0 WHERE character_id=$1",[who.id,who===support?660:930]);
 }
 await f.pool.query("UPDATE mare_game.chronicles_encounters SET tick_at=clock_timestamp()-interval '200 milliseconds' WHERE id=$1",[encounter.id]);
 await tickChroniclesBattles(f.pool);
 const world=(await f.pool.query('SELECT x,y FROM mare_game.character_world WHERE character_id=$1',[support.id])).rows[0];
 assert(world.x>660,'support must approach the Party ally before spending the window on an unrelated buff');
 assert(require('../../chronicles-world.js').isWalkable(world.x,world.y));
 // Keep the server clock monotonic through the approach and the real heal
 // windup; repeatedly backdating tick_at would overlap action deadlines.
 for(let i=0;i<24;i++){
  await new Promise(resolve=>setTimeout(resolve,150));
  await tickChroniclesBattles(f.pool);
  const progress=(await f.pool.query('SELECT simulation FROM mare_game.chronicles_encounters WHERE id=$1',[encounter.id])).rows[0].simulation;
  if(progress.contributions[support.id]?.healing>0)break;
 }
 const healed=(await f.pool.query('SELECT simulation FROM mare_game.character_battles WHERE character_id=$1',[leader.id])).rows[0].simulation;
 const updated=(await f.pool.query('SELECT simulation FROM mare_game.chronicles_encounters WHERE id=$1',[encounter.id])).rows[0].simulation;
 assert(healed.hp>20);
 const supportState=(await f.pool.query('SELECT b.simulation,w.x,w.y FROM mare_game.character_battles b JOIN mare_game.character_world w USING(character_id) WHERE b.character_id=$1',[support.id])).rows[0];
 assert(updated.contributions[support.id].healing>0,JSON.stringify({x:supportState.x,y:supportState.y,energy:supportState.simulation.energy,cooldowns:supportState.simulation.cooldowns,skill:supportState.simulation.skillJob?.index,remaining:supportState.simulation.skillJob?.remaining,nextDecision:supportState.simulation.nextSkillDecision-Date.now(),actionLock:supportState.simulation.actionLockUntil-Date.now()}));
 for(const who of [leader,support])assert.equal(quantity(await who.read()),1,'tactics must not consume another entrance item');
}));

test('Chronicles admits solo below the guardian level and consumes only on an idempotent successful start',async()=>authDatabase(async f=>{
 const a=await actor(f,1),p=await prepare(a);assert.equal(quantity(await a.read()),2);
 assert.equal(p.members.length,1);assert.equal(p.members[0].level,1);assert.equal(p.leaderId,a.id);
 await assert.rejects(a.event({op:'start',nonce:p.nonce}),{code:'chronicles_members_not_ready'});
 await a.event({op:'ready',nonce:p.nonce,ready:true});assert.equal(quantity(await a.read()),2);
 const command=await a.input('chronicles.execute',{op:'start',nonce:p.nonce});const first=await a.send(command);await a.send(command);
 let view=await a.read();assert.equal(view.chronicles.encounter.status,'active');assert.equal(quantity(view),1);
 assert.equal(first.chronicles.encounter.id,view.chronicles.encounter.id);assert.equal(view.world.mapId,'santuario-poneglyphs');
 await a.event({op:'start',nonce:p.nonce});assert.equal(quantity(await a.read()),1);
 await a.event({op:'leave'});view=await a.read();assert.equal(view.world.mapId,'lobby');assert.equal(quantity(view),1);
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.chronicles_members WHERE consumed_at IS NOT NULL')).rows[0].n,1);
}));

test('Chronicles reservations reject duel invitations and recheck invitations accepted after preparing',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f),rules={allowPotions:true,allowAkuma:true};
 const invite=await a.doit('duel.execute',{op:'invite',targetId:b.id,rules}),room=await prepare(a);
 await assert.rejects(a.doit('duel.execute',{op:'invite',targetId:b.id,rules}),{code:'chronicles_leave_required'});
 await assert.rejects(b.doit('duel.execute',{op:'invite',targetId:a.id,rules}),{code:'duel_player_unavailable'});
 await assert.rejects(b.doit('duel.execute',{op:'respond',inviteId:invite.duel.inviteId,accept:true}),{code:'duel_player_unavailable'});
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.duel_matches')).rows[0].n,0);
 assert.equal((await a.read()).chronicles.encounter.id,room.id);assert.equal(quantity(await a.read()),2);
 await a.event({op:'ready',nonce:room.nonce,ready:true});await a.event({op:'start',nonce:room.nonce});
 await assert.rejects(b.doit('duel.execute',{op:'invite',targetId:a.id,rules}),{code:'duel_player_unavailable'});
 assert.equal((await a.read()).battle.chroniclesInstanceId,room.id);assert.equal(quantity(await a.read()),1);
 await a.event({op:'leave'});
 const accepted=await b.doit('duel.execute',{op:'respond',inviteId:invite.duel.inviteId,accept:true});
 assert.ok(accepted.duel.matchId);assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.duel_members')).rows[0].n,2);
}));

test('a Party cannot take a peer out of a reserved or projected duel into Chronicles',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f),opponent=await actor(f);await party(a,b);
 const invite=await b.doit('duel.execute',{op:'invite',targetId:opponent.id,rules:{allowPotions:true,allowAkuma:true}});
 const accepted=await opponent.doit('duel.execute',{op:'respond',inviteId:invite.duel.inviteId,accept:true});
 assert.equal((await b.read()).battle.duelInstanceId,undefined);
 await assert.rejects(prepare(a),{code:'chronicles_member_unavailable'});
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.chronicles_encounters')).rows[0].n,0);
 const {tickDuels}=await import('../../apps/game-server/src/characters/duel.js');await tickDuels(f.pool);
 assert.equal((await b.read()).battle.duelInstanceId,accepted.duel.matchId);
 await assert.rejects(prepare(a),{code:'chronicles_member_unavailable'});
 for(const player of [a,b])assert.equal(quantity(await player.read()),2);
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.chronicles_members WHERE consumed_at IS NOT NULL')).rows[0].n,0);
 await b.doit('duel.execute',{op:'leave'});
 assert.equal((await prepare(a)).status,'preparing');
}));

test('Party start validates every inventory again and rolls back all consumption when a participant is missing a Poneglyph',async()=>authDatabase(async f=>{
 const a=await actor(f,40),b=await actor(f,40,'healer');await party(a,b);const p=await prepare(a);
 for(const who of [a,b])await who.event({op:'ready',nonce:p.nonce,ready:true});
 await f.pool.query("UPDATE mare_game.game_inventory SET inventory=(SELECT coalesce(jsonb_agg(x),'[]') FROM jsonb_array_elements(inventory) x WHERE (x->>'def')::int<>262) WHERE character_id=$1",[b.id]);
 await assert.rejects(a.event({op:'start',nonce:p.nonce}),{code:'chronicles_poneglyph_required'});
 assert.equal(quantity(await a.read()),2);assert.equal((await a.read()).chronicles.encounter.status,'preparing');
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.chronicles_members WHERE consumed_at IS NOT NULL')).rows[0].n,0);
 await f.pool.query('UPDATE mare_game.game_inventory SET inventory=inventory||$2::jsonb WHERE character_id=$1',[b.id,JSON.stringify([b.stone])]);
 await a.event({op:'start',nonce:p.nonce});for(const who of [a,b])assert.equal(quantity(await who.read()),1);
}));

test('A mixed-level Party admits a member below the guardian level and credits their actual combat',async()=>authDatabase(async f=>{
 const leader=await actor(f,40),member=await actor(f,20);await party(leader,member);
 const room=await start(leader,[member]);
 for(const who of [leader,member])assert.equal(quantity(await who.read()),1);
 const view=await member.read(),boss=view.battle.mobs[0],battle=view.battle;
 battle.auto=true;battle.autoSkills=false;battle.targetId=boss.id;
 await f.pool.query('UPDATE mare_game.character_battles SET simulation=$2::jsonb WHERE character_id=$1',[member.id,JSON.stringify(battle)]);
 await f.pool.query("UPDATE mare_game.character_battles SET simulation=jsonb_set(simulation,'{auto}','false') WHERE character_id=$1",[leader.id]);
 await f.pool.query("UPDATE mare_game.character_world SET x=$2,y=$3,path='[]',speed=0 WHERE character_id=$1",[member.id,boss.x-20,boss.y]);
 await f.pool.query("UPDATE mare_game.chronicles_encounters SET simulation=jsonb_set(simulation,'{mobs,0,hp}',to_jsonb(1)) WHERE id=$1",[room.id]);
 // Allow the real attack windup to elapse before polling for settlement.
 const deadline=Date.now()+12000;
 let status='active';while(status==='active'&&Date.now()<deadline){
  await new Promise(resolve=>setTimeout(resolve,150));
  await tickChroniclesBattles(f.pool);
  status=(await f.pool.query('SELECT status FROM mare_game.chronicles_encounters WHERE id=$1',[room.id])).rows[0].status;
 }
 assert.equal(status,'won');
 const persisted=(await f.pool.query('SELECT simulation FROM mare_game.chronicles_encounters WHERE id=$1',[room.id])).rows[0].simulation;
 assert(persisted.contributions[member.id].damage>0,'the lower-level member must deal real engine damage');
 const won=await member.read();assert.equal(won.chronicles.encounter.rewards.eligible,true);assert.equal(won.chronicles.encounter.rewards.berry,'20000');
 assert.equal((await leader.read()).chronicles.encounter.rewards.eligible,false,'idle Party membership alone cannot earn the reward');
}));

test('Victory credits damage and support independently exactly once, with mail fallback and fixed official XP/Berry',async()=>authDatabase(async f=>{
 const a=await actor(f,40),b=await actor(f,40,'healer');await party(a,b);const room=await start(a,[b]);
 const beforeA=(await a.read()).state,beforeB=(await b.read()).state;
 const full=Array.from({length:250},()=>({id:randomUUID(),def:0,level:1,plus:0,locked:false,obtainedAt:Date.now(),rarity:'common'}));
 await f.pool.query('UPDATE mare_game.game_inventory SET inventory=$2::jsonb WHERE character_id=$1',[b.id,JSON.stringify(full)]);
 const contribution={[a.id]:{damage:25,healing:0,support:0},[b.id]:{damage:0,healing:15,support:1}};
 let rolls=0;await settle(f,room.id,contribution,()=>{rolls++;return 0;});assert.equal(rolls,6,'three independent rolls per eligible participant');
 await settle(f,room.id,contribution,()=>{throw Error('already settled reward must never reroll');});
 const xp=BigInt(Math.floor(require('../../character-catalog.js').xpNeeded(40)*.2));
 for(const [who,before] of [[a,beforeA],[b,beforeB]]){const v=await who.read();assert.equal(BigInt(v.state.experience)-BigInt(before.experience),xp);assert.equal(BigInt(v.state.gold)-BigInt(before.gold),20000n);assert.equal(v.chronicles.encounter.rewards.eligible,true);assert.equal(v.chronicles.encounter.rewards.drops.length,3);}
 const mail=(await f.pool.query("SELECT attachments FROM mare_game.social_mail WHERE character_id=$1 AND source_id=$2 AND reward_id='chronicles-victory'",[b.id,room.id])).rows;
 assert.equal(mail.length,1);assert.deepEqual(mail[0].attachments.map((i:any)=>i.def).sort((x:number,y:number)=>x-y),[229,269,282]);
 const v=await a.read();assert.equal(v.originalInventory.inventory.find((i:any)=>i.def===269).qty,1);assert.equal(v.originalInventory.inventory.find((i:any)=>i.def===229).quantity,1);
}));

test('Idle entrants, defeat, and outsiders cannot receive or interfere with Chronicles rewards',async()=>authDatabase(async f=>{
 const a=await actor(f,40),b=await actor(f,40),outside=await actor(f);await party(a,b);const room=await start(a,[b]);
 assert.equal((await outside.read()).chronicles.encounter,null);
 await assert.rejects(a.doit('world.travel',{islandId:'dawn'}),{code:'chronicles_leave_required'});
 await assert.rejects(a.doit('party.leave'),{code:'chronicles_leave_required'});
 await settle(f,room.id,{[a.id]:{damage:1,healing:0,support:0}},()=>.99);
 assert.equal((await b.read()).chronicles.encounter.rewards.eligible,false);
 assert.equal((await outside.read()).state.gold,'120');
 await a.event({op:'return'});await b.event({op:'return'});
 const again=await start(a,[b]),before=(await a.read()).state;
 const c=await f.pool.connect();try{await c.query('BEGIN');const row=(await c.query('SELECT *,clock_timestamp() now FROM mare_game.chronicles_encounters WHERE id=$1 FOR UPDATE',[again.id])).rows[0];await completeChroniclesEncounter(c,row,row.simulation,'lost',row.now,()=>{throw Error('defeat must not roll loot');});await c.query('COMMIT');}finally{c.release();}
 const after=await a.read();assert.equal(after.state.experience,before.experience);assert.equal(after.state.gold,before.gold);assert.equal(quantity(after),0);
}));

test('Preparation names a member without a Poneglyph and cannot be joined by an outside invite',async()=>authDatabase(async f=>{
 const a=await actor(f,40),b=await actor(f,40),outside=await actor(f,40);await party(a,b);
 await a.doit('party.invite',{name:outside.character.name});const invite=(await outside.read()).party.invites[0];
 await f.pool.query("UPDATE mare_game.game_inventory SET inventory=(SELECT coalesce(jsonb_agg(x),'[]') FROM jsonb_array_elements(inventory) x WHERE (x->>'def')::int<>262) WHERE character_id=$1",[b.id]);
 const p=await prepare(a),member=p.members.find((m:any)=>m.id===b.id);
 assert.equal(member.name,b.character.name);assert.equal(member.hasPoneglyph,false);assert.equal(quantity(await a.read()),2);
 await assert.rejects(b.event({op:'ready',nonce:p.nonce,ready:true}),{code:'chronicles_poneglyph_required'});
 await assert.rejects(outside.doit('party.respond',{inviteId:invite.id,accept:true}),{code:'chronicles_leave_required'});
 assert.equal((await outside.read()).chronicles.encounter,null);
}));

test('Concurrent starts consume once and a new controller resumes the same wounded guardian',async()=>authDatabase(async f=>{
 const a=await actor(f),p=await prepare(a);await a.event({op:'ready',nonce:p.nonce,ready:true});
 const first=await a.input('chronicles.execute',{op:'start',nonce:p.nonce}),second={...first,requestId:randomUUID()};
 const replies=await Promise.allSettled([a.send(first),a.send(second)]);assert.equal(replies.filter(r=>r.status==='fulfilled').length,1);
 assert.equal(quantity(await a.read()),1);
 await f.pool.query("UPDATE mare_game.chronicles_encounters SET simulation=jsonb_set(simulation,'{mobs,0,hp}',to_jsonb(321)) WHERE id=$1",[p.id]);
 await f.pool.query("UPDATE mare_game.chronicles_members SET last_seen=clock_timestamp()-interval '11 seconds' WHERE character_id=$1",[a.id]);
 await f.pool.query("UPDATE mare_game.chronicles_encounters SET tick_at=clock_timestamp()-interval '250 milliseconds' WHERE id=$1",[p.id]);
 await tickChroniclesBattles(f.pool);
 assert.equal((await f.pool.query('SELECT status FROM mare_game.chronicles_encounters WHERE id=$1',[p.id])).rows[0].status,'active');
 const resumed=await f.service.acquireControl(a.login.token,a.id,a.lease.epoch);Object.assign(a.lease,resumed);
 const view=await a.read();assert.equal(view.chronicles.encounter.id,p.id);assert.equal(view.battle.mobs[0].hp,321);assert.equal(quantity(view),1);
 await a.event({op:'start',nonce:p.nonce});assert.equal(quantity(await a.read()),1);
}));

test('Authoritative worker commits actual victory and defeat without ordinary monster loot or a second Poneglyph',async()=>authDatabase(async f=>{
 const a=await actor(f),room=await start(a),view=await a.read(),boss=view.battle.mobs[0];
 const b=view.battle;b.auto=true;b.autoSkills=false;b.potions=0;b.targetId=boss.id;
 await f.pool.query('UPDATE mare_game.character_battles SET simulation=$2::jsonb WHERE character_id=$1',[a.id,JSON.stringify(b)]);
 await f.pool.query("UPDATE mare_game.character_world SET x=$2,y=$3,path='[]',speed=0 WHERE character_id=$1",[a.id,boss.x-20,boss.y]);
 await f.pool.query("UPDATE mare_game.chronicles_encounters SET simulation=jsonb_set(simulation,'{mobs,0,hp}',to_jsonb(1)) WHERE id=$1",[room.id]);
 let status='active';for(let n=0;n<8&&status==='active';n++){
  await f.pool.query("UPDATE mare_game.chronicles_encounters SET tick_at=clock_timestamp()-interval '1 second' WHERE id=$1",[room.id]);await tickChroniclesBattles(f.pool);
  status=(await f.pool.query('SELECT status FROM mare_game.chronicles_encounters WHERE id=$1',[room.id])).rows[0].status;
 }
 assert.equal(status,'won');const won=await a.read();assert.equal(won.chronicles.encounter.rewards.eligible,true);assert.equal(quantity(won),1);
 assert.equal(BigInt(won.state.gold)-BigInt(view.state.gold),20000n);
 assert.equal((await f.pool.query("SELECT count(*)::int n FROM mare_game.game_inventory_events WHERE character_id=$1 AND action='chronicles.victory'",[a.id])).rows[0].n,1);
 await a.event({op:'return'});const next=await start(a),before=(await a.read()).state;
 await f.pool.query("UPDATE mare_game.character_battles SET simulation=jsonb_set(simulation,'{hp}',to_jsonb(0)) WHERE character_id=$1",[a.id]);
 await f.pool.query("UPDATE mare_game.chronicles_encounters SET tick_at=clock_timestamp()-interval '1 second' WHERE id=$1",[next.id]);await tickChroniclesBattles(f.pool);
 const lost=await a.read();assert.equal(lost.chronicles.encounter.status,'lost');assert.equal(lost.state.gold,before.gold);assert.equal(quantity(lost),0);
 await tickChroniclesBattles(f.pool);assert.equal((await a.read()).battle.hp,0,'no automatic respawn inside a defeated instance');
}));

test('Chronicles manual health and mana potions share a 15 second server cooldown',async()=>authDatabase(async f=>{
 const a=await actor(f);await start(a);
 await f.pool.query("UPDATE mare_game.character_battles SET simulation=jsonb_set(jsonb_set(simulation,'{hp}',to_jsonb(1)),'{energy}',to_jsonb(1)) WHERE character_id=$1",[a.id]);
 await f.pool.query('UPDATE mare_game.game_inventory SET mana_potions=3 WHERE character_id=$1',[a.id]);
 await a.doit('potions.use',{kind:'health'});const after=await a.read();
 assert(after.battle.potionReadyAt-Date.parse(after.world.serverNow)>14000);assert(after.battle.potionReadyAt-Date.parse(after.world.serverNow)<=15000);
 await assert.rejects(a.doit('potions.use',{kind:'mana'}),{code:'potion_cooldown'});
 await f.pool.query("UPDATE mare_game.character_battles SET simulation=jsonb_set(simulation,'{potionReadyAt}',to_jsonb((extract(epoch FROM clock_timestamp())*1000)::bigint-1)) WHERE character_id=$1",[a.id]);
 await a.doit('potions.use',{kind:'mana'});assert.equal((await a.read()).originalInventory.manaPotions,2);
}));

test('Only eligible world hunt drops use boost and Kingdom War multipliers and preserve a full inventory through mail',async()=>authDatabase(async f=>{
 const a=await actor(f),full=Array.from({length:250},()=>({id:randomUUID(),def:0,level:1,plus:0,locked:false,obtainedAt:Date.now(),rarity:'common'}));
 await f.pool.query('UPDATE mare_game.game_inventory SET inventory=$2::jsonb WHERE character_id=$1',[a.id,JSON.stringify(full)]);
 const award=async(source='world',value=.0015)=>{const c=await f.pool.connect();try{await c.query('BEGIN');const requestId=randomUUID(),state=await readCharacterState(c,a.id);
  await awardWorldLoot(c,a.id,requestId,state,[{id:requestId,area:'beach',reward:{xp:0,gold:0,potionChance:0,potions:1},monster:{source,type:'bandit',level:1}}],undefined,0,{rng:()=>value});
  await c.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1',[a.id]);
  const nextState=await readCharacterState(c,a.id);
  await c.query('INSERT INTO mare_game.character_commands(character_id,request_id,request_hash,result) VALUES($1,$2,repeat(\'a\',64),$3::jsonb)',[a.id,requestId,JSON.stringify({requestId,action:'battle.reward',state:nextState})]);await c.query('COMMIT');
 }catch(error){await c.query('ROLLBACK');throw error;}finally{c.release();}};
 const count=async()=>(await f.pool.query("SELECT count(*)::int n FROM mare_game.social_mail WHERE character_id=$1 AND reward_id='chronicles-poneglyph'",[a.id])).rows[0].n;
 await award();assert.equal(await count(),0,'0.15% roll misses a 0.10% base chance');
 await f.pool.query("UPDATE mare_game.character_progression SET drop_boost_until=clock_timestamp()+interval '1 hour' WHERE character_id=$1",[a.id]);
 await award();assert.equal(await count(),1,'2x hunt drop boost applies');
 await award('boss-dungeon',0);await award('prison',0);await award('chronicles',0);await award('weekly-boss',0);await award('pvp',0);assert.equal(await count(),1);
 await f.pool.query("UPDATE mare_game.character_progression SET drop_boost_until=NULL WHERE character_id=$1",[a.id]);
 await f.pool.query("INSERT INTO mare_game.kingdom_war_editions(id,state) VALUES(current_date,'{}') ON CONFLICT DO NOTHING");
 await f.pool.query("INSERT INTO mare_game.kingdom_war_grants(edition_id,character_id,crew_id,joined_at,starts_at,expires_at,benefits) VALUES(current_date,$1,$2,clock_timestamp(),clock_timestamp()-interval '1 second',clock_timestamp()+interval '1 hour','{\"drop\":1}')",[a.id,randomUUID()]);
 await award();assert.equal(await count(),2,'existing Kingdom War drop benefits apply');
 const letters=(await f.pool.query("SELECT attachments FROM mare_game.social_mail WHERE character_id=$1 AND reward_id='chronicles-poneglyph'",[a.id])).rows;
 assert(letters.every(r=>r.attachments[0].def===262&&r.attachments[0].qty===1));assert.equal((await a.read()).originalInventory.inventory.length,250);
}));

test('A failure after every consumption rolls back items, movement, membership, and journal as one transaction',async()=>authDatabase(async f=>{
 const a=await actor(f,40),b=await actor(f,40);await party(a,b);const p=await prepare(a);
 for(const who of [a,b])await who.event({op:'ready',nonce:p.nonce,ready:true});
 await f.pool.query(`CREATE FUNCTION mare_game.chronicles_fixture_failure() RETURNS trigger LANGUAGE plpgsql AS $$
 BEGIN IF NEW.status='active' THEN RAISE EXCEPTION 'fixture_late_start_failure'; END IF; RETURN NEW; END $$;
 CREATE TRIGGER chronicles_fixture_failure BEFORE UPDATE ON mare_game.chronicles_encounters FOR EACH ROW EXECUTE FUNCTION mare_game.chronicles_fixture_failure()`);
 await assert.rejects(a.event({op:'start',nonce:p.nonce}),/fixture_late_start_failure/);
 for(const who of [a,b]){const view=await who.read();assert.equal(quantity(view),2);assert.equal(view.world.mapId,'lobby');assert.equal(view.battle.chroniclesInstanceId,undefined);}
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.chronicles_members WHERE consumed_at IS NOT NULL')).rows[0].n,0);
 assert.equal((await f.pool.query("SELECT count(*)::int n FROM mare_game.game_inventory_events WHERE action='chronicles.consume'")).rows[0].n,0);
 await f.pool.query('DROP TRIGGER chronicles_fixture_failure ON mare_game.chronicles_encounters; DROP FUNCTION mare_game.chronicles_fixture_failure()');
 await a.event({op:'start',nonce:p.nonce});for(const who of [a,b])assert.equal(quantity(await who.read()),1);
}));

test('A participant absent at victory does not receive rewards, even with earlier damage',async()=>authDatabase(async f=>{
 const a=await actor(f,40),b=await actor(f,40);await party(a,b);const room=await start(a,[b]);
 const before=(await b.read()).state;
 await f.pool.query("UPDATE mare_game.chronicles_members SET last_seen=clock_timestamp()-interval '11 seconds' WHERE character_id=$1",[b.id]);
 let rolls=0;await settle(f,room.id,{[a.id]:{damage:1},[b.id]:{damage:20}},()=>{rolls++;return .99;});
 assert.equal(rolls,3);const view=await b.read();assert.equal(view.chronicles.encounter.rewards.eligible,false);assert.equal(view.chronicles.encounter.rewards.reason,'absent');assert.equal(view.state.gold,before.gold);assert.equal(view.state.experience,before.experience);
}));

test('The additive migration follows main 0129, preserves data, and upgrades only the audited world signature',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'chronicles-before-')),upgraded=await mkdtemp(join(tmpdir(),'chronicles-after-'));
 try{
  const migrations=fileURLToPath(new URL('../../apps/game-server/migrations/',import.meta.url));
  // Exercise this historical 0129 -> Chronicles upgrade in isolation; newer
  // independent features have their own migration/rollback fixtures.
  for(const name of await readdir(migrations))if(name.endsWith('.sql')){
   if(name<'0130_')await copyFile(join(migrations,name),join(directory,name));
   if(name<'0132_')await copyFile(join(migrations,name),join(upgraded,name));
  }
  await authDatabase(async f=>{
   assert.deepEqual((await f.pool.query('SELECT name FROM mare_meta.schema_migrations ORDER BY name DESC LIMIT 2')).rows.map(r=>r.name),['0129_staff_broadcasts.sql','0128_market_wallet_legacy_writers.sql']);
   // This fixture deliberately stops before 0130. Current onlineState readers
   // require later schemas (for example prison.cycle_day from 0136), so seed
   // the historical tables directly instead of starting today's game service.
   const historicalActor=async()=>{
    const id=randomUUID(),item={id:randomUUID(),def:0,level:7,plus:4,locked:true,rarity:'rare',obtainedAt:1};
    await f.pool.query("INSERT INTO mare_game.accounts(id,provider,subject) VALUES($1::uuid,'migration-fixture',$1::uuid::text)",[id]);
    await f.pool.query("INSERT INTO mare_game.characters(id,account_id,name,class_id,faction_id,state_version) VALUES($1,$1,$2,'sword','pirate',3)",[id,'Historical '+id.slice(0,8)]);
    await f.pool.query('INSERT INTO mare_game.character_progression(character_id,level,experience,gold) VALUES($1,7,85,90)',[id]);
    await f.pool.query("INSERT INTO mare_game.character_commands(character_id,request_id,request_hash,result) VALUES($1,$1,repeat('a',64),'{}')",[id]);
    await f.pool.query(`INSERT INTO mare_game.game_inventory(character_id,inventory,equipment,materials,potions,forge_seq,forge_history,alpha_snapshot,initialized_request_id)
     VALUES($1,$2::jsonb,$3::jsonb,12,7,5,'[]','{}',$1)`,[id,JSON.stringify([item]),JSON.stringify({weapon:item.id})]);
    await f.pool.query(`INSERT INTO mare_game.character_world(character_id,rules_hash,map_id,area,x,y,path,speed,direction,started_at,motion_until)
     VALUES($1,repeat('a',64),'lobby',NULL,300,300,'[]',0,'front',statement_timestamp(),statement_timestamp())`,[id]);
    return {id};
   };
   const a=await historicalActor(),other=await historicalActor(),before=(await f.pool.query('SELECT character_id,inventory,equipment FROM mare_game.game_inventory ORDER BY character_id')).rows;
   const progress=(await f.pool.query('SELECT * FROM mare_game.character_progression ORDER BY character_id')).rows;
   await f.pool.query("UPDATE mare_game.character_world SET rules_hash='297a22af6b9ac7cb1295798d9f8a590a4c228f5016bf4cc35a1408010984022a' WHERE character_id=$1",[a.id]);
   await f.pool.query("UPDATE mare_game.character_world SET rules_hash=repeat('f',64) WHERE character_id=$1",[other.id]);
   assert.deepEqual(await applyMigrations(f.pool,upgraded),['0130_chronicles.sql','0131_manual_stacks.sql']);
   const actionCheck=(await f.pool.query("SELECT pg_get_expr(conbin,conrelid) AS rule,convalidated FROM pg_constraint WHERE conrelid='mare_game.game_inventory_events'::regclass AND conname='game_inventory_events_action_check'")).rows[0];
   assert.equal(actionCheck.convalidated,true);
   for(const action of ['chronicles.consume','chronicles.victory','items.split','items.merge','items.sell-batch'])assert.ok(actionCheck.rule.includes("'"+action+"'"),action);
   assert.deepEqual(await applyMigrations(f.pool,upgraded),[]);
   const hashes=(await f.pool.query('SELECT character_id,rules_hash FROM mare_game.character_world')).rows;
   assert.equal(hashes.find(r=>r.character_id===a.id)!.rules_hash,require('../../world-catalog.cjs').load().rulesHash);
   assert.equal(hashes.find(r=>r.character_id===other.id)!.rules_hash,'f'.repeat(64));
   assert.deepEqual((await f.pool.query('SELECT character_id,inventory,equipment FROM mare_game.game_inventory ORDER BY character_id')).rows,before);
   assert.deepEqual((await f.pool.query('SELECT * FROM mare_game.character_progression ORDER BY character_id')).rows,progress);
  },directory);
 }finally{await Promise.all([rm(directory,{recursive:true,force:true}),rm(upgraded,{recursive:true,force:true})]);}
});

test('A newly provisioned runtime can start and settle Chronicles but cannot reset consumption or reward receipts',async()=>authDatabase(async f=>{
 const pg=(await import('pg')).default,{AuthService}=await import('../../apps/game-server/src/auth/service.js');
 const role='chronicles_'+randomUUID().replaceAll('-',''),password=randomUUID();let pool:InstanceType<typeof pg.Pool>|undefined;
 await f.pool.query('CREATE ROLE "'+role+'" LOGIN PASSWORD \''+password+'\' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS');
 try{
  await f.pool.query((await readFile(new URL('../../infra/postgres/grant-auth.sql',import.meta.url),'utf8')).replaceAll('mare_runtime','"'+role+'"'));
  const url=new URL(f.pool.options.connectionString!);url.username=role;url.password=password;pool=new pg.Pool({connectionString:url.toString(),max:8});
  const service=new AuthService({pool,provider:f.provider,vault:f.vault,policy:{absoluteMs:3600000,idleMs:300000,recheckMs:60000},origin:'https://localhost:9443'});
  const runtime={...f,pool,service},a=await actor(runtime),room=await start(a);
  await settle(runtime,room.id,{[a.id]:{damage:1}},()=>.99);
  assert.equal((await a.read()).chronicles.encounter.rewards.berry,'20000');
  await assert.rejects(pool.query('UPDATE mare_game.chronicles_members SET consumed_at=NULL,consumed_item_id=NULL'),{code:'23514'});
  await assert.rejects(pool.query("UPDATE mare_game.chronicles_members SET result='{}'"),{code:'23514'});
  await assert.rejects(pool.query('UPDATE mare_game.chronicles_members SET rewarded_at=NULL,reward_request_id=NULL'),{code:'23514'});
  for(const sql of ['DELETE FROM mare_game.chronicles_members','UPDATE mare_game.chronicles_members SET character_id=gen_random_uuid()',
   'UPDATE mare_game.chronicles_encounters SET guardian_id=\'marco\'','DELETE FROM mare_game.character_commands'])await assert.rejects(pool.query(sql),{code:'42501'});
  await a.event({op:'return'});assert.equal((await a.read()).world.mapId,'lobby');
 }finally{await pool?.end();await f.pool.query('DROP OWNED BY "'+role+'"; DROP ROLE "'+role+'"');}
}));

test('every Poneglyph guardian persists an independent 5 percent essence trial, quantity, and replayed misses without reroll',async()=>authDatabase(async f=>{
 const cases=[['benn-beckman',262,1],['bon-clay',263,2],['enel',264,2],['franky',265,3],['brook',266,3],['eustass-kid',267,4],['marco',268,5]] as const;
 const count=(view:any)=>view.originalInventory.inventory.filter((i:any)=>i.def===282).reduce((n:number,i:any)=>n+i.qty,0);
 const receipt=async(id:string,characterId:string)=>(await f.pool.query('SELECT result,reward_request_id FROM mare_game.chronicles_members WHERE encounter_id=$1 AND character_id=$2',[id,characterId])).rows[0];
 for(const [guardianId,def,qty] of cases){
  const a=await actor(f,180);await f.pool.query('UPDATE mare_game.game_inventory SET inventory=$2::jsonb WHERE character_id=$1',[a.id,JSON.stringify([{...a.stone,def}])]);
  const hit=await start(a,[],guardianId);let rolls=0;await settle(f,hit.id,{[a.id]:{damage:1}},()=>[.99,.99,.049999][rolls++]!);assert.equal(rolls,3);
  const won=await a.read(),hitReceipt=await receipt(hit.id,a.id);assert.equal(count(won),qty,guardianId);assert.deepEqual(hitReceipt.result.drops,[{defIndex:282,name:'Essência do Despertar',qty,mailbox:false}]);
  await settle(f,hit.id,{[a.id]:{damage:1}},()=>{throw Error('a committed hit must never reroll');});assert.deepEqual(await receipt(hit.id,a.id),hitReceipt);assert.deepEqual((await a.read()).originalInventory,won.originalInventory);assert.deepEqual((await a.read()).state,won.state);
  await a.event({op:'return'});const miss=await start(a,[],guardianId);rolls=0;await settle(f,miss.id,{[a.id]:{damage:1}},()=>[.99,.99,.05][rolls++]!);assert.equal(rolls,3);
  const missed=await a.read(),missReceipt=await receipt(miss.id,a.id);assert.equal(missReceipt.result.eligible,true);assert.deepEqual(missReceipt.result.drops,[]);assert.equal(count(missed),qty,'5% is a chance, never a guaranteed item');
  await settle(f,miss.id,{[a.id]:{damage:1}},()=>{throw Error('a committed miss must never reroll');});assert.deepEqual(await receipt(miss.id,a.id),missReceipt);assert.deepEqual((await a.read()).originalInventory,missed.originalInventory);assert.deepEqual((await a.read()).state,missed.state);
 }
 assert.equal((await f.pool.query("SELECT count(*)::int n FROM mare_game.game_inventory_events WHERE action='chronicles.victory'")).rows[0].n,14);
}));
