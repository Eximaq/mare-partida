import {test} from 'node:test';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFile,mkdtemp,readdir,copyFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import pg from 'pg';
import {authDatabase} from './auth-support.mjs';
import {applyMigrations} from '../../apps/game-server/src/db/migrations.js';
import {AuthService} from '../../apps/game-server/src/auth/service.js';
import {createHttpServer} from '../../apps/game-server/src/http.js';
import {createAuthHandler} from '../../apps/game-server/src/auth/routes.js';
import {readFruits} from '../../apps/game-server/src/characters/fruits.js';
import {readCombatProjectionInputs} from '../../apps/game-server/src/characters/combat-inputs.js';
const require=createRequire(import.meta.url),A=require('../../akuma-system.js'),AW=require('../../awakening-system.js');
const defs=require('../../item-catalog.js').create({forge:require('../../forge-system.js'),prison:require('../../prison-system.js'),haki:require('../../haki-system.js'),akuma:A,hakiProgression:require('../../haki-progression.js')}).items;
const migration='0137_fruit_awakening.sql';
async function actor(f:any){
 const login=await f.service.login(randomUUID()+'@example.invalid','fixture'),c=await f.service.createCharacter(login.token,{name:'Awk'+randomUUID().replaceAll('-','').slice(0,9),classId:'sword',factionId:'pirate'}),lease=await f.service.acquireControl(login.token,c.id);
 const read=()=>f.service.onlineState(login.token,c.id),input=async(action:string,payload:any={})=>({requestId:randomUUID(),expectedVersion:(await read()).state.version,action,payload,control:{epoch:lease.epoch,token:lease.token}}),send=(v:any)=>f.service.command(login.token,c.id,v),doit=async(action:string,payload:any={})=>send(await input(action,payload));
 await doit('items.initialize');return {login,c,read,input,send,doit};
}
function fruit(fruitId:string,locked=false){const def=defs.findIndex((d:any)=>d.fruitId===fruitId);assert(def>=0);return {id:randomUUID(),def,level:1,plus:0,locked,obtainedAt:Date.now(),rarity:defs[def].rarity,type:'akuma_no_mi',fruitId};}
function essence(qty:number,locked=false){const def=defs.findIndex((d:any)=>d.id==='awakening-essence');assert(def>=0,'Essence must be part of the authoritative catalog');return {id:randomUUID(),def,level:1,plus:0,locked,obtainedAt:Date.now(),rarity:defs[def].rarity,qty};}
async function seed(f:any,a:any,items:any[],gold='1000000',equipment?:any){const o=(await a.read()).originalInventory;await f.pool.query('UPDATE mare_game.game_inventory SET inventory=$2,equipment=$3 WHERE character_id=$1',[a.c.id,JSON.stringify([...o.inventory,...items]),JSON.stringify(equipment??o.equipment)]);await f.pool.query('UPDATE mare_game.character_progression SET gold=$2 WHERE character_id=$1',[a.c.id,gold]);}
function comparable(o:any){return {state:o.state,inventory:o.originalInventory,fruits:o.fruits};}
async function reserve(f:any,a:any,b:any,item:any){const id=randomUUID();await f.pool.query("INSERT INTO mare_game.social_trades(id,initiator_id,target_id,status,expires_at) VALUES($1,$2,$3,'active',clock_timestamp()+interval '1 hour')",[id,a.c.id,b.c.id]);await f.pool.query('INSERT INTO mare_game.social_trade_members(character_id,trade_id) VALUES($1,$3),($2,$3)',[a.c.id,b.c.id,id]);await f.pool.query('INSERT INTO mare_game.social_trade_reservations(character_id,item_id,trade_id,quantity,item) VALUES($1,$2,$3,1,$4)',[a.c.id,item.id,id,JSON.stringify(item)]);}

test('awakening rejects unowned fruit before creating a receipt',async()=>authDatabase(async f=>{
 const a=await actor(f),before=await a.read();await assert.rejects(a.doit('fruit.awaken',{fruitId:'akuma_kuku_kuku',expectedTier:1}),{code:'fruit_required'});assert.deepEqual(comparable(await a.read()),comparable(before));
}));

test('awakening projections default to Tier 1 and expose the same authority in online, direct and batched reads',async()=>authDatabase(async f=>{
 const a=await actor(f),expected={version:1,tiers:{},available:true},o=await a.read();assert.deepEqual(o.fruits.awakening,expected);assert.equal(AW.tier(o.fruits.awakening,'akuma_kuku_kuku'),1);
 const c=await f.pool.connect();try{assert.deepEqual((await readFruits(c,a.c.id))?.awakening,expected);assert.deepEqual((await readCombatProjectionInputs(c,[a.c.id])).get(a.c.id)?.fruits.awakening,expected);}finally{c.release();}
}));

test('awakening consumes 2/3/4/5 extra copies, 1/2/3/4 essences and exact rank costs, preserving the equipped base through Tier 5',async()=>authDatabase(async f=>{
 const a=await actor(f),id='akuma_supa_supa',binding={binding:'character',boundToCharacter:a.c.id},base={...fruit(id),...binding},copies=Array.from({length:14},()=>({...fruit(id),...binding})),e=essence(10);await seed(f,a,[base,...copies,e],'9007199254740993');await a.doit('items.equip',{itemId:base.id});const before=await a.read();let gold=BigInt(before.state.gold);
 for(const [i,cost] of [25000,50000,100000,200000].entries()){
  const tier=i+1,prior=await a.read(),req=await a.input('fruit.awaken',{fruitId:id,expectedTier:tier});const receipts=await Promise.all([a.send(req),a.send(req)]);assert.deepEqual(receipts[0],receipts[1]);gold-=BigInt(cost);
  const after=await a.read();assert.equal(after.state.gold,gold.toString());assert.equal(after.state.version,prior.state.version+1);assert.equal(after.fruits.awakening.tiers[id],tier+1);assert.equal(after.originalInventory.equipment.akuma_no_mi.id,base.id);
  assert.equal(prior.originalInventory.inventory.filter((x:any)=>x.fruitId===id).length-after.originalInventory.inventory.filter((x:any)=>x.fruitId===id).length,tier+1);
  assert.equal(prior.originalInventory.inventory.filter((x:any)=>x.def===e.def).reduce((n:number,x:any)=>n+x.qty,0)-after.originalInventory.inventory.filter((x:any)=>x.def===e.def).reduce((n:number,x:any)=>n+x.qty,0),tier);
  const event=(await f.pool.query('SELECT gold_delta::text,outcome FROM mare_game.game_inventory_events WHERE character_id=$1 AND request_id=$2',[a.c.id,req.requestId])).rows;assert.equal(event.length,1);assert.equal(event[0].gold_delta,String(-cost));assert.equal(event[0].outcome.toTier,tier+1);
 }
 const final=await a.read();assert.equal(final.originalInventory.inventory.some((x:any)=>x.id===e.id),false);assert.equal(final.fruits.registered.length,0);
 await assert.rejects(a.doit('fruit.awaken',{fruitId:id,expectedTier:4}),{code:'fruit_awakening_changed'});assert.deepEqual(comparable(await a.read()),comparable(final));
 await a.doit('items.unequip',{slot:'akuma_no_mi'});assert.equal((await a.read()).fruits.awakening.tiers[id],5);
 await a.doit('items.equip',{itemId:base.id});assert.equal((await a.read()).combatPreview.baseStats.fruitTier,5);
}));

test('awakening prices are authoritative for E/C/B, while A/S and missing ownership leave all resources intact',async()=>authDatabase(async f=>{
 const a=await actor(f);for(const [id,cost] of [['akuma_kuku_kuku',10000],['akuma_horu_horu',50000],['akuma_beta_beta',100000]] as const){await seed(f,a,[fruit(id),fruit(id),fruit(id),essence(1)]);const before=await a.read();await a.doit('fruit.awaken',{fruitId:id,expectedTier:1});assert.equal((await a.read()).state.gold,(BigInt(before.state.gold)-BigInt(cost)).toString());}
 for(const id of ['akuma_ope_ope','akuma_yami_yami']){await seed(f,a,[fruit(id),fruit(id),fruit(id),essence(1)]);const before=await a.read();await assert.rejects(a.doit('fruit.awaken',{fruitId:id,expectedTier:1}),{code:'fruit_awakening_pending'});assert.deepEqual(comparable(await a.read()),comparable(before));}
 const b=await actor(f),before=await b.read();await assert.rejects(b.doit('fruit.awaken',{fruitId:'akuma_kuku_kuku',expectedTier:1}),{code:'fruit_required'});assert.deepEqual(comparable(await b.read()),comparable(before));
}));

test('awakening preserves locked, traded, different-model and warehouse copies and reports exact missing requirements without debit',async()=>authDatabase(async f=>{
 const a=await actor(f),b=await actor(f),id='akuma_supa_supa',base=fruit(id),locked=fruit(id,true),reserved=fruit(id),wrong=fruit('akuma_neko_leopard'),one=fruit(id);await seed(f,a,[base,locked,reserved,wrong,one,essence(1,true)],'24999');await a.doit('items.equip',{itemId:base.id});await reserve(f,a,b,reserved);
 const warehouse=fruit(id);await f.pool.query('UPDATE mare_game.game_inventory SET warehouse=$2 WHERE character_id=$1',[a.c.id,JSON.stringify([warehouse])]);
 const before=await a.read();assert.deepEqual(before.reservedItemIds,[reserved.id]);const q=AW.requirements({...before.originalInventory,gold:before.state.gold,fruitAwakening:before.fruits.awakening},id,defs,{reservedIds:new Set([reserved.id])});assert.deepEqual(q.missing,{copies:1,berry:1,essence:1});
 await assert.rejects(a.doit('fruit.awaken',{fruitId:id,expectedTier:1}),{code:'fruit_awakening_requirements'});assert.deepEqual(comparable(await a.read()),comparable(before));
 const extra=fruit(id);await seed(f,a,[extra,essence(1)],'25000');await a.doit('fruit.awaken',{fruitId:id,expectedTier:1});const after=await a.read();assert.equal(after.state.gold,'0');for(const item of [locked,reserved,wrong])assert.deepEqual(after.originalInventory.inventory.find((x:any)=>x.id===item.id),item);assert.deepEqual(after.originalInventory.warehouse,[warehouse]);assert.equal(after.originalInventory.inventory.some((x:any)=>x.id===one.id||x.id===extra.id),false);
}));

test('awakening rolls back every debit on receipt failure and only one distinct concurrent request can win',async()=>authDatabase(async f=>{
 const a=await actor(f),id='akuma_kuku_kuku';await seed(f,a,[fruit(id),fruit(id),fruit(id),essence(3)]);const before=await a.read(),req=await a.input('fruit.awaken',{fruitId:id,expectedTier:1});
 await f.pool.query("CREATE FUNCTION mare_game.fail_awakening_receipt() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.result->>'action'='fruit.awaken' THEN RAISE EXCEPTION 'fixture receipt failure'; END IF; RETURN NEW; END $$; CREATE TRIGGER fail_awakening_receipt BEFORE INSERT ON mare_game.character_commands FOR EACH ROW EXECUTE FUNCTION mare_game.fail_awakening_receipt()");
 await assert.rejects(a.send(req),/fixture receipt failure/);assert.deepEqual(comparable(await a.read()),comparable(before));assert.equal((await f.pool.query("SELECT count(*)::int n FROM mare_game.game_inventory_events WHERE action='fruit.awaken'")).rows[0].n,0);
 await f.pool.query('DROP TRIGGER fail_awakening_receipt ON mare_game.character_commands');const results=await Promise.allSettled([a.send(req),a.send({...req,requestId:randomUUID()})]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal((results.find(r=>r.status==='rejected') as PromiseRejectedResult).reason.code,'state_version_conflict');
 const after=await a.read();assert.equal(after.state.gold,'990000');assert.equal(after.fruits.awakening.tiers[id],2);assert.equal((await f.pool.query("SELECT count(*)::int n FROM mare_game.game_inventory_events WHERE action='fruit.awaken'")).rows[0].n,1);
 const winner=results[0].status==='fulfilled'?req:{...req,requestId:(results[1] as PromiseFulfilledResult<any>).value.requestId};await assert.rejects(a.send({...winner,payload:{fruitId:id,expectedTier:2}}),{code:'idempotency_conflict'});
}));

test('awakening migration is additive and idempotent, and unavailable servers never acknowledge a fake upgrade',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'mare-awakening-migrations-')),source=new URL('../../apps/game-server/migrations/',import.meta.url);
 try{for(const name of (await readdir(source)).filter(n=>n.endsWith('.sql')&&n<migration))await copyFile(new URL(name,source),join(dir,name));
  await authDatabase(async f=>{const a=await actor(f),before=await a.read();assert.deepEqual(before.fruits.awakening,{version:1,tiers:{},available:false});const req=await a.input('fruit.awaken',{fruitId:'akuma_kuku_kuku',expectedTier:1});await assert.rejects(a.send(req),{code:'fruit_awakening_unavailable'});assert.deepEqual(comparable(await a.read()),comparable(before));
   const snapshot=async()=> (await f.pool.query('SELECT to_jsonb(c) c,to_jsonb(p) p,to_jsonb(i) i FROM mare_game.characters c JOIN mare_game.character_progression p ON p.character_id=c.id JOIN mare_game.game_inventory i ON i.character_id=c.id WHERE c.id=$1',[a.c.id])).rows;const persisted=await snapshot();const receipts=(await f.pool.query('SELECT * FROM mare_game.character_commands ORDER BY request_id')).rows;
   await copyFile(new URL(migration,source),join(dir,migration));assert.deepEqual(await applyMigrations(f.pool,dir),[migration]);assert.deepEqual(await applyMigrations(f.pool,dir),[]);assert.deepEqual(await snapshot(),persisted);assert.deepEqual((await f.pool.query('SELECT * FROM mare_game.character_commands ORDER BY request_id')).rows,receipts);assert.deepEqual((await a.read()).fruits.awakening,{version:1,tiers:{},available:true});
  },dir);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('least privilege runtime awakens fruit without deletion or ownership rewrite grants',async()=>authDatabase(async f=>{
 const role='awakening_test_'+randomUUID().replaceAll('-',''),password=randomUUID();let pool:pg.Pool|undefined;
 try{await f.pool.query(`CREATE ROLE "${role}" LOGIN PASSWORD '${password}'`);await f.pool.query((await readFile(new URL('../../infra/postgres/grant-auth.sql',import.meta.url),'utf8')).replaceAll('mare_runtime',`"${role}"`));const url=new URL(f.pool.options.connectionString!);url.username=role;url.password=password;pool=new pg.Pool({connectionString:url.toString(),max:4});const service=new AuthService({pool,provider:f.provider,vault:f.vault,policy:{absoluteMs:3600000,idleMs:300000,recheckMs:60000},origin:'https://localhost:9443'}),a=await actor({...f,service}),id='akuma_kuku_kuku';await seed(f,a,[fruit(id),fruit(id),fruit(id),essence(1)]);await a.doit('fruit.awaken',{fruitId:id,expectedTier:1});assert.equal((await a.read()).fruits.awakening.tiers[id],2);
  for(const sql of ['DELETE FROM mare_game.fruit_awakenings','UPDATE mare_game.fruit_awakenings SET character_id=gen_random_uuid()','UPDATE mare_game.fruit_awakenings SET fruit_id=fruit_id','DELETE FROM mare_game.game_inventory_events','CREATE TABLE mare_game.forbidden(id int)'])await assert.rejects(pool.query(sql),{code:'42501'});
 }finally{await pool?.end();await f.pool.query(`DROP OWNED BY "${role}"; DROP ROLE "${role}"`);}
}));

// Exercise the real HTTP boundary as well as the transactional service above.
test('awakening HTTP enforces CSRF, ownership, strict payloads and fresh control on receipt replay',async()=>authDatabase(async f=>{
 const a=await actor(f),other=await actor(f),id='akuma_kuku_kuku';await seed(f,a,[fruit(id),fruit(id),fruit(id),essence(1)]);const before=await a.read(),req=await a.input('fruit.awaken',{fruitId:id,expectedTier:1});
 const server=createHttpServer({isReady:async()=>true,handle:createAuthHandler({service:f.service,vault:f.vault,origin:'https://localhost:9443',cookieSeconds:3600})});server.listen(0,'127.0.0.1');await once(server,'listening');const base=`http://127.0.0.1:${(server.address() as any).port}`;
 async function send(body:any,token=a.login.token,csrf=true){const r=await fetch(`${base}/v1/characters/${a.c.id}/commands`,{method:'POST',headers:{'content-type':'application/json',origin:'https://localhost:9443',cookie:`__Host-mare_session=${token}`,...(csrf?{'x-csrf-token':f.vault.csrf(token)}:{})},body:JSON.stringify(body)});return{status:r.status,body:await r.json()};}
 try{
  assert.equal((await send(req,a.login.token,false)).status,403);assert.deepEqual(await send(req,other.login.token),{status:404,body:{error:'character_not_found'}});
  for(const override of [{cost:0},{tier:5},{accountId:other.c.id},{damage:9999}])assert.equal((await send({...req,payload:{...req.payload,...override}})).status,400);
  assert.deepEqual(comparable(await a.read()),comparable(before));const accepted=await send(req);assert.equal(accepted.status,200);assert.deepEqual(await send(req),accepted);
  const fresh=await f.service.acquireControl(a.login.token,a.c.id,req.control.epoch);assert.equal((await send(req)).status,409);assert.deepEqual(await send({...req,control:{epoch:fresh.epoch,token:fresh.token}}),accepted);
  assert.equal((await a.read()).state.gold,'990000');assert.equal((await f.pool.query("SELECT count(*)::int n FROM mare_game.game_inventory_events WHERE character_id=$1 AND action='fruit.awaken'",[a.c.id])).rows[0].n,1);
 }finally{server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));}
}));
