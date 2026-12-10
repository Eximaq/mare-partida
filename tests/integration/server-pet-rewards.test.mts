import assert from 'node:assert/strict';
import {test} from 'node:test';
import {existsSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {authDatabase} from './auth-support.mjs';
const moduleUrl=new URL('../../apps/game-server/src/characters/pet-rewards.ts',import.meta.url);
const pets=existsSync(moduleUrl)?await import(moduleUrl.href):null;
test('pet reward fractions commit with character rewards, survive reload and roll back on failure',async()=>{
 assert.ok(pets,'transactional pet rewards implemented');
 await authDatabase(async({service,pool})=>{
  const session=await service.login(randomUUID()+'@example.invalid','fixture');
  const a=await service.createCharacter(session.token,{name:'RewardPet',classId:'sword',factionId:'pirate'});
  const c=await pool.connect();let amount=0;
  try{
   for(let n=0;n<20;n++){
    await c.query('BEGIN');const ledger=await pets.petRewardLedger(c,a.id,'chouchou',true);
    const one=ledger.reward('xp',1,2);amount+=one.amount;await ledger.save();await c.query('COMMIT');
   }
   assert.equal(amount,41,'twenty base shares of one give one extra XP, not twenty rounded-up XP or two VIP-multiplied XP');
   assert.equal(Number((await c.query('SELECT xp_remainder FROM mare_game.character_pet_rewards WHERE character_id=$1',[a.id])).rows[0].xp_remainder),0);
   await c.query('BEGIN');const failed=await pets.petRewardLedger(c,a.id,'chouchou',true);failed.reward('xp',7,7);await failed.save();await c.query('ROLLBACK');
   assert.equal(Number((await c.query('SELECT xp_remainder FROM mare_game.character_pet_rewards WHERE character_id=$1',[a.id])).rows[0].xp_remainder),0);
   await c.query('BEGIN');const next=await pets.petRewardLedger(c,a.id,'chouchou',true);assert.equal(next.reward('xp',100,200).amount,205);await next.save();await c.query('COMMIT');
  }finally{c.release();}
 });
});
test('Berry cap discards blocked pet credit and inactive contexts do not write reward remainder',async()=>{
 assert.ok(pets,'transactional pet rewards implemented');
 await authDatabase(async({service,pool})=>{
  const session=await service.login(randomUUID()+'@example.invalid','fixture');
  const a=await service.createCharacter(session.token,{name:'BerryPet',classId:'sword',factionId:'pirate'});
  const c=await pool.connect();
  try{
   await c.query('BEGIN');const ledger=await pets.petRewardLedger(c,a.id,'den_den_mushi',true);
   assert.equal(ledger.reward('berry',999,999).amount,1000);assert.equal(ledger.reward('berry',1,1).amount,1);await ledger.save();await c.query('COMMIT');
   const before=(await c.query('SELECT * FROM mare_game.character_pet_rewards WHERE character_id=$1',[a.id])).rows[0];assert.equal(Number(before.berry_remainder),.05);
   await c.query('BEGIN');const inactive=await pets.petRewardLedger(c,a.id,'den_den_mushi',false);assert.equal(inactive.reward('berry',100,108).amount,108);await inactive.save();await c.query('COMMIT');
   assert.deepEqual((await c.query('SELECT * FROM mare_game.character_pet_rewards WHERE character_id=$1',[a.id])).rows[0],before);
  }finally{c.release();}
 });
});
