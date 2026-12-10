import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {authDatabase} from './auth-support.mjs';
const require=createRequire(import.meta.url),P=require('../../prison-system.js');
async function actor(f:any){
 const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
 const c=await f.service.createCharacter(login.token,{name:'Pending '+randomUUID().slice(0,8),classId:'sword',factionId:'pirate'}),lease=await f.service.acquireControl(login.token,c.id);
 const read=()=>f.service.onlineState(login.token,c.id);
 const input=async(action:string,payload:any={})=>({requestId:randomUUID(),expectedVersion:(await read()).state.version,action,payload,control:{epoch:lease.epoch,token:lease.token}});
 const send=(v:any)=>f.service.command(login.token,c.id,v),doit=async(action:string,payload:any={})=>send(await input(action,payload));
 for(const action of ['items.initialize','world.initialize','battle.start'])await doit(action);
 return {c,read,input,send,doit};
}
async function seedPending(f:any,a:any,days:number){
 const now=await a.read(),today=P.dayAt(Date.now()),p=P.migrate({}).impelDown,requestId=randomUUID();
 Object.assign(p,{cleared:40,dailyCleared:40,dailyStart:1,day:today,claimed:Array.from({length:39},(_,i)=>i+1)});
 await f.pool.query('INSERT INTO mare_game.character_prison(character_id,state) VALUES($1,$2)',[a.c.id,JSON.stringify(p)]);
 await f.pool.query("INSERT INTO mare_game.character_commands(character_id,request_id,request_hash,result) VALUES($1,$2,repeat('a',64),'{}')",[a.c.id,requestId]);
 const dates=Array.from({length:days},(_,i)=>P.dayAt(Date.now()-(days-i)*86400000));
 await f.pool.query(`INSERT INTO mare_game.prison_floors(character_id,floor,spawn_id,request_id,monster,rules_hash,cycle_day)
  SELECT $1,40,d.spawn_id,$2,'cesar',$5,d.cycle_day FROM unnest($3::date[],$4::uuid[]) AS d(cycle_day,spawn_id)`,[a.c.id,requestId,dates,dates.map(()=>randomUUID()),now.battle.rulesHash]);
 return dates;
}

test('a migrated legacy reward disappears after its historical receipt is claimed',async()=>authDatabase(async f=>{
 const a=await actor(f),dates=await seedPending(f,a,1);const before=await a.read();assert.deepEqual(P.pendingFloors({impelDown:before.prison}),[40]);
 await a.doit('prison.claim',{floor:40});const after=await a.read();
 assert.deepEqual(P.pendingFloors({impelDown:after.prison}),[]);
 assert.equal(after.prison.pendingClaimsAuthoritative,true);assert.equal(after.prison.pendingClaims.length,0);
 assert(!after.prison.claimed.includes(40),'the historical claim does not consume a current-day reward');
 await assert.rejects(a.doit('prison.claim',{floor:40}),{code:'prison_milestone_unavailable'});
 const rows=(await f.pool.query(`SELECT to_char(cycle_day,'YYYY-MM-DD') AS "day" FROM mare_game.prison_milestones WHERE character_id=$1`,[a.c.id])).rows;
 assert.deepEqual(rows,[{day:dates[0]}]);
 const stored=(await f.pool.query('SELECT state FROM mare_game.character_prison WHERE character_id=$1',[a.c.id])).rows[0].state;
 assert(!Object.hasOwn(stored,'pendingClaims'));assert(!Object.hasOwn(stored,'pendingClaimsAuthoritative'));
}));

test('pending snapshots count more than 100 daily receipts and concurrent retry consumes only the earliest once',async()=>authDatabase(async f=>{
 const a=await actor(f),dates=await seedPending(f,a,125),before=await a.read();
 assert.equal(before.prison.pendingClaims.reduce((n:number,p:any)=>n+(p.quantity??1),0),125);
 assert.deepEqual(before.prison.pendingClaims,[{floor:40,day:dates[0],quantity:125}]);
 const input=await a.input('prison.claim',{floor:40}),results=await Promise.all([a.send(input),a.send(input)]);assert.deepEqual(results[0],results[1]);
 const after=await a.read();assert.deepEqual(after.prison.pendingClaims,[{floor:40,day:dates[1],quantity:124}]);
 const rows=(await f.pool.query(`SELECT to_char(cycle_day,'YYYY-MM-DD') AS "day" FROM mare_game.prison_milestones WHERE character_id=$1`,[a.c.id])).rows;
 assert.deepEqual(rows,[{day:dates[0]}]);
 assert.equal(after.originalInventory.inventory.filter((i:any)=>i.id.startsWith('impel-milestone-40-')).reduce((n:number,i:any)=>n+(i.qty??1),0),1);
}));
