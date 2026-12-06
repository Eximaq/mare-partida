import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {publicFruitVisual} from '../../apps/game-server/src/characters/peer-appearance.js';

const require=createRequire(import.meta.url),E=require('../../world-battle.cjs');
const Character=require('../../character-system.js'),Forge=require('../../forge-system.js');
const navigation=require('../../kingdom-war-navigation.cjs').navigation;
const start=Date.now();
const cases:[string,string[]][]=[
 ['akuma_ope_ope',['room','tact','gamma']],['akuma_mero_mero',['mellow','kiss','rain']],
 ['akuma_bari_bari',['bariPush','dome','bariCharge']],['akuma_doku_doku',['hydra','gasBomb','redPoison']],
 ['akuma_ito_ito',['tamaito','parasite','overheat']],['akuma_yami_yami',['vortex','blackHole','liberation']],
 ['akuma_mera_mera',['fireFist','fireRain','pillar']],['akuma_gura_gura',['guraCrack','guraSkull','guraBuff']],
 ['akuma_hie_hie',['hieSpears','hieBird','hieFreeze']],['akuma_tori_phoenix',['phoenixDash','phoenixTotem','phoenixEnergy']],
];
function fixture(fruitId:string,key='1'){
 const stats=Character.derive({classId:'sword',level:60},E.catalog.classes.sword,E.catalog.factions.pirate,Forge.aggregate({},[]));stats.maxEnergy=1000;
 const battle=E.create(null,stats,start),hero={x:1100,y:850,direction:'right'},nav=navigation();
 Object.assign(battle,{godValleyInstanceId:'visual-room',area:'good-valley',auto:false,autoSkills:false,
  mobs:[{id:'enemy',alive:true,hp:1e7,maxHP:1e7,x:1200,y:850,defense:0,magicDefense:0,attack:10}],targetId:'enemy'});
 const context={hero,nav,stats,baseStats:stats,fruitId,classId:'sword',factionId:'pirate',level:60,now:start,
  dt:.05,rng:()=>.5,shared:{actorId:'self',owns:()=>false},pvp:{hit:()=>{}}};
 E.fruitTransform(battle,true,context);assert.equal(E.fruitCast(battle,key,context),true,fruitId+' accepts its real skill '+key);
 const step=(elapsed:number)=>E.step(battle,{...context,now:start+elapsed});
 const world=(elapsed:number):any=>({mapId:'good-valley',area:'good-valley',direction:'right',serverNow:new Date(start+elapsed).toISOString()});
 return {battle,step,world};
}
function effects(visual:any){
 const a=visual?.advanced;
 return a?[...(a.room?[{...a.room,kind:'room'}]:[]),...a.jobs,...a.trails,
  ...(a.expansion?.dome?[{...a.expansion.dome,kind:'dome'}]:[]),...(a.expansion?.jobs??[]),...(a.expansion?.fields??[]),...(a.expansion?.dots??[]),
  ...(a.rankS?.jobs??[]),...(a.rankS?.burns??[])]:[];
}

for(const [fruitId,kinds]of cases)for(const [index,kind]of kinds.entries())test(`${fruitId} skill ${index+1} publishes its real ${kind} art with a bounded lifetime`,()=>{
 const f=fixture(fruitId,String(index+1));for(let ms=50;ms<=400;ms+=50)f.step(ms);
 const before=structuredClone(f.battle),visual=publicFruitVisual(f.battle,f.world(400)),list=effects(visual),effect=list.find(e=>e.kind===kind);
 assert.ok(effect,`${kind} must reach remote players, even if its server job is already over`);
 assert.equal(visual.fruitId,fruitId);assert.ok(effect.until>effect.started);assert.ok(effect.until-effect.started<=31);
 assert.equal(typeof effect.visualId,'string');
 assert.deepEqual(f.battle,before,'the public projection never advances or edits the battle');
 assert.deepEqual(publicFruitVisual(f.battle,f.world(400)),visual,'repeated snapshots preserve visual identities');
 assert.equal(publicFruitVisual(f.battle,{...f.world(400),area:'other-room'}),null);
 E.cancel(f.battle);assert.equal(publicFruitVisual(f.battle,f.world(450)),null,'cancelled casts cannot survive in the visual history');
});

test('a completed Mera projectile retains confirmed positions between polls, expires and exposes no combat authority',()=>{
 const f=fixture('akuma_mera_mera');for(let ms=50;ms<=1300;ms+=50)f.step(ms);
 assert.equal(f.battle.fruit.advanced.rankS.jobs.length,0,'the real short job finished before the next poll');
 const visual=publicFruitVisual(f.battle,f.world(1300)),projectile=effects(visual).find(e=>e.kind==='fireFist');
 assert.ok(projectile,'a polling observer must still receive the completed projectile');
 assert.ok(projectile.samples.length>=2);assert.ok(projectile.samples.length<=40);
 assert.ok(projectile.samples.some((s:any)=>s.x!==projectile.samples[0].x),'samples come from real server movement');
 for(const sample of projectile.samples){assert.ok(Number.isFinite(sample.at));assert.equal(typeof sample.hit,'boolean');assert.ok(Array.isArray(sample.shots));}
 const wire=JSON.stringify(visual);
 for(const field of ['power','elemental','physical','attack','penetration','magicPen','token','wear','cooldowns','hits','ticks','path'])assert.ok(!wire.includes('"'+field+'":'),field+' is private combat state');
 assert.ok(!effects(publicFruitVisual(f.battle,f.world(4000))).some(e=>e.kind==='fireFist'),'expired history cannot restart a projectile');
});

test('fruit art projection ignores unknown jobs and strips private fields recursively from persisted state',()=>{
 const f=fixture('akuma_doku_doku','2');for(let ms=50;ms<=400;ms+=50)f.step(ms);
 f.battle.fruit.advanced.expansion.jobs.push({kind:'private-admin-job',started:start/1000,until:start/1000+10,token:'secret'});
 const original=f.battle.fruit.advanced.expansion.jobs.find((j:any)=>j.kind==='gasBomb');
 if(original){original.token='secret';original.origin.token='secret';original.shots=[{released:start/1000,token:'secret'}];}
 const visual=publicFruitVisual(f.battle,f.world(400));
 assert.ok(visual);assert.ok(!JSON.stringify(visual).includes('secret'));assert.ok(!JSON.stringify(visual).includes('private-admin-job'));
});

test('persisted visual history is sanitized again, including lanes, stable identifiers and nested samples',()=>{
 const f=fixture('akuma_mera_mera','1');for(let ms=50;ms<=400;ms+=50)f.step(ms);
 const expected=publicFruitVisual(f.battle,f.world(400)),entry=f.battle.fruit.visualHistory.find((r:any)=>r.effect.kind==='fireFist');
 entry.effect.visualId='secret';entry.effect.token='secret';entry.effect.origin.token='secret';entry.effect.samples[0].token='secret';
 f.battle.fruit.visualHistory.push({...structuredClone(entry),lane:'private-admin-lane'});
 f.battle.fruit.visualHistory.push({...structuredClone(entry),lane:'jobs'});
 assert.deepEqual(publicFruitVisual(f.battle,f.world(400)),expected,'malformed persisted metadata cannot enter the public contract');
});

test('twenty-four active actors keep remote fruit history and payload bounded',t=>{
 const combinations:[string,string][]=[['akuma_mera_mera','3'],['akuma_mera_mera','2'],['akuma_tori_phoenix','3'],['akuma_doku_doku','2'],['akuma_bari_bari','1'],['akuma_ito_ito','1']];
 const actors=Array.from({length:24},(_,i)=>fixture(...combinations[i%combinations.length]!));
 const began=performance.now();
 for(let ms=50;ms<=1200;ms+=50)for(const f of actors)f.step(ms);
 const simulationMs=performance.now()-began,projectionBegan=performance.now();
 const snapshots=actors.map(f=>publicFruitVisual(f.battle,f.world(1200)));
 const projectionMs=performance.now()-projectionBegan,bytes=Buffer.byteLength(JSON.stringify(snapshots));
 assert.ok(bytes<160000,'24 active peers must not create an unbounded visual payload');
 for(const f of actors){assert.ok(f.battle.fruit.visualHistory.length<=48);assert.ok(Buffer.byteLength(JSON.stringify(f.battle.fruit.visualHistory))<=24576);}
 for(const visual of snapshots)for(const effect of effects(visual))assert.ok(effect.samples.length<=40);
 t.diagnostic(JSON.stringify({actors:24,simulationSteps:24*24,simulationMs,projectionMs,visualBytes:bytes}));
});

test('the advanced history byte limit includes the public envelope and remains bounded after oversized persistence',t=>{
 const now=1800000000,entry={lane:'rankSJobs',effect:{id:1,kind:'hieSpears',started:now-1.7,until:now+1,duration:2.7,
  origin:{x:100,y:200},direction:[1,0],samples:Array.from({length:40},(_,j)=>({at:now-1.7+j*.04,x:100+j,y:200,hit:false,next:j,
   shots:Array.from({length:8},(_,k)=>({released:now-1+k*.1,index:k,hit:false,point:{x:300+k,y:200},targetId:'aaaaaa'}))}))}};
 const battle:any={hp:100,area:'good-valley',fruit:{id:'akuma_hie_hie',time:now*1000,visualHistory:[entry]}};
 const world:any={area:'good-valley',serverNow:new Date(now*1000).toISOString()};
 const before=structuredClone(battle),visual=publicFruitVisual(battle,world);
 assert.ok(Buffer.byteLength(JSON.stringify(visual),'utf8')<=24576,'the whole public visual payload must fit, including its envelope');
 assert.deepEqual(battle,before,'trimming a response must not rewrite a persisted battle');
 battle.fruit.visualHistory=Array.from({length:48},(_,id)=>({...structuredClone(entry),effect:{...structuredClone(entry.effect),id}}));
 const began=performance.now(),large=publicFruitVisual(battle,world),projectionMs=performance.now()-began;
 assert.ok(Buffer.byteLength(JSON.stringify(large),'utf8')<=24576);
 assert.ok(effects(large).length<=48);
 for(const effect of effects(large)){assert.ok(effect.samples.length>=2);assert.ok(effect.samples.length<=40);}
 t.diagnostic(JSON.stringify({persistedBytes:Buffer.byteLength(JSON.stringify(battle)),projectionMs,visualBytes:Buffer.byteLength(JSON.stringify(large))}));
});

test('Hie ice art ends when a real basic hit shatters its target freeze',()=>{
 const f=fixture('akuma_hie_hie','3');for(let ms=50;ms<=400;ms+=50)f.step(ms);
 const target=f.battle.mobs[0];assert.ok(target.rankSFreezeUntil>(start+400)/1000);
 f.battle.auto=true;
 let shatteredAt=0;
 for(let ms=450;ms<=3000;ms+=50){f.step(ms);if(target.rankSFreezeUntil===0){shatteredAt=ms;break;}}
 assert.ok(shatteredAt,'an actual authoritative hit consumes the freeze');
 f.step(shatteredAt+50);
 const ice=effects(publicFruitVisual(f.battle,f.world(shatteredAt+50))).find(e=>e.kind==='hieFreeze');
 assert.ok(ice);assert.ok(ice.until<=(start+shatteredAt+50)/1000,'presentation cannot claim the target stayed frozen after shattering');
 for(let ms=shatteredAt+100;ms<=shatteredAt+2100;ms+=50)f.step(ms);
 assert.ok(!effects(publicFruitVisual(f.battle,f.world(shatteredAt+2100))).some(e=>e.kind==='hieFreeze'),'an expired freeze cannot be restored from its still-existing combat job');
});

for(const [key,kind,duration]of [['1','phoenixDash',.97],['2','phoenixTotem',7.5],['3','phoenixEnergy',1.4]] as const)
 test(`the confirmed ${kind} retains its approved visual tail after the combat job ends`,()=>{
  const f=fixture('akuma_tori_phoenix',key),end=key==='2'?7300:1700;
  for(let ms=50;ms<=end;ms+=50)f.step(ms);
  assert.equal(f.battle.fruit.advanced.rankS.jobs.length,0);
  const visual=effects(publicFruitVisual(f.battle,f.world(end))).find(e=>e.kind===kind);
  assert.ok(visual);assert.equal(visual.visualUntil,visual.started+duration);
  assert.ok(visual.visualUntil>visual.until,'authored after-effects do not extend combat lifetime');
 });
