import {tickPartyBattles} from '../../apps/game-server/src/characters/party-worker.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {authDatabase,setFixtureVip,seedKairoseki} from './auth-support.mjs';
import {characterCommandSchema} from '@mare/shared';
async function actor(f:any){
 const login=await f.service.login(randomUUID()+'@example.invalid','fixture'),name='Party '+randomUUID().slice(0,8),c=await f.service.createCharacter(login.token,{name,classId:'sword',factionId:'pirate'}),lease=await f.service.acquireControl(login.token,c.id);
 const read=()=>f.service.onlineState(login.token,c.id),input=async(action:string,payload:any={})=>({requestId:randomUUID(),expectedVersion:(await read()).state.version,action,payload,control:{epoch:lease.epoch,token:lease.token}}),send=(v:any)=>f.service.command(login.token,c.id,v),doit=async(a:string,p:any={})=>send(await input(a,p));
 for(const action of ['items.initialize','world.initialize','battle.start'])await doit(action);
 return {c,name,login,lease,read,input,send,doit,frame:()=>f.service.onlineFrame(login.token,c.id)};
}
async function join(a:any,b:any){await a.doit('party.invite',{name:b.name});const invite=(await b.read()).party.invites.find((i:any)=>i.status==='pending');await b.doit('party.respond',{inviteId:invite.id,accept:true});}
test('party acceptance, capacity, consent and same authoritative instance for 2/3/4 real sessions',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f),c=await actor(f),d=await actor(f),e=await actor(f);
 await a.doit('party.create');await assert.rejects(a.doit('party.invite',{name:a.name}),{code:'party_self_invite'});
 await join(a,b);assert.equal((await b.read()).party.group.members.length,2);
 await assert.rejects(b.doit('party.kick',{memberId:a.c.id}),{code:'party_leader_required'});
 await join(a,c);await join(a,d);await assert.rejects(a.doit('party.invite',{name:e.name}),{code:'party_full'});
 await a.doit('party.prepare',{kind:'hunt',destination:'dawn'});const plan=(await a.read()).party.group.preparation;
 await assert.rejects(a.doit('party.start',{nonce:plan.nonce}),{code:'party_not_ready'});
 for(const who of [a,b,c,d])await who.doit('party.ready',{nonce:plan.nonce,ready:true});
 const command=await a.input('party.start',{nonce:plan.nonce});await a.send(command);await a.send(command);
 const views=await Promise.all([a,b,c,d].map(w=>w.read()));
 assert.equal(new Set(views.map(v=>v.battle.partyInstanceId)).size,1);assert(views[0].battle.partyInstanceId);
 for(const v of views){assert.deepEqual(v.battle.mobs,views[0].battle.mobs);assert.equal(v.world.mapId,'dawn');}
 await assert.rejects(b.doit('prison.enter',{floor:1}),{code:'party_prison_individual'});
 await b.doit('party.leave');assert.equal((await b.read()).party.group,null);assert.equal((await b.read()).world.mapId,'lobby');
 assert.equal((await a.read()).party.group.members.length,3);
}));

async function activity(a:any,all:any[],kind='hunt',destination='dawn'){
 await a.doit('party.prepare',{kind,destination});const nonce=(await a.read()).party.group.preparation.nonce;
 for(const w of all)await w.doit('party.ready',{nonce,ready:true});await a.doit('party.start',{nonce});
 for(const w of all){const full=await w.read(),frame=await (w as any).frame();assert.equal(frame.version,full.state.version);assert.deepEqual(frame.battle.mobs,full.battle.mobs);assert.deepEqual(frame.partyMotion.group.activity,full.party.group.activity);}

}

test('party frames publish fresh appearance, completed attacks and confirmed fruit art',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f);
 await setFixtureVip(f.pool,b.c.id);
 const appearance={...(await b.read()).profile.appearance,hairColor:'green'};
 await b.doit('profile.appearance',{appearance});
 await a.doit('party.create');await join(a,b);await activity(a,[a,b]);
 const getPeer=async()=>((await a.frame()).partyMotion as any).group.members.find((m:any)=>m.id===b.c.id);
 const before=await getPeer();assert.equal(before.equipment.weapon.def,0);
 await b.doit('battle.auto',{enabled:false});
 await assert.rejects(b.doit('profile.appearance',{appearance}),{code:'profile_port_only'});
 await b.doit('profile.preferences',{hideHeadgear:true});
 await b.doit('items.unequip',{slot:'coat'});
 const after=await getPeer();
 assert.deepEqual(after.appearance96,appearance);assert.equal(after.hideHeadgear,true);
 assert.equal(after.equipment.coat,undefined);assert.equal(after.equipment.weapon.def,0);
 assert.deepEqual(Object.keys(after.equipment.weapon),['def']);
 assert(!Object.hasOwn(after,'inventory'));assert(!Object.hasOwn(after,'accountId'));
 const battle=(await b.read()).battle,duration=4;
 battle.pending=null;battle.skillJob=null;battle.events=[{type:'attack',seq:battle.seq,id:battle.mobs[0].id,duration}];
 await f.pool.query("UPDATE mare_game.character_battles SET simulation=jsonb_set($2::jsonb,'{actionLockUntil}',to_jsonb((extract(epoch FROM clock_timestamp())*1000)::bigint+1500),true) WHERE character_id=$1",[b.c.id,JSON.stringify(battle)]);
 const swing=await getPeer();
 assert.equal(swing.action,'attack');assert.equal(swing.attackPose.duration,duration);
 assert.equal(swing.attackPose.direction,swing.world.direction);assert.equal(swing.attackPose.weaponless,false);
 const sampled=Date.parse(swing.world.serverNow);
 battle.actionLockUntil=sampled-100;
 const targetId=battle.mobs[0].id;
 const seq=battle.seq+1;
 battle.seq+=2;
 battle.events=[
  {type:'attack',seq,id:targetId,duration:.5,startedAt:sampled-600,direction:'right'},
  {type:'damage',seq:seq+1,id:targetId,attackSeq:seq,at:sampled-350,amount:35,critical:true,hpBefore:120,hpAfter:85}
 ];
 battle.fruit={id:'akuma_beri_beri',time:sampled,effects:{invulnerableUntil:sampled/1000+1,wear:{privateItem:'not-public'}}};
 await f.pool.query('UPDATE mare_game.character_battles SET simulation=$2 WHERE character_id=$1',[b.c.id,JSON.stringify(battle)]);
 const short=await getPeer();
 assert.equal(short.attackPose,null);
 assert.deepEqual(short.attackPoses,[{startedAt:sampled-600,duration:.5,direction:'right',weaponless:false}]);
 assert.deepEqual(short.impacts,[{seq:seq+1,type:'damage',id:targetId,attackSeq:seq,at:sampled-350,amount:35,critical:true}]);
 assert.equal(short.fruitVisual?.fruitId,'akuma_beri_beri');
 assert.equal(short.fruitVisual.effects.buffs.find((fx:any)=>fx.kind==='beri-separation').until,battle.fruit.effects.invulnerableUntil);
 assert.ok(!JSON.stringify(short.fruitVisual).includes('not-public'));
 assert.deepEqual((await f.pool.query("SELECT simulation->'fruit' fruit FROM mare_game.character_battles WHERE character_id=$1",[b.c.id])).rows[0].fruit,battle.fruit,'frame projection does not write visual state');
}));
async function sharedKill(f:any,all:any[],beforeTick?:()=>Promise<unknown>,workers=1){
 const before=await all[0].read(),instance=before.battle.partyInstanceId,row=(await f.pool.query('SELECT simulation FROM mare_game.party_instances WHERE id=$1',[instance])).rows[0],room=row.simulation,m=room.mobs.find((m:any)=>m.alive);
 Object.assign(m,{hp:1,defense:0,attackClock:999,engaged:false});
 await f.pool.query("UPDATE mare_game.party_instances SET simulation=$2 WHERE id=$1",[instance,JSON.stringify(room)]);
 for(const w of all){const o=await w.read();o.battle.auto=false;o.battle.autoSkills=false;o.battle.pending={targetId:m.id,remaining:0};await f.pool.query('UPDATE mare_game.character_battles SET simulation=$2 WHERE character_id=$1',[w.c.id,JSON.stringify(o.battle)]);await f.pool.query("UPDATE mare_game.character_world SET x=$2,y=$3,path='[]',speed=0 WHERE character_id=$1",[w.c.id,m.x-20,m.y]);}
 await beforeTick?.();
 // Start the elapsed window after fixture setup; slow CI setup must not trigger reconnect cancellation.
 await f.pool.query("UPDATE mare_game.party_instances SET tick_at=clock_timestamp()-interval '150 milliseconds' WHERE id=$1",[instance]);
 await Promise.all(Array.from({length:workers},()=>tickPartyBattles(f.pool)));return {instance,m};
}
test('real shared worker conserves XP for two, three and four; one death and one personal loot owner',async()=>authDatabase(async f=>{
 for(const size of [2,3,4]){
  const all:Awaited<ReturnType<typeof actor>>[]=[];for(let n=0;n<size;n++)all.push(await actor(f));const a=all[0]!;await a.doit('party.create');for(const w of all.slice(1))await join(a,w);await activity(a,all);
  const before=await Promise.all(all.map(w=>w.read())),{instance,m}=await sharedKill(f,all,undefined,2),views=await Promise.all(all.map(w=>w.read()));
  const grants=(await f.pool.query('SELECT character_id,amount FROM mare_game.party_experience WHERE instance_id=$1 AND spawn_id=$2',[instance,m.id])).rows;
  assert.equal(grants.length,size);const values=grants.map((r:any)=>Number(r.amount));assert(Math.max(...values)-Math.min(...values)<=1);
  assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.party_deaths WHERE instance_id=$1',[instance])).rows[0].n,1);
  for(let n=0;n<size;n++){
   const xp=BigInt(views[n].state.experience)-BigInt(before[n].state.experience),gold=BigInt(views[n].state.gold)-BigInt(before[n].state.gold);
   assert.equal(xp,BigInt(grants.find((g:any)=>g.character_id===all[n]!.c.id).amount));assert.equal(views[n].battle.mobs.find((x:any)=>x.id===m.id).alive,false);
   assert.equal(before[n].battle.partyGoldReceived,'0');assert.equal(before[n].battle.partyXpReceived,0);
   assert.equal(views[n].battle.partyGoldReceived,gold.toString(),'each member sees only their own awarded BR');
   assert.equal(views[n].battle.partyXpReceived,Number(xp));
   assert.equal(views[n].battle.rewardTotals.gold,gold.toString());assert.equal(views[n].battle.rewardTotals.xp,xp.toString());
   assert.deepEqual((await all[n]!.frame()).battle.rewardTotals,views[n].battle.rewardTotals);
  }
  assert.equal(views.filter((v:any,n:number)=>BigInt(v.state.gold)>BigInt(before[n].state.gold)).length,1);
  await f.pool.query("UPDATE mare_game.party_instances SET tick_at=clock_timestamp()-interval '150 milliseconds' WHERE id=$1",[instance]);await tickPartyBattles(f.pool);
  assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.party_deaths WHERE instance_id=$1',[instance])).rows[0].n,1);
  for(let n=0;n<size;n++){
   const retried=await all[n]!.read();assert.deepEqual(retried.battle.rewardTotals,views[n].battle.rewardTotals);
   assert.equal(retried.battle.partyGoldReceived,views[n].battle.partyGoldReceived);assert.equal(retried.battle.partyXpReceived,views[n].battle.partyXpReceived);
  }
  if(size===4){
   for(const who of all)await who.doit('party.leave');
   for(let n=0;n<size;n++)assert.deepEqual((await all[n]!.read()).battle.rewardTotals,views[n].battle.rewardTotals,'leaving preserves cumulative rewards');
   await a.doit('party.create');for(const who of all.slice(1))await join(a,who);await activity(a,all);
   for(let n=0;n<size;n++){
    const restarted=await all[n]!.read();assert.notEqual(restarted.battle.partyInstanceId,instance);
    assert.equal(restarted.battle.partyGoldReceived,'0');assert.equal(restarted.battle.partyXpReceived,0);
    assert.deepEqual(restarted.battle.rewardTotals,views[n].battle.rewardTotals,'a new party resets its subtotal, not the cumulative cursor');
   }
  }
 }
}));

test('shared dungeon keeps one scaled boss and each eligible character owns a once-only chest',async()=>authDatabase(async f=>{
 const all:[Awaited<ReturnType<typeof actor>>,Awaited<ReturnType<typeof actor>>]=[await actor(f),await actor(f)],a=all[0],b=all[1];
 for(const w of all)await f.pool.query('UPDATE mare_game.character_progression SET level=20,gold=10000 WHERE character_id=$1',[w.c.id]);
 await a.doit('party.create');await join(a,b);await activity(a,all,'dungeon','alvida');
 const initial=await a.read(),require=createRequire(import.meta.url),base=require('../../world-battle.cjs').prisonCatalog['dungeon-alvida'];
 assert.equal(initial.battle.mobs.length,1);assert.equal(initial.battle.mobs[0].maxHP,Math.round(base.hp*1.6));
 const {instance}=await sharedKill(f,all);
 for(const w of all)assert.equal((await w.read()).dungeons.records.alvida.phase,'pending');
 const map=require('../../world-catalog.cjs').load().maps['quest-dungeons'],chest=map.interactions[0];
 for(const w of all)await f.pool.query('UPDATE mare_game.character_world SET x=$2,y=$3 WHERE character_id=$1',[w.c.id,chest.x,chest.y+40]);
 await a.doit('dungeon.claim',{dungeonId:'alvida'});assert.equal((await a.read()).battle.partyInstanceId,undefined);
 assert.equal((await b.read()).battle.partyInstanceId,instance);assert.equal((await b.read()).dungeons.records.alvida.phase,'pending');
 await f.pool.query("UPDATE mare_game.party_instances SET tick_at=clock_timestamp()-interval '150 milliseconds' WHERE id=$1",[instance]);await tickPartyBattles(f.pool);
 await b.doit('dungeon.claim',{dungeonId:'alvida'});
 const letters=[];
 for(const w of all){const o=await w.read();assert(!o.originalInventory.inventory.some((i:any)=>i.materialId==='akuma_fragment_e'));
  const mailId=o.dungeons.records.alvida.mailId;assert(mailId);letters.push(mailId);await w.doit('mail.claim',{mailId});
  assert.equal((await w.read()).originalInventory.inventory.find((i:any)=>i.materialId==='akuma_fragment_e').quantity,5);await assert.rejects(w.doit('dungeon.claim',{dungeonId:'alvida'}),{code:'dungeon_reward_unavailable'});}
 assert.notEqual(letters[0],letters[1]);
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.party_deaths WHERE instance_id=$1',[instance])).rows[0].n,1);
}));

test('explicit leader survives removing someone else; disconnected actors cannot stall shared combat',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f),c=await actor(f);await a.doit('party.create');await join(a,b);await join(a,c);
 await a.doit('party.promote',{memberId:b.c.id});await b.doit('party.kick',{memberId:c.c.id});
 assert.equal((await a.read()).party.group.leaderId,b.c.id);
 await activity(b,[a,b]);const instance=(await b.read()).battle.partyInstanceId;
 await f.pool.query('DELETE FROM mare_game.character_control WHERE character_id=$1',[a.c.id]);
 await f.pool.query("UPDATE mare_game.party_instances SET tick_at=clock_timestamp()-interval '250 milliseconds' WHERE id=$1",[instance]);
 await tickPartyBattles(f.pool);assert.equal((await b.read()).battle.partyInstanceId,instance);
 await f.pool.query("UPDATE mare_game.party_members SET last_seen=clock_timestamp()-interval '61 seconds' WHERE character_id=$1",[a.c.id]);
 await f.pool.query("UPDATE mare_game.party_instances SET tick_at=clock_timestamp()-interval '250 milliseconds' WHERE id=$1",[instance]);await tickPartyBattles(f.pool);
 const offline=(await f.pool.query('SELECT simulation FROM mare_game.character_battles WHERE character_id=$1',[a.c.id])).rows[0].simulation;
 assert.equal(offline.partyInstanceId,undefined);assert.equal((await f.pool.query('SELECT map_id FROM mare_game.character_world WHERE character_id=$1',[a.c.id])).rows[0].map_id,'lobby');
 assert.equal((await b.read()).party.group.members.length,2);
}));
test('simultaneous acceptance of the last place admits one; restarting entry cannot duplicate the instance',async()=>authDatabase(async f=>{
 const [a,b,c,d,e]=await Promise.all([actor(f),actor(f),actor(f),actor(f),actor(f)] as const);await a.doit('party.create');await join(a,b);await join(a,c);
 for(const w of [d,e])await a.doit('party.invite',{name:w.name});
 const intents=await Promise.all([d,e].map(async w=>w.input('party.respond',{inviteId:(await w.read()).party.invites.find((i:any)=>i.status==='pending').id,accept:true})));
 const accepted=await Promise.allSettled([d.send(intents[0]),e.send(intents[1])]);assert.equal(accepted.filter(r=>r.status==='fulfilled').length,1);assert.equal((await a.read()).party.group.members.length,4);
 const current=[a,b,c,accepted[0].status==='fulfilled'?d:e];await a.doit('party.prepare',{kind:'hunt',destination:'dawn'});const nonce=(await a.read()).party.group.preparation.nonce;for(const w of current)await w.doit('party.ready',{nonce,ready:true});
 const command=await a.input('party.start',{nonce});const attempts=await Promise.allSettled([a.send(command),a.send(command)]);assert(attempts.some(r=>r.status==='fulfilled'));
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.party_instances')).rows[0].n,1);
}));

test('XP is shared before each recipients original overlevel modifier; offline members receive none',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f);await f.pool.query('UPDATE mare_game.character_progression SET level=40 WHERE character_id=$1',[a.c.id]);await a.doit('party.create');await join(a,b);await activity(a,[a,b]);
 const {instance}=await sharedKill(f,[a,b]),grants=(await f.pool.query('SELECT character_id,base_amount,amount FROM mare_game.party_experience WHERE instance_id=$1',[instance])).rows;
 assert.equal(grants.length,2);assert(Math.abs(Number(grants[0].base_amount)-Number(grants[1].base_amount))<=1);assert(Number(grants.find((r:any)=>r.character_id===a.c.id).amount)<Number(grants.find((r:any)=>r.character_id===b.c.id).amount));
 await f.pool.query('DELETE FROM mare_game.character_control WHERE character_id=$1',[b.c.id]);const offlineBefore=(await f.pool.query('SELECT experience FROM mare_game.character_progression WHERE character_id=$1',[b.c.id])).rows[0].experience;
 await sharedKill(f,[a]);assert.equal((await f.pool.query('SELECT experience FROM mare_game.character_progression WHERE character_id=$1',[b.c.id])).rows[0].experience,offlineBefore);
 await f.service.acquireControl(b.login.token,b.c.id);const returned=await b.read();assert.equal(returned.battle.partyInstanceId,instance);assert.equal(returned.party.group.members.length,2);
}));
test('real party worker credits Chouchou only on its owners base share before crew, VIP and XP boosts, once across concurrent ticks',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f);
 await seedKairoseki(f.pool,a.c.id,20);await a.doit('kairoseki.buy',{product:'vip-7d'});await a.doit('pet.equip',{petId:'chouchou'});
 await setFixtureVip(f.pool,b.c.id);
 await a.doit('crew.create',{name:'Tripulacao Mascote',tag:'PET',flag:'1'+'0'.repeat(1023),policy:'open',minLevel:1});
 const crewId=(await f.pool.query('SELECT crew_id FROM mare_game.crew_members WHERE character_id=$1',[a.c.id])).rows[0].crew_id;
 await b.doit('crew.join',{crewId});await a.doit('crew.profession',{profession:'command'});
 await f.pool.query('UPDATE mare_game.character_professions SET experience=10800 WHERE character_id=$1',[a.c.id]);
 await f.pool.query("UPDATE mare_game.crews SET xp=22500,facilities=jsonb_set(facilities,'{command}','5') WHERE id=$1",[crewId]);
 await f.pool.query("UPDATE mare_game.character_progression SET xp_boost_percent=50,xp_boost_until=clock_timestamp()+interval '1 hour' WHERE character_id=ANY($1::uuid[])",[[a.c.id,b.c.id]]);
 await a.doit('party.create');await join(a,b);await activity(a,[a,b]);
 const before=await Promise.all([a.read(),b.read()]),{instance,m}=await sharedKill(f,[a,b],undefined,2);
 const grants=(await f.pool.query('SELECT character_id,base_amount,amount FROM mare_game.party_experience WHERE instance_id=$1 AND spawn_id=$2',[instance,m.id])).rows;
 assert.equal(grants.length,2);
 const own=grants.find((g:any)=>g.character_id===a.c.id),peer=grants.find((g:any)=>g.character_id===b.c.id);
 const ownBase=Number(own.base_amount),peerBase=Number(peer.base_amount),ownCredit=ownBase*.05;
 assert.equal(Number(own.amount),Math.floor(Math.round(ownBase*1.1)*1.8)+Math.floor(ownCredit));
 assert.equal(Number(peer.amount),Math.floor(Math.round(peerBase*1.1)*1.8),'free VIP grants no Chouchou entitlement or passive');
 const fraction=(await f.pool.query('SELECT xp_remainder FROM mare_game.character_pet_rewards WHERE character_id=$1',[a.c.id])).rows[0];
 assert.equal(Number(fraction.xp_remainder),Math.round((ownCredit-Math.floor(ownCredit))*1e9)/1e9);
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.character_pet_rewards WHERE character_id=$1',[b.c.id])).rows[0].n,0);
 const after=await Promise.all([a.read(),b.read()]);
 for(const [index,grant] of [[0,own],[1,peer]] as const)assert.equal(BigInt(after[index].state.experience)-BigInt(before[index].state.experience),BigInt(grant.amount));
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.party_deaths WHERE instance_id=$1',[instance])).rows[0].n,1);
 await f.pool.query("UPDATE mare_game.party_instances SET tick_at=clock_timestamp()-interval '150 milliseconds' WHERE id=$1",[instance]);await tickPartyBattles(f.pool);
 for(const [index,who] of [a,b].entries())assert.equal((await who.read()).state.experience,after[index].state.experience);
 assert.equal(Number((await f.pool.query('SELECT xp_remainder FROM mare_game.character_pet_rewards WHERE character_id=$1',[a.c.id])).rows[0].xp_remainder),Number(fraction.xp_remainder));
}));
test('failed XP ledger rolls back the shared death, rewards and every participant together',async()=>authDatabase(async f=>{
 const all:[Awaited<ReturnType<typeof actor>>,Awaited<ReturnType<typeof actor>>]=[await actor(f),await actor(f)],a=all[0];await a.doit('party.create');await join(a,all[1]);await activity(a,all);const before=await Promise.all(all.map(w=>w.read()));
 await f.pool.query("CREATE FUNCTION mare_game.reject_party_xp() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture failure'; END $$; CREATE TRIGGER reject_party_xp BEFORE INSERT ON mare_game.party_experience FOR EACH ROW EXECUTE FUNCTION mare_game.reject_party_xp()");
 await assert.rejects(sharedKill(f,all),/party_tick_failed/);assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.party_deaths')).rows[0].n,0);assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.party_experience')).rows[0].n,0);
 for(let i=0;i<all.length;i++){
  const after=await all[i]!.read();assert.deepEqual(after.state,before[i].state);assert.deepEqual(after.originalInventory,before[i].originalInventory);
  assert.deepEqual(after.battle.rewardTotals,before[i].battle.rewardTotals);assert.equal(after.battle.partyGoldReceived,before[i].battle.partyGoldReceived);assert.equal(after.battle.partyXpReceived,before[i].battle.partyXpReceived);
 }
}));
test('least-privilege runtime can run a Party but cannot rewrite its death or XP ledger',async()=>authDatabase(async f=>{
 const {readFile}=await import('node:fs/promises'),pg=(await import('pg')).default,{AuthService}=await import('../../apps/game-server/src/auth/service.js'),role='party_'+randomUUID().replaceAll('-',''),password=randomUUID();let pool:any;
 await f.pool.query('CREATE ROLE "'+role+'" LOGIN PASSWORD \''+password+'\' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS');
 try{await f.pool.query((await readFile(new URL('../../infra/postgres/grant-auth.sql',import.meta.url),'utf8')).replaceAll('mare_runtime','"'+role+'"'));const url=new URL(f.pool.options.connectionString!);url.username=role;url.password=password;pool=new pg.Pool({connectionString:url.toString(),max:8});
  const service=new AuthService({pool,provider:f.provider,vault:f.vault,policy:{absoluteMs:3600000,idleMs:300000,recheckMs:60000},origin:'https://localhost:9443'}),runtime={...f,pool,service},a=await actor(runtime),b=await actor(runtime);await a.doit('party.create');await join(a,b);
  await a.doit('party.configure',{targetPolicy:'same',lootMemberId:b.c.id});await a.doit('party.member',{memberId:b.c.id,role:'tank'});await b.doit('party.preferences',{autoFollow:true});
  assert.equal((await a.read()).party.group.targetPolicy,'same');assert.equal((await b.read()).party.group.members.find((m:any)=>m.id===b.c.id).role,'tank');
  await activity(a,[a,b]);await sharedKill({...f,pool},[a,b]);
  for(const sql of ['DELETE FROM mare_game.party_deaths','UPDATE mare_game.party_deaths SET killer_id=gen_random_uuid()','DELETE FROM mare_game.party_experience','UPDATE mare_game.party_experience SET amount=0'])await assert.rejects(pool.query(sql),{code:'42501'});
  assert.equal((await pool.query("SELECT has_column_privilege(current_user,'mare_game.account_referrals','welcome_delivered_at','UPDATE') allowed")).rows[0].allowed,true);
  for(const sql of ['DELETE FROM mare_game.account_referrals','UPDATE mare_game.account_referrals SET inviter_account_id=gen_random_uuid()',
   'UPDATE mare_game.account_referrals SET qualified_at=clock_timestamp()',
   'DELETE FROM mare_game.referral_claims','UPDATE mare_game.referral_claims SET milestone=10'])await assert.rejects(pool.query(sql),{code:'42501'});
 }finally{await pool?.end();await f.pool.query('DROP OWNED BY "'+role+'"; DROP ROLE "'+role+'"');}
}));

test('background heartbeat keeps an active hunt present, and an expired lease resumes only for its owner',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f);
 await a.doit('party.create');await join(a,b);await activity(a,[a,b]);
 await b.doit('battle.auto',{enabled:true});
 const instance=(await b.read()).battle.partyInstanceId;
 const peer=async()=>((await a.frame()).partyMotion as any).group.members.find((m:any)=>m.id===b.c.id);
 await f.service.renewControl(b.login.token,b.c.id,{...b.lease,background:true});
 const sleepPresence=()=>f.pool.query("UPDATE mare_game.party_members SET last_seen=clock_timestamp()-interval '70 seconds' WHERE character_id=$1",[b.c.id]);
 const before=BigInt((await b.read()).state.experience);
 const {m}=await sharedKill(f,[a,b],sleepPresence);
 assert.equal((await peer()).connected,true);
 const grants=await f.pool.query('SELECT amount FROM mare_game.party_experience WHERE instance_id=$1 AND spawn_id=$2 AND character_id=$3',[instance,m.id,b.c.id]);
 assert.equal(grants.rowCount,1,'server credits the background player once');
 assert.equal(BigInt((await b.read()).state.experience)-before,BigInt(grants.rows[0].amount));
 await b.doit('battle.auto',{enabled:true});
 await sleepPresence();
 await f.pool.query("UPDATE mare_game.character_control SET expires_at=statement_timestamp()-interval '5 seconds',background_until=statement_timestamp()-interval '5 seconds' WHERE character_id=$1",[b.c.id]);
 await f.pool.query("UPDATE mare_game.party_instances SET tick_at=clock_timestamp()-interval '150 milliseconds' WHERE id=$1",[instance]);
 await tickPartyBattles(f.pool);
 assert.equal((await peer()).connected,true,'auto hunt survives expiry of the interactive lease');
 const resumed=await f.service.acquireControl(b.login.token,b.c.id);
 assert.equal(resumed.epoch,b.lease.epoch+1);
 const next=await b.read();
 assert.equal(next.battle.partyInstanceId,instance);
 assert.equal(next.battle.auto,true);
 await f.service.renewControl(b.login.token,b.c.id,{...resumed,background:false});
 await f.service.command(b.login.token,b.c.id,characterCommandSchema.parse({...await b.input('battle.auto',{enabled:false}),control:{epoch:resumed.epoch,token:resumed.token}}));
 await f.pool.query("UPDATE mare_game.party_members SET last_seen=clock_timestamp()-interval '11 seconds' WHERE character_id=$1",[b.c.id]);
 assert.equal((await peer()).connected,false,'foreground connection uses ordinary recent presence');
}));

test('two parties hunting on the same map have separate rooms and peer rosters',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f),c=await actor(f),d=await actor(f);
 await a.doit('party.create');await c.doit('party.create');
 await join(a,b);await join(c,d);
 await activity(a,[a,b]);await activity(c,[c,d]);
 const first=(await a.frame()).partyMotion!.group!,second=(await c.frame()).partyMotion!.group!;
 assert.notEqual(first.activity!.id,second.activity!.id);
 assert.deepEqual(new Set(first.members.map((m:{id:string})=>m.id)),new Set([a.c.id,b.c.id]));
 assert.deepEqual(new Set(second.members.map((m:{id:string})=>m.id)),new Set([c.c.id,d.c.id]));
 for(const member of [...first.members,...second.members])assert.equal(member.world?.mapId,'dawn');
}));

test('Party auto hunt survives a discarded tab, keeps the instance and resumes its fenced control',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f);
 await a.doit('party.create');await join(a,b);await activity(a,[a,b]);
 await b.doit('battle.auto',{enabled:true});
 const before=await b.read(),instance=before.battle.partyInstanceId;
 await assert.rejects(f.service.acquireControl(b.login.token,b.c.id),{code:'control_conflict'});
 const active=await f.service.acquireControl(b.login.token,b.c.id,undefined,{epoch:b.lease.epoch,token:b.lease.token});
 assert.equal((await b.read()).battle.partyInstanceId,instance);
 await f.pool.query("UPDATE mare_game.party_members SET last_seen=clock_timestamp()-interval '15 minutes' WHERE character_id=$1",[b.c.id]);
 await f.pool.query("UPDATE mare_game.character_control SET expires_at=clock_timestamp()-interval '5 minutes',background_until=NULL WHERE character_id=$1",[b.c.id]);
 await f.pool.query("UPDATE mare_game.party_instances SET tick_at=clock_timestamp()-interval '300 milliseconds' WHERE id=$1",[instance]);
 assert.equal(await tickPartyBattles(f.pool),1);
 const connected=async()=>((await a.frame()).partyMotion as any).group.members.find((m:any)=>m.id===b.c.id).connected;
 assert.equal(await connected(),true,'the server continues the hunt without a browser heartbeat');
 await f.pool.query("UPDATE mare_game.app_sessions s SET provider_valid_until=clock_timestamp()-interval '1 second' FROM mare_game.character_control c WHERE c.character_id=$1 AND s.id=c.session_id",[b.c.id]);
 assert.equal(await connected(),false,'stale provider authorization suspends activity');
 const refreshes=f.provider.refreshes;
 await f.service.refreshAutonomousHuntSessions();
 assert.equal(f.provider.refreshes,refreshes+1);
 assert.equal(await connected(),true,'the server revalidates the provider without opening a new session');
 const resumed=await f.service.acquireControl(b.login.token,b.c.id);
 assert.equal(resumed.epoch,active.epoch+1);
 const after=await b.read();
 assert.equal(after.world.mapId,'dawn');
 assert.equal(after.battle.partyInstanceId,instance);
 assert.equal(after.battle.auto,true);
 await assert.rejects(b.doit('battle.auto',{enabled:false}),{code:'control_conflict'});
 await f.service.logout(b.login.token,'local');
 assert.equal(await connected(),false,'logout immediately ends autonomous presence');
}));
