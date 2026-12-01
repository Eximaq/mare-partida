import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {itemTradeRestriction} from '../../apps/game-server/src/characters/item-negotiability.js';
import {getGameCatalog} from '../../apps/game-server/src/gameplay/catalog.js';
import {authDatabase} from './auth-support.mjs';

test('online titles, crew chat, channel membership and donor skin use authoritative records',()=>authDatabase(async({service,pool})=>{
 const actor=async(name:string)=>{
  const {token}=await service.login(randomUUID()+'@example.invalid','fixture');
  const {id}=await service.createCharacter(token,{name,classId:'sword',factionId:'pirate'});
  const control=await service.acquireControl(token,id);
  assert(!('code' in control));
  const state=()=>service.onlineState(token,id);
  const command=async(action:string,payload:unknown)=>service.command(token,id,{
    action,payload,requestId:randomUUID(),expectedVersion:(await state()).state.version,control,
  } as never);
  await command('items.initialize',{});
  await command('world.initialize',{});
  await command('battle.start',{});
  return {id,token,state,command};
 };
 const captain=await actor('Orla'),member=await actor('Coral'),visitor=await actor('Maré');
 const crewId=randomUUID();
 await pool.query("INSERT INTO mare_game.crews(id,name,name_key,tag,flag,captain_id,policy,min_level) VALUES($1,'Orla Crew','orla crew','ORLA',$2,$3,'open',1)",[crewId,'1'.repeat(1024),captain.id]);
 await pool.query("INSERT INTO mare_game.crew_members(character_id,crew_id,role) VALUES($1,$3,'captain'),($2,$3,'member')",[captain.id,member.id,crewId]);
 const sent={requestId:randomUUID(),body:'Mensagem privada da tripulação',channel:'crew' as const};
 await service.sendPortChat(captain.token,captain.id,sent);
 await service.sendPortChat(captain.token,captain.id,sent);
 const inside=await service.portChat(member.token,member.id,undefined,'crew');
 assert.equal(inside.messages.length,1);
 assert.equal(inside.messages[0]?.body,sent.body);
 assert.equal(inside.messages[0]?.senderId,captain.id);
 assert.deepEqual(await service.portChat(visitor.token,visitor.id,undefined,'crew'),{available:false,messages:[]});
 await assert.rejects(service.portChat(visitor.token,member.id,undefined,'crew'),{code:'character_not_found'});
 await assert.rejects(service.sendPortChat(visitor.token,visitor.id,sent),{code:'crew_chat_membership_required'});
 await pool.query('DELETE FROM mare_game.crew_members WHERE character_id=$1',[member.id]);
 assert.deepEqual(await service.portChat(member.token,member.id,undefined,'crew'),{available:false,messages:[]});

 await assert.rejects(member.command('profile.title',{titleId:'beta-golden-age'}),{code:'display_title_locked'});
 await pool.query("INSERT INTO mare_game.character_special_titles VALUES($1,'beta-golden-age','Apoiador')",[captain.id]);
 await captain.command('profile.title',{titleId:'beta-golden-age'});
 const chosen=await captain.state();
 assert.equal(chosen.profile?.titles?.selected,'beta-golden-age');
 assert.equal(chosen.profile?.titles?.options.find(t=>t.gold)?.label,'Membro da Era de Ouro');
 assert.equal(chosen.hierarchy?.tier,1);
 assert.equal((await member.state()).lobby.players.find(p=>p.id===captain.id)?.displayTitle?.gold,true);
 const channel=await service.lobbyChannels(member.token,member.id);
 assert.equal(channel.channels[0]?.occupancy,3);
 await assert.rejects(member.command('lobby.channel',{channelId:4096}),{code:'lobby_channel_not_found'});

 const def=getGameCatalog().items.findIndex((x:any)=>x.id==='visual_completo_luffy');
 assert.equal(def,246);
 const bound={def,id:'fixture-donor-luffy',level:1,plus:0,locked:false,obtainedAt:0,binding:'character',boundToCharacter:captain.id,origin:'Apoiador do BETA'};
 const other={...bound,id:'fixture-bound-luffy',origin:'Outro benefício'};
 await pool.query('UPDATE mare_game.game_inventory SET inventory=inventory || $2::jsonb WHERE character_id=$1',[captain.id,JSON.stringify([bound,other])]);
 const migration=await readFile(new URL('../../apps/game-server/migrations/0088_beta_luffy_trade.sql',import.meta.url),'utf8');
 await pool.query(migration);
 const copies=(await captain.state()).originalInventory!.inventory.filter(x=>x.def===def);
 assert.equal(itemTradeRestriction(copies.find(x=>x.id===bound.id)!),null);
 assert.equal(itemTradeRestriction(copies.find(x=>x.id===other.id)!),'bound');
 assert.equal(itemTradeRestriction({...copies.find(x=>x.id===bound.id)!,locked:true}),'locked');
 const published=await captain.command('market.execute',{kind:'market_publish',itemId:bound.id,quantity:1,mode:'direct',price:10,hours:24});
 const listingId=published.market?.listingId,version=published.market?.version;
 assert(listingId&&version);
 const bought=await member.command('market.execute',{kind:'market_buy',listingId,version,amount:10});
 assert(bought.market?.mailId);
 await member.command('mail.claim',{mailId:bought.market.mailId});
 await member.command('items.equip',{itemId:bound.id});
 assert.equal((await member.state()).originalInventory?.equipment.visual_completo?.id,bound.id);
 assert(!(await captain.state()).originalInventory?.inventory.some(x=>x.id===bound.id));
 assert.equal((await captain.state()).profile?.titles?.selected,'beta-golden-age');
 assert(!(await member.state()).profile?.titles?.options.some(t=>t.gold));
}));
