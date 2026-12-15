// Exercise the read half of the assembled production adapter against the SQL fixture.
// Only external dependencies are substituted. Never connect a test to a live server.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {z}=require('zod');
module.exports=async function guard(db,id,defs,file){
 const source=fs.readFileSync(file,'utf8');
 assert(source.includes('function newItem('));
 const read=source.slice(0,source.indexOf('function newItem('))
   .replace(/^(import |const (require|forge|hakiSystem) = ).*$/gm,'').replace(/\bexport /g,'');
 class AuthFault extends Error{constructor(status,message){super(message);this.status=status}}
 const env={
   AuthFault,z,navigatorBoots:3,getGameCatalog:()=>({items:defs}),
   staffKairosekiQuantity:z.number(),staffBossId:z.string(),staffEventKind:z.string(),
   canManageEconomy:async(_,a)=>a===id(104)||a===id(101),
   reservedInventoryItems:async()=>new Set(['reserved']),
   readOriginalInventory:async()=>({inventory:[
      {id:'reserved',def:0},{id:id(999),def:1},{id:'locked',def:0,locked:true},{id:'free',def:1}
   ],warehouse:[{id:'stored',def:2}],equipment:{coat:{id:'coat',def:0}}})
 };
 const {staffLookup,staffDirectory,staffDirectorySchema}=vm.runInNewContext(read+
    '\n;({staffLookup,staffDirectory,staffDirectorySchema})',env);
 await db.exec(`
 CREATE TABLE staff_actions(id int);
 CREATE TABLE account_staff_roles(account_id uuid,rank text);
 INSERT INTO account_staff_roles VALUES ('${id(101)}','ADM'),('${id(102)}','MOD'),('${id(103)}','DEV'),('${id(104)}','DEV');
 CREATE TABLE accounts(id uuid,auth_epoch int);
 INSERT INTO accounts SELECT account_id,1 FROM characters;
 CREATE TABLE staff_suspensions(account_id uuid,until_at timestamptz);
 INSERT INTO staff_suspensions VALUES ('${id(10)}','infinity');
 CREATE TABLE character_control(character_id uuid,session_id uuid,expires_at timestamptz);
 INSERT INTO character_control VALUES ('${id(2)}','${id(888)}','infinity');
 CREATE TABLE app_sessions(id uuid,kind text,revoked_at timestamptz,account_epoch int,expires_at timestamptz,idle_expires_at timestamptz,provider_valid_until timestamptz);
 INSERT INTO app_sessions VALUES ('${id(888)}','play',null,1,'infinity','infinity','infinity');
 CREATE TABLE character_battles(character_id uuid,simulation jsonb);
 CREATE TABLE account_kairoseki(account_id uuid,vip_until timestamptz);
 CREATE TABLE supporter_pack_items(item_id uuid);
 INSERT INTO supporter_pack_items VALUES ('${id(999)}');
 `);
 const directory=(actor,input)=>staffDirectory(db,id(actor),staffDirectorySchema.parse(input));
 assert(!staffDirectorySchema.safeParse({report:'payments',viewer:'DEV'}).success);
 for(const report of ['invites','payments']){
    for(const actor of [100,101,102,103])await assert.rejects(directory(actor,{report}),{status:403});
    assert((await directory(104,{report})).total>0);
 }
 const {overview}=await directory(104,{overview:true});
 assert.equal(overview.total,3);assert.equal(overview.online,1);assert.equal(overview.restricted,1);
 assert.equal(overview.reports,true);assert.equal(overview.items[3].sendable,false);
 assert.equal((await directory(102,{overview:true})).overview.items.length,0);
 assert.equal((await directory(103,{overview:true})).overview.reports,false);
 assert.equal((await directory(104,{status:'restricted'})).players[0].name,'Ana');
 assert.equal((await directory(104,{onlineOnly:true})).players[0].name,'Bob');
 assert.equal((await directory(104,{status:'offline'})).players[0].name,'Cris');
 const p=await staffLookup(db,id(104),'Bob');
 assert.deepEqual(Array.from(p.player.inventory,x=>x.protected),[true,true,true,false]);
 assert.equal(p.player.stock.warehouse[0].id,'stored');assert.equal(p.player.stock.equipment[0].id,'coat');
 assert.equal((await staffLookup(db,id(102),'Bob')).player.stock,null);
 console.log('OK • diretório, perfis, permissões DEV/economia, ADM, MOD e sem cargo');
};
