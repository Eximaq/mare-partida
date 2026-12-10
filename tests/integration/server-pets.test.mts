import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {test} from 'node:test';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import type {AddressInfo} from 'node:net';
import {mkdir,writeFile} from 'node:fs/promises';
import {dirname} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import type pg from 'pg';
import {characterCommandSchema} from '@mare/shared';
import {authDatabase,seedKairoseki} from './auth-support.mjs';
import {createHttpServer} from '../../apps/game-server/src/http.js';
import {createAuthHandler} from '../../apps/game-server/src/auth/routes.js';

async function actor(service:any,pool:pg.Pool){
 const email=randomUUID()+'@example.invalid',login=await service.login(email,'fixture');
 const {id}=await service.createCharacter(login.token,{name:'Mascote',classId:'sword',factionId:'pirate'});
 const lease=await service.acquireControl(login.token,id),read=()=>service.onlineState(login.token,id);
 const prepare=async(action:string,payload:object={})=>characterCommandSchema.parse({action,payload,requestId:randomUUID(),expectedVersion:(await read()).state.version,control:{epoch:lease.epoch,token:lease.token}});
 const send=(input:any)=>service.command(login.token,id,input),act=async(action:string,payload:object={})=>send(await prepare(action,payload));
 for(const action of ['items.initialize','world.initialize','battle.start'])await act(action);
 const accountId=(await pool.query('SELECT account_id FROM mare_game.characters WHERE id=$1',[id])).rows[0].account_id;
 return {id,accountId,email,login,read,prepare,send,act};
}
const empty={strength:0,dexterity:0,vitality:0,intelligence:0,spirit:0};
const entry=(snapshot:any,id:string)=>snapshot.pets.entries.find((row:any)=>row.id===id);
const fragment=(id:string,quantity:number,patch:Record<string,unknown>={})=>({id:randomUUID(),def:276,level:1,plus:0,locked:false,obtainedAt:1,qty:quantity,rarity:'rare',binding:'character',boundToCharacter:id,petSpecies:'gonbe',materialId:'pet_fragment_gonbe',...patch});
async function inventory(pool:pg.Pool,id:string,items:any[],warehouse:any[]=[]){
 await pool.query('UPDATE mare_game.game_inventory SET inventory=$2::jsonb,warehouse=$3::jsonb WHERE character_id=$1',[id,JSON.stringify(items),JSON.stringify(warehouse)]);
}

test('pet collection exists before any unlock and does not infer Chouchou from active VIP',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,pool),before=await a.read();
 assert.ok(before.pets,'Authenticated snapshot exposes the pet collection before any unlock');
 assert.equal(before.pets.entries.length,10);assert.equal(before.pets.equippedId,null);
 assert.equal(before.pets.entries.filter((row:any)=>row.unlocked).length,0);
 await seedKairoseki(pool,a.id,30,true);
 assert.equal(entry(await a.read(),'chouchou').unlocked,false);
 await assert.rejects(a.act('pet.unlock',{petId:'chouchou'}),{code:'pet_vip_purchase_required'});
 await assert.rejects(a.act('pet.equip',{petId:'onimaru'}),{code:'pet_not_unlocked'});
}));

test('VIP purchase records one permanent account entitlement per committed purchase; failure and replay never grant extras',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,pool);await seedKairoseki(pool,a.id,30);
 const request=await a.prepare('kairoseki.buy',{product:'vip-7d'}),replies=await Promise.all([a.send(request),a.send(request)]);
 assert.deepEqual(replies[0],replies[1]);assert.equal((await a.read()).kairoseki,'20');
 assert.equal(entry(await a.read(),'chouchou').unlocked,true);
 await a.act('pet.equip',{petId:'chouchou'});
 await pool.query("UPDATE mare_game.account_kairoseki SET vip_until=statement_timestamp()-interval '1 day' WHERE account_id=$1",[a.accountId]);
 assert.equal((await a.read()).pets.equippedId,'chouchou');
 await a.act('kairoseki.buy',{product:'vip-30d'});
 assert.equal((await a.read()).kairoseki,'0');
 assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.account_pet_entitlement_sources WHERE account_id=$1',[a.accountId])).rows[0].n,2);
 await assert.rejects(a.act('kairoseki.buy',{product:'vip-7d'}),{code:'kairoseki_insufficient'});
 assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.account_pet_entitlement_sources WHERE account_id=$1',[a.accountId])).rows[0].n,2);
 const after=await a.read();assert.equal(after.originalInventory.inventory.filter((i:any)=>i.petSpecies).length,0);
}));

test('old solo characters claim qualified objective pets independently and keep them after requirements decrease',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,pool);await pool.query('UPDATE mare_game.character_progression SET level=1000 WHERE character_id=$1',[a.id]);
 await a.act('attributes.allocate',{allocation:{...empty,strength:4000}});
 const before=await a.read();
 for(const id of ['suu','hattori','den_den_mushi']){
  assert.equal(entry(await a.read(),id).eligible,true,JSON.stringify(entry(await a.read(),id)));
  await a.act('pet.unlock',{petId:id});
  assert.equal(entry(await a.read(),id).unlocked,true);
 }
 const claimed=await a.read();assert.equal(claimed.state.gold,before.state.gold);
 assert.deepEqual(claimed.attributes.allocated,before.attributes.allocated);
 await pool.query('UPDATE mare_game.character_progression SET level=900 WHERE character_id=$1',[a.id]);
 // Requirements can change independently after the immutable unlock.
 await pool.query('UPDATE mare_game.character_progression SET gold=0 WHERE character_id=$1',[a.id]);
 for(const id of ['suu','hattori','den_den_mushi'])assert.equal(entry(await a.read(),id).unlocked,true);
 const snapshot=await a.read();await a.act('pet.unlock',{petId:'suu'});assert.equal((await a.read()).state.version,snapshot.state.version);
}));

test('two authenticated players see each other, equipment changes, travel and disconnect remove the same owner projection',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,pool),b=await actor(service,pool);
 await inventory(pool,a.id,[fragment(a.id,20),fragment(a.id,20,{def:281,petSpecies:'onimaru',materialId:'pet_fragment_onimaru'})]);
 await inventory(pool,b.id,[fragment(b.id,20,{def:280,petSpecies:'komachiyo',materialId:'pet_fragment_komachiyo'})]);
 for(const petId of ['gonbe','onimaru'])await a.act('pet.unlock',{petId});
 await b.act('pet.unlock',{petId:'komachiyo'});
 await a.act('pet.equip',{petId:'gonbe'});await b.act('pet.equip',{petId:'komachiyo'});
 await b.act('world.move',{x:1616,y:1568});await delay(900);
 const av=await a.read(),bv=await b.read();
 const peerA=bv.lobby.players.find((peer:any)=>peer.id===a.id),peerB=av.lobby.players.find((peer:any)=>peer.id===b.id);
 assert.equal(peerA?.equippedPetId,'gonbe');assert.equal(peerB?.equippedPetId,'komachiyo');
 assert.equal('inventory' in peerA,false);assert.equal('accountId' in peerA,false);assert.equal('pets' in peerA,false);
 if(process.env.PET_ONLINE_EVIDENCE_PATH){
  const path=process.env.PET_ONLINE_EVIDENCE_PATH;await mkdir(dirname(path),{recursive:true});
  await writeFile(path,JSON.stringify({source:'Authenticated local PostgreSQL integration fixture; no production accounts or credentials',observerA:av,observerB:bv},null,2));
 }
 await a.act('pet.equip',{petId:'onimaru'});
 assert.equal((await b.read()).lobby.players.find((peer:any)=>peer.id===a.id)?.equippedPetId,'onimaru');
 await a.act('world.travel',{islandId:'dawn'});
 assert.equal((await b.read()).lobby.players.some((peer:any)=>peer.id===a.id),false);
 await a.act('world.return');
 assert.equal((await b.read()).lobby.players.find((peer:any)=>peer.id===a.id)?.equippedPetId,'onimaru');
 await service.logout(a.login.token,'local');
 assert.equal((await b.read()).lobby.players.some((peer:any)=>peer.id===a.id),false);
 const reconnect=await service.login(a.email,'fixture');await service.acquireControl(reconnect.token,a.id);
 assert.equal((await service.onlineState(reconnect.token,a.id)).pets?.equippedId,'onimaru');
 if(process.env.PET_MULTIPLAYER_EVIDENCE_PATH){
  const path=process.env.PET_MULTIPLAYER_EVIDENCE_PATH;await mkdir(dirname(path),{recursive:true});
  await writeFile(path,JSON.stringify({source:'Authenticated local PostgreSQL integration fixture; no production accounts',observerA:{self:peerA,players:av.lobby.players},observerB:{self:peerB,players:bv.lobby.players},verified:{bothVisible:true,equipChanged:true,travelRemoved:true,disconnectRemoved:true,reconnectPreserved:true}},null,2));
 }
}));

test('specific fragments sum eligible stacks, ignore warehouse and locked stacks, consume twenty once',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,pool);
 await inventory(pool,a.id,[fragment(a.id,19)],[fragment(a.id,50)]);
 assert.deepEqual(entry(await a.read(),'gonbe').fragments,{total:19,usable:19,required:20});
 await assert.rejects(a.act('pet.unlock',{petId:'gonbe'}),{code:'pet_fragments_insufficient'});
 await inventory(pool,a.id,[fragment(a.id,10),fragment(a.id,15),fragment(a.id,5,{locked:true})],[fragment(a.id,50)]);
 assert.deepEqual(entry(await a.read(),'gonbe').fragments,{total:30,usable:25,required:20});
 await assert.rejects(a.act('pet.unlock',{petId:'salome'}),{code:'pet_fragments_insufficient'});
 const request=await a.prepare('pet.unlock',{petId:'gonbe'}),replies=await Promise.all([a.send(request),a.send(request)]);
 assert.deepEqual(replies[0],replies[1]);
 let after=await a.read();assert.equal(entry(after,'gonbe').unlocked,true);
 assert.equal(after.originalInventory.inventory.reduce((n:number,i:any)=>n+(i.qty??1),0),10);
 assert.equal(after.originalInventory.inventory.find((i:any)=>i.locked).qty,5);assert.equal(after.originalInventory.warehouse[0].qty,50);
 await a.act('pet.unlock',{petId:'gonbe'});after=await a.read();
 assert.equal(after.originalInventory.inventory.reduce((n:number,i:any)=>n+(i.qty??1),0),10);
 assert.equal((await pool.query("SELECT count(*)::int n FROM mare_game.game_inventory_events WHERE character_id=$1 AND action='pet.unlock'",[a.id])).rows[0].n,1);
}));

test('two distinct concurrent fragment unlocks cannot consume twice or advance two versions',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,pool);await inventory(pool,a.id,[fragment(a.id,25)]);
 const first=await a.prepare('pet.unlock',{petId:'gonbe'}),second={...first,requestId:randomUUID()};
 const replies=await Promise.allSettled([a.send(first),a.send(second)]);
 assert.equal(replies.filter(r=>r.status==='fulfilled').length,1);
 assert.equal(replies.filter(r=>r.status==='rejected').length,1);
 const after=await a.read();assert.equal(after.originalInventory.inventory[0].qty,5);assert.equal(after.state.version,first.expectedVersion+1);
 assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.character_pets WHERE character_id=$1',[a.id])).rows[0].n,1);
}));

test('receipt failure rolls back fragment debit, unlock, version and VIP purchase rights',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,pool);await seedKairoseki(pool,a.id,30);await inventory(pool,a.id,[fragment(a.id,20)]);
 await pool.query("CREATE FUNCTION mare_game.fail_pet_receipt() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture receipt failure'; END $$; CREATE TRIGGER fail_pet_receipt BEFORE INSERT ON mare_game.character_commands FOR EACH ROW EXECUTE FUNCTION mare_game.fail_pet_receipt()");
 for(const [action,payload] of [['pet.unlock',{petId:'gonbe'}],['kairoseki.buy',{product:'vip-7d'}]] as const){
  const before=await a.read();await assert.rejects(a.act(action,payload));const after=await a.read();
  for(const key of ['state','originalInventory','pets','kairoseki'])assert.deepEqual(after[key],before[key]);
 }
 assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.account_pet_entitlement_sources WHERE account_id=$1',[a.accountId])).rows[0].n,0);
}));

test('pet equipment is idempotent, combat fenced and keeps current HP and energy',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,pool);
 await inventory(pool,a.id,[fragment(a.id,20),fragment(a.id,20,{def:280,petSpecies:'komachiyo',materialId:'pet_fragment_komachiyo'})]);
 for(const petId of ['gonbe','komachiyo'])await a.act('pet.unlock',{petId});
 await pool.query("UPDATE mare_game.character_battles SET simulation=jsonb_set(jsonb_set(simulation,'{hp}','7'),'{energy}','3') WHERE character_id=$1",[a.id]);
 await a.act('pet.equip',{petId:'komachiyo'});let current=await a.read();assert.equal(current.battle.hp,7);assert.equal(current.battle.energy,3);
 const version=current.state.version;await a.act('pet.equip',{petId:'komachiyo'});assert.equal((await a.read()).state.version,version);
 await pool.query("UPDATE mare_game.character_battles SET simulation=jsonb_set(simulation,'{auto}','true') WHERE character_id=$1",[a.id]);
 await assert.rejects(a.act('pet.equip',{petId:'gonbe'}),{code:'equipment_during_combat'});
 await assert.rejects(a.act('pet.unequip'),{code:'equipment_during_combat'});
 await pool.query("UPDATE mare_game.character_battles SET simulation=jsonb_set(simulation,'{auto}','false') WHERE character_id=$1",[a.id]);
 await a.act('pet.unequip');current=await a.read();assert.equal(current.pets.equippedId,null);assert.equal(current.battle.hp,7);assert.equal(current.battle.energy,3);
 await a.act('pet.equip',{petId:'gonbe'});
 assert.equal((await service.onlineState(a.login.token,a.id)).pets?.equippedId,'gonbe');
}));

test('equipping and removing Gonbe rebases an active manual path at its current position without extending its lease or refilling resources',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,pool);await inventory(pool,a.id,[fragment(a.id,20)]);await a.act('pet.unlock',{petId:'gonbe'});
 await pool.query("UPDATE mare_game.character_battles SET simulation=jsonb_set(jsonb_set(simulation,'{hp}','7'),'{energy}','3') WHERE character_id=$1",[a.id]);
 const before=await a.read(),baseSpeed=before.combatPreview.stats.moveSpeed;
 const nav=createRequire(import.meta.url)('../../world-catalog.cjs').load().navigation('lobby');
 const destination=nav.nearest({x:before.world.position.x+600,y:before.world.position.y});
 await a.act('world.move',destination);
 const stored=async()=>(await pool.query('SELECT * FROM mare_game.character_world WHERE character_id=$1',[a.id])).rows[0];
 let previous=await stored();assert(previous.path.length>0);
 for(const [action,payload,multiplier] of [['pet.equip',{petId:'gonbe'},1.05],['pet.unequip',{},1]] as const){
  await a.act(action,payload);const current=await stored();
  assert.equal(current.speed,baseSpeed*multiplier);
  assert.equal(current.motion_until.getTime(),previous.motion_until.getTime(),'the pet command cannot renew movement authority');
  const expected={x:previous.x,y:previous.y,direction:previous.direction},path=structuredClone(previous.path);
  nav.follow(expected,path,previous.speed,(Math.min(current.started_at.getTime(),previous.motion_until.getTime())-previous.started_at.getTime())/1000);
  assert(Math.abs(current.x-expected.x)<.000001);assert(Math.abs(current.y-expected.y)<.000001);
  assert.deepEqual(current.path,path);assert(current.path.length>0,'the same uncompleted route stays active');
  const online=await a.read();assert.equal(online.battle.hp,7);assert.equal(online.battle.energy,3);
  previous=current;
 }
}));

test('shipped game session unlocks and equips through authenticated HTTP, recovers a lost receipt and reconnects without another debit',{timeout:30_000},()=>authDatabase(async({service,pool,vault})=>{
 const login=await service.login(randomUUID()+'@example.invalid','fixture');
 const {createSession}=createRequire(import.meta.url)('../../apps/account-client/game-session.js');
 const server=createHttpServer({isReady:async()=>true,handle:createAuthHandler({service,vault,origin:'https://localhost:9443',cookieSeconds:3600})});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+(server.address() as AddressInfo).port,storage=new Map<string,string>(),unlocks:string[]=[];
 let loseNextUnlock=true;
 const make=()=>createSession({
  storage:{getItem:(key:string)=>storage.get(key),setItem:(key:string,value:string)=>storage.set(key,value),removeItem:(key:string)=>storage.delete(key)},
  fetch:async(path:string,options:any={})=>{
   const response=await fetch(base+path,{...options,headers:{...options.headers,origin:'https://localhost:9443',cookie:'__Host-mare_session='+login.token}});
   if(path.endsWith('/commands')){
    const input=JSON.parse(options.body||'{}');
    if(input.action==='pet.unlock'){
     unlocks.push(input.requestId);
     if(loseNextUnlock&&response.ok){loseNextUnlock=false;await response.text();throw Error('Committed pet response lost');}
    }
   }
   return response;
  }
 });
 let client:any;
 try{
  client=make();await client.load();await client.api('/v1/characters',{name:'HTTP mascote',classId:'sword',factionId:'pirate'});await client.load();await client.acquire();
  for(const action of ['items.initialize','world.initialize','battle.start'])await client.command(action,{});
  const id=client.data.character.id;await inventory(pool,id,[fragment(id,25)]);await client.read();
  await client.command('pet.unlock',{petId:'gonbe'});
  assert.equal(unlocks.length,2);assert.equal(new Set(unlocks).size,1,'the real queue retries its original request id');assert.equal(client.pending,null);
  assert.equal(client.data.online.originalInventory.inventory[0].qty,5);
  await client.command('pet.equip',{petId:'gonbe'});assert.equal(client.data.online.pets.equippedId,'gonbe');
  const version=client.data.online.state.version;await client.command('pet.equip',{petId:'gonbe'});assert.equal(client.data.online.state.version,version);
  const reloaded=make();await reloaded.load();assert.equal(reloaded.data.online.pets.equippedId,'gonbe');assert.equal(reloaded.data.online.originalInventory.inventory[0].qty,5);
  await reloaded.acquire(true);await reloaded.command('pet.unequip',{});assert.equal(reloaded.data.online.pets.equippedId,null);client=reloaded;
  assert.equal((await pool.query("SELECT count(*)::int n FROM mare_game.game_inventory_events WHERE character_id=$1 AND action='pet.unlock'",[id])).rows[0].n,1);
  const response=await client.api('/v1/characters/'+id+'/pets');assert.equal(response.pets.entries.find((pet:any)=>pet.id==='gonbe').unlocked,true);
 }finally{
  await client?.logout().catch(()=>{});server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));
 }
}));
