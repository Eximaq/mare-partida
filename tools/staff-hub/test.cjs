// Run with @electric-sql/pglite and zod@4. The synthetic DB lives only in memory.
const {PGlite}=require('@electric-sql/pglite'),{z}=require('zod');
const assert=require('node:assert/strict');
(async()=>{
 const {reportSchema,readReport,describeItem,stockInfo}=await import('./reports.mjs');
 const db=new PGlite();
 const id=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
 await db.exec(`
 CREATE SCHEMA mare_game;
 SET search_path=mare_game,public;
 CREATE TABLE characters(id uuid,account_id uuid,name text);
 CREATE TABLE character_progression(character_id uuid,level int);
 CREATE TABLE account_referrals(invited_account_id uuid,inviter_account_id uuid,registered_at timestamptz,qualified_at timestamptz);
 CREATE TABLE supporter_orders(id uuid,account_id uuid,character_id uuid,status text,paid_at timestamptz,created_at timestamptz,amount_cents int,expires_at timestamptz);
 CREATE TABLE kairoseki_topups(id uuid,account_id uuid,credited_at timestamptz,created_at timestamptz,amount_cents bigint,units int,provider_id text,poll_after timestamptz);
 INSERT INTO characters VALUES ('${id(1)}','${id(10)}','Ana'),('${id(2)}','${id(20)}','Bob'),('${id(3)}','${id(30)}','Cris');
 INSERT INTO character_progression VALUES ('${id(2)}',51);
 INSERT INTO account_referrals VALUES ('${id(20)}','${id(10)}','2026-06-01 02:59+00',now()),('${id(40)}','${id(10)}','2026-06-01 03:00+00',null);
 INSERT INTO supporter_orders VALUES ('${id(4)}','${id(20)}','${id(2)}','delivered',now(),now(),1999,null),
 ('${id(5)}','${id(30)}','${id(3)}','expired',null,now(),5000,null);
 INSERT INTO kairoseki_topups VALUES ('${id(6)}','${id(20)}',now(),now(),9000,100,'never-send',null),
 ('${id(7)}','${id(30)}',now(),now(),500,5,'other',null),
 ('${id(8)}','${id(30)}',null,now(),100,1,'pending',now()),
 ('${id(9)}','${id(40)}',null,now(),100,1,'closed',null);
 `);
 const schema=reportSchema(z);
 const load=(report,extra={})=>readReport(db,schema.parse({report,...extra}));
 for(const x of [{report:'payments',from:'2026-02-30'},{report:'payments',page:-1},{report:'payments',to:'2025-01-01',from:'2026-01-01'},{report:'payments',status:'qualified'},{report:'invites',status:'paid'},{report:'payments',viewer:'DEV'}])assert.equal(schema.safeParse(x).success,false);
 let p=await load('payments');
 assert.equal(p.total,6);assert.equal(p.paid,3);assert.equal(p.buyers,2);assert.equal(p.cents,'11499');
 assert(!JSON.stringify(p).includes('never-send'));
 assert.equal((await load('payments',{query:'Bob',status:'paid'})).total,2);
 assert.equal((await load('payments',{query:id(6)})).total,1);
 assert.equal((await load('payments',{product:'topup',status:'pending'})).total,1);
 assert.equal((await load('payments',{status:'closed'})).total,1);
 assert.equal((await load('payments',{query:"' OR true --"})).total,0);
 let r=await load('invites',{query:'ana'});assert.equal(r.total,2);assert.equal(r.qualified,1);assert.equal(r.buyers,1);
 assert.equal(r.rows[0].name,null);assert.equal(r.rows[1].name,'Bob');assert.equal(r.rows[1].level,51);
 assert.equal(r.rows[1].inviter,'Ana');assert.equal(r.rows[1].orders,2);
 assert.equal((await load('invites',{from:'2026-06-01',to:'2026-06-01'})).total,1);
 assert.equal((await load('invites',{status:'qualified'})).total,1);
 await db.exec("INSERT INTO supporter_orders SELECT gen_random_uuid(),account_id,character_id,'pending',null,now(),200,null FROM supporter_orders CROSS JOIN generate_series(1,14)");
 const first=await load('payments'),second=await load('payments',{page:1});
 assert.equal(first.rows.length,20);assert.equal(second.rows.length,14);
 assert.equal(new Set([...first.rows,...second.rows].map(x=>x.order)).size,34);
 const defs=[{name:'Casaco',slot:'coat'},{name:'Poção',slot:'consumable'},{name:'Fruta',type:'akuma_no_mi'},{name:'Fragmento',kind:'akuma-fragment',slot:'consumable'}];
 assert.deepEqual(defs.map(describeItem).map(x=>x.group),['equipment','consumable','fruit','material']);
 const info=stockInfo({equipment:{coat:{def:0,id:'worn',plus:4}},warehouse:[{def:1,id:'bank',qty:7}],potions:5,manaPotions:3,materials:6},defs);
 assert.equal(info.equipment[0].plus,4);assert.equal(info.warehouse[0].quantity,7);assert.equal(info.potions,5);
 if(process.argv[2])await require('./guard.cjs')(db,id,defs,process.argv[2]);
 await db.close();console.log('OK • SQL, privilégios de entrada, paginação, datas e inventário');
})().catch(e=>{console.error(e);process.exitCode=1});
