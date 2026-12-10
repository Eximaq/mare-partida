import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire,stripTypeScriptTypes} from 'node:module';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import type {PoolClient} from 'pg';
import {mutateGodValleyCombat} from '../../apps/game-server/src/characters/god-valley.js';

const require=createRequire(import.meta.url),C=require('../../god-valley-war-combat.cjs'),R=require('../../god-valley-war-rules.cjs');
const E=require('../../world-battle.cjs'),Characters=require('../../character-system.js'),T=require('../../talent-system.js');
const maps=require('../../world-catalog.cjs').load(),nav=maps.navigation('good-valley'),UI=require('../../apps/account-client/game-ui.js');
const source=readFileSync(new URL('../../apps/game-server/src/characters/god-valley.ts',import.meta.url),'utf8');
const worldFor=vm.runInNewContext(stripTypeScriptTypes(source.slice(source.indexOf('function worldFor('),source.indexOf('function projectedBattle(')),{mode:'strip'})+';worldFor',{maps:()=>maps,C,mapId:'good-valley'});
const near=(value:number,wanted:number)=>assert.ok(Math.abs(value-wanted)<1e-6,`${value} != ${wanted}`);

function fixture(){
 const now=100000,stats={...Characters.derive({classId:'sword',level:30},E.catalog.classes.sword,E.catalog.factions.pirate,{attack:0,defense:0,hp:0}),
  maxHP:10000,maxEnergy:2000,moveSpeed:120,huntSpeed:90,healthRegen:0,vitalityHealthRegen:0,vitalityRegenRate:0,energyRegen:0,crit:0,evasion:0};
 const rows=R.policy.factions.flatMap((factionId:string)=>Array.from({length:5},(_,index)=>({id:factionId+index,accountId:factionId+index,character_id:factionId+index,factionId,level:30})));
 const inputs=Object.fromEntries(rows.map((row:any)=>[row.id,{classId:'sword',factionId:row.factionId,level:30,stats:{...stats},baseStats:{...stats},build:T.empty(),preferences:{autoHealthPotion:false,autoManaPotion:false},potions:0,manaPotions:0}]));
 const room={...R.create({id:'movement-room',startsAt:now,endsAt:now+90000}),phase:'active',tick:now,actors:C.create(rows,now,inputs)};
 for(const a of Object.values(room.actors) as any[]){a.battle.auto=false;a.battle.autoSkills=false;a.battle.warFormReady=true;a.protectedUntil=0;a.battle.godValleyInstanceId=room.id;}
 const a=room.actors.pirate0,b=room.actors.marine0;Object.assign(a.hero,{x:1600,y:1500});Object.assign(b.hero,{x:1635,y:1500});
 const f:any={room,a,b,now,worlds:new Map(),saves:[],queries:[],paid:[]};
 const client={async query(sql:string,args:any[]=[]){
  f.queries.push(sql);const result=(rows:any[]=[])=>({rows,rowCount:rows.length});
  if(sql.includes('to_regclass('))return result([{present:true}]);
  if(sql==='SELECT clock_timestamp() now')return result([{now:new Date(f.now)}]);
  if(sql.includes('SELECT e.id,e.edition_id')||sql.startsWith('SELECT id,edition_id,room_index,state,tick_at'))return result([{id:room.id,state:room,tick_at:new Date(room.tick)}]);
  if(sql.includes('SELECT m.*,ch.name'))return result(rows.map((row:any)=>({...row,connected:true,available:true,current_faction_id:row.factionId,preferences:room.actors[row.id].preferences})));
  if(sql.includes('SELECT bool_and(pg_try_advisory_xact_lock'))return result([{locked:true}]);
  if(sql.startsWith('INSERT INTO mare_game.god_valley_consumptions')){const paid=JSON.parse(args[2]);f.paid.push(...paid);return result(paid);}
  if(sql.startsWith('UPDATE mare_game.game_inventory i'))return result(JSON.parse(args[0]));
  if(sql.startsWith('UPDATE mare_game.character_battles b')){for(const row of JSON.parse(args[0]))f.worlds.set(row.id,row.world);return result(rows);}
  if(sql.startsWith('UPDATE mare_game.character_world w'))return result(rows);
  if(sql.startsWith('UPDATE mare_game.god_valley_events')){f.saves.push({room:JSON.parse(args[1]),tick:args[2],updated:args[3]});return result([{}]);}
  if(sql.startsWith('UPDATE mare_game.characters'))return result([{}]);
  throw Error('Unexpected God Valley movement fixture query: '+sql);
 }} as unknown as PoolClient;
 f.act=(action:string,payload:any={},id=a.id)=>mutateGodValleyCombat(client,id,{action,payload,requestId:'movement-intent'},{} as any);
 f.step=(ms=50,connected=()=>true)=>{C.step(room,room.tick+ms,connected,{rng:()=>.5,nav});f.now=room.tick;};
 f.walk=(who=a,goal={x:who.hero.x+300,y:who.hero.y})=>{who.manualPath=nav.path(who.hero,goal);who.manualStart=room.tick;return goal;};
 f.attack=(who=a,target=b)=>{who.battle.mobs=C.targets(room,who,room.tick);who.battle.targetId=target.id;assert.equal(E.attack(who.battle,{...who,combatMode:'pvp',nav,now:room.tick},target.id),true);};
 f.project=(at=room.tick,id=a.id)=>worldFor(room.actors[id],new Date(at),C.combatStats(room.actors[id],room.tick),room);
 return f;
}

test('God Valley keeps a manual route moving during a basic wind-up and recovery',()=>{
 const f=fixture();f.walk();f.attack();const x=f.a.hero.x,ready=f.a.battle.nextBasicAt;f.step(100);
 near(f.a.hero.x-x,12);assert.ok(f.a.battle.pending);assert.equal(f.a.battle.nextBasicAt,ready);
 const before=f.a.hero.x;f.step(100);near(f.a.hero.x-before,12);
});

test('redirecting God Valley movement preserves the accepted attack, cooldown and projectile state',async()=>{
 const f=fixture();f.walk();f.attack();const pending=structuredClone(f.a.battle.pending),lock=f.a.battle.actionLockUntil;
 f.a.battle.projectiles=[{phase:'fly',targetId:f.b.id,damage:12}];const projectiles=structuredClone(f.a.battle.projectiles);
 await f.act('world.move',{x:f.a.hero.x,y:f.a.hero.y+200});
 assert.deepEqual(f.a.battle.pending,pending);assert.equal(f.a.battle.actionLockUntil,lock);assert.deepEqual(f.a.battle.projectiles,projectiles);
 assert.equal(f.a.battle.auto,false);assert.equal(f.a.autoEnabled,false);assert.equal(f.a.battle.targetId,f.b.id);
});

test('clicking a hostile player replaces the old route and immediately pursues that player',async()=>{
 const f=fixture();const start={x:f.a.hero.x,y:f.a.hero.y};f.walk();Object.assign(f.b.hero,{x:start.x,y:start.y+350});
 await f.act('battle.target',{targetId:f.b.id});
 assert.equal(f.a.manualPath.length,0);assert.equal(f.a.battle.auto,true);assert.equal(f.a.autoEnabled,true);
 assert.ok(f.worlds.get(f.a.id).path.length,'the accepted click already exposes its server route');
 f.step(100);near(f.a.hero.x,start.x);near(f.a.hero.y-start.y,9);
});

for(const action of ['world.move','world.stop'])test('God Valley accepts selection with free movement without resuming chase: '+action,async()=>{
 const f=fixture(),start={x:f.a.hero.x,y:f.a.hero.y};
 await f.act(action,action==='world.move'?{x:start.x,y:start.y+80,targetId:f.b.id}:{targetId:f.b.id});
 assert.equal(f.a.battle.targetId,f.b.id);assert.equal(f.a.battle.auto,false);assert.equal(f.a.autoEnabled,false);
 f.step(100);near(f.a.hero.x,start.x);near(f.a.hero.y,start.y+(action==='world.move'?12:0));
 assert.equal(f.a.battle.targetId,f.b.id);assert.equal(f.a.battle.events.some((e:any)=>e.type==='attack'),false);
});

test('God Valley never switches a selected enemy to a third player after the target dies',async()=>{
 const f=fixture(),other=f.room.actors.revolutionary0;
 Object.assign(other.hero,{x:f.a.hero.x+25,y:f.a.hero.y});
 await f.act('battle.target',{targetId:f.b.id});f.b.battle.hp=0;f.step(100);
 assert.equal(f.a.battle.targetId,null);assert.equal(f.a.battle.auto,false);assert.equal(f.a.autoEnabled,false);
 assert.equal(f.a.battle.events.some((e:any)=>e.type==='attack'&&e.id===other.id),false);
});

test('an unreachable selected God Valley enemy stays selected instead of choosing someone else',async()=>{
 const f=fixture();Object.assign(f.b.hero,{x:f.a.hero.x+600,y:f.a.hero.y});
 await f.act('battle.target',{targetId:f.b.id});
 f.a.battle.autoRoute=null;
 const blocked=Object.create(nav);blocked.map={...nav.map,segmentBlocked:()=>true};blocked.path=()=>[];
 C.step(f.room,f.room.tick+50,()=>true,{rng:()=>.5,nav:blocked});
 assert.equal(f.a.battle.targetId,f.b.id);
});

for(const invalid of ['friendly','dead','protected','disconnected','outsider'])
test('invalid '+invalid+' target cannot block God Valley movement or replace the selected enemy',async()=>{
 const f=fixture(),start={x:f.a.hero.x,y:f.a.hero.y};f.a.battle.targetId=f.b.id;
 const other=f.room.actors[invalid==='friendly'?'pirate1':'revolutionary0'];
 if(invalid==='dead')other.battle.hp=0;
 if(invalid==='protected')other.protectedUntil=f.now+1000;
 if(invalid==='disconnected')other.connected=false;
 await f.act('world.move',{x:start.x,y:start.y+80,targetId:invalid==='outsider'?'missing':other.id});
 assert.equal(f.a.battle.targetId,f.b.id);f.step(50);near(f.a.hero.y,start.y+6);
});

test('God Valley class and fruit casts preserve free travel without resetting their costs',async()=>{
 for(const fruit of [false,true]){
  const f=fixture();f.walk();f.a.battle.targetId=f.b.id;
  if(fruit)f.a.fruitId='akuma_mera_mera';
  await f.act(fruit?'fruit.cast':'battle.skill',fruit?{key:'1'}:{index:0});
  const energy=f.a.battle.energy,cooldowns=structuredClone(fruit?f.a.battle.fruit.cooldowns:f.a.battle.cooldowns),x=f.a.hero.x;
  f.step(100);near(f.a.hero.x-x,12);assert.equal(f.a.battle.energy,energy);
  if(fruit)assert.deepEqual(f.a.battle.fruit.cooldowns,cooldowns);else assert.ok(f.a.battle.cooldowns[0]>0);
 }
});

test('twenty players can advance accepted attacks and movement together without changing faction targets',()=>{
 const f=fixture(),actors=Object.values(f.room.actors) as any[],before=new Map();
 for(let index=0;index<actors.length;index++){
  const a=actors[index];Object.assign(a.hero,{x:1000+(index%5)*180,y:1200+Math.floor(index/5)*25});f.walk(a);before.set(a.id,{x:a.hero.x,y:a.hero.y});
 }
 for(const a of actors){const enemy=actors.find(b=>b.factionId!==a.factionId&&b.hero.x===a.hero.x&&Math.abs(b.hero.y-a.hero.y)<=30)!;f.attack(a,enemy);}
 f.step(100);
 for(const a of actors){near(a.hero.x-before.get(a.id).x,12);near(a.hero.y,before.get(a.id).y);assert.ok(C.targets(f.room,a,f.room.tick).every((t:any)=>t.factionId!==a.factionId));}
 assert.deepEqual(f.room.scores,{pirate:0,marine:0,revolutionary:0,government:0});assert.deepEqual(f.room.rewards,{});
});

test('root, stun, freeze and forced drag hold the stored God Valley route until control expires',()=>{
 for(const control of [{rootUntil:100300},{stunRemaining:.3},{rankSFreezeUntil:100.3},{rankSPullUntil:100.3},{doruRootUntil:100.3},{talentControl:{type:'stun',remaining:.3}}]){
  const f=fixture();f.walk();f.a.control=control;const x=f.a.hero.x;f.step(100);near(f.a.hero.x,x);
  assert.ok(f.a.manualPath.length);f.step(300);assert.ok(f.a.hero.x>x);
 }
});

test('an explicit stop halts travel without erasing the strike already accepted',async()=>{
 const f=fixture();f.walk();f.attack();const pending=structuredClone(f.a.battle.pending),x=f.a.hero.x;
 await f.act('world.stop');assert.deepEqual(f.a.battle.pending,pending);assert.equal(f.a.manualPath.length,0);
 f.step(100);near(f.a.hero.x,x);assert.equal(f.a.battle.auto,false);
});

test('a move accepted between worker ticks first advances the common room and owns no earlier time',async()=>{
 const f=fixture();f.walk();f.now+=125;
 await f.act('world.move',{x:f.a.hero.x+15,y:f.a.hero.y+200});
 assert.equal(f.room.tick,100125);near(f.a.hero.x,1615);near(f.a.hero.y,1500);assert.equal(f.a.manualStart,100125);
 const saved=f.saves.at(-1);assert.equal(saved.tick.getTime(),f.room.tick);
 f.step(25);near(f.a.hero.x,1615);near(f.a.hero.y,1503);
});

test('a God Valley walking snapshot offers one bounded lease from the canonical tick',async()=>{
 const f=fixture();await f.act('world.move',{x:f.a.hero.x+300,y:f.a.hero.y});const first=f.worlds.get(f.a.id);
 assert.ok(first.speed>0);assert.ok(Date.parse(first.motionUntil)>f.room.tick);assert.ok(Date.parse(first.motionUntil)<=f.room.tick+500);
 near(UI.worldPosition(first,100).x-first.position.x,12);
 const before=JSON.stringify(f.room),later=f.project(f.room.tick+175);
 near(later.position.x-first.position.x,21);near(UI.worldPosition(later,50).x-first.position.x,27);
 for(const age of [500,900,2000]){const stale=f.project(f.room.tick+age);near(stale.position.x-first.position.x,60);assert.equal(stale.path.length,0);assert.equal(Date.parse(stale.motionUntil),Date.parse(first.motionUntil));}
 assert.equal(JSON.stringify(f.room),before,'read projections cannot mutate combat or extend the lease');
});

test('controlled, disconnected and respawning God Valley players have no movement extrapolation',()=>{
 for(const disable of [(f:any)=>{f.a.control.rootUntil=105000;},(f:any)=>{f.a.connected=false;},(f:any)=>{f.a.battle.hp=0;f.a.diedAt=f.room.tick;},(f:any)=>{f.a.withdrawn=true;}]){
  const f=fixture();f.walk();disable(f);const w=f.project();assert.equal(w.speed,0);assert.equal(w.path.length,0);
  near(UI.worldPosition(w,1000).x,f.a.hero.x);
 }
});

test('a new manual route after targeting owns its final tick before automatic pursuit resumes',async()=>{
 const f=fixture();Object.assign(f.b.hero,{x:1603,y:1800});f.walk(f.a,{x:1603,y:1500});
 await f.act('battle.target',{targetId:f.b.id});f.walk(f.a,{x:1603,y:1500});f.step(50);near(f.a.hero.x,1603);near(f.a.hero.y,1500);
 assert.equal(f.a.manualPath.length,0);assert.equal(f.a.battle.auto,true);
 f.step(50);near(Math.hypot(f.a.hero.x-1603,f.a.hero.y-1500),4.5);
});

test('a command catch-up publishes every affected actor once and saves the final God Valley room once',async()=>{
 const f=fixture();f.walk();f.walk(f.b);f.now+=125;
 await f.act('world.move',{x:f.a.hero.x+15,y:f.a.hero.y+200});
 assert.equal(f.saves.length,1);assert.equal(f.worlds.size,20);
 assert.equal(f.queries.filter((sql:string)=>sql.startsWith('UPDATE mare_game.character_battles b')).length,1);
 assert.equal(f.queries.filter((sql:string)=>sql.startsWith('UPDATE mare_game.character_world w')).length,1);
 near(f.worlds.get(f.b.id).position.x,1650);
});

test('manual and automatic snapshots use the same debuff speed as their authoritative tick',async()=>{
 for(const automatic of [false,true]){
  const f=fixture();f.a.control.slow=2;Object.assign(f.b.hero,{x:1900,y:1500});
  if(automatic){await f.act('battle.target',{targetId:f.b.id});f.step(50);}else f.walk();
  const w=f.project(),x=f.a.hero.x;assert.ok(w.path.length);f.step(100);
  near(f.a.hero.x-x,w.speed*.1);near(w.speed,automatic?90*.65:120*.55);
 }
});

test('a completed manual walk bridges only to its observed endpoint and an explicit stop removes that bridge',async()=>{
 const f=fixture();f.walk(f.a,{x:f.a.hero.x+10,y:f.a.hero.y});f.step(100);const w=f.project();
 assert.equal(w.path.length,0);assert.ok(w.speed>0);near(UI.worldPosition(w,1000).x,f.a.hero.x);
 await f.act('world.stop');assert.equal(f.project().speed,0);assert.equal(f.a.manualStart,undefined);
});

test('God Valley dash ownership survives its last frame without a second walk or a projected shortcut',async()=>{
 const f=fixture();f.a.fruitId='akuma_uma_uma';await f.act('fruit.transform',{enabled:true});
 f.walk(f.a,{x:f.a.hero.x,y:f.a.hero.y+300});await f.act('fruit.cast',{key:'2'});
 f.step(400);assert.equal(f.a.battle.fruit.effects.dash,undefined);assert.ok(f.a.manualPath.length);
 const finish=f.project();assert.equal(finish.speed,0);assert.equal(finish.path.length,0);near(UI.worldPosition(finish,500).x,f.a.hero.x);
 f.step(0);assert.equal(f.project().speed,0);f.step(50);assert.ok(f.project().speed>0);
});

test('an instantaneous fruit relocation is presented at the confirmed position',async()=>{
 const f=fixture();f.a.fruitId='akuma_inu_dachshund';await f.act('fruit.transform',{enabled:true});
 Object.assign(f.b.hero,{x:f.a.hero.x+110,y:f.a.hero.y});await f.act('battle.target',{targetId:f.b.id});
 await f.act('world.move',{x:f.a.hero.x,y:f.a.hero.y+300});const x=f.a.hero.x;
 await f.act('fruit.cast',{key:'3'});f.step(50);assert.ok(f.a.hero.x>x+50);
 assert.equal(f.a.battle.fruit.effects.dash,undefined);assert.equal(f.a.battle.fruit.effects.action,undefined);
 const w=f.project();assert.equal(w.speed,0);assert.equal(w.path.length,0);
});

test('an attack accepted before a movement input still hits once at authored timing when both players keep range',async()=>{
 const f=fixture();f.walk();f.walk(f.b);f.attack();const before=f.b.battle.hp;
 f.now+=125;await f.act('world.move',{x:1900,y:1500});assert.ok(f.a.battle.pending);assert.equal(f.b.battle.hp,before);
 f.step(500);assert.ok(f.b.battle.hp<before);assert.equal(f.a.battle.events.filter((e:any)=>e.type==='damage'&&e.id===f.b.id).length,1);
});

for(const roll of [0,.25,.5])test(`command catch-up revalidates death before accepting the next intent (roll ${roll})`,async t=>{
 // The command handler calls the real room ticker without fixture options.
 // Control only its entropy so the accepted lethal strike cannot randomly miss.
 const step=C.step;
 t.mock.method(C,'step',(room:any,end:number,connected:any,options:any={})=>step(room,end,connected,{...options,rng:()=>roll}));
 const f=fixture();f.a.battle.hp=1;f.attack(f.b,f.a);f.now+=400;
 await assert.rejects(f.act('world.move',{x:1900,y:1500}),{code:'god_valley_not_active'});
 assert.equal(f.a.battle.hp,0);assert.equal(f.a.manualStart,undefined);assert.equal(f.b.metrics.kills,1);
});

test('command catch-up consumes peer potions once without acquiring peer authorization in reverse order',async()=>{
 const f=fixture();f.b.battle.hp=1;f.b.potions=1;f.b.preferences.autoHealthPotion=true;f.now+=100;
 await f.act('world.stop');assert.equal(f.paid.length,1);assert.equal(f.paid[0].id,f.b.id);assert.equal(f.paid[0].health,1);
 assert.ok(f.queries.some((q:string)=>q.includes('pg_try_advisory_xact_lock')));
 assert.equal(f.queries.some((q:string)=>/SELECT id FROM mare_game\.(app_sessions|accounts).*FOR UPDATE/.test(q)),false);
 await f.act('world.stop');assert.equal(f.paid.length,1);
});
