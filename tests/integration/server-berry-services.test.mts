import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {authDatabase} from './auth-support.mjs';

const require=createRequire(import.meta.url),defs=require('../../item-catalog.js').create({forge:require('../../forge-system.js'),prison:require('../../prison-system.js'),haki:require('../../haki-system.js'),akuma:require('../../akuma-system.js'),hakiProgression:require('../../haki-progression.js')}).items;
async function burns(f:any,id:string,requestId:string){return (await f.pool.query("SELECT source,amount::text FROM mare_game.berry_economy_events WHERE character_id=$1 AND request_id=$2 AND kind='burn' ORDER BY source",[id,requestId])).rows;}
async function actor(f:any){
 const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
 const c=await f.service.createCharacter(login.token,{name:'Berry Services',classId:'sword',factionId:'pirate'}),lease=await f.service.acquireControl(login.token,c.id);
 const read=()=>f.service.onlineState(login.token,c.id),input=async(action:string,payload:any={})=>({action,payload,requestId:randomUUID(),expectedVersion:(await read()).state.version,control:{epoch:lease.epoch,token:lease.token}});
 const send=(request:any)=>f.service.command(login.token,c.id,request),act=async(action:string,payload:any={})=>send(await input(action,payload));
 for(const action of ['items.initialize','world.initialize','battle.start'])await act(action);
 const wallet=async(gold:number,level=200)=>f.pool.query('UPDATE mare_game.character_progression SET gold=$2,level=$3 WHERE character_id=$1',[c.id,gold,level]);
 const add=async(kind:string,extra:object={},match=(d:any)=>d.kind===kind)=>{
  const stock=(await read()).originalInventory,item={...stock.inventory[0],id:randomUUID(),def:defs.findIndex(match),...extra};assert(item.def>=0);
  await f.pool.query('UPDATE mare_game.game_inventory SET inventory=$2 WHERE character_id=$1',[c.id,JSON.stringify([...stock.inventory,item])]);return item;
 };
 return {id:c.id,read,input,send,act,wallet,add,profession:()=>f.service.crewState(login.token,c.id,'')};
}

test('server Haki fee debits Berry and fragments together, rolls back failed audit and replays once',()=>authDatabase(async f=>{
 const a=await actor(f);await a.wallet(20000);const book=await a.add('haki-book');await a.act('haki.unlock',{itemId:book.id});
 await a.add('haki-fragment',{qty:2},(d:any)=>d.kind==='haki-fragment'&&d.branch==='armament');
 await a.wallet(19999);await assert.rejects(a.act('haki.invest',{nodeId:'coating',expectedSeq:0}),{code:'haki_invest_unavailable'});
 await a.wallet(20000);const before=await a.read(),request=await a.input('haki.invest',{nodeId:'coating',expectedSeq:0});
 await f.pool.query("CREATE FUNCTION mare_game.fail_berry_service() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='haki.invest' THEN RAISE EXCEPTION 'fixture failure'; END IF; RETURN NEW; END $$; CREATE TRIGGER fail_berry_service BEFORE INSERT ON mare_game.game_inventory_events FOR EACH ROW EXECUTE FUNCTION mare_game.fail_berry_service()");
 await assert.rejects(a.send(request));assert.deepEqual((await a.read()).state,before.state);assert.deepEqual((await a.read()).originalInventory,before.originalInventory);assert.deepEqual(await burns(f,a.id,request.requestId),[]);
 await f.pool.query('DROP TRIGGER fail_berry_service ON mare_game.game_inventory_events');
 assert.deepEqual(...await Promise.all([a.send(request),a.send(request)]));const after=await a.read();assert.equal(after.state.gold,'0');assert.equal(after.haki.state.mastery.ranks.coating,1);
 assert.equal(after.originalInventory.inventory.find((i:any)=>defs[i.def].kind==='haki-fragment').qty,1);
 assert.equal((await f.pool.query("SELECT gold_delta::text FROM mare_game.game_inventory_events WHERE character_id=$1 AND action='haki.invest'",[a.id])).rows[0].gold_delta,'-20000');
 assert.deepEqual(await burns(f,a.id,request.requestId),[{source:'haki.invest',amount:'20000'}]);
}));

test('server Akuma formation consumes exact Berry and fragments once and leaves failed attempts intact',()=>authDatabase(async f=>{
 const a=await actor(f);await a.add('akuma-fragment',{quantity:10,materialId:'akuma_fragment_e',rank:'E'},(d:any)=>d.kind==='akuma-fragment'&&d.rank==='E');await a.wallet(4999);
 const before=await a.read();await assert.rejects(a.act('dungeon.craft',{rank:'E',expectedSeq:before.dungeons.seq}),{code:'dungeon_craft_insufficient_gold'});assert.deepEqual((await a.read()).originalInventory,before.originalInventory);
 await a.wallet(5000);const request=await a.input('dungeon.craft',{rank:'E',expectedSeq:before.dungeons.seq});assert.deepEqual(...await Promise.all([a.send(request),a.send(request)]));
 const after=await a.read();assert.equal(after.state.gold,'0');assert(!after.originalInventory.inventory.some((i:any)=>defs[i.def].kind==='akuma-fragment'));assert(after.dungeons.reveal);
 assert.equal((await f.pool.query("SELECT gold_delta::text FROM mare_game.game_inventory_events WHERE character_id=$1 AND action='dungeon.craft'",[a.id])).rows[0].gold_delta,'-5000');
 assert.deepEqual(await burns(f,a.id,request.requestId),[{source:'dungeon.craft',amount:'5000'}]);
}));

test('server hierarchy promotion charges the target tier once and insufficient balance changes no rank',()=>authDatabase(async f=>{
 const a=await actor(f);await a.wallet(24999,20);assert.equal((await a.read()).hierarchy.next.state,'gold');await assert.rejects(a.act('hierarchy.promote',{expectedTier:1}),{code:'hierarchy_gold_required'});
 await a.wallet(25000,20);const request=await a.input('hierarchy.promote',{expectedTier:1});assert.deepEqual(...await Promise.all([a.send(request),a.send(request)]));const after=await a.read();assert.equal(after.state.gold,'0');assert.equal(after.hierarchy.tier,2);
 await assert.rejects(a.act('hierarchy.promote',{expectedTier:1}),{code:'hierarchy_tier_conflict'});
 assert.deepEqual(await burns(f,a.id,request.requestId),[{source:'hierarchy.promote',amount:'25000'}]);
}));

test('professional XP is retained until an explicitly paid promotion and duplicate requests charge once',()=>authDatabase(async f=>{
 const a=await actor(f);await a.act('crew.profession',{profession:'cook'});await a.wallet(5000);
 await assert.rejects(a.act('crew.profession-promote',{expectedLevel:1}),{code:'profession_xp_required'});
 await f.pool.query('UPDATE mare_game.character_professions SET experience=1000 WHERE character_id=$1',[a.id]);
 let view=(await a.profession()).profession;assert.equal(view.level,1);assert.equal(view.experience,1000);assert.deepEqual(view.promotion,{targetLevel:2,requiredXp:400,goldCost:5000,state:'ready'});
 await a.wallet(4999);await assert.rejects(a.act('crew.profession-promote',{expectedLevel:1}),{code:'profession_gold_required'});
 await a.wallet(5000);const request=await a.input('crew.profession-promote',{expectedLevel:1});
 await f.pool.query("CREATE FUNCTION mare_game.fail_profession_training() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture failure'; END $$; CREATE TRIGGER fail_profession_training BEFORE UPDATE OF trained_level ON mare_game.character_professions FOR EACH ROW EXECUTE FUNCTION mare_game.fail_profession_training()");
 await assert.rejects(a.send(request));assert.equal((await a.read()).state.gold,'5000');assert.equal((await a.profession()).profession.level,1);assert.deepEqual(await burns(f,a.id,request.requestId),[]);
 await f.pool.query('DROP TRIGGER fail_profession_training ON mare_game.character_professions');
 assert.deepEqual(...await Promise.all([a.send(request),a.send(request)]));assert.equal((await a.read()).state.gold,'0');
 view=(await a.profession()).profession;assert.equal(view.level,2);assert.equal(view.experience,1000);assert.equal(view.promotion.goldCost,7500);assert.equal(view.promotion.state,'gold');
 assert.deepEqual(await burns(f,a.id,request.requestId),[{source:'crew.profession-promote',amount:'5000'}]);
 await a.wallet(7500);await a.act('crew.profession-promote',{expectedLevel:2});assert.equal((await a.profession()).profession.level,3);assert.equal((await a.read()).state.gold,'0');
}));

test('profession training migration preserves existing levels once and never promotes later XP for free',()=>authDatabase(async f=>{
 const a=await actor(f);await a.act('crew.profession',{profession:'doctor'});
 await f.pool.query('ALTER TABLE mare_game.character_professions DROP COLUMN trained_level');
 await f.pool.query('UPDATE mare_game.character_professions SET experience=4000 WHERE character_id=$1',[a.id]);
 const before=await a.read(),migration=await readFile(new URL('../../apps/game-server/migrations/0139_profession_berry_training.sql',import.meta.url),'utf8');
 await f.pool.query('CREATE ROLE mare_runtime');
 try{
  await f.pool.query(migration);assert.equal((await a.profession()).profession.level,6);assert.deepEqual((await a.read()).state,before.state);
  assert.equal((await f.pool.query("SELECT has_column_privilege('mare_runtime','mare_game.character_professions','trained_level','UPDATE') allowed")).rows[0].allowed,true);
  await f.pool.query('UPDATE mare_game.character_professions SET experience=10800 WHERE character_id=$1',[a.id]);await f.pool.query(migration);
  const after=(await a.profession()).profession;assert.equal(after.level,6);assert.equal(after.experience,10800);assert.equal(after.promotion.goldCost,38000);
 }finally{await f.pool.query('DROP OWNED BY mare_runtime; DROP ROLE mare_runtime');}
}));
