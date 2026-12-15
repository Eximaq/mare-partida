import {mkdtemp,readdir,copyFile,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname,resolve} from 'node:path';
import pg from 'pg';
import {AuthService} from '../../apps/game-server/src/auth/service.js';
import {applyMigrations} from '../../apps/game-server/src/db/migrations.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {commanderCoinIndex} from '../../apps/game-server/src/characters/hierarchy.js';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {authDatabase} from './auth-support.mjs';
import {characterCommandSchema} from '@mare/shared';
import {createHttpServer} from '../../apps/game-server/src/http.js';
import {createAuthHandler} from '../../apps/game-server/src/auth/routes.js';
let actorIndex=0;
async function actor(f:any,factionId='pirate'){
 const login=await f.service.login(randomUUID()+'@example.invalid','fixture'),c=await f.service.createCharacter(login.token,{name:'Nauta'+(++actorIndex),classId:'sword',factionId});
 const lease=await f.service.acquireControl(login.token,c.id),read=()=>f.service.onlineState(login.token,c.id);
 const input=async(action:string,payload:any={})=>({requestId:randomUUID(),expectedVersion:(await read()).state.version,action,payload,control:{epoch:lease.epoch,token:lease.token}});
 const send=(v:any)=>f.service.command(login.token,c.id,v),doit=async(action:string,payload:any={})=>send(await input(action,payload));
 await doit('items.initialize');return{login,c,lease,read,input,send,doit};
}
test('hierarchy uses owned level, advances one tier atomically and keeps the early requirements',async()=>authDatabase(async f=>{
 const a=await actor(f);assert.equal((await a.read()).hierarchy.tier,1);
 await assert.rejects(a.doit('hierarchy.promote',{expectedTier:1}),{code:'hierarchy_level_required'});
 for(const [tier,level] of [[1,20],[2,50],[3,75],[4,100]] as const){
  await f.pool.query('UPDATE mare_game.character_progression SET level=$2 WHERE character_id=$1',[a.c.id,level]);
  const request=await a.input('hierarchy.promote',{expectedTier:tier});assert(characterCommandSchema.safeParse(request).success);
  assert.deepEqual(...await Promise.all([a.send(request),a.send(request)]));assert.equal((await a.read()).hierarchy.tier,tier+1);
  await assert.rejects(a.doit('hierarchy.promote',{expectedTier:tier}),{code:'hierarchy_tier_conflict'});
 }
 await f.pool.query('UPDATE mare_game.character_progression SET level=200 WHERE character_id=$1',[a.c.id]);
 await assert.rejects(a.doit('hierarchy.promote',{expectedTier:5}),{code:'hierarchy_items_required'});
 assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.hierarchy_promotions WHERE character_id=$1',[a.c.id])).rows[0].n,4);
 assert.equal((await a.read()).hierarchy.title,'Shichibukai');
}));
test('hierarchy rejects fabricated ownership/stats and concurrent requests never skip a tier',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f,'marine');await f.pool.query('UPDATE mare_game.character_progression SET level=200 WHERE character_id=$1',[a.c.id]);
 const input=await a.input('hierarchy.promote',{expectedTier:1});
 for(const key of ['accountId','ownerId','characterId','player_id','level','power','tier','faction','portrait'])assert(!characterCommandSchema.safeParse({...input,payload:{...input.payload,[key]:999}}).success);
 await assert.rejects(f.service.command(b.login.token,a.c.id,characterCommandSchema.parse(input)),{code:'character_not_found'});
 const results=await Promise.allSettled([a.send(input),a.send({...input,requestId:randomUUID()})]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal((await a.read()).hierarchy.tier,2);assert.equal((await b.read()).hierarchy.tier,1);
 await f.service.acquireControl(a.login.token,a.c.id,a.lease.epoch);await assert.rejects(a.send(input),{code:'control_conflict'});
}));
test('ranking is authenticated, strict, bounded, stable, public-only and uses current permanent server power',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f,'marine');await f.pool.query('UPDATE mare_game.character_progression SET level=20 WHERE character_id=$1',[a.c.id]);await a.doit('hierarchy.promote',{expectedTier:1});
 const server=createHttpServer({isReady:async()=>true,handle:createAuthHandler({service:f.service,vault:f.vault,origin:'https://localhost:9443',cookieSeconds:3600})});server.listen(0,'127.0.0.1');await once(server,'listening');const base=`http://127.0.0.1:${(server.address() as any).port}`;
 async function get(query='',token=a.login.token){const r=await fetch(base+'/v1/hierarchy/ranking'+query,{headers:token?{cookie:`__Host-mare_session=${token}`}:{}});return {status:r.status,body:await r.json()};}
 try{
  assert.equal((await get('','')).status,401);
  const intent=await a.input('hierarchy.promote',{expectedTier:2}),headers={'content-type':'application/json',origin:'https://localhost:9443',cookie:`__Host-mare_session=${a.login.token}`};
  assert.equal((await fetch(base+`/v1/characters/${a.c.id}/commands`,{method:'POST',headers,body:JSON.stringify(intent)})).status,403);
  assert.equal((await fetch(base+`/v1/characters/${a.c.id}/commands`,{method:'POST',headers:{...headers,'x-csrf-token':f.vault.csrf(a.login.token)},body:JSON.stringify({...intent,payload:{...intent.payload,power:999999}})})).status,400);

  for(const q of ['?faction=invalid','?ownerId=x','?limit=100','?faction=marine&faction=pirate'])assert.equal((await get(q)).status,400);
  for(const q of ['?view=all','?view=self&faction=marine','?view=self&view=self'])assert.equal((await get(q)).status,400);
  assert.equal((await get('?view=self','')).status,401);
  assert.deepEqual((await get('?view=self')).body,{position:1});
  const all=await get();assert.equal(all.status,200);assert.equal(all.body.faction,null);assert.equal(all.body.leaderboard.length,2);assert.equal(all.body.leaderboard[0].player_id,a.c.id);
  assert.deepEqual(Object.keys(all.body.leaderboard[0]).sort(),['appearance96','classId','class_id','cosmetics','equipment','faction','factionId','hideHeadgear','id','level','name','player_id','portrait','power','rank_title','tier']);assert(all.body.leaderboard[0].power>0);
  assert.deepEqual(await get(),all);const marine=await get('?faction=marine');assert.equal(marine.body.leaderboard.length,1);assert.equal(marine.body.leaderboard[0].player_id,b.c.id);
  // Forging/equipping updates the projection in the same transaction; never accepts a submitted power.
  const before=all.body.leaderboard[0].power;await a.doit('attributes.allocate',{allocation:{strength:5,dexterity:0,vitality:0,intelligence:0,spirit:0}});assert((await get()).body.leaderboard[0].power>before);
  const rival=await actor(f);
  await f.pool.query('UPDATE mare_game.character_progression SET level=21 WHERE character_id=$1',[rival.c.id]);
  await f.pool.query('UPDATE mare_game.character_hierarchy SET tier=2,power=$2 WHERE character_id=$1',[rival.c.id,before]);
  assert.equal((await get('?faction=pirate')).body.leaderboard[0].player_id,a.c.id);
  assert.deepEqual((await get('?view=self',rival.login.token)).body,{position:2});
  await f.pool.query('UPDATE mare_game.character_hierarchy SET power=$2 WHERE character_id=$1',[rival.c.id,(await get()).body.leaderboard[0].power]);
  assert.equal((await get()).body.leaderboard[0].player_id,rival.c.id);
  assert.deepEqual((await get('?view=self')).body,{position:2});
  await f.pool.query('UPDATE mare_game.character_hierarchy SET tier=1 WHERE character_id=$1',[rival.c.id]);
  for(let i=0;i<9;i++)await actor(f);assert.equal((await get()).body.leaderboard.length,10);
  await f.pool.query('UPDATE mare_game.character_hierarchy SET power=0 WHERE character_id=$1',[b.c.id]);
  assert.deepEqual((await get('?view=self',b.login.token)).body,{position:12});
  assert.deepEqual((await get('?view=self')).body,{position:1});

  await f.service.logout(a.login.token,'all');assert.equal((await get()).status,401);
 }finally{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));}
}));
test('promotion audit failure rolls back title/version and leaves request retryable',async()=>authDatabase(async f=>{
 const a=await actor(f);await f.pool.query('UPDATE mare_game.character_progression SET level=20 WHERE character_id=$1',[a.c.id]);const before=await a.read(),input=await a.input('hierarchy.promote',{expectedTier:1});
 await f.pool.query("CREATE FUNCTION mare_game.fail_hierarchy() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture failure'; END $$; CREATE TRIGGER fail_hierarchy BEFORE INSERT ON mare_game.hierarchy_promotions FOR EACH ROW EXECUTE FUNCTION mare_game.fail_hierarchy()");
 await assert.rejects(a.send(input));const after=await a.read();assert.deepEqual(after.state,before.state);assert.deepEqual(after.hierarchy,before.hierarchy);
 await f.pool.query('DROP TRIGGER fail_hierarchy ON mare_game.hierarchy_promotions');await a.send(input);assert.equal((await a.read()).hierarchy.tier,2);
}));

test('hierarchy runtime can promote but cannot rewrite the immutable audit or character ownership',async()=>authDatabase(async f=>{
 const role='hierarchy_test_'+randomUUID().replaceAll('-',''),password=randomUUID();let pool:pg.Pool|undefined;
 try{await f.pool.query(`CREATE ROLE "${role}" LOGIN PASSWORD '${password}'`);await f.pool.query((await readFile(new URL('../../infra/postgres/grant-auth.sql',import.meta.url),'utf8')).replaceAll('mare_runtime',`"${role}"`));
 const url=new URL(f.pool.options.connectionString!);url.username=role;url.password=password;pool=new pg.Pool({connectionString:url.toString(),max:4});const service=new AuthService({pool,provider:f.provider,vault:f.vault,policy:{absoluteMs:3600000,idleMs:300000,recheckMs:60000},origin:'https://localhost:9443'}),a=await actor({...f,service});await f.pool.query('UPDATE mare_game.character_progression SET level=20 WHERE character_id=$1',[a.c.id]);await a.doit('hierarchy.promote',{expectedTier:1});assert.equal((await a.read()).hierarchy.tier,2);
 for(const sql of ['DELETE FROM mare_game.character_hierarchy','UPDATE mare_game.character_hierarchy SET character_id=gen_random_uuid()','DELETE FROM mare_game.hierarchy_promotions','UPDATE mare_game.hierarchy_promotions SET tier_after=tier_after','CREATE TABLE mare_game.forbidden(id int)'])await assert.rejects(pool.query(sql),{code:'42501'});
 }finally{await pool?.end();await f.pool.query(`DROP OWNED BY "${role}"; DROP ROLE "${role}"`);}
}));

test('hierarchy migration preserves existing state, inventory and battle without granting promotions',async()=>{
 const migration='0100_commander_coin.sql';
 const dir=await mkdtemp(join(tmpdir(),'mare-hierarchy-migrations-')),source=new URL('../../apps/game-server/migrations/',import.meta.url);
 try{
  for(const name of (await readdir(source)).filter(n=>n<migration))await copyFile(new URL(name,source),join(dir,name));
  await authDatabase(async f=>{
   // Seed the pre-0100 schema directly. The current service also reads later event tables.
   const id=randomUUID(),request=randomUUID();
   const seed=(sql:string,params=[id])=>f.pool.query(sql,params);
   await seed("INSERT INTO mare_game.accounts(id,provider,subject) VALUES($1,'fixture','historical')");
   await seed("INSERT INTO mare_game.characters(id,account_id,name,class_id,faction_id,state_version) VALUES($1,$1,'Nauta','sword','pirate',2)");
   await seed("INSERT INTO mare_game.character_progression(character_id,level,gold) VALUES($1,20,50)");
   await seed("INSERT INTO mare_game.character_commands(character_id,request_id,request_hash,result) VALUES($1,$2,repeat('a',64),'{}')",[id,request]);
   await seed("INSERT INTO mare_game.character_hierarchy(character_id,tier,power) VALUES($1,2,100)");
   await seed("INSERT INTO mare_game.hierarchy_promotions(character_id,request_id,tier_before,tier_after,level,version_before) VALUES($1,$2,1,2,20,1)",[id,request]);
   await seed("INSERT INTO mare_game.game_inventory(character_id,inventory,equipment,materials,potions,forge_seq,forge_history,alpha_snapshot,initialized_request_id) VALUES($1,'[]','{}',7,3,0,'[]','{}',$2)",[id,request]);
   await seed(`INSERT INTO mare_game.character_battles(character_id,simulation,control_epoch) VALUES($1,'{"version":1,"hp":50}',1)`);
   const snapshot=async()=> (await seed(`SELECT c.state_version,to_jsonb(p) AS state,to_jsonb(i) AS inventory,to_jsonb(b) AS battle,to_jsonb(h) AS hierarchy
    FROM mare_game.characters c JOIN mare_game.character_progression p ON p.character_id=c.id
    JOIN mare_game.game_inventory i USING(character_id) JOIN mare_game.character_battles b USING(character_id)
    JOIN mare_game.character_hierarchy h USING(character_id) WHERE c.id=$1`)).rows[0];
   const before=await snapshot();
   assert.equal(before.hierarchy.tier,2);
   await copyFile(new URL(migration,source),join(dir,migration));
   assert.deepEqual(await applyMigrations(f.pool,dir),[migration]);
   assert.deepEqual(await applyMigrations(f.pool,dir),[]);
   assert.deepEqual(await snapshot(),before);
   assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.hierarchy_promotions')).rows[0].n,1);
  },dir);
 }finally{assert.equal(dirname(resolve(dir)),resolve(tmpdir()));assert(resolve(dir).startsWith(join(resolve(tmpdir()),'mare-hierarchy-migrations-')));await rm(dir,{recursive:true,force:true});}
});

test('late promotions consume exact quantities and use highest rank without title selection',async()=>authDatabase(async f=>{
 const a=await actor(f);
 await f.pool.query('UPDATE mare_game.character_progression SET level=200 WHERE character_id=$1',[a.c.id]);
 const stock=(await a.read()).originalInventory;
 await f.pool.query('UPDATE mare_game.character_hierarchy SET tier=5 WHERE character_id=$1',[a.c.id]);
 const def=commanderCoinIndex();
 const coin={id:randomUUID(),def,level:1,plus:0,rarity:'rare',locked:false,obtainedAt:0,qty:45};
 await f.pool.query('UPDATE mare_game.game_inventory SET inventory=$2 WHERE character_id=$1',[a.c.id,JSON.stringify([...stock.inventory,coin])]);
 const before=await a.read();
 assert.equal(before.hierarchy.bonusPercent,10);
 assert.equal(before.hierarchy.next.owned,45);
 assert.equal(before.hierarchy.next.cost,15);
 await f.pool.query('UPDATE mare_game.game_inventory SET inventory=$2 WHERE character_id=$1',[a.c.id,JSON.stringify([...stock.inventory,{...coin,qty:14},{...coin,id:randomUUID(),qty:31,locked:true}])]);
 const blocked=await a.read();
 assert.equal(blocked.hierarchy.next.owned,14);
 assert.equal(blocked.hierarchy.next.total,45);
 await assert.rejects(a.doit('hierarchy.promote',{expectedTier:5}),{code:'hierarchy_items_required'});
 assert.equal((await a.read()).hierarchy.tier,5);
 await f.pool.query('UPDATE mare_game.game_inventory SET inventory=$2 WHERE character_id=$1',[a.c.id,JSON.stringify([...stock.inventory,coin])]);
 const six=await a.input('hierarchy.promote',{expectedTier:5});
 await f.pool.query("CREATE FUNCTION mare_game.fail_paid_promotion() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture failure'; END $$; CREATE TRIGGER fail_paid_promotion BEFORE INSERT ON mare_game.hierarchy_promotions FOR EACH ROW EXECUTE FUNCTION mare_game.fail_paid_promotion()");
 await assert.rejects(a.send(six));
 assert.equal((await a.read()).hierarchy.next.owned,45);
 await f.pool.query('DROP TRIGGER fail_paid_promotion ON mare_game.hierarchy_promotions');
 assert.deepEqual(...await Promise.all([a.send(six),a.send(six)]));
 const mid=await a.read();
 assert.equal(mid.hierarchy.bonusPercent,15);
 assert.equal(mid.hierarchy.next.owned,30);
 assert.equal(mid.hierarchy.next.cost,30);
 await a.doit('hierarchy.promote',{expectedTier:6});
 const after=await a.read();
 assert.equal(after.hierarchy.bonusPercent,20);
 assert.equal(after.originalInventory.inventory.some((item:any)=>item.def===def),false);
 assert.equal(after.hierarchy.next.state,'locked');
 await assert.rejects(a.doit('hierarchy.promote',{expectedTier:7}),{code:'hierarchy_locked'});
 await a.doit('profile.title',{titleId:'hierarchy-5'});
 const reloaded=await a.read();
 assert.equal(reloaded.profile.titles.selected,'hierarchy-5');
 assert.equal(reloaded.hierarchy.bonusPercent,20);
 assert.equal(reloaded.combatPreview.stats.attack,after.combatPreview.stats.attack);
 assert.ok(Math.abs(after.combatPreview.stats.attack/before.combatPreview.stats.attack-1.2/1.1)<1e-10);
 await f.pool.query('UPDATE mare_game.character_hierarchy SET tier=8 WHERE character_id=$1',[a.c.id]);
 assert.equal((await a.read()).hierarchy.bonusPercent,30);
}));
