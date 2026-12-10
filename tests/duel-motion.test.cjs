'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {stripTypeScriptTypes}=require('node:module');
const D=require('../duel-combat.cjs'),E=require('../world-battle.cjs'),C=require('../character-system.js'),T=require('../talent-system.js');
const UI=require('../apps/account-client/game-ui.js'),maps=require('../world-catalog.cjs').load(),nav=D.navigation();
const repo=path.resolve(__dirname,'..'),mapId='dressrosa-colosseum';
function extract(file,from,to){const source=fs.readFileSync(path.join(repo,file),'utf8'),start=source.indexOf(from),end=source.indexOf(to,start);assert.ok(start>=0&&end>start);return stripTypeScriptTypes(source.slice(start,end),{mode:'strip'});}
// Exercise the same TypeScript projection as the HTTP/browser fixture.
const worldFor=vm.runInNewContext(extract('apps/game-server/src/characters/duel.ts','function worldFor(','async function project(')+';worldFor',{mapId,maps:()=>maps,combat:()=>D});
let snapshotWorld;
test.before(async()=>{
 const {worldSnapshotSchema}=await import('@mare/shared');
 snapshotWorld=vm.runInNewContext(extract('apps/game-server/src/characters/world.ts','function snapshot(','export async function readWorlds(')+';snapshot',{
  catalog:()=>maps,require:()=>({navigation:()=>nav}),worldSnapshotSchema,AuthFault:Error});
});
function fixture({fruitId=null,control={}}={}){
 const stats={...C.derive({classId:'sword',level:30},E.catalog.classes.sword,E.catalog.factions.pirate,{attack:0,defense:0,hp:0}),
  maxHP:10000,maxEnergy:2000,healthRegen:0,vitalityHealthRegen:0,vitalityRegenRate:0,energyRegen:0,crit:0,evasion:0};
 const input={classId:'sword',factionId:'pirate',level:30,stats,baseStats:stats,fruitId,build:T.empty(),preferences:{autoHealthPotion:false,autoManaPotion:false},potions:0,manaPotions:0};
 const match=D.create('a','b',100000,{a:input,b:{...input,fruitId:null}},{allowAkuma:true,allowPotions:true});
 Object.assign(match,{id:'duel-motion',phase:'active',startsAt:100000,endsAt:190000});
 const a=match.actors.a,b=match.actors.b;a.control=control;
 const step=(ms=50)=>D.step(match,match.tick+ms,()=>Infinity,()=>.5);
 const act=(action,payload={})=>D.act(match,'a',{action,payload},match.tick);
 const project=(at=match.tick)=>worldFor(a,new Date(at),match);
 return {match,a,b,act,step,project};
}
const near=(a,b,message)=>assert.ok(Math.abs(a-b)<1e-6,message??`${a} != ${b}`);
function walk(f,goal={x:f.a.hero.x+300,y:f.a.hero.y}){assert.deepEqual(f.act('world.move',goal),{ok:true});return goal;}
function persisted(w){return {rules_hash:w.rulesHash,map_id:w.mapId,area:w.area,x:w.position.x,y:w.position.y,path:w.path,speed:w.speed,direction:w.direction,started_at:new Date(w.serverNow),motion_until:new Date(w.motionUntil)};}

test('an accepted duel walk advances between snapshots instead of speed-zero snaps',()=>{
 const f=fixture();walk(f);const before=JSON.stringify(f.match),w=f.project();
 assert.ok(w.speed>0,'a moving duel must expose its authoritative walking speed');
 assert.deepEqual(structuredClone(w.path),structuredClone(f.a.manualPath));
 assert.equal(JSON.stringify(f.match),before,'projection cannot step or mutate combat');
 const presentation=UI.createWorldPresentation({walk:true,route:(from,to)=>nav.path(from,to)});
 assert.equal(presentation.update(w,0),true);const first=presentation.sample(50);
 assert.ok(first.moving);near(first.x-w.position.x,w.speed*.05);
 f.step(100);const shown=presentation.sample(100);near(shown.x,f.a.hero.x);
 assert.equal(presentation.update(f.project(),100),false,'a normal worker snapshot must bridge without snapping');
 const next=presentation.sample(150);near(next.x-shown.x,w.speed*.05);
});

test('database and peer reads project the same accepted path exactly once',()=>{
 const f=fixture();walk(f);const stored=f.project(),at=f.match.tick+175,before=JSON.stringify(f.match);
 assert.ok(stored.speed>0);const read=snapshotWorld(persisted(stored),new Date(at)),peer=f.project(at);
 near(read.position.x,peer.position.x);near(read.position.y,peer.position.y);
 assert.deepEqual(structuredClone(peer.path),read.path);assert.equal(peer.serverNow,read.serverNow);
 near(peer.position.x-stored.position.x,stored.speed*.175);
 near(UI.worldPosition(peer,50).x-stored.position.x,stored.speed*.225);
 assert.equal(JSON.stringify(f.match),before);
});

test('an observed worker gap is walked at the authored speed without teleport or catch-up sprint',()=>{
 const f=fixture();walk(f);const presentation=UI.createWorldPresentation({walk:true,route:(from,to)=>nav.path(from,to)}),initial=f.project();
 presentation.update(initial,0);f.step(300);
 const before=presentation.sample(300);assert.equal(presentation.update(f.project(),300),false);
 const after=presentation.sample(350);near(after.x-before.x,initial.speed*.05);
 assert.ok(after.x<f.a.hero.x,'a late render may lag; it must not sprint to catch up');
});

test('normal arrival bridges the last observed distance without renewing future movement',()=>{
 const f=fixture(),goal=walk(f,{x:f.a.hero.x+20,y:f.a.hero.y}),presentation=UI.createWorldPresentation({walk:true,route:(from,to)=>nav.path(from,to)});
 presentation.update(f.project(),0);f.step(300);assert.equal(f.a.manualPath.length,0);near(f.a.hero.x,goal.x);
 const arrival=f.project();assert.equal(arrival.path.length,0);assert.equal(presentation.update(arrival,300),false);
 const a=presentation.sample(350),b=presentation.sample(400);assert.ok(b.x>=a.x&&b.x<=goal.x);near(b.x,goal.x);
 near(UI.worldPosition(arrival,1000).x,goal.x);
 assert.deepEqual(f.act('world.stop'),{ok:true});assert.equal(f.project().speed,0);
});

test('reading an old room cannot renew its 500ms motion lease',()=>{
 const f=fixture();walk(f);const first=f.project(),until=Date.parse(first.motionUntil);
 assert.ok(until>f.match.tick&&until<=f.match.tick+500);
 const presentation=UI.createWorldPresentation({walk:true,route:(from,to)=>nav.path(from,to)});presentation.update(first,0);
 let pose;for(let t=50;t<=1000;t+=50)pose=presentation.sample(t);
 near(pose.x-first.position.x,first.speed*.5);assert.equal(pose.moving,false);
 for(const age of [500,800,2000]){
  const stale=f.project(f.match.tick+age);assert.equal(Date.parse(stale.motionUntil),until);
  near(stale.position.x,pose.x);assert.equal(stale.path.length,0);
  near(UI.worldPosition(stale,1000).x,pose.x);
 }
 f.match.endsAt=f.match.tick+120;assert.equal(Date.parse(f.project().motionUntil),f.match.endsAt);
});

for(const [label,control] of Object.entries({slow:{slow:2},talent:{talentSlow:{remaining:2,percent:.35}},blackHole:{rankSHoleSlowUntil:104},combined:{slow:2,zoanSlowUntil:104,rankAPoisonSlowUntil:104,talentSlow:{remaining:2,percent:.25}}}))
test('motion uses the actual '+label+' debuff speed from the simulation',()=>{
 const f=fixture({control});walk(f);const w=f.project(),x=f.a.hero.x;f.step(100);
 assert.ok(w.speed>0);near(f.a.hero.x-x,w.speed*.1);
});

for(const [label,fruitId,effects] of [
 ['equipped fruit','akuma_inu_dachshund',{}],['Horu boost','akuma_horu_horu',{horuSpeedUntil:104}],['Albatross altitude','akuma_tori_albatroz',{altitudeUntil:104}]
])test('motion includes '+label+' in the effective server speed',()=>{
 const f=fixture({fruitId});Object.assign(f.a.battle.fruit.effects,effects);walk(f);const w=f.project(),x=f.a.hero.x;f.step(100);
 assert.ok(w.speed>0);near(f.a.hero.x-x,w.speed*.1);
});

test('class and basic wind-ups keep manual walking projection without auto-attacking',()=>{
 for(const command of [['duel.execute',{op:'attack',targetId:'b'}],['battle.skill',{index:0}]]){
  const f=fixture();f.b.hero.x=f.a.hero.x+35;f.b.hero.y=f.a.hero.y;f.act('battle.target',{targetId:'b'});walk(f);
  assert.deepEqual(f.act(...command),{ok:true});const w=f.project(),x=f.a.hero.x,hp=f.b.hp;f.step(50);
  assert.ok(w.speed>0);near(f.a.hero.x-x,w.speed*.05);assert.equal(f.b.hp,hp);assert.equal(f.a.battle.auto,false);
 }
});

test('stop, death and inactive phases publish no extrapolation',()=>{
 for(const disable of [f=>f.act('world.stop'),f=>{f.a.battle.hp=0;},f=>{f.match.phase='countdown';},f=>{f.match.phase='finished';},f=>{f.match.startsAt=f.match.tick+100;},f=>{f.match.endsAt=f.match.tick;}]){
  const f=fixture();walk(f);disable(f);const w=f.project();assert.equal(w.speed,0);assert.deepEqual(structuredClone(w.path),[]);
  near(UI.worldPosition(w,1000).x,f.a.hero.x);
 }
});

test('stun, root, freeze and forced drag never expose the stored manual route',()=>{
 const controls=[{stunRemaining:2},{talentControl:{type:'stun',remaining:2}},{rootUntil:104000},{doruRootUntil:104},{betaRootUntil:104},{rankSFreezeUntil:104},{rankSPullUntil:104},{rankADragUntil:104},{isRooted:true}];
 for(const control of controls){
  const f=fixture();walk(f);f.a.control=control;const w=f.project();assert.equal(w.speed,0,JSON.stringify(control));assert.equal(w.path.length,0);
  f.step(100);near(f.a.hero.x,w.position.x);
 }
});

test('a fruit dash owns its motion and must not extrapolate the old walking path',()=>{
 const f=fixture({fruitId:'akuma_uma_uma'});assert.deepEqual(f.act('fruit.transform',{enabled:true}),{ok:true});
 walk(f);assert.deepEqual(f.act('fruit.cast',{key:'2'}),{ok:true});f.step(50);
 assert.ok(f.a.battle.fruit.effects.dash);const w=f.project();assert.equal(w.speed,0);assert.equal(w.path.length,0);
 near(UI.worldPosition(w,500).x,f.a.hero.x);
 for(const effects of [{action:{kind:'wolf'}},{genie:{hp:100,until:104}}]){
  const other=fixture();walk(other);Object.assign(other.a.battle.fruit.effects,effects);
  assert.equal(other.project().speed,0);assert.equal(other.project().path.length,0);
 }
});

test('the finishing dash snapshot snaps to its server endpoint, then normal walking resumes',()=>{
 const f=fixture({fruitId:'akuma_uma_uma'});f.act('fruit.transform',{enabled:true});
 walk(f,{x:f.a.hero.x,y:f.a.hero.y+300});assert.deepEqual(f.act('fruit.cast',{key:'2'}),{ok:true});
 f.step(400);assert.equal(f.a.battle.fruit.effects.dash,undefined);assert.ok(f.a.manualPath.length);
 const finish=f.project();assert.equal(finish.speed,0);assert.equal(finish.path.length,0);near(UI.worldPosition(finish,500).x,f.a.hero.x);
 f.step(0);assert.equal(f.project().speed,0,'a command/read at the same tick cannot erase the relocation marker');
 f.step(50);assert.ok(f.project().speed>0,'only a following authoritative walking tick can resume presentation');
});

test('an instantaneous fruit relocation cannot be interpolated as an ordinary walk',()=>{
 const f=fixture({fruitId:'akuma_inu_dachshund'});f.act('fruit.transform',{enabled:true});
 f.b.hero.x=f.a.hero.x+110;f.b.hero.y=f.a.hero.y;f.act('battle.target',{targetId:'b'});
 walk(f,{x:f.a.hero.x,y:f.a.hero.y+300});const before=f.a.hero.x;
 assert.deepEqual(f.act('fruit.cast',{key:'3'}),{ok:true});f.step(50);assert.ok(f.a.hero.x>before+50);
 assert.equal(f.a.battle.fruit.effects.dash,undefined);assert.equal(f.a.battle.fruit.effects.action,undefined);
 const w=f.project();assert.equal(w.speed,0);assert.equal(w.path.length,0);
});

test('the lease ends before a pending fruit impact or known movement-speed change',()=>{
 const cast=fixture({fruitId:'akuma_mera_mera'});cast.b.hero.x=cast.a.hero.x+100;cast.b.hero.y=cast.a.hero.y;
 cast.act('battle.target',{targetId:'b'});walk(cast);assert.deepEqual(cast.act('fruit.cast',{key:'1'}),{ok:true});
 assert.equal(Date.parse(cast.project().motionUntil),cast.a.battle.fruit.job.impactAt);
 const boosted=fixture({fruitId:'akuma_horu_horu'});walk(boosted);boosted.a.battle.fruit.effects.horuSpeedUntil=100.12;
 assert.equal(Date.parse(boosted.project().motionUntil),100120);
 const bound=fixture();walk(bound);bound.a.control={hanaStunFrom:100.15,hanaStunUntil:101};
 assert.equal(Date.parse(bound.project().motionUntil),100150);
});

test('projection follows all accepted navigation corners and cannot cut a wall',()=>{
 const f=fixture();Object.assign(f.a.hero,{x:1256,y:1270});walk(f,{x:1536,y:2200});
 assert.ok(f.a.manualPath.length>1,'fixture has a real arena corner');const approved=structuredClone(f.a.manualPath),w=f.project();
 assert.deepEqual(structuredClone(w.path),approved);let from=w.position;
 for(const p of w.path){assert.equal(nav.clear(from,p),true);from=p;}
 const at=UI.worldPosition(w,250);assert.equal(nav.walkable(at.x,at.y),true);
 const first=approved[0],dx=first.x-w.position.x,dy=first.y-w.position.y,len=Math.hypot(dx,dy);
 near(at.x,w.position.x+dx/len*w.speed*.25);near(at.y,w.position.y+dy/len*w.speed*.25);
 // A displacement can invalidate the first segment; do not invent a shortcut.
 Object.assign(f.a.hero,{x:0,y:0});assert.equal(f.project().path.length,0);
});
