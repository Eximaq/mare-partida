import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {characterCommandSchema} from '@mare/shared';
import {recordActivity} from '../../apps/game-server/src/characters/contracts.js';
import {getGameCatalog} from '../../apps/game-server/src/gameplay/catalog.js';
import {authDatabase,seedKairoseki} from './auth-support.mjs';

test('activity receipts, profile purchases and stacked pearl boxes persist in the online game',()=>authDatabase(async({pool,service})=>{
 const session=await service.login('activity@example.invalid','fixture');
 const {id}=await service.createCharacter(session.token,{name:'Nauta das Ilhas',classId:'sword',factionId:'pirate'});
 const control=await service.acquireControl(session.token,id);
 const read=()=>service.onlineState(session.token,id);
 const prepare=async(action:string,payload:object={})=>characterCommandSchema.parse({
  action,payload,requestId:randomUUID(),expectedVersion:(await read()).state.version,
  control:{epoch:control.epoch,token:control.token},
 });
 const send=(command:Awaited<ReturnType<typeof prepare>>)=>service.command(session.token,id,command);
 const act=async(action:string,payload:object={})=>send(await prepare(action,payload));
 await act('items.initialize');await act('world.initialize');await act('battle.start');
 await seedKairoseki(pool,id,13);
 const purchase=await prepare('kairoseki.buy',{product:'change-class'});
 assert.deepEqual(await send(purchase),await send(purchase));
 await act('kairoseki.buy',{product:'change-faction'});
 assert.equal((await read()).kairoseki,'0');
 const catalog=getGameCatalog().items;
 const find=async(key:string)=>(await read()).originalInventory!.inventory.find(it=>catalog[it.def]?.id===key)!;
 const classToken=await find('change-class'),factionToken=await find('change-faction'),appearance=(await read()).profile!.appearance;
 await assert.rejects(act('profile.change-class',{itemId:classToken.id,classId:'sword'}),{code:'profile_identity_unchanged'});
 assert.equal((await find('change-class')).id,classToken.id);
 const use=await prepare('profile.change-class',{itemId:classToken.id,classId:'healer'});
 assert.deepEqual(await send(use),await send(use));
 await act('profile.change-faction',{itemId:factionToken.id,factionId:'marine'});
 assert.deepEqual((await read()).profile!.appearance,appearance);
 assert.equal((await read()).profile!.identity.classId,'healer');
 assert.equal((await read()).profile!.identity.factionId,'marine');
 assert.equal(await find('change-class'),undefined);assert.equal(await find('change-faction'),undefined);

 const client=await pool.connect(),source=randomUUID();
 try{
  await client.query('BEGIN');
  await recordActivity(client,id,'dismantle',source,25);
  await recordActivity(client,id,'dismantle',source,25);
  await client.query('COMMIT');
 }finally{client.release();}
 const before=await read(),daily=before.contracts!.daily!.missions!.find(q=>q.id==='daily-mission-dismantle')!;
 assert.equal(daily.current,25);
 assert.equal(before.contracts!.weekly!.missions!.find(q=>q.id==='weekly-mission-dismantle')!.current,25);
 assert.equal(before.contracts!.weekly!.missions!.find(q=>q.id==='weekly-mission-admiral')!.target,3);
 const claim=await prepare('contract.claim',{contractId:daily.id});
 assert.deepEqual(await send(claim),await send(claim));
 assert.equal(BigInt((await read()).state.experience)-BigInt(before.state.experience),BigInt(daily.xp));
 await assert.rejects(act('contract.claim',{contractId:daily.id}),{code:'contract_already_claimed'});

 const box={id:randomUUID(),def:58,level:1,plus:0,locked:false,rarity:'common',obtainedAt:Date.now()};
 assert.equal(catalog[box.def]?.kind,'pearl-box');
 await pool.query('UPDATE mare_game.game_inventory SET inventory=inventory||$2::jsonb WHERE character_id=$1',[id,JSON.stringify([box,{...box,id:randomUUID(),origin:'Andar 3'},{...box,id:randomUUID(),origin:'Andar 4'}])]);
 await pool.query(await readFile(new URL('../../apps/game-server/migrations/0091_stack_pearl_boxes.sql',import.meta.url),'utf8'));
 const boxes=(await read()).originalInventory!.inventory.filter(i=>i.def===box.def);
 assert.equal(boxes.length,1);assert.equal(boxes[0]?.qty,3);
 // Equal pearls may share a stack. Count individual units before and after
 // the replay so neither a double credit nor a lost pearl can pass.
 const pearls=(items:ReadonlyArray<(typeof boxes)[number]>)=>items.filter(it=>catalog[it.def]?.kind==='pearl').reduce((n,it)=>n+(it.qty??1),0);
 const initialPearls=pearls((await read()).originalInventory!.inventory);
 const opened=await prepare('items.open-box',{itemId:box.id,quantity:2});
 assert.deepEqual(await send(opened),await send(opened));
 const stock=(await read()).originalInventory!.inventory;
 assert.equal(stock.find(it=>it.id===box.id)?.qty,1);
 assert.equal(pearls(stock),initialPearls+2);
 await assert.rejects(act('items.open-box',{itemId:box.id,quantity:2}),{code:'box_unavailable'});
 await act('items.open-box',{itemId:box.id});
 const finalStock=(await read()).originalInventory!.inventory;
 assert.equal(finalStock.find(it=>it.id===box.id),undefined);
 assert.equal(pearls(finalStock),initialPearls+3);
}));

test('the recipient sees real pending invitations in the shared social badge',()=>authDatabase(async({service})=>{
 const login=async(name:string)=>{
  const s=await service.login(randomUUID()+'@example.invalid','fixture');
  const {id}=await service.createCharacter(s.token,{name,classId:'sword',factionId:'pirate'});
  const c=await service.acquireControl(s.token,id);
  const act=async(action:string,payload:object={})=>service.command(s.token,id,characterCommandSchema.parse({
   action,payload,requestId:randomUUID(),expectedVersion:(await service.characterState(s.token,id)).version,control:{epoch:c.epoch,token:c.token},
  }));
  const badge=async()=>await service.socialState(s.token,id,{view:'badge'}) as {incomingInvites:{id:string;kind:string;name:string;crewName:string|null}[]};
  await act('items.initialize');await badge();return {id,act,badge};
 };
 const sender=await login('Nauta Convite'),target=await login('Nauta Alvo');
 await sender.act('trade.invite',{targetId:target.id});
 const invite=(await target.badge()).incomingInvites.find(i=>i.kind==='trade')!;
 assert.equal(invite.name,'Nauta Convite');assert.equal(invite.crewName,null);
 await target.act('trade.respond',{tradeId:invite.id,accept:false});
 assert(!(await target.badge()).incomingInvites.some(i=>i.id===invite.id));
}));
