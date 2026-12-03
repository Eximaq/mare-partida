import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {mutateWorld} from '../../apps/game-server/src/characters/world.js';
import {executeCharacterCommand} from '../../apps/game-server/src/characters/commands.js';
import type {CharacterCommand,CharacterState} from '@mare/shared';
import type {PoolClient} from 'pg';
const require=createRequire(import.meta.url);

// Database boundary only: actual catalog, world mutator, navigation and schemas
// run unchanged. Transaction/lease integration remains in server-world.test.mts.
function database(faction:string,withAchievements=false){
  const id=randomUUID(),now=new Date('2026-12-03T12:00:00Z');let row:any=null,battle:any=null;
  const visits:string[]=[],receipts=new Map<string,unknown>();
  const state:CharacterState={characterId:id,version:1,level:1,experience:'0',gold:'0'};
  const client={async query(sql:string,args:any[]=[]){
    if(sql==='SELECT clock_timestamp() now')return {rows:[{now}]};
    if(sql.includes('FROM mare_game.character_world w LEFT JOIN mare_game.character_control'))return {rows:row?[{...row,character_id:id,sampled_at:now}]:[]};
    if(sql.includes('SELECT phase FROM mare_game.combat_encounters'))return {rows:[]};
    if(sql.includes('SELECT faction_id FROM mare_game.characters'))return {rows:[{faction_id:faction}]};
    if(sql.includes('INSERT INTO mare_game.character_world')){
      const [,rules_hash,map_id,area,x,y,path,speed,direction,started_at,motion_until]=args;
      row={rules_hash,map_id,area,x,y,path:JSON.parse(path),speed,direction,started_at:new Date(started_at),motion_until:new Date(motion_until)};
      return {rows:[],rowCount:1};
    }
    if(sql.includes('SELECT to_regclass('))return {rows:[{present:sql.includes('character_battles')&&battle!==null||sql.includes('achievement_claims')&&withAchievements}]};
    if(sql==='SELECT simulation FROM mare_game.character_battles WHERE character_id=$1')return {rows:battle?[{simulation:battle}]:[]};
    if(sql.startsWith('UPDATE mare_game.character_battles SET simulation')){battle=JSON.parse(args[1]);return {rows:[],rowCount:1};}
    if(sql.startsWith('UPDATE mare_game.characters SET state_version')){state.version++;return {rows:[{id}],rowCount:1};}
    if(sql.includes('SELECT character_id FROM mare_game.character_control'))return {rows:[{character_id:id}],rowCount:1};
    if(sql.startsWith('SELECT request_hash,result FROM mare_game.character_commands'))return {rows:receipts.has(args[1])?[receipts.get(args[1])]:[]};
    if(sql.includes('FROM mare_game.character_progression p JOIN mare_game.characters'))return {rows:[{...state}],rowCount:1};
    if(sql.startsWith('SELECT count(*)::int AS recent FROM mare_game.character_commands'))return {rows:[{recent:0}]};
    if(sql.startsWith('SELECT i.inventory'))return {rows:[]};
    if(sql.includes('SELECT to_regprocedure('))return {rows:[{present:false}]};
    if(sql.startsWith('INSERT INTO mare_game.achievement_progress'))return {rows:[],rowCount:1};
    if(sql.startsWith('INSERT INTO mare_game.achievement_visits')){visits.push(args[1]);return {rows:[],rowCount:1};}
    if(sql.startsWith('INSERT INTO mare_game.character_commands')){receipts.set(args[1],{request_hash:args[2],result:JSON.parse(args[3])});return {rows:[],rowCount:1};}
    throw Error('Unexpected persistence operation: '+sql);
  }} as unknown as PoolClient;
  const run=(action:string,payload:Record<string,unknown>={})=>mutateWorld(client,id,{requestId:randomUUID(),action,payload,expectedVersion:state.version,control:{epoch:1,token:'fixture'}} as CharacterCommand,state);
  const complete=(action:string,payload:Record<string,unknown>={})=>executeCharacterCommand(client,id,'session-fixture',{requestId:randomUUID(),action,payload,expectedVersion:state.version,control:{epoch:1,token:'fixture'}} as CharacterCommand);
  return {run,complete,state,visits,setBattle(value:any){battle=value;},get battle(){return battle;}};
}

test('world.travel uses stored faction and clears travel state without creating a hunt',async()=>{
  const fixture=database('marine');await fixture.run('world.initialize');
  const result=await fixture.run('world.travel',{islandId:'good-valley',factionId:'pirate',x:740,y:660});
  assert.equal(result.mapId,'good-valley');assert.equal(result.area,null);
  assert.deepEqual({...result.position},{x:3100,y:660});assert.deepEqual(result.path,[]);assert.equal(result.speed,0);
  assert.equal(fixture.state.experience,'0');assert.equal(fixture.state.gold,'0');
  const back=await fixture.run('world.return');
  assert.equal(back.mapId,'lobby');assert.equal(back.area,null);assert.deepEqual(back.position,{x:1504,y:1568});
});

test('returning from Good Valley can travel to a normal hunt with its original gate',async()=>{
  const fixture=database('government');await fixture.run('world.initialize');
  await fixture.run('world.travel',{islandId:'good-valley'});
  await assert.rejects(fixture.run('world.travel',{islandId:'conchas'}),{code:'world_level_required'});
  const result=await fixture.run('world.travel',{islandId:'dawn'});
  assert.equal(result.mapId,'dawn');assert.equal(result.area,'beach');assert.deepEqual(result.position,{x:1536,y:1808});
  assert.equal(result.rulesHash,require('../../world-catalog.cjs').load().rulesHash);
});

test('entering from an active hunt clears its monsters and automatic attacks without awarding progress',async()=>{
  const fixture=database('pirate'),engine=require('../../world-battle.cjs');
  await fixture.run('world.initialize');await fixture.run('world.travel',{islandId:'dawn'});
  const battle=engine.create('beach',{maxHP:200,maxEnergy:90},Date.now(),()=>.5);
  battle.auto=true;battle.targetId=battle.mobs[0].id;
  const hunts=structuredClone(battle.hunts),before={...fixture.state};
  fixture.setBattle(battle);
  await fixture.run('world.travel',{islandId:'good-valley'});
  assert.equal(fixture.battle.area,null);assert.deepEqual(fixture.battle.mobs,[]);
  assert.equal(fixture.battle.auto,false);assert.equal(fixture.battle.targetId,null);
  assert.deepEqual(fixture.battle.hunts,hunts);
  assert.equal(fixture.state.experience,before.experience);assert.equal(fixture.state.gold,before.gold);
});

test('the complete command records normal island visits and accepts Good Valley without an exploration achievement',async()=>{
  const fixture=database('marine',true);
  await fixture.complete('world.initialize');await fixture.complete('world.travel',{islandId:'dawn'});
  assert.deepEqual(fixture.visits,['dawn'],'ordinary expeditions keep their exploration credit');
  const result=await fixture.complete('world.travel',{islandId:'good-valley'});
  assert.equal(result.world?.mapId,'good-valley');assert.equal(result.world?.area,null);
  assert.deepEqual(result.world?.position,{x:3100,y:660});
  assert.deepEqual(fixture.visits,['dawn'],'a faction battlefield is not an expedition island');
  assert.equal(result.state.experience,'0');assert.equal(result.state.gold,'0');
  const back=await fixture.complete('world.return');assert.equal(back.world?.mapId,'lobby');
});
