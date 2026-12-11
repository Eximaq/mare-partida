'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createSession,validIntent}=require('../apps/account-client/game-session.js');
const id='11111111-1111-4111-8111-111111111111',fruitId='akuma_supa_supa';
function fixture(fail=false){
 const character={id,name:'Despertar',classId:'sword',factionId:'pirate'},commands=[],saved=new Map();let reads=0;
 const online={state:{characterId:id,version:7,level:1,gold:'25000',experience:'0'},reservedItemIds:[],fruits:{rulesetId:'original-fruits-v1',registered:[],awakening:{version:1,tiers:{},available:true}},originalInventory:{inventory:[{id:'base'},{id:'copy-1'},{id:'copy-2'},{id:'essence',qty:1}],equipment:{}}};
 const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
 const fetch=async(url,options={})=>{
  if(url==='/v1/me')return reply({character});if(url==='/v1/auth/csrf')return reply({csrfToken:'csrf-fixture'});
  if(url===`/v1/characters/${id}/control`)return reply({epoch:1,token:'A'.repeat(43)});
  if(url===`/v1/characters/${id}/online-state`){reads++;return reply(online);}
  if(url===`/v1/characters/${id}/commands`){
   assert.equal(options.method,'POST');assert.equal(options.headers['x-csrf-token'],'csrf-fixture');const command=JSON.parse(options.body);commands.push(command);
   if(fail){online.reservedItemIds=['copy-1'];return reply({error:'fruit_awakening_requirements'},409);}
   online.state={...online.state,version:8,gold:'0'};online.fruits.awakening.tiers[fruitId]=2;online.originalInventory.inventory=[{id:'base'}];
   return reply({requestId:command.requestId,action:command.action,state:online.state});
  }
  throw Error('Unexpected HTTP boundary: '+url);
 };
 const client=createSession({fetch,storage:{getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)},uuid:()=> '22222222-2222-4222-8222-222222222222'});
 return {client,commands,get reads(){return reads;},async load(){await client.load();await client.acquire();return client;}};
}
test('awakening intent accepts only the identity and expected current tier from 1 to 4',()=>{
 for(const expectedTier of [1,2,3,4])assert.equal(validIntent('fruit.awaken',{fruitId,expectedTier}),true);
 for(const payload of [null,[],{}, {fruitId}, {fruitId,expectedTier:0},{fruitId,expectedTier:5},{fruitId,expectedTier:1.5},{fruitId,expectedTier:'1'},{fruitId:'unknown',expectedTier:1},...['cost','berry','tier','damage','ownerId','copies','essence'].map(key=>({fruitId,expectedTier:1,[key]:0}))])assert.equal(validIntent('fruit.awaken',payload),false);
});
test('the real session sends awakening with authority envelope and reconciles the server tier and consumed stock',async()=>{
 const f=fixture(),client=await f.load(),reads=f.reads;await client.command('fruit.awaken',{fruitId,expectedTier:1});
 assert.equal(f.commands.length,1);assert.deepEqual(f.commands[0],{requestId:'22222222-2222-4222-8222-222222222222',expectedVersion:7,action:'fruit.awaken',payload:{fruitId,expectedTier:1},control:{epoch:1,token:'A'.repeat(43)}});
 assert(f.reads>reads);assert.equal(client.data.online.state.gold,'0');assert.equal(client.data.online.fruits.awakening.tiers[fruitId],2);assert.deepEqual(client.data.online.originalInventory.inventory,[{id:'base'}]);assert.equal(client.pending,null);
});
test('the real session refreshes reservations after rejected awakening and never submits forged prices',async()=>{
 const f=fixture(true),client=await f.load();await assert.rejects(client.command('fruit.awaken',{fruitId,expectedTier:1,cost:0}),{code:'invalid_intent'});assert.equal(f.commands.length,0);const reads=f.reads;
 await assert.rejects(client.command('fruit.awaken',{fruitId,expectedTier:1}),{code:'fruit_awakening_requirements'});assert(f.reads>reads);assert.deepEqual(client.data.online.reservedItemIds,['copy-1']);assert.equal(client.data.online.fruits.awakening.tiers[fruitId],undefined);assert.equal(client.data.online.state.gold,'25000');assert.equal(client.pending,null);
});
