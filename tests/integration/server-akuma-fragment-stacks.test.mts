import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {test} from 'node:test';
import type {CharacterCommand,OriginalItemInstance} from '@mare/shared';
import {getGameCatalog} from '../../apps/game-server/src/gameplay/catalog.js';
import {readOriginalInventory,writeInventory} from '../../apps/game-server/src/gameplay/inventory.js';
import {authDatabase} from './auth-support.mjs';

const {items}=getGameCatalog();
const fragment=(rank:'E'|'D'|'C'|'B'|'A'|'S',quantity:number,extra:Partial<OriginalItemInstance>={}):OriginalItemInstance=>{
 const def=items.findIndex(item=>item.kind==='akuma-fragment'&&item.rank===rank);
 return {id:randomUUID(),def,level:1,plus:0,locked:false,obtainedAt:1,quantity,rank,
  materialId:('akuma_fragment_'+rank.toLowerCase()) as OriginalItemInstance['materialId'],rarity:items[def]!.rarity as OriginalItemInstance['rarity'],origin:'Caçada',...extra};
};
const gear=():OriginalItemInstance=>({id:randomUUID(),def:0,level:1,plus:0,locked:false,obtainedAt:1});
async function actor(service:any,name:string){
 const email=randomUUID()+'@example.invalid',login=await service.login(email,'fixture');
 const character=await service.createCharacter(login.token,{name,classId:'sword',factionId:'pirate'}),id=character.id;
 const lease=await service.acquireControl(login.token,id);
 const input=async(action:string,payload:object={}):Promise<CharacterCommand>=>({requestId:randomUUID(),action,payload,
  expectedVersion:(await service.characterState(login.token,id)).version,control:{epoch:lease.epoch,token:lease.token}} as CharacterCommand);
 const send=(request:CharacterCommand)=>service.command(login.token,id,request);
 const act=async(action:string,payload:object={})=>send(await input(action,payload));
 const read=async()=>await service.onlineState(login.token,id);
 await act('items.initialize');
 return {id,name,email,login,lease,input,send,act,read};
}

test('all fragment ranks compact on inventory write, preserve quantity and survive reconnect without duplication',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,'Acumulador');
 const stock=(['E','D','C','B','A','S'] as const).flatMap(rank=>[fragment(rank,3),fragment(rank,4,{origin:'Correio'})]);
 const client=await pool.connect();
 try{
  const state=(await readOriginalInventory(client,a.id))!;
  state.inventory=stock;await writeInventory(client,a.id,state);
  assert.equal(state.inventory.length,6);
  assert.deepEqual(state.inventory.map(item=>item.quantity),[7,7,7,7,7,7]);
  assert(state.inventory.every(item=>item.qty===undefined));
  const reload=(await readOriginalInventory(client,a.id))!;
  assert.deepEqual(reload.inventory,state.inventory);
  await writeInventory(client,a.id,reload);
  assert.deepEqual((await readOriginalInventory(client,a.id))!.inventory,state.inventory);
 }finally{client.release();}
 const login=await service.login(a.email,'fixture');
 assert.equal((await service.onlineState(login.token,a.id)).originalInventory?.inventory.length,6);
}));

test('fragment split and merge commands are idempotent and preserve binding and recipe quantities',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,'Separador');
 const first=fragment('C',10,{binding:'character',boundToCharacter:a.id,sources:['dungeon:wapol']}),second=fragment('C',10,{binding:'character',boundToCharacter:a.id,origin:'Correio',sources:['dungeon:crocodile']});
 await pool.query('UPDATE mare_game.game_inventory SET inventory=$2::jsonb WHERE character_id=$1',[a.id,JSON.stringify([first,second])]);
 const merge=await a.input('items.merge',{itemId:second.id,targetId:first.id});
 const [result,replay]=await Promise.all([a.send(merge),a.send(merge)]);assert.deepEqual(replay,result);
 let bag=(await a.read()).originalInventory.inventory;assert.equal(bag.length,1);assert.equal(bag[0].quantity,20);assert.equal(bag[0].boundToCharacter,a.id);
 const split=await a.input('items.split',{itemId:first.id,quantity:7});await a.send(split);await a.send(split);
 bag=(await a.read()).originalInventory.inventory;assert.deepEqual(bag.map((item:any)=>item.quantity),[13,7]);
 assert(bag.every((item:any)=>item.boundToCharacter===a.id&&item.qty===undefined));
 assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.game_inventory_events WHERE request_id=$1',[split.requestId])).rows[0].n,1);
 await a.act('items.merge',{itemId:bag[1].id,targetId:first.id});
 bag=(await a.read()).originalInventory.inventory;assert.equal(bag.length,1);assert.equal(bag[0].quantity,20);
}));

test('full warehouse and inventory accept fragment transfers into a compatible stack without duplicating items',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,'Armazenador');
 const fromBag=fragment('B',4,{origin:'Chefe semanal'}),stored=fragment('B',6,{origin:'Correio'});
 await pool.query('UPDATE mare_game.game_inventory SET inventory=$2::jsonb,warehouse=$3::jsonb WHERE character_id=$1',
  [a.id,JSON.stringify([fromBag]),JSON.stringify([stored,...Array.from({length:299},gear)])]);
 const request=await a.input('items.store',{itemId:fromBag.id});await a.send(request);await a.send(request);
 let state=(await a.read()).originalInventory;
 assert.equal(state.inventory.length,0);assert.equal(state.warehouse.length,300);
 assert.equal(state.warehouse.find((item:any)=>item.materialId==='akuma_fragment_b').quantity,10);
 const withdrawal=state.warehouse.find((item:any)=>item.materialId==='akuma_fragment_b');
 const current=fragment('B',3,{origin:'Caçada'});
 await pool.query('UPDATE mare_game.game_inventory SET inventory=$2::jsonb WHERE character_id=$1',[a.id,JSON.stringify([current,...Array.from({length:249},gear)])]);
 await a.act('items.withdraw',{itemId:withdrawal.id});
 state=(await a.read()).originalInventory;
 assert.equal(state.inventory.length,250);assert.equal(state.warehouse.length,299);
 assert.equal(state.inventory.find((item:any)=>item.materialId==='akuma_fragment_b').quantity,13);
}));

test('fragment normalization does not consume a stack reserved in an active trade',()=>authDatabase(async({service,pool})=>{
 const a=await actor(service,'Ofertante Fragmentos'),b=await actor(service,'Parceiro Fragmentos');
 const reserved=fragment('C',3),available=fragment('C',4,{origin:'Correio'}),incoming=fragment('C',2,{origin:'Tripulação'});
 await pool.query('UPDATE mare_game.game_inventory SET inventory=$2::jsonb WHERE character_id=$1',[a.id,JSON.stringify([reserved,available])]);
 await service.socialState(a.login.token,a.id,{view:'badge'});await service.socialState(b.login.token,b.id,{view:'badge'});
 await a.act('trade.invite',{name:b.name});
 const invite=(await service.socialState(b.login.token,b.id,{view:'trade'}) as any).invites.find((item:any)=>item.initiatorId===a.id);
 await b.act('trade.respond',{tradeId:invite.id,accept:true});
 // The trade protocol exchanges a complete legacy quantity-based fragment lot.
 await a.act('trade.offer',{tradeId:invite.id,expectedOfferVersion:0,itemId:reserved.id,quantity:1});
 await assert.rejects(a.act('items.merge',{itemId:reserved.id,targetId:available.id}),{code:'inventory_preview_changed'});
 const client=await pool.connect();
 try{
  const state=(await readOriginalInventory(client,a.id))!;state.inventory.push(incoming);await writeInventory(client,a.id,state);
  const reload=(await readOriginalInventory(client,a.id))!;
  assert.deepEqual(reload.inventory.find(item=>item.id===reserved.id),reserved);
  assert.equal(reload.inventory.find(item=>item.id===available.id)!.quantity,6);assert.equal(reload.inventory.length,2);
 }finally{client.release();}
}));

test('referral fragments accumulate with existing map drops even when the inventory is full',()=>authDatabase(async({service,pool,vault})=>{
 const a=await actor(service,'Indicador Fragmentos');
 const referral=await service.referralState(a.login.token),code=new URL(referral.link).searchParams.get('ref')!;
 for(let i=0;i<20;i++){
  const binding=vault.preauth(),flow=await service.startFlow('signup','invited-'+i+'@example.invalid','Fixture only',binding,code);
  const login=await service.callback(flow.token,binding,'test-code');
  const character=await service.createCharacter(login.token,{name:'Convidado '+i,classId:'sword',factionId:'pirate'});
  await pool.query('UPDATE mare_game.character_progression SET level=50 WHERE character_id=$1',[character.id]);
 }
 const previous=fragment('C',5);
 await pool.query('UPDATE mare_game.game_inventory SET inventory=$2::jsonb WHERE character_id=$1',[a.id,JSON.stringify([previous,...Array.from({length:249},gear)])]);
 const request=await a.input('referral.claim',{milestone:20});await a.send(request);await a.send(request);
 const bag=(await a.read()).originalInventory.inventory;
 assert.equal(bag.length,250);assert.equal(bag.find((item:any)=>item.materialId==='akuma_fragment_c').quantity,25);
 assert.deepEqual((await service.referralState(a.login.token)).claimed,[20]);
}));
