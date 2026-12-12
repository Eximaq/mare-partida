import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import * as peers from '../../apps/game-server/src/characters/peer-appearance.js';
import {projectColiseuActor} from '../../apps/game-server/src/characters/coliseu-presentation.js';
import {pauseBattle} from '../../apps/game-server/src/characters/battle.js';
import * as schemas from '../../packages/shared/src/schemas/talents.js';

const require=createRequire(import.meta.url),E=require('../../world-battle.cjs'),C=require('../../character-system.js');
const start=Date.parse('2026-12-11T12:00:00Z');
const project=(battle:any,world:any)=>(peers as any).publicTalentVisual?.(battle,world)??null;
function fixture(classId='strategist',ultimate:string|null='cataclysm',keystone:string|null=null){
 const stats={...C.derive({classId,level:100,attributes:C.empty()},E.catalog.classes[classId],E.catalog.factions.pirate,{attack:0,defense:0,hp:0}),
  physical:100,elemental:100,attack:100,maxHP:1000,maxEnergy:1000,healthRegen:0,vitalityHealthRegen:0,vitalityRegenRate:0,energyRegen:0,
  accuracy:1,crit:0,evasion:0,defense:0,speed:1,range:180};
 const b=E.create('beach',stats,start,()=>.5),m=b.mobs[0];
 Object.assign(m,{type:'cesar',level:6,maxHP:100000,hp:100000,defense:0,magicDefense:0,attack:100,attackClock:999,patrolClock:999});
 b.mobs=[m];b.autoSkills=false;
 const hero={x:m.x-30,y:m.y,direction:'right'},nav={map:{width:4000,height:4000,spawn:{...hero}},walkable:()=>true,
  clear:()=>true,projectileClear:()=>true,path:(_:any,p:any)=>[{...p}],move(a:any,dx:number,dy:number){a.x+=dx;a.y+=dy;},follow:()=>{}};
 let now=start;const context={hero,nav,stats,baseStats:stats,classId,factionId:'pirate',level:100,build:{nodes:{},keystone,ultimate},rng:()=>0};
 const step=(dt=.05)=>E.step(b,{...context,now:now+=dt*1000,dt});
 const hit=()=>{b.pending={targetId:m.id,remaining:0};step();for(let n=0;n<25&&b.projectiles.length;n++)step();};
 const world=(at=now):any=>({area:b.area,mapId:b.area,position:{x:hero.x,y:hero.y},direction:hero.direction,serverNow:new Date(at).toISOString()});
 return {b,m,hero,stats,context,step,hit,world,get now(){return now;}};
}

test('real Cataclysm contacts retain kind, sequence, clock and contact position for observing players',()=>{
 const f=fixture(),seen=new Set();
 for(let i=0;i<3;i++){
  f.hit();const before=structuredClone(f.b),view=project(f.b,f.world());
  assert.ok(view,'confirmed talents must reach public presentation');
  const event=view.events.at(-1);seen.add(event.kind);
  const contact=f.b.events.findLast((e:any)=>e.type==='damage');
  assert.equal(event.at,contact.at,'visual starts at authoritative contact, before the projectile wind-down ends');
  assert.equal(event.durationMs,500);assert.equal(event.x,f.m.x);assert.equal(event.y,f.m.y);
  assert.ok(Number.isSafeInteger(event.seq));assert.deepEqual(f.b,before,'a read cannot alter combat or save state');
 }
 assert.deepEqual([...seen],['meteor','lightning','ice']);
});

for(const [kind,classId,ultimate,keystone,hp,attack]of [
 ['emp','cyborg','emp',null,600,200],['guardianAngel','healer','guardianAngel',null,2,100000],
 ['immortal','brawler','immortal',null,2,100000],['energyShield','cyborg',null,'energyShield',2,100000],
] as const)test(kind+' records its actual defensive activation without exposing cooldowns or changing recovery',()=>{
 const f=fixture(classId,ultimate,keystone);f.b.hp=hp;Object.assign(f.m,{engaged:true,attack,attackClock:0,reach:100});f.step();
 const view=project(f.b,f.world()),event=view?.events.find((e:any)=>e.kind===kind);
 assert.ok(event,kind+' must be visible to observers');
 assert.deepEqual({x:event.x,y:event.y},{x:f.hero.x,y:f.hero.y});assert.equal(event.at,f.now);
 assert.deepEqual(Object.keys(event).sort(),['at','durationMs','kind','seq','x','y']);
 assert.equal(f.b.hp,kind==='guardianAngel'?1000:kind==='emp'?361:1,'presentation must preserve the baseline defense/recovery');
});

for(const [kind,classId,ultimate,duration]of [['gravity','strategist','singularity',2000],['burnLine','cyborg','orbital',4000]] as const)
test(kind+' has a stable confirmed interval through reload and the buffered end after its combat job expires',()=>{
 const f=fixture(classId,ultimate);f.stats.crit=1;f.hit();
 const first=project(f.b,f.world()),field=first?.fields[0];assert.ok(field,kind+' must enter the public projection');
 const contact=f.b.events.findLast((e:any)=>e.type==='damage');
 assert.equal(field.kind,kind);assert.equal(field.startedAt,contact.at);assert.equal(field.until,contact.at+duration);
 if(kind==='gravity')assert.deepEqual({x:field.x,y:field.y},{x:f.m.x,y:f.m.y});
 else assert.deepEqual({from:field.from,to:field.to},{from:{x:f.hero.x,y:f.hero.y},to:{x:f.m.x,y:f.m.y}});
 f.step(.5);const before=structuredClone(f.b),second=project(JSON.parse(JSON.stringify(f.b)),f.world());
 assert.deepEqual(second.fields[0],field,'polling/reload cannot restart a field or change its identity');
 assert.deepEqual(f.b,before);for(let t=500;t<=duration;t+=500)f.step(.5);
 assert.equal(f.b.talents.ultimate.fields.length,0,'the original field mechanics still expire');
 assert.ok(project(f.b,f.world())?.fields.some((e:any)=>e.id===field.id),'short history supports the existing delayed presentation clock');
 assert.equal(project(f.b,f.world(field.until+2000)),null,'history cannot extend indefinitely');
});

test('visual history survives combat-ring truncation but respects cancellation, death, map and instance scope',()=>{
 const f=fixture();f.b.godValleyInstanceId='first-room';f.hit();
 const expected=project(f.b,f.world());assert.ok(expected);f.b.events=[];
 assert.deepEqual(project(f.b,f.world()),expected,'the 24-event combat ring is not visual storage');
 assert.equal(project(f.b,{...f.world(),area:'other-area'}),null);
 assert.equal(project(f.b,{...f.world(),serverNow:'invalid'}),null);
 f.b.godValleyInstanceId='second-room';assert.equal(project(f.b,f.world()),null,'an old room cannot leak its effects');
 f.b.godValleyInstanceId='first-room';f.b.hp=0;assert.equal(project(f.b,f.world()),null);f.b.hp=100;
 E.cancel(f.b);assert.equal(project(f.b,f.world()),null,'cancelled talents must stay cancelled');
});

for(const [kind,classId,ultimate]of [['gravity','strategist','singularity'],['burnLine','cyborg','orbital']] as const)
test(kind+' keeps its original visual while its confirmed field continues after attack cancellation',()=>{
 const f=fixture(classId,ultimate);f.stats.crit=1;f.hit();
 const field=project(f.b,f.world())?.fields[0];assert.ok(field);
 const jobs=structuredClone(f.b.talents.ultimate.fields),hp=f.m.hp;
 E.cancel(f.b);
 assert.deepEqual(f.b.talents.ultimate.fields,jobs,'cancellation must preserve the existing field mechanics');
 assert.deepEqual(project(f.b,f.world())?.fields[0],field,'an ongoing field cannot become invisible at the pose floor');
 f.step(1);
 if(kind==='burnLine')assert.ok(f.m.hp<hp,'the confirmed burn field still applies its original damage');
 else assert.ok(f.b.talents.ultimate.fields[0].remaining<jobs[0].remaining,'the gravity field keeps its original countdown');
 assert.deepEqual(project(f.b,f.world())?.fields[0],field,'continued jobs retain their original visual interval and identity');
 f.b.area='other-area';assert.equal(project(f.b,f.world()),null,'changing area still hides the old field');
 f.b.area='beach';f.b.hp=0;assert.equal(project(f.b,f.world()),null,'death still hides the old field');
});

test('reconnecting clears field presentation when the original pause resets temporary talent jobs',async()=>{
 const f=fixture('cyborg','orbital');f.hit();assert.ok(project(f.b,f.world())?.fields.length);
 f.b.talents.seen=[f.m.id];let saved:any;
 const client={async query(sql:string,args?:any[]){
  if(sql.includes('to_regclass'))return {rows:[{present:true}]};
  if(sql.startsWith('SELECT simulation'))return {rows:[{simulation:f.b}]};
  if(sql.startsWith('UPDATE mare_game.character_battles SET simulation=')){saved=JSON.parse(args![1]);return {rows:[]};}
  if(sql.startsWith('UPDATE mare_game.character_battles SET tick_at='))return {rows:[]};
  throw Error('Unexpected query: '+sql);
 }};
 await pauseBattle(client as any,'actor');
 assert.deepEqual(saved.talents.ultimate.fields,[],'the existing pause still resets temporary mechanics');
 assert.deepEqual(saved.talents.seen,[f.m.id],'first-hit memory is preserved');
 assert.equal(project(saved,f.world()),null,'reset fields must not leave a ghost through reconnect');
});

test('public projection rejects malformed or injected history, deduplicates identities and bounds response work',()=>{
 const f=fixture();f.hit();const good=project(f.b,f.world());assert.ok(good);
 const h=f.b.talentVisuals;assert.ok(h,'the confirmed presentation history must be separate from jobs');
 const original=structuredClone(h.events[0]);h.events.push({...original,kind:'admin'},{...original,at:f.now+1},{...original,x:Infinity},
  {...original,seq:-1},{...original,at:f.now-3000},{...original,power:999,token:'secret'});
 const before=structuredClone(f.b),view=project(f.b,f.world());
 assert.deepEqual(view,good,'injected extra fields and duplicates never expand the wire contract');assert.deepEqual(f.b,before);
 h.events=Array.from({length:2000},(_,i)=>({...original,seq:i+1,token:'private'}));f.b.seq=2000;
 const bounded=project(f.b,f.world());assert.ok(bounded.events.length<=16);assert.ok(JSON.stringify(bounded).length<6000);
 assert.ok(!JSON.stringify(bounded).includes('private'));
});

test('Coliseu replay projects talents on its relative clock without exposing battle jobs or shifting positions',()=>{
 const f=fixture('cyborg','orbital');f.b.area='dressrosa-colosseum';
 Object.assign(f.context,{shared:{actorId:'challenger',owns:()=>true}});f.hit();
 const actor={id:'challenger',hp:f.b.hp,classId:'cyborg',fruitId:null,hero:f.hero,battle:f.b};
 const before=structuredClone(actor),view=(projectColiseuActor(actor,f.now,start) as any).talentVisual;
 assert.ok(view,'replays require the same talent visual projection');assert.equal(view.at,f.now-start);
 const contact=f.b.events.findLast((e:any)=>e.type==='damage');
 assert.equal(view.fields[0].startedAt,contact.at-start);assert.equal(view.fields[0].until,contact.at-start+4000);
 assert.deepEqual(view.fields[0].from,{x:f.hero.x,y:f.hero.y});assert.deepEqual(actor,before);
});

test('the public talent schema accepts the sanitized payload and rejects authority-bearing or unbounded additions',()=>{
 const f=fixture();f.hit();const view=project(f.b,f.world());assert.ok(view);
 const schema=(schemas as any).talentVisualSchema;assert.ok(schema,'the visual envelope must have a strict shared schema');
 assert.equal(schema.safeParse(view).success,true);
 for(const bad of [{...view,damage:123},{...view,events:[{...view.events[0],power:999}]},{...view,events:Array(17).fill(view.events[0])},
  {...view,events:[{...view.events[0],kind:'admin'}]},{...view,fields:[{id:'x',kind:'gravity',x:0,y:0,startedAt:100,until:100}]}])
  assert.equal(schema.safeParse(bad).success,false);
});

test('recording presentation preserves combat outcomes, RNG progression and persisted talent jobs',()=>{
 const recorder=require('../../talent-visuals.cjs');
 const simulate=(classId:string,ultimate:string)=>{
  const f=fixture(classId,ultimate);f.stats.crit=1;f.m.id='fixed-target';let rolls=0;
  Object.assign(f.context,{shared:{actorId:'self',owns:()=>true},rng:()=>{rolls++;return 0;}});
  for(let i=0;i<3;i++){f.hit();f.step(.2);}
  const snapshot=structuredClone(f.b);delete snapshot.talentVisuals;
  snapshot.events=snapshot.events.map((e:any)=>{if(e.type!=='talent')return e;const {at,x,y,...original}=e;return original;});
  return {battle:snapshot,hero:structuredClone(f.hero),rolls};
 };
 for(const [classId,ultimate]of [['strategist','cataclysm'],['strategist','singularity'],['cyborg','orbital']] as const){
  const actual=simulate(classId,ultimate),saved={record:recorder.record,recordFields:recorder.recordFields,prune:recorder.prune,clear:recorder.clear};
  try{
   for(const name of Object.keys(saved))recorder[name]=()=>{};
   assert.deepEqual(simulate(classId,ultimate),actual,'adding visual capture must not affect '+ultimate+' combat');
  }finally{Object.assign(recorder,saved);}
 }
});

for(const predecessor of ['60bd96741fe72740d18a420a3a6beaa7331270f4bc6c31675dc40258a6a6605b','f5da8bd27b283725bcdb3bf1a4f7fe7df6af459ee05bdb70a60914ed85a1479e','65dc4cc0d736f39f0fcb3ff555535fb78883f3ea52ff012ab71b19938e5252ca'])
test('the exact visual-release predecessor '+predecessor.slice(0,8)+' preserves live combat fields and upgrades idempotently',()=>{
 const f=fixture('cyborg','orbital');f.hit();
 E.upgradeBalance(f.b); // Use the same canonical encounter projection read by persistence.
 f.b.rulesHash=predecessor;
 const before=structuredClone(f.b);
 E.upgradeBalance(f.b);
 assert.deepEqual(f.b,{...before,rulesHash:E.rulesHash},'only the validated predecessor signature changes');
 E.upgradeBalance(f.b);assert.deepEqual(f.b,{...before,rulesHash:E.rulesHash},'the migration is idempotent');
 assert.doesNotThrow(()=>f.step(),'an existing battle can resume after the presentation-only release');
});

test('current main migrates a pending free secondary cast without losing its origin or spending twice',()=>{
 const f=fixture('sword',null);f.b.mobs=[];f.b.targetId=null;
 Object.assign(f.context,{shared:{actorId:'self',owns:()=>true}});
 assert.equal(E.skill(f.b,1,{...f.context,now:f.now}),true);
 assert.deepEqual(f.b.skillJob.areaOrigin,{x:f.hero.x,y:f.hero.y});
 f.b.rulesHash='65dc4cc0d736f39f0fcb3ff555535fb78883f3ea52ff012ab71b19938e5252ca';
 const before=structuredClone(f.b),energy=f.b.energy;
 E.upgradeBalance(f.b);assert.deepEqual(f.b,{...before,rulesHash:E.rulesHash});
 E.upgradeBalance(f.b);assert.deepEqual(f.b,{...before,rulesHash:E.rulesHash});
 for(let n=0;n<25&&f.b.skillJob;n++)f.step();
 assert.equal(f.b.skillJob,null,'the accepted main cast resumes and resolves');
 assert.equal(f.b.energy,energy,'resuming the cast cannot spend its cost again');
 const effect=f.b.events.find((event:any)=>event.type==='skillEffect'&&event.source==='class'&&event.skillIndex===1);
 assert.ok(effect,'the preserved secondary cast still confirms its free area presentation');
 assert.deepEqual({x:effect.x,y:effect.y},before.skillJob.areaOrigin);
});
