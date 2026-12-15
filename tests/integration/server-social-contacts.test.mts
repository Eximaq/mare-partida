import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {test} from 'node:test';
import type pg from 'pg';
import type {AuthService} from '../../apps/game-server/src/auth/service.js';
import {readCrew} from '../../apps/game-server/src/characters/crew.js';
import {readParty} from '../../apps/game-server/src/characters/party.js';
import {
  isSocialCharacterOnline,readPrivateMessages,readSocialContactBadge,readSocialContacts,
} from '../../apps/game-server/src/characters/social-contacts.js';
import {authDatabase,seedKairoseki} from './auth-support.mjs';

async function read<T>(pool:pg.Pool,run:(client:pg.PoolClient)=>Promise<T>) {
  const client=await pool.connect();
  try{return await run(client);}
  finally{client.release();}
}

async function actor(service:AuthService,pool:pg.Pool,name:string) {
  const email=randomUUID()+'@example.invalid';
  const session=await service.login(email,'fixture');
  const {id}=await service.createCharacter(session.token,{name,classId:'sword',factionId:'pirate'});
  const lease=await service.acquireControl(session.token,id);
  const state=()=>service.characterState(session.token,id);
  const input=async(action:string,payload:object)=>({
    action,payload,requestId:randomUUID(),expectedVersion:(await state()).version,
    control:{epoch:lease.epoch,token:lease.token},
  } as Parameters<AuthService['command']>[2]);
  const send=(command:Parameters<AuthService['command']>[2])=>service.command(session.token,id,command);
  const heartbeat=()=>service.socialState(session.token,id,{view:'badge'});
  await heartbeat();
  return {
    id,name,email,token:session.token,state,heartbeat,input,send,
    act:async(action:string,payload:object={})=>send(await input(action,payload)),
    contacts:(search='')=>read(pool,c=>readSocialContacts(c,id,{search})),
    badge:()=>read(pool,c=>readSocialContactBadge(c,id)),
    thread:(peer:string,cursor?:{before?:string;after?:string;focus?:string})=>read(pool,c=>readPrivateMessages(c,id,peer,cursor)),
    online:()=>read(pool,c=>isSocialCharacterOnline(c,id)),
    party:()=>read(pool,c=>readParty(c,id)),
    crew:()=>read(pool,c=>readCrew(c,id)),
  };
}

test('amizade cruzada exige aceite, mensagens são privadas e bloqueio protege convites existentes',()=>authDatabase(async({service,pool})=>{
  const a=await actor(service,pool,'Navegante Coral');
  const b=await actor(service,pool,'Coral do Norte');
  const outsider=await actor(service,pool,'Marinheiro Teste');
  assert.deepEqual((await a.contacts('coral')).matches.map(person=>person.id),[b.id]);
  await assert.rejects(a.act('friend.request',{targetId:a.id}),{code:'contact_self'});
  await assert.rejects(a.act('friend.request',{targetId:randomUUID()}),{code:'contact_missing'});
  await assert.rejects(a.act('message.send',{targetId:b.id,body:'Olá'}),{code:'message_friend_required'});
  const results=await Promise.allSettled([
    a.act('friend.request',{targetId:b.id}),b.act('friend.request',{targetId:a.id}),
  ]);
  assert.equal(results.filter(result=>result.status==='fulfilled').length,1);
  assert.equal(results.find(result=>result.status==='rejected')?.reason.code,'friend_request_received');
  const [sender,target]=results[0]!.status==='fulfilled'?[a,b]:[b,a];
  const request=(await target.contacts()).incoming[0]!;
  assert.equal((await sender.contacts()).friends.length,0);
  assert.equal((await target.badge()).friendRequests,1);
  await assert.rejects(outsider.act('friend.respond',{requestId:request.id,accept:true}),{code:'friend_request_missing'});
  await target.act('friend.respond',{requestId:request.id,accept:true});
  await assert.rejects(target.act('friend.respond',{requestId:request.id,accept:true}),{code:'friend_request_closed'});
  assert.equal((await sender.contacts()).friends[0]?.id,target.id);
  assert.equal((await target.contacts()).onlineCount,1);
  assert.equal((await target.badge()).friendRequests,0);
  const secondTab=await service.login(target.email,'fixture');
  await service.logout(secondTab.token,'local');
  assert.equal(await target.online(),true);

  await pool.query("UPDATE mare_game.social_presence SET last_seen=clock_timestamp()-interval '30 seconds' WHERE character_id=$1",[target.id]);
  assert.equal(await target.online(),false);
  const offlineFriend=(await sender.contacts()).friends[0]!;
  assert(offlineFriend.lastActivity);
  assert.equal(offlineFriend.online,false);
  const body='<b>Mensagem que deve chegar como texto</b>';
  const command=await sender.input('message.send',{targetId:target.id,body});
  const first=await sender.send(command);
  assert.deepEqual(await sender.send(command),first);
  assert.equal((await sender.state()).version,command.expectedVersion);
  assert.equal((await target.badge()).unreadMessages,1);
  const nextLogin=await service.login(target.email,'fixture');
  const history=await service.socialState(nextLogin.token,target.id,{view:'messages',targetId:sender.id}) as Awaited<ReturnType<typeof target.thread>>;
  assert.deepEqual(history.messages.map(m=>m.body),[body]);
  const contacts=await service.socialState(nextLogin.token,target.id,{view:'contacts'}) as Awaited<ReturnType<typeof target.contacts>>;
  assert.equal(contacts.conversations[0]?.lastMessage.body,body);
  assert.equal((await service.socialState(nextLogin.token,target.id,{view:'badge'}) as {unreadMessages:number}).unreadMessages,1);
  assert.equal((await pool.query('SELECT count(*)::int n FROM mare_game.social_private_messages WHERE body=$1',[body])).rows[0].n,1);

  const thread=await target.thread(sender.id);
  assert.deepEqual(thread.messages.map(message=>message.body),[body]);
  assert.equal((await target.badge()).unreadMessages,1);
  await assert.rejects(outsider.thread(target.id),{code:'message_missing'});
  await assert.rejects(service.socialState(outsider.token,target.id,{view:'messages',targetId:sender.id}),{code:'character_not_found'});
  await assert.rejects(target.act('message.read',{targetId:outsider.id,throughId:thread.messages[0]!.id}),{code:'message_missing'});
  await target.act('message.read',{targetId:sender.id,throughId:thread.messages[0]!.id});
  assert.equal((await target.badge()).unreadMessages,0);

  await target.act('message.send',{targetId:sender.id,body:'Certo, @'+sender.name+'.',replyTo:thread.messages[0]!.id,mentionTarget:true});
  const replies=await sender.thread(target.id);
  const reply=replies.messages.at(-1)!;
  assert.equal(reply.replyTo?.authorId,sender.id);
  assert.equal(reply.replyTo?.snippet,body);
  assert.equal(reply.mentionTarget,true);
  assert.deepEqual((await sender.contacts()).conversations[0]?.attention,{id:reply.id,kind:'reply'});
  assert.equal((await sender.thread(target.id,{focus:reply.id})).messages.at(-1)?.id,reply.id);
  await sender.act('message.read',{targetId:target.id,throughId:reply.id});
  assert.equal((await sender.contacts()).conversations[0]?.attention,undefined);

  await target.heartbeat();
  await pool.query(`INSERT INTO mare_game.character_hierarchy(character_id,tier,power)
    VALUES($1,2,7654) ON CONFLICT(character_id) DO UPDATE SET tier=EXCLUDED.tier,power=EXCLUDED.power`,[target.id]);
  await pool.query("UPDATE mare_game.character_profile SET preferences=jsonb_set(preferences,'{hideItems}','true') WHERE character_id=$1",[target.id]);
  assert.equal((await sender.party())!.group,null);
  await seedKairoseki(pool,sender.id,10,true);
  await sender.act('crew.create',{name:'Tripulação Coral',tag:'CRL',flag:'1'+'0'.repeat(1023),policy:'approval',minLevel:1});
  const activeFriend=(await sender.contacts()).friends[0]!;
  assert.deepEqual(activeFriend.publicProfile,{title:'Pirata Promissor',power:7654,equipmentHidden:true});
  assert.deepEqual(activeFriend.equipment,{});
  assert.equal(activeFriend.actions.party,null);
  assert.equal(activeFriend.actions.crew,null);
  await sender.act('party.invite',{targetId:target.id});
  assert.equal((await sender.party())!.group?.leaderId,sender.id);
  await sender.act('crew.invite',{targetId:target.id});
  const pendingFriend=(await sender.contacts()).friends[0]!;
  assert.equal(pendingFriend.actions.party,'party_invite_pending');
  assert.equal(pendingFriend.actions.crew,'crew_invite_pending');
  const partyInvite=(await target.party())!.invites[0]!;
  const crewInvite=(await target.crew()).invites[0]!;
  await target.act('contact.block',{targetId:sender.id,blocked:true});
  await assert.rejects(sender.act('party.invite',{name:target.name}),{code:'contact_blocked'});
  await assert.rejects(sender.act('crew.invite',{name:target.name}),{code:'contact_blocked'});
  await assert.rejects(target.act('party.respond',{inviteId:partyInvite.id,accept:true}),{code:'contact_blocked'});
  await assert.rejects(target.act('crew.respond',{requestId:crewInvite.id,accept:true}),{code:'contact_blocked'});
  await assert.rejects(sender.act('message.send',{targetId:target.id,body:'Bloqueado'}),{code:'contact_blocked'});
  const blockedThread=(await sender.thread(target.id)).character;
  assert.equal(blockedThread.lastActivity,null);
  assert.equal(blockedThread.publicProfile,undefined);
  const ownBlock=(await target.contacts()).blocked[0];
  assert.equal(ownBlock?.id,sender.id);
  assert.equal(ownBlock?.publicProfile,undefined);
  await target.act('contact.block',{targetId:sender.id,blocked:false});
  await sender.act('friend.remove',{targetId:target.id});
  assert.equal((await target.contacts()).friends.length,0);
  assert.deepEqual((await target.thread(sender.id)).messages.map(m=>m.id),[thread.messages[0]!.id,reply.id]);
}));

test('ficha pública usa o tooltip da instância equipada sem expor identidade, inventário ou preferências privadas',()=>authDatabase(async({service,pool})=>{
  const owner=await actor(service,pool,'Capitão do Sul');
  const viewer=await actor(service,pool,'Visitante do Norte');
  const profile=async()=>{
    const result=await service.socialState(viewer.token,viewer.id,{view:'profile',targetId:owner.id});
    assert('character' in result);
    return result.character;
  };
  await owner.act('items.initialize');
  const changed={plus:6,potential:42,durability:50000,sockets:['pearl_for_2',null],
    extras:[{stat:'strength',value:5,points:16}],binding:'character',boundToCharacter:owner.id,
    origin:'Treino da vila',locked:true,sources:['registro-interno']};
  const {rows:[stored]}=await pool.query(`UPDATE mare_game.game_inventory
    SET equipment=jsonb_set(equipment,'{weapon}',(equipment->'weapon') || $2::jsonb)
    WHERE character_id=$1 RETURNING equipment`,[owner.id,JSON.stringify(changed)]);
  const {equipment}=stored;
  const equipped=(await service.onlineState(owner.token,owner.id)).hierarchy!.power;
  await pool.query("UPDATE mare_game.game_inventory SET equipment=equipment||'{\"weapon\":null}' WHERE character_id=$1",[owner.id]);
  const unequipped=(await service.onlineState(owner.token,owner.id)).hierarchy!.power;
  await pool.query('UPDATE mare_game.game_inventory SET equipment=$2 WHERE character_id=$1',[owner.id,JSON.stringify(equipment)]);
  assert(equipped>unequipped);
  const result=await profile(),item=result.publicProfile?.items?.weapon;
  assert(item);
  assert.equal(item.def,0);
  assert.equal(item.level,equipment.weapon.level);
  assert.equal(item.plus,6);
  assert.equal(item.potential,42);
  assert.equal(item.durability,50000);
  assert.equal(item.rarity,equipment.weapon.rarity);
  assert.deepEqual(item.sockets,changed.sockets);
  assert.deepEqual(item.extras,[{stat:'strength',value:5}]);
  assert.equal(item.bound,true);
  assert.equal(item.origin,changed.origin);
  assert.equal(item.power,equipped-unequipped);
  for(const field of ['id','boundToCharacter','binding','locked','sources','obtainedAt','reforgeAttempts'])assert.equal(field in item,false);
  assert.equal('source' in item.generation!,false);
  const list=(await viewer.contacts('Capitão do Sul')).matches[0]!;
  assert.equal(list.publicProfile?.items,undefined);
  assert.deepEqual(list.equipment.weapon,{def:0});
  const ranking=async()=>(await service.hierarchyRanking(viewer.token,null)).leaderboard.find(person=>person.id===owner.id)!;
  const ranked=await ranking();
  assert.deepEqual(ranked.appearance96,list.appearance96);
  assert.deepEqual(ranked.equipment,list.equipment);
  assert.equal(ranked.classId,list.classId);
  assert.equal(Object.hasOwn(ranked,'preferences'),false);
  await owner.act('profile.preferences',{hideItems:true});
  const hidden=await profile();
  assert.equal(hidden.publicProfile?.equipmentHidden,true);
  assert.deepEqual(hidden.publicProfile?.items,{});
  assert.deepEqual(hidden.equipment,{});
  assert.deepEqual((await ranking()).equipment,{});
}));

test('limites de mensagens e paginação mantêm uma sequência estável',()=>authDatabase(async({service,pool})=>{
  const a=await actor(service,pool,'Cartógrafo');
  const b=await actor(service,pool,'Timoneira');
  await a.act('friend.request',{targetId:b.id});
  await b.act('friend.respond',{requestId:(await b.contacts()).incoming[0]!.id,accept:true});
  await assert.rejects(a.act('message.send',{targetId:b.id,body:'  '}),{code:'message_invalid'});
  await assert.rejects(a.act('message.send',{targetId:b.id,body:'x'.repeat(501)}),{code:'message_invalid'});
  for(let i=1;i<=42;i++){
    if(i===21){
      await assert.rejects(a.act('message.send',{targetId:b.id,body:'Limite excedido'}),{code:'message_rate_limited'});
    }
    if(i===21||i===41)await pool.query("UPDATE mare_game.social_private_messages SET sent_at=sent_at-interval '2 minutes'");
    await a.act('message.send',{targetId:b.id,body:String(i)});
  }
  const recent=await b.thread(a.id);
  assert.equal(recent.messages.length,40);
  assert.equal(recent.messages[0]?.body,'3');
  assert.equal(recent.messages.at(-1)?.body,'42');
  assert.equal(recent.hasMore,true);
  const older=await b.thread(a.id,{before:recent.messages[0]!.id});
  assert.deepEqual(older.messages.map(message=>message.body),['1','2']);
  assert.equal(older.hasMore,false);
  const after=await b.thread(a.id,{after:older.messages.at(-1)!.id});
  assert.deepEqual(after.messages,recent.messages);
  assert.equal(after.hasMore,false);
  await b.act('message.read',{targetId:a.id,throughId:recent.messages.at(-1)!.id});
  await b.act('message.read',{targetId:a.id,throughId:older.messages[0]!.id});
  assert.equal((await b.badge()).unreadMessages,0);
}));
