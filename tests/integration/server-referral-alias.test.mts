import assert from 'node:assert/strict';
import {once} from 'node:events';
import type {AddressInfo} from 'node:net';
import {test} from 'node:test';
import {createAuthHandler} from '../../apps/game-server/src/auth/routes.js';
import {createHttpServer} from '../../apps/game-server/src/http.js';
import {authDatabase} from './auth-support.mjs';

test('player nicknames, duplicate nicknames and legacy referral codes credit the right accounts', () => authDatabase(async ({pool, service, vault}) => {
  const origin = 'https://localhost:9443';
  const inviter = await service.login('inviter@example.invalid', 'fixture');
  const character = await service.createCharacter(inviter.token, {name:'7Keys', classId:'sword', factionId:'pirate'});
  const {rows:[{account_id:owner}]} = await pool.query('SELECT account_id FROM mare_game.characters WHERE id=$1', [character.id]);
  const {rows:[{old_code:oldCode}]} = await pool.query(
    "SELECT replace(referral_code::text,'-','') AS old_code FROM mare_game.accounts WHERE id=$1", [owner],
  );
  await pool.query('INSERT INTO mare_game.referral_creators(account_id,changed_by) VALUES($1,$1)', [owner]);
  assert.equal(new URL((await service.referralState(inviter.token)).link).searchParams.get('ref'), '7Keys');
  assert.equal((await service.referralPurchases(inviter.token)).commissionPercent, 30);

  const sailor = await service.login('sailor@example.invalid', 'fixture');
  assert.match(new URL((await service.referralState(sailor.token)).link).searchParams.get('ref')!, /^[a-f0-9]{32}$/);
  await service.createCharacter(sailor.token, {name:'João do Mar', classId:'sword', factionId:'pirate'});
  const sailorLink = new URL((await service.referralState(sailor.token)).link);
  assert.equal(sailorLink.searchParams.get('ref'), 'João do Mar');

  const namesake = await service.login('namesake@example.invalid', 'fixture');
  await service.createCharacter(namesake.token, {name:'JOÃO DO MAR', classId:'sword', factionId:'pirate'});
  const namesakeRef = new URL((await service.referralState(namesake.token)).link).searchParams.get('ref')!;
  assert.match(namesakeRef, /^JOÃO DO MAR~[a-f0-9]{32}$/);
  assert.equal(new URL((await service.referralState(sailor.token)).link).searchParams.get('ref'), 'João do Mar');
  assert.equal((await service.referralPurchases(sailor.token)).commissionPercent, 10);

  const server = createHttpServer({isReady:async()=>true, handle:createAuthHandler({service,vault,origin,cookieSeconds:3600})});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  const cookie = (res:Response, name:string) => res.headers.getSetCookie().find(v=>v.startsWith(name+'='))?.split(';')[0];
  async function signup(email:string, ref:string) {
    const csrf = await fetch(base+'/v1/auth/csrf');
    const preauth = cookie(csrf,'__Host-mare_preauth')!;
    const {csrfToken} = await csrf.json();
    const start = await fetch(base+'/v1/auth/signup', {
      method:'POST',
      headers:{origin,cookie:preauth,'content-type':'application/json','x-csrf-token':csrfToken},
      body:JSON.stringify({email,password:'Fixture81Valid',ref}),
    });
    assert.equal(start.status,202);
    const flow = cookie(start,'__Host-mare_flow')!;
    const result = await fetch(base+'/v1/auth/callback?code=test-code', {headers:{cookie:preauth+'; '+flow},redirect:'manual'});
    assert.equal(result.status,303);
  }
  try {
    await signup('alias@example.invalid','7keys');
    await signup('original@example.invalid',oldCode);
    await signup('unknown@example.invalid','MissingAlias');
    await signup('inviter@example.invalid','7Keys');
    await signup('sailor-invitee@example.invalid', 'joão do mar');
    await signup('namesake-invitee@example.invalid', namesakeRef);
    assert.equal((await service.referralState(sailor.token)).registered, 1);
    assert.equal((await service.referralState(namesake.token)).registered, 1);
    const result = await service.referralState(inviter.token);
    assert.equal(result.registered,2);
    const {rows:[{other}]} = await pool.query('SELECT id AS other FROM mare_game.accounts WHERE id<>$1 LIMIT 1', [owner]);
    await assert.rejects(pool.query("UPDATE mare_game.accounts SET referral_alias='7KEYS' WHERE id=$1", [other]), {code:'23505'});
  } finally {
    server.closeAllConnections();
    await new Promise<void>(resolve=>server.close(()=>resolve()));
  }
}));
