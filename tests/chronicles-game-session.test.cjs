'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createSession}=require('../apps/account-client/game-session.js');
const id='11111111-1111-4111-8111-111111111111',encounterId='22222222-2222-4222-8222-222222222222',nonce='33333333-3333-4333-8333-333333333333';
const at='2026-12-10T12:00:00.000Z';
function fixture(initialStatus=null){
 const character={id,name:'Fixture',classId:'sword',factionId:'pirate'},commands=[],calls=[],saved=new Map();let sequence=0;
 const world={mapId:'lobby',area:null,position:{x:100,y:100},path:[],speed:0,direction:'front',serverNow:at,motionUntil:at};
 const online={state:{characterId:id,version:1,level:60,gold:'120',experience:'0'},sync:{protocol:2},party:{group:null,invites:[]},world,battle:{hp:100,area:null,mobs:[]},
  originalInventory:{forgeSeq:0,equipment:{},inventory:[{id:'stone',def:262,qty:2}]},chronicles:{catalog:[{id:'benn-beckman',poneglyphDef:262}],encounter:null,peers:[],serverNow:at}};
 function encounter(status){return {id:encounterId,guardianId:'benn-beckman',status,nonce,leaderId:id,members:[{id,name:'Fixture',level:60,ready:false,connected:true,hasPoneglyph:true,consumed:status!=='preparing',left:false}],rewards:null,durationMs:0};}
 function setStatus(status){
  online.chronicles={...online.chronicles,encounter:status?{...encounter(status),...(online.chronicles?.encounter||{}),status}:null};
  const inArena=status&&status!=='preparing';online.world={...world,mapId:inArena?'santuario-poneglyphs':'lobby',area:inArena?'santuario-poneglyphs':null};
  online.battle={hp:100,area:online.world.area,mobs:inArena?[{id:encounterId+':guardian',source:'chronicles',guardianId:'benn-beckman'}]:[],...(inArena?{chroniclesInstanceId:encounterId}:{})};
 }
 if(initialStatus){setStatus(initialStatus);if(initialStatus!=='preparing')online.originalInventory.inventory[0].qty=1;}
 const reply=body=>new Response(JSON.stringify(body),{status:200,headers:{'content-type':'application/json'}});
 const fetch=async(url,options={})=>{
  calls.push({url,method:options.method||'GET'});
  if(url==='/v1/me')return reply({character});
  if(url==='/v1/auth/csrf')return reply({csrfToken:'fixture-csrf'});
  if(url===`/v1/characters/${id}/control`){assert.equal(options.headers['x-csrf-token'],'fixture-csrf');return reply({epoch:1,token:'A'.repeat(43)});}
  if(url===`/v1/characters/${id}/online-state`)return reply(online);
  if(url===`/v1/characters/${id}/frame`)return reply({protocol:2,characterId:id,version:online.state.version,serverNow:at,world:online.world,battle:online.battle,lobby:null,partyMotion:{group:null},chronicles:online.chronicles});
  if(url===`/v1/characters/${id}/commands`){
   assert.equal(options.method,'POST');assert.equal(options.headers['x-csrf-token'],'fixture-csrf');
   const command=JSON.parse(options.body);commands.push(command);assert.equal(command.action,'chronicles.execute');
   const p=command.payload;
   if(p.op==='prepare')setStatus('preparing');
   if(p.op==='ready'){assert.equal(p.nonce,nonce);online.chronicles.encounter.members[0].ready=p.ready;}
   if(p.op==='start'){assert.equal(p.nonce,nonce);setStatus('active');online.originalInventory.inventory[0].qty--;}
   if(p.op==='leave'||p.op==='return')setStatus(null);
   online.state.version++;return reply({requestId:command.requestId,action:command.action,state:online.state,chronicles:online.chronicles});
  }
  throw Error('Unexpected HTTP boundary: '+url);
 };
 const client=createSession({fetch,storage:{getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)},uuid:()=>`44444444-4444-4444-8444-${String(++sequence).padStart(12,'0')}`,now:()=>Date.parse(at),monotonic:()=>0});
 return {client,online,commands,calls,setStatus,async load(){await client.load();await client.acquire();return client;}};
}

test('The real session accepts all Chronicles operations and sends their strict payloads through HTTP',async()=>{
 const f=fixture(),client=await f.load();
 await client.command('chronicles.execute',{op:'prepare',guardianId:'benn-beckman'});
 assert.equal(client.data.online.chronicles.encounter.status,'preparing');assert.equal(client.data.online.originalInventory.inventory[0].qty,2);
 await client.command('chronicles.execute',{op:'ready',nonce,ready:true});
 assert.equal(client.data.online.chronicles.encounter.members[0].ready,true);
 await client.command('chronicles.execute',{op:'leave'});assert.equal(client.data.online.chronicles.encounter,null);assert.equal(client.data.online.originalInventory.inventory[0].qty,2);
 await client.command('chronicles.execute',{op:'prepare',guardianId:'benn-beckman'});
 await client.command('chronicles.execute',{op:'ready',nonce,ready:true});
 await client.command('chronicles.execute',{op:'start',nonce});
 assert.equal(client.data.online.world.mapId,'santuario-poneglyphs');assert.equal(client.data.online.battle.chroniclesInstanceId,encounterId);assert.equal(client.data.online.originalInventory.inventory[0].qty,1);
 f.setStatus('won');await client.read(true);await client.command('chronicles.execute',{op:'return'});
 assert.equal(client.data.online.chronicles.encounter,null);assert.equal(client.data.online.world.mapId,'lobby');assert.equal(client.data.online.battle.chroniclesInstanceId,undefined);assert.deepEqual(client.data.online.battle.mobs,[]);assert.equal(client.data.online.originalInventory.inventory[0].qty,1);
 assert.deepEqual(f.commands.map(c=>c.payload.op),['prepare','ready','leave','prepare','ready','start','return']);
 for(const c of f.commands){assert.deepEqual(c.control,{epoch:1,token:'A'.repeat(43)});assert.match(c.requestId,/^[0-9a-f-]{36}$/);assert(Number.isSafeInteger(c.expectedVersion));}
 assert.deepEqual(f.commands[0].payload,{op:'prepare',guardianId:'benn-beckman'});assert.deepEqual(f.commands[5].payload,{op:'start',nonce});
});

test('The real frame reader updates Chronicles preparation, peers, terminal rewards, and cleared encounters without a full read',async()=>{
 const f=fixture(),client=await f.load(),fullReads=()=>f.calls.filter(c=>c.url.endsWith('/online-state')).length;
 const baseline=fullReads();
 for(const status of ['preparing','active','won','lost','abandoned']){
  f.setStatus(status);f.online.chronicles.encounter.members[0].ready=true;
  f.online.chronicles.peers=status==='active'?[{id:'peer',connected:true,instanceId:encounterId,world:{mapId:'santuario-poneglyphs'}}]:[];
  f.online.chronicles.encounter.rewards=status==='won'?{eligible:true,xp:'1000',berry:'20000',drops:[{defIndex:269,name:'Material',qty:1,mailbox:true}]}:null;
  await client.readFrame();assert.deepEqual(client.data.online.chronicles,f.online.chronicles);assert.equal(fullReads(),baseline);
 }
 f.setStatus(null);await client.readFrame();assert.equal(client.data.online.chronicles.encounter,null);assert.equal(client.data.online.battle.chroniclesInstanceId,undefined);assert.equal(client.data.online.world.mapId,'lobby');
 f.online.chronicles=null;await client.readFrame();assert.equal(client.data.online.chronicles,null,'an absent event snapshot clears a previous projection');
 assert.equal(fullReads(),baseline);assert.equal(f.commands.length,0);
});

test('Loading and refreshing an active Chronicles encounter never submits another start or consumes another key',async()=>{
 const f=fixture('active'),client=await f.load();
 for(const read of [()=>client.readFrame(),()=>client.read(true),()=>client.load()]){
  await read();assert.equal(client.data.online.chronicles.encounter.id,encounterId);assert.equal(client.data.online.battle.chroniclesInstanceId,encounterId);assert.equal(client.data.online.originalInventory.inventory[0].qty,1);
 }
 assert.equal(f.commands.length,0);assert.equal(client.pending,null);
});

test('Malformed Chronicles intents are rejected by the real session before any command HTTP request',async()=>{
 const f=fixture(),client=await f.load();
 for(const payload of [
  {op:'prepare',guardianId:'unknown'},{op:'prepare',guardianId:'benn-beckman',damage:999},
  {op:'ready',nonce,ready:'true'},{op:'ready',nonce:'invalid',ready:true},{op:'ready',nonce,ready:true,extra:1},
  {op:'start',nonce,guardianId:'benn-beckman'},{op:'start'},
  {op:'leave',nonce},{op:'return',hp:100},{op:'claim'},
 ])await assert.rejects(client.command('chronicles.execute',payload),{code:'invalid_intent'});
 assert.equal(f.commands.length,0);assert.equal(client.pending,null);
});
