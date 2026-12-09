import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
const require = createRequire(import.meta.url);
const { createSession } = require("../../apps/account-client/game-session.js");
const cosmeticsCatalog = require("../../cosmetics.js");
const id = "11111111-1111-4111-8111-111111111111";
function fixture(options:any={}) {
  let version = 0,
    fail = false;
  let renewalStatus=200, acquisitionStatus=200, stateStatus=200;
  let cosmetics=options.withCosmetics?cosmeticsCatalog.normalize():undefined;
  const requests: any[] = [],
    storage = new Map();
  const snapshot = () => ({
    ...(options.frameSupport?{sync:{protocol:1}}:{}),
    ...(cosmetics?{cosmetics}:{}),
    state: { characterId: id, version, level: 1, experience: "20", gold: "8" },
    progression: { xpIntoLevel: "20", xpForNextLevel: "80" },
    journey: { started: true },
    hunt: { status: "claimed" },
    combat: { status: "available" },
    attributes: {
      allocated: {
        strength: 0,
        dexterity: 0,
        vitality: 0,
        intelligence: 0,
        spirit: 0,
      },
      available: 0,
    },
    inventory: { items: [], equipped: { weapon: null, armor: null } },
    itemCatalog: [],
  });
  const client = createSession({
    ...options,
    uuid: randomUUID,
    storage: {
      getItem: (k: string) => storage.get(k),
      setItem: (k: string, v: string) => storage.set(k, v),
      removeItem: (k: string) => storage.delete(k),
    },
    fetch: async (path: string, o: any = {}) => {
      requests.push({ path, ...o });
      if (path === "/v1/me")
        return Response.json({
          account: { id: "a" },
          character: {
            id,
            name: "Fixture",
            classId: "sword",
            factionId: "pirate",
          },
        });
      if (path === "/v1/auth/csrf")
        return Response.json({ csrfToken: "fixture" });
      if (path.endsWith("/online-state")) return stateStatus===200?Response.json(snapshot()):Response.json({error:"unavailable"},{status:stateStatus});
      if(path.endsWith('/frame'))return Response.json({protocol:1,characterId:id,version,serverNow:new Date().toISOString(),simulationAgeMs:40,world:null,battle:null,lobby:{players:[]},party:{group:null,invites:[]},...(options.framePatch||{})});
      if(path.endsWith('/control/renew'))return renewalStatus===200?Response.json({epoch:1}):Response.json({error:renewalStatus===409?'control_conflict':'unavailable'},{status:renewalStatus});
      if (path.endsWith("/control"))
        return acquisitionStatus===200?Response.json({ epoch: 1, token: "x".repeat(43) }):Response.json({error:'control_conflict'},{status:409});
      if (path.endsWith("/commands")) {
        if (fail) throw new Error("lost reply");
        const intent=JSON.parse(o.body);
        if(cosmetics&&intent.action.startsWith('cosmetics.')){
          const updated=cosmeticsCatalog.execute(cosmetics,intent.action,intent.payload);
          if(JSON.stringify(updated)!==JSON.stringify(cosmetics))version++;
          cosmetics=updated;
        }else version++;
        return Response.json({});
      }
      if (path === "/v1/auth/logout")
        return new Response(null, { status: 204 });
      throw new Error(path);
    },
  });
  return {
    client,
    requests,
    storage,
    stateStatus:(status:number)=>{stateStatus=status;},
    controlStatus:(renewal:number,acquisition=200)=>{renewalStatus=renewal;acquisitionStatus=acquisition;},
    fail: () => {
      fail = true;
    },
    recover: () => {
      fail = false;
    },
  };
}
test("game session owns identity and economic commands; it stores only intent and never auth credentials", async () => {
  const f = fixture();
  await f.client.load();
  assert.equal(f.client.data.character.id, id);
  assert.equal(f.client.data.online.state.gold, "8");
  await f.client.acquire();
  await f.client.command("journey.begin", {});
  assert.equal(f.client.data.online.state.version, 1);
  const c = f.requests.find((r) => r.path.endsWith("/commands"));
  const body = JSON.parse(c.body);
  assert.equal(body.expectedVersion, 0);
  assert.equal(body.payload.accountId, undefined);
  assert.equal(f.storage.size, 0);
});

test('crew identity edits reach the server as separate intents without client-supplied price or ownership', async () => {
  const f=fixture();await f.client.load();await f.client.acquire();
  await f.client.command('crew.rename',{name:'Maré do Horizonte'});
  await f.client.command('crew.flag',{flag:'31'.repeat(512)});
  const sent=f.requests.filter(r=>r.path.endsWith('/commands')).map(r=>JSON.parse(r.body));
  assert.deepEqual(sent.map(({action,payload})=>({action,payload})),[
    {action:'crew.rename',payload:{name:'Maré do Horizonte'}},
    {action:'crew.flag',payload:{flag:'31'.repeat(512)}},
  ]);
  assert.notEqual(sent[0].requestId,sent[1].requestId);
  assert.equal(f.storage.size,0);
});

test('crew identity edits reject injected costs, ownership, tags and malformed flags before any request', async () => {
  const f=fixture();await f.client.load();await f.client.acquire();
  const invalid:[string,object][]=[
    ['crew.rename',{name:'Tripulação',cost:0}],
    ['crew.rename',{name:'Tripulação',crewId:id}],
    ['crew.rename',{name:'Tripulação',tag:'NOV'}],
    ['crew.rename',{name:'  '}],
    ['crew.flag',{flag:'3'.repeat(1023)}],
    ['crew.flag',{flag:'g'.repeat(1024)}],
    ['crew.flag',{flag:'3'.repeat(1024),cost:0}],
  ];
  for(const [action,payload] of invalid)await assert.rejects(f.client.command(action,payload),{code:'invalid_intent'});
  assert.equal(f.requests.filter(r=>r.path.endsWith('/commands')).length,0);
  assert.equal(f.storage.size,0);
});

test('combat dispatches immediately and still serializes pending intents',async()=>{
 const f=fixture();await f.client.load();await f.client.acquire();
 f.client.setCombatPreparation?.(()=>new Promise(()=>{}));
 const attack=f.client.command('battle.auto',{enabled:true});
 assert.equal(f.client.pending?.action,'battle.auto');
 await assert.rejects(f.client.command('world.move',{x:500,y:350}),{code:'pending_command'});
 await attack;
 await f.client.command('world.move',{x:500,y:350});
 const sent=f.requests.filter(r=>r.path.endsWith('/commands')).map(r=>JSON.parse(r.body));
 assert.deepEqual(sent.map(i=>i.action),['battle.auto','world.move']);
 assert.equal(sent[1].expectedVersion,sent[0].expectedVersion+1);
});

test('cosmetics refresh the owned collection and slots through the online session',async()=>{
  const f=fixture({withCosmetics:true});
  await f.client.load();await f.client.acquire();
  const before=f.client.data.online,hat='east-blue-hat';
  await assert.rejects(f.client.command('cosmetics.equip',{cosmeticId:hat,attack:999}),{code:'invalid_intent'});
  await assert.rejects(f.client.command('cosmetics.unequip',{slot:'ring'}),{code:'invalid_intent'});
  await f.client.command('cosmetics.claim-demo');
  assert.equal(f.client.data.online.cosmetics.owned.length,4);
  await f.client.command('cosmetics.equip',{cosmeticId:hat});
  assert.deepEqual(f.client.data.online.cosmetics.equipped,{head:hat});
  await f.client.command('cosmetics.unequip',{slot:'head'});
  assert.deepEqual(f.client.data.online.cosmetics.equipped,{});
  assert.deepEqual(f.client.data.online.inventory,before.inventory);
  assert.equal(f.client.data.online.state.gold,before.state.gold);
  const claimedVersion=f.client.data.online.state.version;
  await f.client.command('cosmetics.claim-demo');
  assert.equal(f.client.data.online.state.version,claimedVersion);
  assert.equal(f.requests.filter(r=>r.path.endsWith('/online-state')).length,5);
  assert.equal(f.requests.filter(r=>r.path.endsWith('/commands')).length,4);
});

test('commands reuse identity and short-lived memory CSRF instead of serial redundant reads',async()=>{
 const f=fixture();await f.client.load();await f.client.acquire();
 await f.client.command('world.move',{x:100,y:100});await f.client.command('world.stop',{});
 assert.equal(f.requests.filter(r=>r.path==='/v1/me').length,1);
 assert.equal(f.requests.filter(r=>r.path==='/v1/auth/csrf').length,1);
 assert.equal(f.requests.filter(r=>r.path.endsWith('/online-state')).length,3);
 assert.equal(f.storage.size,0);
});

test('CSRF cache is single-flight, expires, clears on rejection/logout and never retries mutations',async()=>{
 let time=0,csrfReads=0,posts=0,status=200;
 const c=createSession({now:()=>time,storage:{removeItem(){},getItem(){return null;}},fetch:async(path:string)=>{
  if(path==='/v1/auth/csrf'){csrfReads++;return Response.json({csrfToken:'fixture'});}
  posts++;return status===200?Response.json({}):Response.json({error:status===403?'csrf_rejected':'session_expired'},{status});
 }});
 await Promise.all([c.api('/test',{}),c.api('/test',{})]);assert.equal(csrfReads,1);
 time=30001;await c.api('/test',{});assert.equal(csrfReads,2);
 status=403;await assert.rejects(c.api('/test',{}));assert.equal(posts,4);
 status=200;await c.api('/test',{});assert.equal(csrfReads,3);
 status=401;await assert.rejects(c.api('/test',{}));status=200;
 await c.api('/test',{});assert.equal(csrfReads,4);
 await c.logout();await c.api('/test',{});assert.equal(csrfReads,5);
 await c.api('/v1/auth/rotate',{});await c.api('/test',{});assert.equal(csrfReads,6);
});

test('identity changes still refresh the character metadata used by talents and faction UI',async()=>{
 const f=fixture();await f.client.load();await f.client.acquire();
 await f.client.command('profile.change-class',{itemId:'ade6aa14-4444-4444-8444-444444444444',classId:'brawler'});
 assert.equal(f.requests.filter(r=>r.path==='/v1/me').length,2);
});

test('expired controller resumes without takeover and concurrent renewal shares one attempt',async()=>{
 const f=fixture();await f.client.load();await f.client.acquire();f.controlStatus(409);
 await Promise.all([f.client.renew(),f.client.renew()]);
 assert.equal(f.client.controlled,true);
 assert.equal(f.requests.filter(r=>r.path.endsWith('/control/renew')).length,1);
 const claims=f.requests.filter(r=>r.path.endsWith('/control'));
 assert.equal(claims.length,2);assert.deepEqual(JSON.parse(claims[1].body),{});
});
test('resumption never displaces a valid controller and transient errors retain the renewal handle',async()=>{
 const f=fixture();await f.client.load();await f.client.acquire();f.controlStatus(503);
 await assert.rejects(f.client.renew());assert.equal(f.client.controlled,true);
 assert.equal(f.requests.filter(r=>r.path.endsWith('/control')).length,1);
 f.controlStatus(409,409);await assert.rejects(f.client.renew());assert.equal(f.client.controlled,false);
 f.controlStatus(200,200);await f.client.renew();assert.equal(f.client.controlled,true);
 assert.ok(f.requests.filter(r=>r.path.endsWith('/control')).every(r=>JSON.stringify(JSON.parse(r.body))==='{}'));
});
test("lost replies are reconciled using the original intent and release the session lock", {timeout:5000}, async () => {
  const f=fixture();
  await f.client.load();
  await f.client.acquire();
  f.fail();
  const result=f.client.command("combat.begin",{});
  await new Promise(resolve=>setTimeout(resolve,50));
  assert.equal(f.client.available,false);
  const saved=JSON.parse([...f.storage.values()][0]);
  assert.equal(JSON.stringify(saved).includes("token"),false);
  await assert.rejects(f.client.command("state.sync",{}),{code:"pending_command"});
  f.recover();
  await Promise.all([result,new Promise(resolve=>setTimeout(resolve,700))]);
  const calls=f.requests.filter(r=>r.path.endsWith("/commands")).map(r=>JSON.parse(r.body));
  assert.equal(calls.length,2);
  assert.deepEqual(calls[0],calls[1]);
  assert.equal(f.client.available,true);
  assert.equal(f.storage.size,0);
  await f.client.command("state.sync",{});
});

test("a confirmed receipt survives a failed snapshot refresh without replay", async () => {
  const f=fixture();
  await f.client.load();
  await f.client.acquire();
  f.stateStatus(503);
  await f.client.command("combat.begin",{});
  assert.equal(f.client.pending,null);
  assert.equal(f.storage.size,0);
  assert.equal(f.client.available,false);
  f.stateStatus(200);
  await f.client.read();
  assert.equal(f.client.data.online.state.version,1);
  assert.equal(f.requests.filter(r=>r.path.endsWith("/commands")).length,1);
});

test("party playback keeps short swings and respects the original direction and weapon visibility", () => {
  const {createPeerAttackPresentation}=require("../../apps/account-client/game-ui.js");
  const step=createPeerAttackPresentation();
  const timestamp=(ms:number)=>new Date(1_000_000+ms).toISOString();
  step.update([],timestamp(0),0);
  const melee={startedAt:1_000_100,duration:.5,direction:"left",weaponless:false};
  step.update([melee],timestamp(750),750);
  assert.equal(step.sample(900),null);
  assert.deepEqual(step.sample(1000),{...melee,elapsed:.05});
  step.update([melee],timestamp(1100),1100);
  assert.equal(step.sample(1150).elapsed,.2);
  assert.equal(step.sample(1450),null);
  const power={startedAt:1_000_800,duration:.4,direction:"back",weaponless:true};
  step.update([melee,power],timestamp(1500),1500);
  assert.deepEqual(step.sample(1750),{...power,elapsed:.1});
  step.update([],timestamp(1800),1800);
  assert.equal(step.sample(1800),null);
});
test("session rejects client authority payloads and logout drops character and control", async () => {
  const f = fixture();
  await f.client.load();
  await f.client.acquire();
  await assert.rejects(
    f.client.command("inventory.buy", {
      itemId: "dock-scrap-v1",
      quantity: 1,
      price: 0,
    }),
  );
  await f.client.logout();
  assert.equal(f.client.data, null);
  assert.equal(f.client.controlled, false);
});

test("game projection removes offline starter rewards and uses only server HP, XP, gold and points", () => {
  const { project, derived } = require("../../apps/account-client/game-ui.js");
  const base = {
    name: "Local",
    gold: 120,
    potions: 4,
    materials: 3,
    inventory: [{ def: 8 }],
    equipment: { weapon: { def: 0 } },
    attributes: { strength: 999 },
    stats: { kills: 999 },
  };
  const fighter = {
    maxHp: 38,
    attackMin: 13,
    attackMax: 17,
    armor: 1,
    cooldownMs: 1860,
    total: {
      strength: 15,
      dexterity: 14,
      vitality: 9,
      intelligence: 6,
      spirit: 6,
    },
  };
  const data = {
    character: { id, name: "Online", classId: "sword", factionId: "pirate" },
    online: {
      state: { level: 2, experience: "80", gold: "8" },
      progression: { xpIntoLevel: "0", xpForNextLevel: "105" },
      attributes: {
        available: 5,
        allocated: {
          strength: 0,
          dexterity: 0,
          vitality: 0,
          intelligence: 0,
          spirit: 0,
        },
      },
      combatPreview: fighter,
      combat: {
        status: "active",
        encounterId: "fixture",
        fighter,
        playerHp: 7,
      },
    },
  };
  const g = project(base, data);
  assert.equal(g.name, "Online");
  assert.equal(g.gold, 8);
  assert.equal(g.hp, 7);
  assert.equal(g.potions, 0);
  assert.equal(g.materials, 0);
  assert.deepEqual(g.inventory, []);
  assert.equal(g.equipment.weapon, null);
  assert.equal(g.attributePoints, 5);
  assert.equal(g.stats.kills, 0);
  assert.equal(base.gold, 120);
  assert.equal(derived({ maxHP: 999 }, data).maxHP, 38);
});


test('network meter times existing state reads, ages failed reads and clears on logout',async()=>{
 let clock=0;const f=fixture({monotonic:()=>clock+=25});
 assert.deepEqual(f.client.network,{rttMs:null,headersMs:null,bodyMs:null,serverMs:null,simulationAgeMs:null,ageMs:null,intervalMs:null});
 await f.client.load();assert.equal(f.client.network.rttMs,50);
 assert.equal(f.requests.length,2,'meter sends no requests');
 clock+=750;await f.client.read(true);assert.ok(f.client.network.intervalMs>=750);
 const measured=f.client.network;measured.rttMs=999;assert.equal(f.client.network.rttMs,50,'read-only copy');
 clock+=6000;f.stateStatus(503);await assert.rejects(f.client.read(true));assert.equal(f.client.available,false);assert.ok(f.client.network.ageMs>=6000);assert.equal(f.client.network.rttMs,50);
 await f.client.logout();assert.deepEqual(f.client.network,{rttMs:null,headersMs:null,bodyMs:null,serverMs:null,simulationAgeMs:null,ageMs:null,intervalMs:null});
});


test('compact reads preserve static state, fall back on changed version and ignore forged identity',async()=>{
 const f=fixture({frameSupport:true});await f.client.load();const inventory=f.client.data.online.inventory;
 await f.client.readFrame();assert.equal(f.client.data.online.inventory,inventory);assert.equal(f.requests.filter(r=>r.path.endsWith('/online-state')).length,1);
 await f.client.acquire();await f.client.command('world.stop');await f.client.readFrame();assert.equal(f.client.data.online.state.version,1);
 const bad=fixture({frameSupport:true,framePatch:{characterId:'forged'}});await bad.client.load();await assert.rejects(bad.client.readFrame(),{code:'invalid_server_state'});assert.equal(bad.client.available,false);
 const changed=fixture({frameSupport:true,framePatch:{version:99}});await changed.client.load();await changed.client.readFrame();assert.equal(changed.requests.filter(r=>r.path.endsWith('/online-state')).length,2);
 const old=fixture();await old.client.load();await old.client.readFrame();assert.equal(old.requests.filter(r=>r.path.endsWith('/frame')).length,0,'older server remains supported');
});

test('compact reads deliver public event changes without a character command or full refresh',async()=>{
 const opening={serverNow:1000,items:[{id:'weekly-boss:fixture',title:'Akainu',destination:'weekly-boss',openedAt:1000,expiresAt:11000}],badges:{weeklyBoss:1,swordEvent:0,godValley:0,kingdomWar:0}};
 const framePatch:any={eventAnnouncements:opening},f=fixture({frameSupport:true,framePatch});
 await f.client.load();await f.client.readFrame();
 assert.deepEqual(f.client.data.online.eventAnnouncements,opening);
 const closed={serverNow:11000,items:[],badges:{weeklyBoss:0,swordEvent:0,godValley:0,kingdomWar:0}};
 framePatch.eventAnnouncements=closed;await f.client.readFrame();
 assert.deepEqual(f.client.data.online.eventAnnouncements,closed);
 assert.equal(f.requests.filter(r=>r.path.endsWith('/online-state')).length,1);
 assert.equal(f.requests.filter(r=>r.path.endsWith('/commands')).length,0);
});

test('Party motion preserves public metadata and requires full refresh on roster changes',()=>{
 const {mergePartyMotion}=require('../../apps/account-client/game-session.js');
 const full={group:{id:'g',leaderId:'a',members:[{id:'a',name:'Captain',maxHp:100,appearance96:{hair:'fixture'}}]},invites:[{id:'invitation'}]};
 const merged=mergePartyMotion(full,{group:{id:'g',leaderId:'a',members:[{id:'a',hp:80,connected:true,world:null}],activity:null}});
 assert.equal(merged.group.members[0].hp,80);assert.equal(merged.group.members[0].name,'Captain');assert.equal(merged.invites,full.invites);assert.equal((full.group.members[0] as any).hp,undefined);
 assert.equal(mergePartyMotion(full,{group:{id:'g',members:[{id:'other'}]}}),null);
 assert.equal(mergePartyMotion(full,{group:null}),null);
});
test('an older failed read cannot undo a newer successful connection; authentication failure still closes it',async()=>{
 const pending:Array<{resolve:(value:Response)=>void;reject:(reason:Error)=>void}>=[];
 const c=createSession({storage:{getItem(){return null;},removeItem(){}},fetch:async(path:string)=>path==='/v1/me'?Response.json({character:{id,name:'Fixture',classId:'sword',factionId:'pirate'}}):new Promise<Response>((resolve,reject)=>pending.push({resolve,reject}))});
 const snapshot=(version:number)=>Response.json({state:{characterId:id,version,level:1,experience:'0',gold:'0'}});
 const load=c.load();await new Promise(r=>setImmediate(r));pending[0]!.resolve(snapshot(0));await load;
 const stale=c.read(true),denied=assert.rejects(stale,/offline/),fresh=c.read(true);pending[2]!.resolve(snapshot(2));await fresh;
 pending[1]!.reject(new Error('offline'));await denied;
 assert.equal(c.available,true,'late network error must not hide newer authorized state');assert.equal(c.data.online.state.version,2);
 const oldAuth=c.read(true),rejected=assert.rejects(oldAuth,{status:401}),latest=c.read(true);pending[4]!.resolve(snapshot(3));await latest;
 pending[3]!.resolve(Response.json({error:'session_expired'},{status:401}));await rejected;
 assert.equal(c.available,false,'401 remains fail-closed even when responses are reordered');assert.equal(c.data,null);
});

test('background hunting uses only a lease heartbeat and one authoritative refresh on return', async () => {
  const {createGameRefresh}=require("../../apps/account-client/game-ui.js");
  let time=0, hidden=false;
  let finish:()=>void=()=>assert.fail("heartbeat was not started");
  const calls:Array<string|boolean>=[];
  const client={
    controlled:true, available:true, busy:false,
    data:{online:{battle:{area:'beach'},sync:{protocol:2,backgroundPresence:true}}},
    async read(){calls.push('snapshot');},
    async readFrame(){calls.push('frame');},
    renew(background:boolean){calls.push(background);return background ? new Promise<void>(resolve=>{finish=resolve;}) : Promise.resolve();}
  };
  const refresh=createGameRefresh(client,{hidden:()=>hidden,now:()=>time,onError:assert.fail});
  client.busy=true;
  hidden=true;
  const hiding=refresh.visibilityChanged();
  assert.deepEqual(calls,[true]);
  time=35000;
  void refresh.poll();
  assert.deepEqual(calls,[true], 'one heartbeat in flight');
  client.busy=false;
  hidden=false;
  const showing=refresh.visibilityChanged();
  finish();
  await Promise.all([hiding,showing]);
  assert.deepEqual(calls,[true,false,'snapshot'], 'foreground refresh waits for the hidden request and runs once');
  time+=800;
  await refresh.poll();
  assert.deepEqual(calls,[true,false,'snapshot','frame']);
});

test('joining or returning after a gap ignores completed swings and presents the active peer pose', () => {
  const {createPeerAttackPresentation}=require("../../apps/account-client/game-ui.js");
  const finished={startedAt:3000,duration:.6,direction:'left',weaponless:false};
  const active={startedAt:3800,duration:.8,direction:'back',weaponless:true};
  const timeline=createPeerAttackPresentation();
  timeline.update([],new Date(1000).toISOString(),0);
  timeline.update([finished,active],new Date(4000).toISOString(),3000);
  assert.deepEqual(timeline.sample(3000),{...active,elapsed:.2});
  timeline.update([],new Date(7000).toISOString(),6000);
  assert.equal(timeline.sample(6000),null);
  const joined=createPeerAttackPresentation();
  joined.update([finished,active],new Date(4000).toISOString(),0);
  assert.deepEqual(joined.sample(0),{...active,elapsed:.2});
});

test('HTTP telemetry separates headers, response parsing and server work',async()=>{
  let clock=0;
  const client=createSession({
    monotonic:()=>clock,
    storage:{getItem(){return null;},removeItem(){}},
    async fetch(path:string){
      if(path==='/v1/me')return Response.json({character:{id,name:'Fixture',classId:'sword',factionId:'pirate'}});
      clock+=48;
      return {ok:true,status:200,headers:new Headers({'Server-Timing':'app;dur=31.5'}),async json(){
        clock+=7;
        return {state:{characterId:id,version:0,level:1,experience:'0',gold:'0'}};
      }};
    }
  });
  await client.load();
  const {rttMs,headersMs,bodyMs,serverMs,simulationAgeMs}=client.network;
  assert.deepEqual({rttMs,headersMs,bodyMs,serverMs,simulationAgeMs},{rttMs:55,headersMs:48,bodyMs:7,serverMs:31.5,simulationAgeMs:null});
});
