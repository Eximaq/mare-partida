import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {test} from 'node:test';
import {createAuthHandler} from '../../apps/game-server/src/auth/routes.js';
import {createHttpServer} from '../../apps/game-server/src/http.js';
import {authDatabase} from './auth-support.mjs';

test('event staff see referral cohorts and confirmed orders from the official reporting view only',async()=>authDatabase(async({pool,service,vault})=>{
 async function player(name:string){
  const login=await service.login(randomUUID()+'@example.invalid','fixture');
  const ch=await service.createCharacter(login.token,{name,classId:'sword',factionId:'pirate'});
  const {account_id:id}=(await pool.query('SELECT account_id FROM mare_game.characters WHERE id=$1',[ch.id])).rows[0];
  return {login,ch,id};
 }
 const [owner,buyer,pending]=await Promise.all(['Capitão','Pedro','Maria'].map(player));
 await pool.query('INSERT INTO mare_game.weekly_boss_operators(account_id,slot) VALUES($1,1)',[owner!.id]);
 await pool.query("INSERT INTO mare_game.account_referrals(inviter_account_id,invited_account_id,registered_at) VALUES($1,$2,'2026-10-01'),($1,$3,'2026-10-02')",[owner!.id,buyer!.id,pending!.id]);
 await pool.query('UPDATE mare_game.character_progression SET level=20 WHERE character_id=$1',[pending!.ch.id]);
 const server=createHttpServer({isReady:async()=>true,handle:createAuthHandler({service,vault,origin:'https://localhost:9443',cookieSeconds:3600})});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+(server.address() as {port:number}).port+'/v1/events/referral-report';
 async function get(query='',token=owner!.login.token){
  const res=await fetch(base+query,{headers:token?{cookie:'__Host-mare_session='+token}:{}});
  return {status:res.status,body:await res.json()};
 }
 try {
  assert.equal((await get('','')).status,401);
  assert.equal((await get('',buyer!.login.token)).status,403);
  const missing=(await get()).body;
  assert.equal(missing.payments,'unavailable');assert.equal(missing.summary.orders,null);
  assert.equal(missing.rows[0].registered,2);assert.equal(missing.rows[0].qualified,1);
  await pool.query(`CREATE TABLE mare_game.fixture_orders
    (order_id text,buyer_account_id uuid,product text,ordered_at timestamptz,paid_at timestamptz,paid_minor bigint,currency text,
    payment_status text,delivery_status text,refunded_minor bigint,revision_at timestamptz);
    CREATE VIEW mare_game.referral_payment_orders AS SELECT * FROM mare_game.fixture_orders`);
  await pool.query(`INSERT INTO mare_game.fixture_orders VALUES
    ('p1',$1,'Pacote VIP','2026-11-01T15:00:00Z','2026-11-01T15:00:00Z',1500,'BRL','confirmed','delivered',0,'2026-11-01'),
    ('p1',$1,'Pacote VIP','2026-11-01T15:00:00Z','2026-11-01T15:00:00Z',1500,'BRL','confirmed','delivered',0,'2026-11-02'),
    ('p2',$1,'Pacote Beta','2026-11-05','2026-11-05',2137,'BRL','refunded','delivered',1000,'2026-11-06'),
    ('p3',$1,'Pacote internacional','2026-11-10','2026-11-10',500,'USD','confirmed','pending',0,'2026-11-10'),
    ('p4',$2,'Pacote Beta','2026-11-10',NULL,NULL,'BRL','pending','pending',NULL,'2026-11-10')`,[buyer!.id,pending!.id]);
  const report=(await get('?from=2026-11-01&to=2026-11-30')).body;
  assert.equal(report.summary.buyers,1);assert.equal(report.summary.orders,3);
  assert.deepEqual(report.summary.money,[{currency:'BRL',gross:'3637',refunded:'1000'},{currency:'USD',gross:'500',refunded:'0'}]);
  const invited=(await get('?inviter='+owner!.id)).body.rows;
  assert.deepEqual(invited.map((entry:any)=>[entry.name,entry.qualified,entry.orders]).sort(),[['Maria',true,0],['Pedro',false,3]]);
  const orders=(await get('?inviter='+owner!.id+'&invitee='+buyer!.id)).body.rows;
  assert.equal(orders.length,3);assert.equal(orders.find((entry:any)=>entry.id==='p2').paidMinor,'2137');
  assert.equal(orders.find((entry:any)=>entry.id==='p2').paymentStatus,'refunded');
  const unpaid=(await get('?inviter='+owner!.id+'&invitee='+pending!.id)).body;
  assert.equal(unpaid.summary.orders,0);assert.equal(unpaid.rows[0].paymentStatus,'pending');
  const november=(await get('?from=2026-11-04&to=2026-11-07')).body;
  assert.equal(november.summary.orders,1);assert.equal(november.rows[0].registered,2);
  assert.equal((await get('?from=2026-11-30&to=2026-11-01')).status,400);
  const searched=(await get('?q=capit')).body;
  assert.equal(searched.rows[0].name,'Capitão');
  assert.deepEqual((await get('?q=desconhecido')).body.rows,[]);
  await pool.query("INSERT INTO mare_game.fixture_orders VALUES ('sem-conta',NULL,'Histórico','2026-11-10','2026-11-10',1000,'BRL','confirmed',NULL,NULL,'2026-11-10')");
  assert.equal((await get()).body.attributionIncomplete,true);
  await pool.query('DELETE FROM mare_game.weekly_boss_operators WHERE account_id=$1',[owner!.id]);
  assert.equal((await get()).status,403);
 } finally {server.closeAllConnections();await new Promise<void>(done=>server.close(()=>done()));}
}));
