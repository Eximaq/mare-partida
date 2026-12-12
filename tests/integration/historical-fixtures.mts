import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import type pg from 'pg';
import type {FakeProvider} from './auth-support.mjs';

function isolated(pool:pg.Pool){
  assert.match(new URL(pool.options.connectionString!).pathname,/^\/mare_test_[a-f0-9]{32}$/);
}

// Seed only columns that existed in migration 0003. Current application services
// must not run against an incomplete historical schema during a migration test.
export async function seedHistoricalCharacter(pool:pg.Pool,provider:FakeProvider,options:{name?:string;classId?:string;factionId?:string;level?:number;gold?:number;experience?:number;version?:number}={}){
  isolated(pool);
  const id=randomUUID(),accountId=randomUUID(),email=randomUUID()+'@example.invalid',identity=await provider.login(email,'fixture');
  const name=options.name??'Legado '+id.slice(0,8),classId=options.classId??'sword',factionId=options.factionId??'pirate';
  await pool.query('INSERT INTO mare_game.accounts(id,provider,subject) VALUES($1,$2,$3)',[accountId,identity.provider,identity.subject]);
  await pool.query('INSERT INTO mare_game.characters(id,account_id,name,class_id,faction_id,state_version) VALUES($1,$2,$3,$4,$5,$6)',[id,accountId,name,classId,factionId,options.version??0]);
  await pool.query('INSERT INTO mare_game.character_progression(character_id,level,experience,gold) VALUES($1,$2,$3,$4)',[id,options.level??1,options.experience??0,options.gold??0]);
  return {id,accountId,email,name,classId,factionId};
}

// Historical original inventory/world/battle columns, available since 0017.
export async function seedHistoricalOriginalState(pool:pg.Pool,id:string,options:{worldHash:string;battle:any;inventory?:any;position?:{x:number;y:number}}){
  isolated(pool);
  const require=createRequire(import.meta.url),catalog=require('../../item-catalog.js').create({forge:require('../../forge-system.js'),prison:require('../../prison-system.js'),haki:require('../../haki-system.js'),akuma:require('../../akuma-system.js'),hakiProgression:require('../../haki-progression.js')});
  const inventory=options.inventory??{inventory:[],equipment:Object.fromEntries([...catalog.inventorySlotsLeft,...catalog.inventorySlotsRight].map((key:string)=>[key,null])),materials:3,potions:4,forgeSeq:0,forgeHistory:[]};
  const requestId=randomUUID(),spawn=options.position??require('../../world-catalog.cjs').load().maps.lobby.spawn,position={x:spawn.x,y:spawn.y};
  await pool.query("INSERT INTO mare_game.character_commands(character_id,request_id,request_hash,result) VALUES($1,$2,repeat('b',64),'{\"action\":\"items.initialize\"}')",[id,requestId]);
  await pool.query(`INSERT INTO mare_game.game_inventory(character_id,inventory,equipment,materials,potions,forge_seq,forge_history,alpha_snapshot,initialized_request_id)
    VALUES($1,$2,$3,$4,$5,$6,$7,'{}',$8)`,[id,JSON.stringify(inventory.inventory),JSON.stringify(inventory.equipment),inventory.materials,inventory.potions,inventory.forgeSeq,JSON.stringify(inventory.forgeHistory),requestId]);
  await pool.query(`INSERT INTO mare_game.character_world(character_id,rules_hash,map_id,area,x,y,path,speed,direction,started_at,motion_until)
    VALUES($1,$2,'lobby',NULL,$3,$4,'[]',0,'front',statement_timestamp(),statement_timestamp())`,[id,options.worldHash,position.x,position.y]);
  await pool.query('INSERT INTO mare_game.character_battles(character_id,simulation,control_epoch) VALUES($1,$2,1)',[id,JSON.stringify(options.battle)]);
  return {inventory,position,requestId};
}
