import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {authHttpDatabase} from './online-http-support.mjs';

const require=createRequire(import.meta.url),E=require('../../world-battle.cjs'),Characters=require('../../character-system.js');
const R=require('../../god-valley-war-rules.cjs'),T=require('../../talent-system.js'),Balance=require('../../combat-balance.js');

test('authenticated frame and full state project legacy God Valley resources without persisting a read migration',async()=>authHttpDatabase(async f=>{
 async function player(classId:'cyborg'|'sword'){
  const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
  const character=await f.service.createCharacter(login.token,{name:'Projection '+classId,classId,factionId:'pirate'});
  const lease=await f.service.acquireControl(login.token,character.id);
  let version=0;
  for(const action of ['items.initialize','world.initialize','battle.start'] as const){
   const result=await f.service.command(login.token,character.id,{requestId:randomUUID(),expectedVersion:version,action,payload:{},control:{epoch:lease.epoch,token:lease.token}});
   version=result.state.version;
  }
  return {id:character.id,token:login.token,classId};
 }
 const owner=await player('cyborg'),other=await player('sword'),now=Date.now(),times=R.calendar(now),roomId=times.id+':room:1';
 function savedActor(player:typeof owner,hp:number,energy:number){
  const stats=Characters.derive({classId:player.classId,level:1},E.catalog.classes[player.classId],E.catalog.factions.pirate,{attack:0,defense:0,hp:0});
  Object.assign(stats,{maxHP:1000,maxEnergy:500});
  const battle=E.create(null,stats,now);Object.assign(battle,{hp,energy,area:'good-valley',godValleyInstanceId:roomId,auto:false});
  return {id:player.id,name:player.classId,classId:player.classId,factionId:'pirate',level:1,stats,baseStats:structuredClone(stats),
   build:T.empty(),fruitId:null,battle,hero:{x:1000,y:1000,direction:'front'},control:{},metrics:R.rewardStats(),maxHp:1000,maxEnergy:500};
 }
 // A persisted legacy presentation fixture needs no arena start or combat
 // worker. HTTP authorization, membership, queries and projections stay real.
 const ownerActor=savedActor(owner,500,120),otherActor=savedActor(other,800,300);
 const room={...R.create({...times,id:roomId,editionId:times.id,roomIndex:1}),phase:'active',startsAt:now-1000,endsAt:now+60000,tick:now,
  actors:{[other.id]:otherActor,[owner.id]:ownerActor},participants:Object.fromEntries([other,owner].map(p=>[p.id,{id:p.id,factionId:'pirate',level:1}]))};
 await f.pool.query('INSERT INTO mare_game.god_valley_events(id,edition_id,room_index,state) VALUES($1,$2,1,$3)',[roomId,times.id,room]);
 for(const p of [owner,other]){
  await f.pool.query(`INSERT INTO mare_game.god_valley_members(event_id,edition_id,character_id,account_id,faction_id)
   SELECT $1,$2,id,account_id,'pirate' FROM mare_game.characters WHERE id=$3`,[roomId,times.id,p.id]);
  const personal=structuredClone(room.actors[p.id]!.battle);if(p.id===owner.id)personal.energy=160;
  await f.pool.query('UPDATE mare_game.character_battles SET simulation=$2 WHERE character_id=$1',[p.id,personal]);
  await f.pool.query("UPDATE mare_game.character_world SET map_id='good-valley',area=NULL,x=1000,y=1000 WHERE character_id=$1",[p.id]);
 }
 const persisted=async()=>({room:(await f.pool.query('SELECT state FROM mare_game.god_valley_events WHERE id=$1',[roomId])).rows[0].state,
  battles:(await f.pool.query('SELECT character_id,simulation FROM mare_game.character_battles ORDER BY character_id')).rows});
 const before=await persisted();
 const readers=[['frame',(token:string,id:string)=>f.service.onlineFrame(token,id)],['full state',(token:string,id:string)=>f.service.onlineState(token,id)]] as const;
 for(const [label,read] of readers){
  for(let repeat=0;repeat<2;repeat++){
   const response:any=await read(owner.token,owner.id),own=response.godValley.peers.find((p:any)=>p.id===owner.id);
   assert.equal(own.maxHp,750,label);assert.equal(own.hp,375,label);assert.equal(response.battle.hp,own.hp,label);
   assert.equal(response.battle.energy,own.energy,label);assert.equal(response.battle.energy,120,label);
  }
  const otherResponse:any=await read(other.token,other.id);
  assert.equal(otherResponse.battle.hp,800,'the second authenticated owner uses its own peer');
  assert.equal(otherResponse.battle.energy,300);
  await assert.rejects(read(other.token,owner.id),{code:'character_not_found'},'a foreign session cannot obtain the owner response');
 }
 assert.deepEqual(await persisted(),before,'presentation must not persist migration or rewrite the personal battle');

 // A stale personal projection belonging to another instance is never joined
 // to this arena even when the character ID is the same.
 await f.pool.query("UPDATE mare_game.character_battles SET simulation=jsonb_set(simulation,'{godValleyInstanceId}',to_jsonb($2::text)) WHERE character_id=$1",[owner.id,'another-room']);
 for(const [label,read] of readers){const response:any=await read(owner.token,owner.id);assert.equal(response.battle.hp,500,label);assert.equal(response.battle.energy,160,label);}

 // Once the writer has committed the current profile, repeated responses are
 // still 375/750 and do not apply the Cyborg reduction a second time.
 Object.assign(ownerActor,{combatMode:'pvp',combatProfile:Balance.version,maxHp:750});ownerActor.battle.hp=375;
 await f.pool.query('UPDATE mare_game.god_valley_events SET state=$2 WHERE id=$1',[roomId,room]);
 await f.pool.query('UPDATE mare_game.character_battles SET simulation=$2 WHERE character_id=$1',[owner.id,ownerActor.battle]);
 const current=await persisted();
 for(const [label,read] of readers){const response:any=await read(owner.token,owner.id);assert.equal(response.battle.hp,375,label);assert.equal(response.godValley.peers.find((p:any)=>p.id===owner.id).maxHp,750,label);}
 assert.deepEqual(await persisted(),current);
},'god-valley-resource-projection'));
