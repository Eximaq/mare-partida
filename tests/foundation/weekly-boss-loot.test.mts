import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {PoolClient} from 'pg';
import {createRequire} from 'node:module';
import {grantWeeklyBossLoot} from '../../apps/game-server/src/characters/weekly-boss-loot.js';

test('each eligible player gets a separate persisted outcome; replay only repairs a missing letter',async()=>{
 const rows=new Map<string,any>(),letters=new Map<string,any[]>();
 const roster=['a','b','c'],draws=[.001,.002,.2,.9,.014,.8,.009,.009];
 const topDamageIds=new Set(['a','b','absent']);
 let rolls=0;
 const client={async query(sql:string,values:unknown[]){
  const key=String(values?.[1]);
  if(sql.includes('SELECT rank_b,haki FROM mare_game.weekly_boss_loot'))return {rows:rows.has(key)?[rows.get(key)]:[]};
  if(sql.includes('INSERT INTO mare_game.weekly_boss_loot')){
   assert.equal(values.length,4,'one receipt per event and character');
   const result={rank_b:values[2],haki:values[3]};rows.set(key,result);return {rows:[result]};
  }
  if(sql.includes('SELECT id FROM mare_game.characters'))return {rowCount:1};
  if(sql.includes('SELECT id FROM mare_game.social_mail'))return {rows:letters.has(String(values[0]))?[{id:'existing'}]:[]};
  if(sql.includes('INSERT INTO mare_game.social_mail')){
   letters.set(String(values[0]),JSON.parse(String(values[6])));return {rows:[{id:'new'}]};
  }
  throw new Error(sql);
 }} as unknown as PoolClient;
 const rng=()=>{assert(rolls<draws.length,'receipt replay must not roll again');return draws[rolls++]!;};
 await grantWeeklyBossLoot(client,'event',roster,rng,topDamageIds);
 assert.deepEqual([...rows.values()],[{rank_b:true,haki:'armament'},{rank_b:false,haki:'observation'},{rank_b:false,haki:null}]);
 assert.deepEqual([...letters.entries()].map(([id,items])=>[id,items.length]),[['a',2],['b',1]]);
 letters.delete('b');
 await grantWeeklyBossLoot(client,'event',[...roster,'a'],rng);
 assert.equal(rolls,8);assert.equal(letters.get('b')?.length,1);
});

test('weekly damage ranking takes ten positive scores, ordered by damage with deterministic ties',()=>{
 const {damageRanking}=createRequire(import.meta.url)('../../weekly-boss-rules.cjs');
 const scores=Object.fromEntries(Array.from({length:12},(_,i)=>['p'+String(i).padStart(2,'0'),{damage:i===10?11:i}]));
 scores.healer={damage:0};scores.invalid={damage:Infinity};
 const top=damageRanking(scores);
 assert.equal(top.length,10);
 assert.deepEqual(top.map((entry:{id:string})=>entry.id),['p10','p11','p09','p08','p07','p06','p05','p04','p03','p02']);
});
