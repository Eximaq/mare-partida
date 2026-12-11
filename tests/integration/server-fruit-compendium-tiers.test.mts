import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile,mkdtemp,readdir,copyFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import pg from 'pg';
import {authDatabase} from './auth-support.mjs';
import {applyMigrations} from '../../apps/game-server/src/db/migrations.js';
import {AuthService} from '../../apps/game-server/src/auth/service.js';
import {readFruits} from '../../apps/game-server/src/characters/fruits.js';
import {readCombatProjectionInputs} from '../../apps/game-server/src/characters/combat-inputs.js';
import {getGameCatalog} from '../../apps/game-server/src/gameplay/catalog.js';

const {items:defs}=getGameCatalog(),migration='0138_fruit_compendium_tiers.sql';
async function actor(f:any){
 const email=randomUUID()+'@example.invalid',login=await f.service.login(email,'fixture'),c=await f.service.createCharacter(login.token,{name:'Cod'+randomUUID().replaceAll('-','').slice(0,10),classId:'sword',factionId:'pirate'}),lease=await f.service.acquireControl(login.token,c.id);
 const state=()=>f.service.characterState(login.token,c.id),read=()=>f.service.onlineState(login.token,c.id),input=async(action:string,payload:any={})=>({requestId:randomUUID(),expectedVersion:(await state()).version,action,payload,control:{epoch:lease.epoch,token:lease.token}}),send=(request:any)=>f.service.command(login.token,c.id,request),act=async(action:string,payload:any={})=>send(await input(action,payload));
 await act('items.initialize');
 // Isolate the compendium's base-HP factor from the starter kit's flat gear HP.
 const equipment=(await read()).originalInventory.equipment;
 await f.pool.query('UPDATE mare_game.game_inventory SET equipment=$2::jsonb WHERE character_id=$1',[c.id,JSON.stringify(Object.fromEntries(Object.keys(equipment).map(slot=>[slot,null])))]);
 return {id:c.id,email,login,state,read,input,send,act};
}
async function seed(f:any,a:any,fruitId:string,copies=1,essences=0){
 const def=defs.findIndex(d=>d.fruitId===fruitId),items=Array.from({length:copies},()=>({id:randomUUID(),def,level:1,plus:0,locked:false,obtainedAt:1,rarity:defs[def]!.rarity,type:'akuma_no_mi',fruitId}));
 const essence=defs.findIndex(d=>d.id==='awakening-essence');
 const stock=essences?[...items,{id:randomUUID(),def:essence,level:1,plus:0,locked:false,obtainedAt:1,rarity:'legendary',qty:essences}]:items;
 await f.pool.query('UPDATE mare_game.game_inventory SET inventory=inventory || $2::jsonb WHERE character_id=$1',[a.id,JSON.stringify(stock)]);await f.pool.query('UPDATE mare_game.character_progression SET gold=1000000 WHERE character_id=$1',[a.id]);return items[0]!;
}
const stable=(view:any)=>({state:view.state,inventory:view.originalInventory,fruits:view.fruits});
const close=(actual:number,expected:number)=>assert.ok(Math.abs(actual-expected)<1e-7,`${actual} should equal ${expected}`);

test('compendium registration captures each highest awakening tier without consuming the owned fruit or charging again',()=>authDatabase(async f=>{
 const a=await actor(f),fruitId='akuma_kuku_kuku',base=await seed(f,a,fruitId,15,10),initial=await a.read(),baseHp=initial.combatPreview.baseStats.maxHP;
 assert.deepEqual(initial.fruits.registeredTiers,{});assert.equal(initial.fruits.compendiumTiersAvailable,true);
 await a.act('fruit.register',{itemId:base.id});const registered=await a.read();close(registered.combatPreview.baseStats.maxHP,baseHp*1.001);
 const strength=registered.combatPreview.baseStats.attributes.strength;
 for(const [expectedTier,bonus] of [[1,.001],[2,.003],[3,.006],[4,.01]]){
  await a.act('fruit.awaken',{fruitId,expectedTier});const before=await a.read(),request=await a.input('fruit.register',{itemId:base.id});
  const receipts=await Promise.all([a.send(request),a.send(request)]);assert.deepEqual(receipts[0],receipts[1]);
  const after=await a.read();assert.deepEqual(after.fruits.registered,[fruitId]);assert.deepEqual(after.fruits.registeredTiers,{[fruitId]:expectedTier!+1});
  assert.deepEqual(after.originalInventory,before.originalInventory);assert.equal(after.state.gold,before.state.gold);assert.equal(after.state.experience,before.state.experience);assert.equal(after.state.version,before.state.version+1);
  close(after.combatPreview.baseStats.maxHP,baseHp*(1.001+bonus!));assert.equal(after.combatPreview.baseStats.attributes.strength,strength);
  await assert.rejects(a.act('fruit.register',{itemId:base.id}),{code:'fruit_already_registered'});assert.deepEqual(stable(await a.read()),stable(after));
 }
 const ledger=(await f.pool.query('SELECT * FROM mare_game.fruit_registrations WHERE character_id=$1',[a.id])).rows;assert.equal(ledger.length,1);assert.equal(ledger[0].item_id,base.id);
 const after=await a.read(),client=await f.pool.connect();
 try{assert.deepEqual(await readFruits(client,a.id),after.fruits);assert.deepEqual((await readCombatProjectionInputs(client,[a.id])).get(a.id)?.fruits,after.fruits);}finally{client.release();}
 await a.act('items.store',{itemId:base.id});const stored=await a.read();assert.equal(stored.combatPreview.baseStats.maxHP,after.combatPreview.baseStats.maxHP);assert.deepEqual(stored.fruits.registeredTiers,{[fruitId]:5});
 const login=await f.service.login(a.email,'fixture');assert.deepEqual((await f.service.onlineState(login.token,a.id)).fruits,stored.fruits);
}));

test('first registration at Tier 5 includes all lower milestones and A/S keep only their base registration',()=>authDatabase(async f=>{
 const a=await actor(f),fruitId='akuma_supa_supa',base=await seed(f,a,fruitId,15,10);
 for(let expectedTier=1;expectedTier<5;expectedTier++)await a.act('fruit.awaken',{fruitId,expectedTier});
 const before=await a.read(),request=await a.input('fruit.register',{itemId:base.id});await a.send(request);let after=await a.read();
 assert.deepEqual(after.fruits.registeredTiers,{[fruitId]:5});close(after.combatPreview.baseStats.maxHP,before.combatPreview.baseStats.maxHP*1.011);assert.deepEqual(after.originalInventory,before.originalInventory);assert.equal(after.state.gold,before.state.gold);
 for(const id of ['akuma_ope_ope','akuma_yami_yami']){const item=await seed(f,a,id);await a.act('fruit.register',{itemId:item.id});}
 after=await a.read();assert.equal(after.fruits.registered.length,3);assert.deepEqual(after.fruits.registeredTiers,{[fruitId]:5});
 await assert.rejects(a.act('fruit.register',{itemId:base.id}),{code:'fruit_already_registered'});
}));

test('advanced compendium registration rolls back on receipt failure and only one concurrent request advances the record',()=>authDatabase(async f=>{
 const a=await actor(f),fruitId='akuma_kuku_kuku',base=await seed(f,a,fruitId,3,1);await a.act('fruit.register',{itemId:base.id});await a.act('fruit.awaken',{fruitId,expectedTier:1});const before=await a.read(),request=await a.input('fruit.register',{itemId:base.id});
 await f.pool.query("CREATE FUNCTION mare_game.fail_compendium_receipt() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.result->>'action'='fruit.register' THEN RAISE EXCEPTION 'compendium receipt failure'; END IF; RETURN NEW; END $$; CREATE TRIGGER fail_compendium_receipt BEFORE INSERT ON mare_game.character_commands FOR EACH ROW EXECUTE FUNCTION mare_game.fail_compendium_receipt()");
 await assert.rejects(a.send(request),/compendium receipt failure/);assert.deepEqual(stable(await a.read()),stable(before));assert.equal((await f.pool.query('SELECT count(*)::int n FROM mare_game.fruit_compendium_tiers WHERE character_id=$1',[a.id])).rows[0].n,0);
 await f.pool.query('DROP TRIGGER fail_compendium_receipt ON mare_game.character_commands');const results=await Promise.allSettled([a.send(request),a.send({...request,requestId:randomUUID()})]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal((results.find(r=>r.status==='rejected') as PromiseRejectedResult).reason.code,'state_version_conflict');
 const after=await a.read();assert.deepEqual(after.fruits.registeredTiers,{[fruitId]:2});assert.equal(after.state.version,before.state.version+1);assert.equal(after.state.gold,before.state.gold);assert.deepEqual(after.originalInventory,before.originalInventory);
}));

test('compendium tier migration preserves historical base registrations and missing migration rejects advanced progress',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'mare-compendium-tier-')),source=new URL('../../apps/game-server/migrations/',import.meta.url);
 try{
  for(const name of (await readdir(source)).filter(n=>n.endsWith('.sql')&&n<migration))await copyFile(new URL(name,source),join(dir,name));
  await authDatabase(async f=>{
   const a=await actor(f),fruitId='akuma_kuku_kuku',base=await seed(f,a,fruitId,3,1);assert.equal((await a.read()).fruits.compendiumTiersAvailable,false);
   await a.act('fruit.register',{itemId:base.id});await a.act('fruit.awaken',{fruitId,expectedTier:1});const before=await a.read();
   await assert.rejects(a.act('fruit.register',{itemId:base.id}),{code:'fruit_compendium_unavailable'});assert.deepEqual(stable(await a.read()),stable(before));
   const snapshot=async()=>(await f.pool.query('SELECT to_jsonb(r) registration,to_jsonb(i) inventory,to_jsonb(p) progression FROM mare_game.fruit_registrations r JOIN mare_game.game_inventory i ON i.character_id=r.character_id JOIN mare_game.character_progression p ON p.character_id=r.character_id WHERE r.character_id=$1',[a.id])).rows;
   const old=await snapshot();await copyFile(new URL(migration,source),join(dir,migration));assert.deepEqual(await applyMigrations(f.pool,dir),[migration]);assert.deepEqual(await applyMigrations(f.pool,dir),[]);assert.deepEqual(await snapshot(),old);assert.deepEqual((await a.read()).fruits.registeredTiers,{});
   await a.act('fruit.register',{itemId:base.id});assert.deepEqual((await a.read()).fruits.registeredTiers,{[fruitId]:2});
  },dir);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('runtime grants permit compendium advancement but forbid ownership rewrites and deletion',()=>authDatabase(async f=>{
 const role='compendium_test_'+randomUUID().replaceAll('-',''),password=randomUUID();let pool:pg.Pool|undefined;
 try{
  await f.pool.query(`CREATE ROLE "${role}" LOGIN PASSWORD '${password}'`);await f.pool.query((await readFile(new URL('../../infra/postgres/grant-auth.sql',import.meta.url),'utf8')).replaceAll('mare_runtime',`"${role}"`));
  const url=new URL(f.pool.options.connectionString!);url.username=role;url.password=password;pool=new pg.Pool({connectionString:url.toString(),max:4});const service=new AuthService({pool,provider:f.provider,vault:f.vault,policy:{absoluteMs:3600000,idleMs:300000,recheckMs:60000},origin:'https://localhost:9443'}),a=await actor({...f,service}),fruitId='akuma_kuku_kuku',base=await seed(f,a,fruitId,3,1);
  await a.act('fruit.awaken',{fruitId,expectedTier:1});await a.act('fruit.register',{itemId:base.id});assert.deepEqual((await a.read()).fruits.registeredTiers,{[fruitId]:2});
  for(const sql of ['DELETE FROM mare_game.fruit_compendium_tiers','UPDATE mare_game.fruit_compendium_tiers SET character_id=gen_random_uuid()','UPDATE mare_game.fruit_compendium_tiers SET fruit_id=fruit_id','UPDATE mare_game.fruit_registrations SET item_id=item_id'])await assert.rejects(pool.query(sql),{code:'42501'});
 }finally{await pool?.end();await f.pool.query(`DROP OWNED BY "${role}"; DROP ROLE "${role}"`);}
}));
