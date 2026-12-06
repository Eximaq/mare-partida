import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {copyFile,mkdtemp,readdir,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {applyMigrations} from '../../apps/game-server/src/db/migrations.js';
import {authDatabase} from './auth-support.mjs';

const source=new URL('../../apps/game-server/migrations/',import.meta.url);
const migration='0113_referral_qualification_level_50.sql';

test('new referrals stay unqualified through level 49 and qualify once at a committed level 50',()=>authDatabase(async({pool,service})=>{
  const create=async(name:string)=>{
    const {token}=await service.login(randomUUID()+'@example.invalid','fixture');
    const character=await service.createCharacter(token,{name,classId:'sword',factionId:'pirate'});
    const {account_id:accountId}=(await pool.query('SELECT account_id FROM mare_game.characters WHERE id=$1',[character.id])).rows[0];
    return {token,id:character.id,accountId};
  };
  const owner=await create('Capitão'),guest=await create('Convidado');
  await pool.query('INSERT INTO mare_game.account_referrals(inviter_account_id,invited_account_id) VALUES($1,$2)',[owner.accountId,guest.accountId]);
  const qualifiedAt=async()=>(await pool.query('SELECT qualified_at FROM mare_game.account_referrals WHERE invited_account_id=$1',[guest.accountId])).rows[0].qualified_at;
  for(let level=20;level<50;level++){
    await pool.query('UPDATE mare_game.character_progression SET level=$2 WHERE character_id=$1',[guest.id,level]);
    assert.equal(await qualifiedAt(),null,'level '+level+' must not qualify the invited account');
  }
  assert.equal((await service.referralState(owner.token)).qualified,0);
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    await client.query('UPDATE mare_game.character_progression SET level=50 WHERE character_id=$1',[guest.id]);
    assert.ok((await client.query('SELECT qualified_at FROM mare_game.account_referrals WHERE invited_account_id=$1',[guest.accountId])).rows[0].qualified_at);
  }finally{await client.query('ROLLBACK');client.release();}
  assert.equal(await qualifiedAt(),null,'rolling back the level must roll back qualification');
  await pool.query('UPDATE mare_game.character_progression SET level=50 WHERE character_id=$1',[guest.id]);
  const first=await qualifiedAt();assert.ok(first);
  for(const level of [50,51,49,50]){
    await pool.query('UPDATE mare_game.character_progression SET level=$2 WHERE character_id=$1',[guest.id,level]);
    assert.deepEqual(await qualifiedAt(),first,'a committed qualification remains the original account receipt');
  }
  const progress=await service.referralState(owner.token);
  assert.deepEqual([progress.registered,progress.qualified,progress.claimed],[1,1,[]]);
}));

test('raising referral qualification to level 50 preserves historical qualifications and claimed rewards',async()=>{
  const directory=await mkdtemp(join(tmpdir(),'mare-referral-level-'));
  try{
    for(const name of (await readdir(source)).filter(name=>name.endsWith('.sql')&&name<migration))
      await copyFile(new URL(name,source),join(directory,name));
    await authDatabase(async({pool,service})=>{
      const create=async(name:string)=>{
        const {token}=await service.login(randomUUID()+'@example.invalid','fixture');
        const character=await service.createCharacter(token,{name,classId:'sword',factionId:'pirate'});
        const {account_id:accountId}=(await pool.query('SELECT account_id FROM mare_game.characters WHERE id=$1',[character.id])).rows[0];
        return {token,id:character.id,accountId};
      };
      const owner=await create('Capitã'),guests=[];
      for(let i=0;i<6;i++){
        const guest=await create('Marujo'+i);guests.push(guest);
        await pool.query('INSERT INTO mare_game.account_referrals(inviter_account_id,invited_account_id) VALUES($1,$2)',[owner.accountId,guest.accountId]);
        await pool.query('UPDATE mare_game.character_progression SET level=$2 WHERE character_id=$1',[guest.id,i<5?20:19]);
      }
      assert.equal((await service.referralState(owner.token)).qualified,5,'the predecessor qualified at level 20');
      const vip=await pool.query('SELECT mare_game.claim_referral_vip($1) AS status',[owner.accountId]);
      assert.equal(vip.rows[0].status,'ok');
      const snapshot=async()=>({
        referrals:(await pool.query('SELECT * FROM mare_game.account_referrals ORDER BY invited_account_id')).rows,
        claims:(await pool.query('SELECT * FROM mare_game.referral_claims ORDER BY account_id,milestone')).rows,
        rewards:(await pool.query('SELECT * FROM mare_game.account_kairoseki ORDER BY account_id')).rows,
      });
      const before=await snapshot();
      assert.match(new URL((await service.referralState(owner.token)).link).searchParams.get('ref')!, /^[a-f0-9]{32}$/);
      assert.deepEqual(await applyMigrations(pool),[
        migration,
        '0114_referral_alias.sql',
        '0115_character_referral_aliases.sql',
      ]);
      assert.equal(new URL((await service.referralState(owner.token)).link).searchParams.get('ref'), 'Capitã');
      assert.deepEqual(await snapshot(),before,'qualification timestamps, claim receipts and delivered VIP remain unchanged');
      assert.deepEqual(await applyMigrations(pool),[]);
      await pool.query(await readFile(new URL(migration,source),'utf8'));
      assert.deepEqual(await snapshot(),before,'reapplying the SQL is safe for the historical rewards');
      const pending=guests[5]!;
      for(const level of [20,49]){
        await pool.query('UPDATE mare_game.character_progression SET level=$2 WHERE character_id=$1',[pending.id,level]);
        assert.equal((await service.referralState(owner.token)).qualified,5);
      }
      await pool.query('UPDATE mare_game.character_progression SET level=50 WHERE character_id=$1',[pending.id]);
      const after=await service.referralState(owner.token);
      assert.deepEqual([after.registered,after.qualified,after.claimed],[6,6,[5]]);
      assert.equal((await pool.query('SELECT mare_game.claim_referral_vip($1) AS status',[owner.accountId])).rows[0].status,'referral_already_claimed');
      assert.deepEqual((await snapshot()).rewards,before.rewards,'the new threshold never re-grants VIP');
    },directory);
  }finally{await rm(directory,{recursive:true,force:true});}
});
