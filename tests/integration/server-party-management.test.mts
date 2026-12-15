import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {authDatabase} from './auth-support.mjs';
import {tickPartyBattles} from '../../apps/game-server/src/characters/party-worker.js';
import {awardWorldLoot} from '../../apps/game-server/src/gameplay/inventory.js';
import {readCharacterState} from '../../apps/game-server/src/characters/state.js';
const E=createRequire(import.meta.url)('../../world-battle.cjs');

async function actor(f:any){
 const login=await f.service.login(randomUUID()+'@example.invalid','fixture'),name='Management '+randomUUID().slice(0,8);
 const character=await f.service.createCharacter(login.token,{name,classId:'sword',factionId:'pirate'}),lease=await f.service.acquireControl(login.token,character.id);
 const read=()=>f.service.onlineState(login.token,character.id);
 const input=async(action:string,payload:any={})=>({requestId:randomUUID(),expectedVersion:(await read()).state.version,action,payload,control:{epoch:lease.epoch,token:lease.token}});
 const send=(command:any)=>f.service.command(login.token,character.id,command),doit=async(action:string,payload:any={})=>send(await input(action,payload));
 for(const action of ['items.initialize','world.initialize','battle.start'])await doit(action);
 return {id:character.id,name,login,read,input,send,doit,frame:()=>f.service.onlineFrame(login.token,character.id)};
}
async function group(f:any,size=2){
 const members=[];for(let i=0;i<size;i++)members.push(await actor(f));
 const leader=members[0]!;await leader.doit('party.create');
 for(const peer of members.slice(1)){
  await leader.doit('party.invite',{name:peer.name});const invite=(await peer.read()).party.invites.find((entry:any)=>entry.status==='pending');
  await peer.doit('party.respond',{inviteId:invite.id,accept:true});
 }
 return members;
}
async function begin(members:any[],destination='dawn',kind='hunt'){
 const leader=members[0];await leader.doit('party.prepare',{kind,destination});
 const nonce=(await leader.read()).party.group.preparation.nonce;
 for(const member of members)await member.doit('party.ready',{nonce,ready:true});
 await leader.doit('party.start',{nonce});return (await leader.read()).battle.partyInstanceId;
}
async function kill(f:any,members:any[],killer:any){
 const view=await killer.read(),room=(await f.pool.query('SELECT simulation FROM mare_game.party_instances WHERE id=$1',[view.battle.partyInstanceId])).rows[0].simulation;
 const mob=room.mobs.find((entry:any)=>entry.alive);Object.assign(mob,{hp:1,defense:0,attackClock:999,engaged:false});
 await f.pool.query('UPDATE mare_game.party_instances SET simulation=$2 WHERE id=$1',[room.id,JSON.stringify(room)]);
 for(const member of members){
  const current=await member.read();current.battle.auto=false;current.battle.autoSkills=false;current.battle.pending=member.id===killer.id?{targetId:mob.id,remaining:0}:null;
  await f.pool.query('UPDATE mare_game.character_battles SET simulation=$2 WHERE character_id=$1',[member.id,JSON.stringify(current.battle)]);
  await f.pool.query("UPDATE mare_game.character_world SET x=$2,y=$3,path='[]',speed=0 WHERE character_id=$1",[member.id,mob.x-20,mob.y]);
 }
 await f.pool.query("UPDATE mare_game.party_instances SET tick_at=clock_timestamp()-interval '150 milliseconds' WHERE id=$1",[room.id]);
 await Promise.all([tickPartyBattles(f.pool),tickPartyBattles(f.pool)]);return {room,mob};
}

test('captain settings and member consent persist with server ownership checks',async()=>authDatabase(async f=>{
 const [leader,peer]=await group(f),outsider=await actor(f);
 await assert.rejects(peer!.doit('party.configure',{targetPolicy:'same'}),{code:'party_leader_required'});
 await assert.rejects(peer!.doit('party.member',{memberId:leader!.id,role:'tank'}),{code:'party_leader_required'});
 await assert.rejects(leader!.doit('party.configure',{lootMemberId:outsider.id}),{code:'party_member_missing'});
 await leader!.doit('party.configure',{lootMemberId:'random'});
 assert.equal((await peer!.read()).party.group.lootMemberId,'random');
 await leader!.doit('party.configure',{targetPolicy:'lowest_hp',lootMemberId:peer!.id});
 await leader!.doit('party.member',{memberId:peer!.id,role:'mage'});
 await peer!.doit('party.preferences',{autoFollow:true});
 const state=(await leader!.read()).party.group,member=state.members.find((entry:any)=>entry.id===peer!.id);
 assert.equal(state.targetPolicy,'lowest_hp');assert.equal(state.lootMemberId,peer!.id);assert.equal(member.role,'mage');assert.equal(member.autoFollow,true);
 assert.equal(state.members.find((entry:any)=>entry.id===leader!.id).autoFollow,false);
 const motion=(await peer!.frame()).partyMotion.group;assert.equal(motion.targetPolicy,'lowest_hp');assert.equal(motion.members.find((entry:any)=>entry.id===peer!.id).role,'mage');
 await peer!.doit('party.leave');assert.equal((await leader!.read()).party.group.lootMemberId,null);
}));

test('leaving a hunting map keeps membership and rejoining resumes the same wounded room',async()=>authDatabase(async f=>{
 const members=await group(f),[leader,peer]=members,instance=await begin(members),groupId=(await leader!.read()).party.group.id;
 const room=(await f.pool.query('SELECT simulation FROM mare_game.party_instances WHERE id=$1',[instance])).rows[0].simulation;
 room.mobs[0].hp=Math.max(1,room.mobs[0].hp-7);const mob={id:room.mobs[0].id,hp:room.mobs[0].hp};
 await f.pool.query('UPDATE mare_game.party_instances SET simulation=$2 WHERE id=$1',[instance,JSON.stringify(room)]);
 await peer!.doit('world.return');const away=await peer!.read();
 assert.equal(away.party.group.id,groupId);assert.equal(away.world.mapId,'lobby');assert.equal(away.battle.partyInstanceId,undefined);
 assert.equal(away.party.group.members.find((entry:any)=>entry.id===peer!.id).inActivity,false);
 await peer!.doit('world.travel',{islandId:'dawn'});const returned=await peer!.read();
 assert.equal(returned.battle.partyInstanceId,instance);assert.equal(returned.party.group.id,groupId);
 assert.equal(returned.battle.mobs.find((entry:any)=>entry.id===mob.id).hp,mob.hp);
 await peer!.doit('world.return');await leader!.doit('world.return');
 await f.pool.query("UPDATE mare_game.party_instances SET tick_at=clock_timestamp()-interval '150 milliseconds' WHERE id=$1",[instance]);await tickPartyBattles(f.pool);
 assert.equal((await f.pool.query('SELECT ended_at FROM mare_game.party_instances WHERE id=$1',[instance])).rows[0].ended_at,null);
 await peer!.doit('party.rejoin');assert.equal((await peer!.read()).battle.partyInstanceId,instance);
}));

test('party map detachment preserves the chosen automatic hunt through the port and a solo destination',async()=>authDatabase(async f=>{
 const members=await group(f),[leader,peer]=members;await begin(members);
 await f.pool.query('UPDATE mare_game.character_progression SET level=30 WHERE character_id=ANY($1::uuid[])',[members.map(member=>member.id)]);
 await peer!.doit('world.return');assert.equal((await peer!.read()).battle.archipelagoAuto,true);
 await peer!.doit('world.travel',{islandId:'orange-town'});const solo=await peer!.read();
 assert.equal(solo.battle.partyInstanceId,undefined);assert.equal(solo.battle.auto,true);assert.equal(solo.party.group.id,(await leader!.read()).party.group.id);
 await peer!.doit('battle.auto',{enabled:false});await peer!.doit('world.return');await peer!.doit('world.travel',{islandId:'conchas'});
 assert.equal((await peer!.read()).battle.auto,false,'an explicit manual choice is preserved too');
 await peer!.doit('world.return');await peer!.doit('world.travel',{islandId:'dawn'});
 const rejoined=await peer!.read();assert.equal(rejoined.battle.partyInstanceId,(await leader!.read()).battle.partyInstanceId);assert.equal(rejoined.battle.auto,false,'rejoining a hunt also respects the explicit manual choice');
}));

test('captain travel carries only opted-in eligible members and leaves the others in the same group',async()=>authDatabase(async f=>{
 const members=await group(f,3),[leader,following,remaining]=members;await begin(members);
 await f.pool.query('UPDATE mare_game.character_progression SET level=30 WHERE character_id=ANY($1::uuid[])',[members.map(member=>member.id)]);
 await following!.doit('party.preferences',{autoFollow:true});
 const before=await leader!.read(),command=await leader!.input('world.travel',{islandId:'conchas'});
 await leader!.send(command);await leader!.send(command);
 const next=await leader!.read(),follower=await following!.read(),staying=await remaining!.read();
 assert.equal(next.world.mapId,'conchas');assert.equal(follower.world.mapId,'conchas');assert.equal(follower.battle.partyInstanceId,next.battle.partyInstanceId);
 assert.equal(staying.world.mapId,'dawn');assert.equal(staying.battle.partyInstanceId,undefined);assert.equal(staying.party.group.id,before.party.group.id);
 assert.notEqual(next.battle.partyInstanceId,before.battle.partyInstanceId);
 assert(staying.battle.mobs.every((mob:any)=>!before.battle.mobs.some((old:any)=>old.id===mob.id)),'detached solo monsters have fresh identities');
 await remaining!.doit('party.rejoin');assert.equal((await remaining!.read()).battle.partyInstanceId,next.battle.partyInstanceId);
 await following!.doit('party.preferences',{autoFollow:false});
 await leader!.doit('world.travel',{islandId:'orange-town'});
 assert.equal((await following!.read()).world.mapId,'conchas');assert.equal((await leader!.read()).party.group.members.length,3);
}));

test('preparing a different map replaces an active hunt after consent and validates destination before moving anyone',async()=>authDatabase(async f=>{
 const members=await group(f),[leader,peer]=members,instance=await begin(members);
 await assert.rejects(leader!.doit('world.travel',{islandId:'marineford-06'}));
 assert.equal((await leader!.read()).battle.partyInstanceId,instance);assert.equal((await peer!.read()).battle.partyInstanceId,instance);
 await f.pool.query('UPDATE mare_game.character_progression SET level=30 WHERE character_id=ANY($1::uuid[])',[members.map(member=>member.id)]);
 await peer!.doit('party.preferences',{autoFollow:true});await leader!.doit('party.prepare',{kind:'hunt',destination:'conchas'});
 const plan=(await leader!.read()).party.group.preparation;assert.equal(plan.ready[peer!.id],true);assert.equal(plan.ready[leader!.id],true);
 await peer!.doit('party.preferences',{autoFollow:false});assert.equal((await leader!.read()).party.group.preparation.ready[peer!.id],false,'disabling auto-follow revokes automatic consent to the pending trip');
 await assert.rejects(leader!.doit('party.start',{nonce:plan.nonce}),{code:'party_not_ready'});
 await peer!.doit('party.preferences',{autoFollow:true});assert.equal((await leader!.read()).party.group.preparation.ready[peer!.id],true);
 await peer!.doit('party.ready',{nonce:plan.nonce,ready:false});await assert.rejects(leader!.doit('party.start',{nonce:plan.nonce}),{code:'party_not_ready'});
 await peer!.doit('party.ready',{nonce:plan.nonce,ready:true});await leader!.doit('party.start',{nonce:plan.nonce});
 assert.equal((await leader!.read()).world.mapId,'conchas');assert.equal((await peer!.read()).world.mapId,'conchas');
 assert.notEqual((await leader!.read()).battle.partyInstanceId,instance);
}));

test('auto-follow does not pull a member out of Coliseu or bypass another members level requirement',async()=>authDatabase(async f=>{
 const members=await group(f,3),[leader,fighting,lowLevel]=members;
 for(const member of members.slice(1))await member.doit('party.preferences',{autoFollow:true});
 await f.pool.query('UPDATE mare_game.character_progression SET level=30 WHERE character_id=ANY($1::uuid[])',[[leader!.id,fighting!.id]]);
 const requestId=randomUUID(),state=(await fighting!.read()).state;
 await f.pool.query("INSERT INTO mare_game.coliseu_seasons(id,number,starts_at,ends_at) VALUES('coliseu-999999',999999,clock_timestamp()-interval '1 day',clock_timestamp()+interval '1 day')");
 await f.pool.query('INSERT INTO mare_game.character_commands(character_id,request_id,request_hash,result) VALUES($1,$2,$3,$4)',[fighting!.id,requestId,'a'.repeat(64),JSON.stringify({requestId,action:'coliseu.execute',state})]);
 await f.pool.query("INSERT INTO mare_game.coliseu_matches(id,season_id,challenger_id,defender_id,request_id,day,active_until,duration_ms,result,points_before,points_after,point_delta,opponent,replay) VALUES($1,'coliseu-999999',$2,$3,$4,current_date,clock_timestamp()+interval '1 minute',60000,'draw',0,0,0,'{}','{}')",[randomUUID(),fighting!.id,leader!.id,requestId]);
 await leader!.doit('world.travel',{islandId:'conchas'});
 assert.equal((await leader!.read()).world.mapId,'conchas');
 assert.equal((await fighting!.read()).world.mapId,'lobby','an exclusive combat cannot be bypassed by the captain');
 assert.equal((await lowLevel!.read()).world.mapId,'lobby','automatic consent does not bypass map requirements');
 assert.equal((await leader!.read()).party.group.members.length,3);
}));

test('original dungeon members can leave and resume the living boss without a new entry or a retroactive chest',async()=>authDatabase(async f=>{
 const members=await group(f),[leader,peer]=members;
 await f.pool.query('UPDATE mare_game.character_progression SET level=20 WHERE character_id=ANY($1::uuid[])',[members.map(member=>member.id)]);
 const instance=await begin(members,'alvida','dungeon'),original=await peer!.read();
 const room=(await f.pool.query('SELECT simulation FROM mare_game.party_instances WHERE id=$1',[instance])).rows[0].simulation;
 room.mobs[0].hp-=7;const wounded=room.mobs[0].hp;await f.pool.query('UPDATE mare_game.party_instances SET simulation=$2 WHERE id=$1',[instance,JSON.stringify(room)]);
 await f.pool.query("UPDATE mare_game.character_battles SET simulation=jsonb_set(jsonb_set(simulation,'{hp}','25'),'{cooldowns}','[7,9]') WHERE character_id=$1",[peer!.id]);
 await peer!.doit('world.return');await leader!.doit('world.return');
 await f.pool.query("UPDATE mare_game.party_instances SET tick_at=clock_timestamp()-interval '150 milliseconds' WHERE id=$1",[instance]);await tickPartyBattles(f.pool);
 await peer!.doit('party.rejoin');await leader!.doit('party.rejoin');
 const returned=await peer!.read();assert.equal(returned.battle.partyInstanceId,instance);assert.equal(returned.world.mapId,'quest-dungeons');
 assert.equal(returned.battle.mobs[0].hp,wounded);assert.equal(returned.battle.hp,25);assert.deepEqual(returned.battle.cooldowns,[7,9]);
 assert.deepEqual(returned.dungeons.records.alvida,original.dungeons.records.alvida,'original entry and reward entitlement stay unchanged');
 await peer!.doit('world.return');await kill(f,[leader],leader);
 assert.equal((await leader!.read()).dungeons.records.alvida.phase,'pending');
 await assert.rejects(leader!.doit('world.return'),{code:'party_dungeon_reward_pending'});
 await assert.rejects(peer!.doit('party.rejoin'),{code:'party_dungeon_finished'});
 assert.equal((await peer!.read()).dungeons.records.alvida.phase,'running');
 assert.equal((await f.pool.query('SELECT count(*)::int count FROM mare_game.dungeon_victories WHERE character_id=$1',[peer!.id])).rows[0].count,0);
}));

test('selected loot recipient receives hunt loot once while kills and XP keep their owners',async()=>authDatabase(async f=>{
 const members=await group(f),[killer,recipient]=members;await begin(members);
 await killer!.doit('party.configure',{lootMemberId:recipient!.id});
 const before=await Promise.all(members.map(member=>member.read())),{room,mob}=await kill(f,members,killer);
 const after=await Promise.all(members.map(member=>member.read()));
 assert(BigInt(after[0].state.gold)>BigInt(before[0].state.gold));assert(BigInt(after[1].state.gold)>BigInt(before[1].state.gold));
 assert(BigInt(after[0].state.experience)>BigInt(before[0].state.experience));assert(BigInt(after[1].state.experience)>BigInt(before[1].state.experience));
 const death=(await f.pool.query('SELECT killer_id FROM mare_game.party_deaths WHERE instance_id=$1 AND spawn_id=$2',[room.id,mob.id])).rows;assert.equal(death.length,1);assert.equal(death[0].killer_id,killer!.id);
 const owners=await f.pool.query("SELECT character_id FROM mare_game.game_inventory_events WHERE outcome->'spawns' ? $1",[mob.id]);
 assert.deepEqual(owners.rows,[{character_id:recipient!.id}]);
 assert.equal(after[1].battle.partyGoldReceived,(BigInt(after[1].state.gold)-BigInt(before[1].state.gold)).toString());
 await f.pool.query("UPDATE mare_game.party_instances SET tick_at=clock_timestamp()-interval '150 milliseconds' WHERE id=$1",[room.id]);await tickPartyBattles(f.pool);
 assert.equal((await recipient!.read()).state.gold,after[1].state.gold);
 await recipient!.doit('world.return');const beforeFallback=await killer!.read();await kill(f,[killer],killer);
 assert(BigInt((await killer!.read()).state.gold)>BigInt(beforeFallback.state.gold));assert.equal((await recipient!.read()).world.mapId,'lobby');
}));

test('party equipment overflow is mailed instead of discarded',async()=>authDatabase(async f=>{
 const member=await actor(f);await member.doit('world.travel',{islandId:'dawn'});
 const inventory=(await f.pool.query('SELECT inventory FROM mare_game.game_inventory WHERE character_id=$1',[member.id])).rows[0].inventory;
 const sample=inventory[0]??{id:randomUUID(),def:0,level:1,plus:0,locked:false,rarity:'common',obtainedAt:Date.now()};
 await f.pool.query('UPDATE mare_game.game_inventory SET inventory=$2 WHERE character_id=$1',[member.id,JSON.stringify(Array.from({length:250},()=>({...sample,id:randomUUID()})))]);
 const view=await member.read(),monster=view.battle.mobs.find((entry:any)=>entry.alive),c=await f.pool.connect();
 try{
  await c.query('BEGIN');const state=await readCharacterState(c,member.id),requestId=randomUUID();
  await awardWorldLoot(c,member.id,requestId,state,[{id:monster.id,area:'beach',monster,reward:{xp:0,gold:10,potionChance:0,potions:0}}],undefined,0,{rng:()=>0,partyLootOverflow:true} as any);
  await c.query('INSERT INTO mare_game.character_commands(character_id,request_id,request_hash,result) VALUES($1,$2,$3,$4)',[member.id,requestId,'a'.repeat(64),JSON.stringify({requestId,action:'battle.reward',state:await readCharacterState(c,member.id)})]);
  await c.query('COMMIT');
 }catch(error){await c.query('ROLLBACK');throw error;}finally{c.release();}
 assert.equal((await f.pool.query('SELECT jsonb_array_length(inventory) count FROM mare_game.game_inventory WHERE character_id=$1',[member.id])).rows[0].count,250);
 const mail=(await f.pool.query("SELECT attachments FROM mare_game.social_mail WHERE character_id=$1 AND source='event' AND source_id=$2 AND reward_id='party-equipment'",[member.id,monster.id])).rows;
 assert.equal(mail.length,1);assert.equal(mail[0].attachments.length,1);
}));

test('party management migration promotes only the audited battle signature without resetting active combat or consent',async()=>authDatabase(async f=>{
 const members=await group(f),[leader,peer]=members;await begin(members);
 await peer!.doit('party.preferences',{autoFollow:true});await leader!.doit('party.configure',{targetPolicy:'same',lootMemberId:peer!.id});
 const before=(await f.pool.query('SELECT simulation FROM mare_game.character_battles WHERE character_id=$1',[leader!.id])).rows[0].simulation;
 before.rulesHash='f714d6ebd9c37b9767839c0c98268559a611824e888501282342bd7ca9ac3518';before.hp=25;before.cooldowns=[7,9];
 await f.pool.query('UPDATE mare_game.character_battles SET simulation=$2 WHERE character_id=$1',[leader!.id,JSON.stringify(before)]);
 const unknown='f'.repeat(64);await f.pool.query("UPDATE mare_game.character_battles SET simulation=jsonb_set(simulation,'{rulesHash}',to_jsonb($2::text)) WHERE character_id=$1",[peer!.id,unknown]);
 const migration=await readFile(new URL('../../apps/game-server/migrations/0133_party_management.sql',import.meta.url),'utf8');
 await f.pool.query(migration);await f.pool.query(migration);
 const after=(await f.pool.query('SELECT simulation FROM mare_game.character_battles WHERE character_id=$1',[leader!.id])).rows[0].simulation;
 assert.deepEqual(after,{...before,rulesHash:'53803e0fdfffe17cc64522ff6765fb8ceac5593dc341bc91e3f4e56d6a6511f4'});
 E.upgradeBalance(after);
 assert.deepEqual(after,{...before,rulesHash:E.rulesHash});
 assert.equal((await f.pool.query("SELECT simulation->>'rulesHash' hash FROM mare_game.character_battles WHERE character_id=$1",[peer!.id])).rows[0].hash,unknown);
 const settings=(await f.pool.query('SELECT target_policy,loot_member_id FROM mare_game.parties WHERE id=$1',[(await f.pool.query('SELECT party_id FROM mare_game.party_members WHERE character_id=$1',[peer!.id])).rows[0].party_id])).rows[0];
 assert.equal(settings.target_policy,'same');assert.equal(settings.loot_member_id,peer!.id);
 assert.equal((await f.pool.query('SELECT auto_follow FROM mare_game.party_members WHERE character_id=$1',[peer!.id])).rows[0].auto_follow,true);
}));
