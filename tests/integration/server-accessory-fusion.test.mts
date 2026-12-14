import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import type pg from 'pg';
import {characterCommandSchema, type CharacterCommand, type OriginalItemInstance} from '@mare/shared';
import type {AuthService} from '../../apps/game-server/src/auth/service.js';
import {getGameCatalog} from '../../apps/game-server/src/gameplay/catalog.js';
import {authDatabase} from './auth-support.mjs';

const forge=createRequire(import.meta.url)('../../forge-system.js');
const defs=getGameCatalog().items;
const piece=(def:number,level=10):OriginalItemInstance=>forge.generateItem({
  id:randomUUID(),def,level,plus:0,locked:false,obtainedAt:1,
},defs,()=>.5,{potential:50});

async function actor(service:AuthService,name:string,classId:'sword'|'strategist'|'healer'='sword'){
  const email=randomUUID()+'@example.invalid',login=await service.login(email,'fixture');
  const {id}=await service.createCharacter(login.token,{name,classId,factionId:'pirate'});
  const control=await service.acquireControl(login.token,id);
  const read=()=>service.onlineState(login.token,id);
  const prepare=async(action:string,payload:object={}):Promise<CharacterCommand>=>characterCommandSchema.parse({
    action,payload,requestId:randomUUID(),expectedVersion:(await service.characterState(login.token,id)).version,
    control:{epoch:control.epoch,token:control.token},
  });
  const send=(request:CharacterCommand)=>service.command(login.token,id,request);
  const act=async(action:string,payload:object={})=>send(await prepare(action,payload));
  await act('items.initialize');
  return {id,email,login,read,prepare,send,act};
}

async function stock(pool:pg.Pool,id:string,inventory:OriginalItemInstance[]){
  await pool.query('UPDATE mare_game.game_inventory SET inventory=$2::jsonb,materials=100 WHERE character_id=$1',[id,JSON.stringify(inventory)]);
  await pool.query('UPDATE mare_game.character_progression SET gold=10000,level=30 WHERE character_id=$1',[id]);
}

const variants=[
  {slot:'necklace',input:276,output:20,classId:'sword'},
  {slot:'ring',input:277,output:27,classId:'strategist'},
  {slot:'charm',input:278,output:10,classId:'healer'},
] as const;

for(const variant of variants){
  test('authoritative '+variant.slot+' fusion preserves binding and charges one basic Epic result across concurrent replay and reload',()=>authDatabase(async({service,pool})=>{
    const a=await actor(service,'Forja '+variant.slot,variant.classId);
    const material=[12,11,10,15,16,18].map(level=>piece(variant.input,level)),untouched=piece(0);
    Object.assign(material[4]!,{binding:'character',boundToCharacter:a.id});
    await stock(pool,a.id,[...material,untouched]);
    const before=await a.read();
    const request=await a.prepare('forge.execute',{operation:{
      type:'fuseEquipment',itemIds:material.map(item=>item.id),slot:variant.slot,expectedSeq:0,
    }});
    const receipts=await Promise.all([a.send(request),a.send(request)]);
    assert.deepEqual(receipts[0],receipts[1]);
    const after=await a.read(),inventory=after.originalInventory!;
    assert.equal(after.state.version,before.state.version+1);
    assert.equal(after.state.gold,'9160');
    assert.equal(inventory.materials,76);
    assert.equal(inventory.forgeSeq,1);
    assert.equal(inventory.inventory.length,2);
    assert.deepEqual(inventory.inventory.find(item=>item.id===untouched.id),untouched);
    assert.equal(inventory.inventory.some(item=>material.some(source=>source.id===item.id)),false);
    assert.deepEqual(inventory.equipment,before.originalInventory!.equipment);
    const output=inventory.inventory.find(item=>item.id!==untouched.id)!;
    assert.equal(output.def,variant.output);
    assert.equal(output.rarity,'epic');
    assert.equal(output.level,10);
    assert.equal(output.plus,0);
    assert.equal(output.binding,'character');
    assert.equal(output.boundToCharacter,a.id);
    assert.equal(output.generation!.family,'basic');
    assert.equal(output.generation!.nativeRarity,'common');
    assert.equal(output.generation!.source,'fusion');
    assert(Math.abs(output.generation!.baseMultiplier!-1.49)<1e-12);
    const events=await pool.query('SELECT gold_delta::text FROM mare_game.game_inventory_events WHERE character_id=$1 AND request_id=$2',[a.id,request.requestId]);
    assert.deepEqual(events.rows,[{gold_delta:'-840'}]);
    const login=await service.login(a.email,'fixture');
    assert.deepEqual((await service.onlineState(login.token,a.id)).originalInventory,inventory);
  }));
}

test('a trade reservation blocks accessory fusion without consuming pieces, Berry, fragments or a receipt',()=>authDatabase(async({service,pool})=>{
  const a=await actor(service,'Forja Reservada'),b=await actor(service,'Troca Reservada');
  const material=Array.from({length:6},()=>piece(276));
  await stock(pool,a.id,material);
  await service.socialState(a.login.token,a.id,{view:'badge'});
  await service.socialState(b.login.token,b.id,{view:'badge'});
  await a.act('trade.invite',{targetId:b.id});
  const pending=await service.socialState(b.login.token,b.id,{view:'trade'}) as {invites:{id:string;initiatorId:string}[]};
  const tradeId=pending.invites.find(invite=>invite.initiatorId===a.id)!.id;
  await b.act('trade.respond',{tradeId,accept:true});
  await a.act('trade.offer',{tradeId,expectedOfferVersion:0,itemId:material[0]!.id,quantity:1});
  const before=await a.read();
  const request=await a.prepare('forge.execute',{operation:{type:'fuseEquipment',itemIds:material.map(item=>item.id),slot:'necklace',expectedSeq:0}});
  await assert.rejects(a.send(request),{code:'trade_item_reserved'});
  const after=await a.read();
  assert.deepEqual([after.state,after.originalInventory],[before.state,before.originalInventory]);
  assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.character_commands WHERE character_id=$1 AND request_id=$2',[a.id,request.requestId])).rows[0].n,0);
  assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.social_trade_reservations WHERE trade_id=$1 AND item_id=$2',[tradeId,material[0]!.id])).rows[0].n,1);
}));

test('late journal failure rolls back the entire accessory fusion and the same request can succeed once afterward',()=>authDatabase(async({service,pool})=>{
  const a=await actor(service,'Forja Reversivel'),material=Array.from({length:6},()=>piece(278));
  await stock(pool,a.id,material);
  const before=await a.read();
  await pool.query("CREATE FUNCTION mare_game.fail_accessory_fusion_fixture() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'isolated accessory fusion rollback'; END $$; CREATE TRIGGER fail_accessory_fusion_fixture BEFORE INSERT ON mare_game.game_inventory_events FOR EACH ROW EXECUTE FUNCTION mare_game.fail_accessory_fusion_fixture()");
  const request=await a.prepare('forge.execute',{operation:{type:'fuseEquipment',itemIds:material.map(item=>item.id),slot:'charm',expectedSeq:0}});
  await assert.rejects(a.send(request));
  const after=await a.read();
  assert.deepEqual([after.state,after.originalInventory],[before.state,before.originalInventory]);
  assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.character_commands WHERE character_id=$1 AND request_id=$2',[a.id,request.requestId])).rows[0].n,0);
  await pool.query('DROP TRIGGER fail_accessory_fusion_fixture ON mare_game.game_inventory_events');
  const receipt=await a.send(request);
  assert.deepEqual(await a.send(request),receipt);
  const complete=await a.read();
  assert.equal(complete.state.gold,'9160');
  assert.equal(complete.originalInventory!.materials,76);
  assert.equal(complete.originalInventory!.forgeSeq,1);
  assert.equal(complete.originalInventory!.inventory.length,1);
  assert.equal(complete.originalInventory!.inventory[0]!.def,10);
  assert.equal(complete.originalInventory!.inventory[0]!.rarity,'epic');
}));
