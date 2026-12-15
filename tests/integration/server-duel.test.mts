import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import pg from 'pg';
import {authDatabase} from './auth-support.mjs';
import {createHttpServer} from '../../apps/game-server/src/http.js';
import {createAuthHandler} from '../../apps/game-server/src/auth/routes.js';
import {AuthService} from '../../apps/game-server/src/auth/service.js';
import {characterCommandResultSchema} from '@mare/shared';

async function actor(f:any,classId='sword'){
 const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
 const c=await f.service.createCharacter(login.token,{name:'Duel '+randomUUID().slice(0,8),classId,factionId:'pirate'});
 const lease=await f.service.acquireControl(login.token,c.id);
 const read=()=>f.service.onlineState(login.token,c.id);
 const input=async(action:string,payload:any={})=>({requestId:randomUUID(),expectedVersion:(await f.service.characterState(login.token,c.id)).version,action,payload,control:{epoch:lease.epoch,token:lease.token}});
 const send=(v:any)=>f.service.command(login.token,c.id,v);
 const command=async(action:string,payload:any={})=>send(await input(action,payload));
 for(const action of ['items.initialize','world.initialize','battle.start'])await command(action);
 return {c,login,lease,read,input,send,command};
}
async function stored(f:any,id:string){return (await f.pool.query('SELECT state FROM mare_game.duel_matches WHERE id=$1',[id])).rows[0].state;}
async function alter(f:any,id:string,change:(room:any)=>void){
 const room=await stored(f,id);change(room);
 await f.pool.query("UPDATE mare_game.duel_matches SET state=$2,tick_at=clock_timestamp()-interval '1 second' WHERE id=$1",[id,JSON.stringify(room)]);return room;
}
async function start(f:any,a:any,b:any,rules={allowPotions:true,allowAkuma:true}){
 const invited=await a.command('duel.execute',{op:'invite',targetId:b.c.id,rules});
 const accepted=await b.command('duel.execute',{op:'respond',inviteId:invited.duel.inviteId,accept:true});
 const id=accepted.duel.matchId,{tickDuels}=await import('../../apps/game-server/src/characters/duel.js');
 assert.equal(await tickDuels(f.pool),1);
 assert.equal((await a.read()).duel.arena.phase,'countdown');
 await alter(f,id,room=>{room.startsAt=Date.now()-300;room.tick=room.startsAt;});
 assert.equal(await tickDuels(f.pool),1);
 assert.equal((await a.read()).duel.arena.phase,'active');return id;
}

test('a duel input publishes both final actor projections once instead of writing a pre-command frame',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f),id=await start(f,a,b);
 await f.pool.query(`CREATE TABLE mare_game.pvp_projection_writes(kind text);
  CREATE FUNCTION mare_game.count_pvp_projection_write() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
   INSERT INTO mare_game.pvp_projection_writes VALUES(TG_TABLE_NAME); RETURN NEW; END $$;
  CREATE TRIGGER count_duel_battle AFTER UPDATE ON mare_game.character_battles FOR EACH ROW EXECUTE FUNCTION mare_game.count_pvp_projection_write();
  CREATE TRIGGER count_duel_world AFTER UPDATE ON mare_game.character_world FOR EACH ROW EXECUTE FUNCTION mare_game.count_pvp_projection_write();
  CREATE TRIGGER count_duel_room AFTER UPDATE ON mare_game.duel_matches FOR EACH ROW EXECUTE FUNCTION mare_game.count_pvp_projection_write();`);
 const room=await stored(f,id),hero=room.actors[a.c.id].hero;
 await a.command('world.move',{x:hero.x,y:hero.y+80});
 const writes=Object.fromEntries((await f.pool.query('SELECT kind,count(*)::int n FROM mare_game.pvp_projection_writes GROUP BY kind')).rows.map(r=>[r.kind,r.n]));
 assert.deepEqual(writes,{character_battles:2,character_world:2,duel_matches:1});
 const after=await stored(f,id);assert.ok(after.actors[a.c.id].manualPath.length);
 assert.equal((await a.read()).world.path.at(-1)?.y,hero.y+80);
}));

test('active duel rooms are advanced within the next 50ms worker cycle',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f),id=await start(f,a,b),{tickDuels}=await import('../../apps/game-server/src/characters/duel.js');
 await f.pool.query("UPDATE mare_game.duel_matches SET state=jsonb_set(state,'{tick}',to_jsonb((extract(epoch FROM clock_timestamp())*1000-70)::float8)),tick_at=clock_timestamp()-interval '70 milliseconds' WHERE id=$1",[id]);
 assert.equal(await tickDuels(f.pool),1);
}));

test('an active duel worker yields its room immediately when a player session is busy',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f),id=await start(f,a,b),{tickDuels}=await import('../../apps/game-server/src/characters/duel.js');
 await alter(f,id,()=>{});const blocker=await f.pool.connect();
 try{
  await blocker.query('BEGIN');await blocker.query('SELECT s.id FROM mare_game.app_sessions s JOIN mare_game.character_control c ON c.session_id=s.id WHERE c.character_id=$1 FOR UPDATE OF s',[a.c.id]);
  const began=performance.now();assert.equal(await tickDuels(f.pool),0);
  assert.ok(performance.now()-began<150,'a busy session must not impose the old 250ms lock wait');
 }finally{await blocker.query('ROLLBACK');blocker.release();}
 assert.equal(await tickDuels(f.pool),1,'the room can progress as soon as the session is free');
}));

test('realtime duel receipts mark only safe active input and preserve old replay after automatic potion reconciliation',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f),id=await start(f,a,b),room=await stored(f,id),hero=room.actors[a.c.id].hero;
 const first=await a.input('world.move',{x:hero.x,y:hero.y+80}),receipt=await a.send(first);
 assert.deepEqual(receipt.realtime,{mode:'duel',roomId:id});assert.equal(receipt.state.version,first.expectedVersion+1);
 assert.deepEqual(await a.send(first),receipt);
 const {realtime:_,...old}=receipt;assert.deepEqual(characterCommandResultSchema.parse(old),old);
 await f.pool.query('UPDATE mare_game.character_commands SET result=$2 WHERE character_id=$1 AND request_id=$3',[a.c.id,JSON.stringify(old),first.requestId]);
 assert.deepEqual(await a.send(first),old,'an old immutable receipt does not acquire a realtime marker on replay');
 await a.command('profile.preferences',{autoHealthPotion:true,healthPotionPercent:90});
 const stock=(await a.read()).originalInventory.potions;
 await alter(f,id,current=>{current.tick=Date.now()-250;current.actors[a.c.id].battle.hp=1;});
 const consuming=await a.input('battle.target',{targetId:b.c.id}),paid=await a.send(consuming);
 assert.equal(paid.realtime,undefined);assert.equal(paid.state.version,consuming.expectedVersion+2);
 assert.equal((await a.read()).originalInventory.potions,stock-1);assert.deepEqual(await a.send(consuming),paid);
 const sync=await a.command('state.sync');assert.equal(sync.realtime,undefined);
 const leave=await a.command('duel.execute',{op:'leave'});assert.equal(leave.realtime,undefined);
}));

test('duel invitations expose exact terms only to the two participants and replay exactly once',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f),other=await actor(f);
 assert.equal((await a.read()).duel?.available,true);
 for(const allowPotions of [false,true])for(const allowAkuma of [false,true]){
  const rules={allowPotions,allowAkuma},command=await a.input('duel.execute',{op:'invite',targetId:b.c.id,rules});
  const receipt=await a.send(command);assert.deepEqual(await a.send(command),receipt);
  const invite=(await b.read()).duel.incoming.find((x:any)=>x.id===receipt.duel.inviteId);
  assert.deepEqual(invite.rules,rules);assert.equal(invite.challenger.id,a.c.id);
  assert.equal((await other.read()).duel.incoming.length,0);
  await b.command('duel.execute',{op:'respond',inviteId:invite.id,accept:false});
 }
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.duel_invites')).rows[0].n,4);
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.duel_matches')).rows[0].n,0);
}));

test('accepted duel isolates Dressrosa, disables every automatic attack path and returns both saves without rewards',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f),beforeA=await a.read(),beforeB=await b.read();
 const id=await start(f,a,b,{allowPotions:false,allowAkuma:false});
 const first=await a.read();assert.equal(first.world.mapId,'dressrosa-colosseum');assert.equal(first.world.area,null);
 assert.ok(first.duel.peers.every((peer:any)=>peer.world.area==='dressrosa-colosseum'));
 assert.equal(first.battle.duelInstanceId,id);assert.equal(first.battle.auto,false);assert.equal(first.battle.autoSkills,false);
 assert.equal(first.duel.peers.length,2);assert.ok(first.duel.self.stats.maxHP>0);
 await assert.rejects(a.command('battle.auto',{enabled:true}),{code:'duel_auto_forbidden'});
 await assert.rejects(a.command('fruit.cast',{key:'1'}),{code:'duel_akuma_forbidden'});
 await assert.rejects(a.command('potions.use',{}),{code:'duel_potions_forbidden'});
 for(const [action,payload]of [['world.return',{}],['potions.buy',{}],['items.store',{itemId:randomUUID()}],['items.withdraw',{itemId:randomUUID()}],['profession.daily.start',{}],['profession.daily.finish',{}]] as const)
  await assert.rejects(a.command(action,payload),{code:'duel_leave_required'});
 await a.command('battle.target',{targetId:b.c.id});
 const targeting=await stored(f,id);assert.equal(targeting.actors[a.c.id].battle.auto,false);assert.equal(targeting.actors[a.c.id].battle.pending,null);
 await a.command('duel.execute',{op:'leave'});
 for(const [player,before,result]of [[a,beforeA,'loss'],[b,beforeB,'win']] as const){
  const view=await player.read();assert.equal(view.duel.arena,null);assert.equal(view.duel.result.result,result);
  assert.equal(view.duel.result.reason,'surrender');assert.equal(view.world.mapId,before.world.mapId);
  assert.deepEqual(view.world.position,before.world.position);assert.equal(view.battle.hp,before.battle.hp);assert.equal(view.battle.auto,false);
  assert.equal(view.state.gold,before.state.gold);assert.equal(view.state.experience,before.state.experience);
 }
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.duel_members')).rows[0].n,0);
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.coliseu_matches')).rows[0].n,0);
}));

test('two concurrent acceptances reserve a character once and a party leader cannot move a reserved member',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f),c=await actor(f),d=await actor(f);
 await f.service.socialState(b.login.token,b.c.id,{view:'badge'});
 await a.command('party.create');await a.command('party.invite',{targetId:b.c.id});
 const party=(await f.pool.query('SELECT id FROM mare_game.party_invites WHERE target_id=$1',[b.c.id])).rows[0];
 await b.command('party.respond',{inviteId:party.id,accept:true});
 const i1=await c.command('duel.execute',{op:'invite',targetId:b.c.id,rules:{allowPotions:true,allowAkuma:true}});
 const i2=await d.command('duel.execute',{op:'invite',targetId:b.c.id,rules:{allowPotions:true,allowAkuma:true}});
 const x=await b.input('duel.execute',{op:'respond',inviteId:i1.duel.inviteId,accept:true});
 const y=await b.input('duel.execute',{op:'respond',inviteId:i2.duel.inviteId,accept:true});
 const results=await Promise.allSettled([b.send(x),b.send(y)]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.duel_members')).rows[0].n,2);
 await assert.rejects(a.command('party.prepare',{kind:'hunt',destination:'dawn'}),{code:'party_member_unavailable'});
}));

test('manual potion debits once, separates health/energy cooldown and preserves warehouse and returned cooldown',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f);
 await f.pool.query('UPDATE mare_game.game_inventory SET mana_potions=4 WHERE character_id=$1',[a.c.id]);
 const before=await a.read(),id=await start(f,a,b);
 await alter(f,id,room=>{const x=room.actors[a.c.id];x.battle.hp=1;x.battle.energy=1;});
 const command=await a.input('potions.use',{});await a.send(command);await a.send(command);
 const after=await a.read();assert.equal(after.originalInventory.potions,before.originalInventory.potions-1);
 assert.deepEqual(after.originalInventory.warehouse,before.originalInventory.warehouse);
 assert.ok(after.battle.hp>1);await a.command('potions.use',{kind:'mana'});
 const manaDeadline=(await a.read()).battle.manaPotionReadyAt;
 await assert.rejects(a.command('potions.use',{kind:'mana'}),{code:'potion_cooldown'});
 const potionReadyAt=after.battle.potionReadyAt;await a.command('duel.execute',{op:'leave'});
 assert.equal((await a.read()).battle.potionReadyAt,potionReadyAt);
 assert.equal((await a.read()).battle.manaPotionReadyAt,manaDeadline);
 assert.equal((await f.pool.query('SELECT sum(health)::int total FROM mare_game.duel_consumptions WHERE match_id=$1',[id])).rows[0].total,1);
}));

test('entering a duel preserves an authoritative potion cooldown already in progress',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f),deadline=Date.now()+10000;
 await f.pool.query("UPDATE mare_game.character_battles SET simulation=jsonb_set(simulation,'{potionReadyAt}',to_jsonb($2::float8)) WHERE character_id=$1",[a.c.id,deadline]);
 const id=await start(f,a,b);await alter(f,id,room=>{room.actors[a.c.id].battle.hp=1;});
 await assert.rejects(a.command('potions.use',{}),{code:'potion_cooldown'});
 assert.equal((await stored(f,id)).actors[a.c.id].battle.potionReadyAt,deadline);
}));

test('duel route enforces owner and session authorization and accepts no query or body',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f);
 const server=createHttpServer({isReady:async()=>true,handle:createAuthHandler({service:f.service,vault:f.vault,origin:'https://localhost:9443',cookieSeconds:3600})});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+(server.address() as any).port,path=`/v1/characters/${a.c.id}/duel`;
 const get=(token=a.login.token,suffix=path,method='GET')=>fetch(base+suffix,{method,headers:{cookie:'__Host-mare_session='+token}});
 try{
  const view=await get();assert.equal(view.status,200);assert.equal(view.headers.get('cache-control'),'no-store');assert.equal((await view.json()).available,true);
  assert.equal((await get(b.login.token)).status,404);assert.equal((await get('invalid')).status,401);
  assert.equal((await get(a.login.token,path+'?now=123')).status,400);assert.equal((await get(a.login.token,path,'POST')).status,405);
 }finally{server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));}
}));

test('continuous movement advances simulation and never charges old elapsed time to a new attack',async()=>authDatabase(async f=>{
 // Elemental basic attacks have no physical hit/miss roll, so this clock
 // regression always observes a projectile without replacing server RNG.
 const a=await actor(f,'strategist'),b=await actor(f),id=await start(f,a,b);
 const original=await stored(f,id),initial=original.tick;
 for(let i=0;i<6;i++){
  await new Promise(resolve=>setTimeout(resolve,55));
  const x=(await stored(f,id)).actors[a.c.id];
  await a.command('world.move',{x:x.hero.x,y:x.hero.y+(i%2?8:-8)});
 }
 const moved=await stored(f,id);assert.ok(moved.tick>=initial+250);assert.notEqual(moved.phase,'finished');
 await alter(f,id,room=>{room.tick=Date.now()-400;const x=room.actors[a.c.id],y=room.actors[b.c.id];x.manualPath=[];y.hero.x=x.hero.x+100;y.hero.y=x.hero.y;});
 const submitted=Date.now();await a.command('duel.execute',{op:'attack',targetId:b.c.id});
 const attacked=await stored(f,id),x=attacked.actors[a.c.id],event=x.battle.events.findLast((e:any)=>e.type==='attack');
 assert.ok(attacked.tick>=submitted,'the whole room catches up before the new intent');
 assert.ok(event.startedAt>=submitted);assert.equal(attacked.tick,event.startedAt);
 assert.ok(x.battle.pending.remaining>0);assert.equal(x.battle.events.some((e:any)=>e.type==='projectile'),false);
 const expectedRelease=event.startedAt+x.battle.pending.remaining*1000;
 await new Promise(resolve=>setTimeout(resolve,Math.ceil(x.battle.pending.remaining*1000)+70));
 await a.command('battle.target',{targetId:b.c.id});
 const after=await stored(f,id),launch=after.actors[a.c.id].battle.events.findLast((e:any)=>e.type==='projectile');
 assert.ok(launch);assert.ok(launch.at>=expectedRelease-1,'the shot cannot be released before its authoritative wind-up');
 assert.equal(after.actors[a.c.id].battle.auto,false);
}));

test('catch-up accounts for the opponents automatic potion once and obeys both potion policies',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f);
 await b.command('profile.preferences',{autoHealthPotion:true,healthPotionPercent:90});
 for(const allowPotions of [false,true]){
  const before=(await b.read()).originalInventory.potions,id=await start(f,a,b,{allowPotions,allowAkuma:true});
  await alter(f,id,room=>{room.tick=Date.now()-250;room.actors[b.c.id].battle.hp=1;});
  await a.command('battle.target',{targetId:b.c.id});
  const changed=await b.read();assert.equal(changed.originalInventory.potions,before-Number(allowPotions));
  assert.equal((await stored(f,id)).actors[b.c.id].consumedPotions.health,Number(allowPotions));
  await a.command('battle.target',{targetId:b.c.id});
  assert.equal((await b.read()).originalInventory.potions,changed.originalInventory.potions);
  await a.command('duel.execute',{op:'leave'});
 }
}));

test('duel locks serialize simultaneous player inputs without waiting for each others authorization rows',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f),id=await start(f,a,b);
 await alter(f,id,room=>{room.tick=Date.now()-250;});
 const ca=await a.input('battle.target',{targetId:b.c.id}),cb=await b.input('battle.target',{targetId:a.c.id});
 const results=await Promise.allSettled([a.send(ca),b.send(cb)]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,2);
 const room=await stored(f,id);assert.equal(room.actors[a.c.id].battle.targetId,b.c.id);assert.equal(room.actors[b.c.id].battle.targetId,a.c.id);
}));

test('a lethal pending impact commits both returns before a late command can mutate PvE',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f),before=await b.read(),id=await start(f,a,b);
 await alter(f,id,room=>{room.actors[a.c.id].battle.hp=0;room.tick=Date.now()-250;});
 const input=await b.input('world.move',{x:0,y:0}),receipt=await b.send(input);
 assert.equal(receipt.duel.matchId,id,'the immutable duel reference alone does not mean the duel remains active');
 assert.equal(receipt.realtime,undefined,'a terminal catch-up requires full reconciliation');
 assert.deepEqual(await b.send(input),receipt);
 const state=await b.read();assert.equal(state.duel.result.result,'win');assert.equal(state.duel.result.reason,'defeat');
 assert.equal(state.duel.arena,null);assert.equal(state.world.mapId,before.world.mapId);assert.deepEqual(state.world.position,before.world.position);
 assert.equal((await a.read()).duel.arena,null);
}));

test('disconnect and timeout release both reservations and the world worker cannot simulate a duel',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f),{tickDuels}=await import('../../apps/game-server/src/characters/duel.js');
 let id=await start(f,a,b),before=await stored(f,id);
 const {tickWorldBattles}=await import('../../apps/game-server/src/characters/battle.js');
 await f.pool.query("UPDATE mare_game.character_battles SET tick_at=clock_timestamp()-interval '1 second'");
 await tickWorldBattles(f.pool);assert.deepEqual(await stored(f,id),before);
 await f.pool.query("UPDATE mare_game.duel_members SET last_seen=clock_timestamp()-interval '16 seconds' WHERE character_id=$1",[b.c.id]);
 await alter(f,id,()=>{});assert.equal(await tickDuels(f.pool),1);
 assert.equal((await a.read()).duel.result.reason,'disconnect');assert.equal((await a.read()).duel.result.result,'win');
 assert.equal((await b.read()).duel.arena,null);
 id=await start(f,a,b);await alter(f,id,room=>{room.endsAt=Date.now()-1;room.tick=room.endsAt-100;});
 assert.equal(await tickDuels(f.pool),1);assert.equal((await a.read()).duel.result.reason,'timeout');assert.equal((await b.read()).duel.result.result,'draw');
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.duel_members')).rows[0].n,0);
}));

test('stale preparing rooms cancel without transferring players or granting any reward',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f),before=await a.read();
 const invite=await a.command('duel.execute',{op:'invite',targetId:b.c.id,rules:{allowPotions:true,allowAkuma:true}});
 const joined=await b.command('duel.execute',{op:'respond',inviteId:invite.duel.inviteId,accept:true}),id=joined.duel.matchId;
 await alter(f,id,room=>{room.createdAt=Date.now()-16000;});
 const {tickDuels}=await import('../../apps/game-server/src/characters/duel.js');await tickDuels(f.pool);
 const after=await a.read();assert.equal(after.duel.result.result,'cancelled');assert.equal(after.duel.result.reason,'unavailable');
 assert.equal(after.world.mapId,before.world.mapId);assert.equal(after.state.gold,before.state.gold);assert.equal(after.state.experience,before.state.experience);
}));

test('manual duel receipts use a separate budget so a minute of input cannot prevent leaving or ordinary travel',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f);await start(f,a,b);
 for(let i=0;i<65;i++)await a.command('battle.target',{targetId:i%2?b.c.id:null});
 await a.command('duel.execute',{op:'leave'});await a.command('world.return');
 assert.equal((await a.read()).world.mapId,'lobby');
 const n=(await f.pool.query("SELECT count(*)::int n FROM mare_game.character_commands WHERE character_id=$1 AND result ? 'duel'",[a.c.id])).rows[0].n;
 assert.ok(n>=67);
}));

test('no-Akuma derivation removes equipped fruit bonuses only inside the duel and restores the real item',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f),plain=await a.read();
 const defs=(await f.service.gameCatalog(a.login.token,a.c.id)).items,def=defs.findIndex((x:any)=>x.fruitId==='akuma_supa_supa');assert.ok(def>=0);
 const item={...plain.originalInventory.inventory[0],id:randomUUID(),def,type:'akuma_no_mi',fruitId:'akuma_supa_supa',binding:'character',boundToCharacter:a.c.id};
 await f.pool.query('UPDATE mare_game.game_inventory SET inventory=inventory||$2::jsonb WHERE character_id=$1',[a.c.id,JSON.stringify([item])]);
 await a.command('items.equip',{itemId:item.id});const equipped=await a.read();
 await start(f,a,b,{allowPotions:false,allowAkuma:false});
 let during=await a.read();assert.equal(during.duel.peers.find((x:any)=>x.id===a.c.id).fruitId,null);
 for(const key of ['physical','elemental','maxHP','defense'])assert.equal(during.duel.self.stats[key],plain.combatPreview.stats[key]);
 assert.equal(during.originalInventory.equipment.akuma_no_mi.id,item.id);
 await a.command('duel.execute',{op:'leave'});assert.equal((await a.read()).combatPreview.stats.defense,equipped.combatPreview.stats.defense);
 await start(f,a,b,{allowPotions:false,allowAkuma:true});during=await a.read();
 assert.equal(during.duel.peers.find((x:any)=>x.id===a.c.id).fruitId,'akuma_supa_supa');assert.ok(during.duel.self.stats.defense>plain.combatPreview.stats.defense);
}));

test('a failed potion receipt rolls back damage catch-up, stocks and command identity before a safe retry',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f),id=await start(f,a,b),stock=(await a.read()).originalInventory.potions;
 await alter(f,id,room=>{room.actors[a.c.id].battle.hp=1;});
 await f.pool.query("CREATE FUNCTION mare_game.reject_duel_potion() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture'; END $$; CREATE TRIGGER reject_duel_potion BEFORE INSERT ON mare_game.duel_consumptions FOR EACH ROW EXECUTE FUNCTION mare_game.reject_duel_potion()");
 const command=await a.input('potions.use',{});await assert.rejects(a.send(command),{code:'P0001'});
 assert.equal((await a.read()).originalInventory.potions,stock);assert.equal((await stored(f,id)).actors[a.c.id].battle.hp,1);
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.character_commands WHERE request_id=$1',[command.requestId])).rows[0].n,0);
 await f.pool.query('DROP TRIGGER reject_duel_potion ON mare_game.duel_consumptions');await a.send(command);
 assert.equal((await a.read()).originalInventory.potions,stock-1);
}));

test('duel peers retain a completed attack pose until the next network poll',async()=>authDatabase(async f=>{
 const a=await actor(f,'strategist'),b=await actor(f),id=await start(f,a,b);
 await alter(f,id,room=>{const x=room.actors[a.c.id],y=room.actors[b.c.id];y.hero.x=x.hero.x+100;y.hero.y=x.hero.y;});
 await a.command('duel.execute',{op:'attack',targetId:b.c.id});
 const battle=(await stored(f,id)).actors[a.c.id].battle,event=battle.events.findLast((e:any)=>e.type==='attack');
 assert.ok(event);assert.equal(battle.partyInstanceId,undefined);assert.equal(battle.godValleyInstanceId,undefined);
 await new Promise(resolve=>setTimeout(resolve,Math.max(0,Math.ceil(battle.actionLockUntil-Date.now()))+25));
 await a.command('battle.target',{targetId:b.c.id});
 const view=await f.service.onlineFrame(b.login.token,b.c.id);assert.ok(view.duel);
 const peer=view.duel.peers.find((x:any)=>x.id===a.c.id);
 assert.equal(peer.attackPose,null,'the current swing has already ended');
 assert.deepEqual(peer.attackPoses,[{startedAt:event.startedAt,duration:event.duration,direction:event.direction,weaponless:false}],
  'a polling opponent still receives the recent confirmed attack pose');
}));

test('public duel projection includes confirmed peer visuals and cannot expose opponent jobs or private return saves',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f),id=await start(f,a,b);
 await alter(f,id,room=>{const x=room.actors[b.c.id],now=Date.now();x.battle.events=[{type:'projectile',seq:7,attackSeq:6,id:a.c.id,at:now,kind:'gunner',x:100,y:200,source:'talent',secret:'hidden'},
  {type:'skillEffect',seq:8,attackSeq:5,id:b.c.id,at:now,source:'class',skillIndex:1},{type:'damage',seq:9,attackSeq:6,id:a.c.id,at:now,amount:4,critical:false,secret:'hidden'}];
  x.battle.projectiles=[{kind:'gunner',mode:'projectile',targetId:a.c.id,x:100,y:200,origin:{x:90,y:200},phase:'flight',elapsed:.1,age:.1,angle:0,contact:{damage:999,visual:{attackSeq:6,source:'talent'}}}];
 });
 const view=await f.service.onlineFrame(a.login.token,a.c.id);assert.ok(view.duel?.self);
 const peer=view.duel.peers.find((x:any)=>x.id===b.c.id);
 assert.deepEqual(peer.combatEvents.map((e:any)=>e.type),['projectile','skillEffect','damage']);assert.equal(peer.projectiles[0].attackSeq,6);assert.equal(peer.projectiles[0].source,'talent');
 const text=JSON.stringify(peer);for(const privateField of ['secret','returnBattle','returns','baseStats','consumedPotions','contact','skillJob','damage":999'])assert.equal(text.includes(privateField),false,privateField);
 assert.equal(view.duel.self.id,a.c.id);assert.ok(view.duel.self.stats.maxHP>0);
}));

test('duel migration reapplies without data changes and runtime grants keep consumption receipts immutable',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f);await a.command('duel.execute',{op:'invite',targetId:b.c.id,rules:{allowPotions:false,allowAkuma:true}});
 const {applyMigrations}=await import('../../apps/game-server/src/db/migrations.js');await applyMigrations(f.pool);
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.duel_invites')).rows[0].n,1);
 const role='duel_runtime_'+randomUUID().replaceAll('-',''),password=randomBytes(32).toString('hex');let runtime:pg.Pool|undefined;
 await f.pool.query(`CREATE ROLE "${role}" LOGIN PASSWORD '${password}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS`);
 try{
  await f.pool.query((await readFile(new URL('../../infra/postgres/grant-auth.sql',import.meta.url),'utf8')).replaceAll('mare_runtime',`"${role}"`));
  const rights=(await f.pool.query("SELECT has_table_privilege($1,'mare_game.duel_consumptions','INSERT') can_insert,has_table_privilege($1,'mare_game.duel_consumptions','UPDATE') can_update,has_table_privilege($1,'mare_game.duel_consumptions','DELETE') can_delete",[role])).rows[0];
  assert.deepEqual(rights,{can_insert:true,can_update:false,can_delete:false});
  const url=new URL(f.pool.options.connectionString!);url.username=role;url.password=password;
  runtime=new pg.Pool({connectionString:url.toString(),max:4});
  const service=new AuthService({pool:runtime,provider:f.provider,vault:f.vault,policy:{absoluteMs:3600000,idleMs:300000,recheckMs:60000},origin:'https://localhost:9443'});
  const limited={...f,pool:runtime,service},one=await actor(limited),two=await actor(limited);
  await start(limited,one,two);await one.command('duel.execute',{op:'leave'});
  assert.equal((await two.read()).duel.result.result,'win');
 }finally{await runtime?.end();await f.pool.query(`DROP OWNED BY "${role}"`);await f.pool.query(`DROP ROLE "${role}"`);}
}));
