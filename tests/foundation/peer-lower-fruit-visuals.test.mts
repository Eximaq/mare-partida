import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {publicFruitVisual} from '../../apps/game-server/src/characters/peer-appearance.js';

const require=createRequire(import.meta.url),E=require('../../world-battle.cjs'),Lower=require('../../fruit-lower-visuals.cjs');
const C=require('../../character-system.js'),F=require('../../forge-system.js'),navigation=require('../../kingdom-war-navigation.cjs').navigation;
const start=Date.now();
function fixture(fruitId:string,key='1'){
 const stats=C.derive({classId:'sword',level:60},E.catalog.classes.sword,E.catalog.factions.pirate,F.aggregate({},[]));stats.maxEnergy=1000;
 const battle=E.create(null,stats,start),hero={x:1100,y:850,direction:'right'},nav=navigation();
 Object.assign(battle,{godValleyInstanceId:'lower-visual-room',area:'good-valley',auto:false,autoSkills:false,
  mobs:[{id:'enemy',alive:true,hp:1e7,maxHP:1e7,x:1200,y:850,defense:0,magicDefense:0,attack:10}],targetId:'enemy'});
 const context={hero,nav,stats,baseStats:stats,fruitId,classId:'sword',factionId:'pirate',level:60,now:start,
  dt:.05,rng:()=>.5,shared:{actorId:'self',owns:()=>false},pvp:{hit:()=>{}}};
 E.fruitTransform(battle,true,context);
 if(fruitId==='akuma_neko_leopard'&&key==='2')battle.mobs[0].x=1180;
 if(fruitId==='akuma_kuku_kuku'){battle.mobs[0].alive=false;battle.mobs[0].hp=0;battle.mobs[0].corpseUntil=start+10000;}
 assert.equal(E.fruitCast(battle,key,context),true,fruitId+' accepts real skill '+key);
 const step=(elapsed:number)=>E.step(battle,{...context,now:start+elapsed});
 const world=(elapsed:number):any=>({mapId:'good-valley',area:'good-valley',direction:'right',serverNow:new Date(start+elapsed).toISOString()});
 return {battle,hero,context,step,world};
}
function effects(visual:any){
 const e=visual?.effects;
 return e?[...e.shots,...e.jobs,...e.flags,...e.buffs,...e.actions,...e.jikiShots,...e.bursts,...e.food,...e.marks,
  ...(e.jikiCharge?[e.jikiCharge]:[]),...(e.genie?[e.genie]:[])]:[];
}
const cases:[string,string,string][]=[
 ['akuma_doru_doru','1','doru'],['akuma_doru_doru','2','doru'],['akuma_mato_mato','1','mato'],['akuma_mato_mato','2','mato-mark'],
 ['akuma_horu_horu','1','horu'],['akuma_horu_horu','2','horu-heal'],['akuma_supa_supa','1','supa-slash'],['akuma_supa_supa','2','supa'],
 ['akuma_beri_beri','2','beri-separation'],
 ['akuma_neko_leopard','1','neko-dash'],['akuma_neko_leopard','2','neko-combo'],['akuma_ushi_giraffe','1','ushi'],['akuma_ushi_giraffe','2','ushi'],
 ['akuma_inu_wolf','1','wolf'],['akuma_inu_wolf','2','wolf'],['akuma_ushi_bison','1','bison'],['akuma_ushi_bison','2','bison'],
 ['akuma_bomu_bomu','1','bomu'],['akuma_bomu_bomu','2','bomu'],['akuma_kobu_kobu','1','revolution'],['akuma_kobu_kobu','2','deposition'],
 ['akuma_hana_hana','1','punch'],['akuma_hana_hana','2','choke'],['akuma_beta_beta','1','beta-burst'],['akuma_beta_beta','2','root'],
 ['akuma_jiki_jiki','1','jiki-charge'],['akuma_jiki_jiki','2','rocket'],['akuma_hoya_hoya','1','genie'],
 ['akuma_uma_uma','2','zoan-vfx'],['akuma_tori_albatroz','1','zoan-vfx'],['akuma_inu_dachshund','3','zoan-vfx'],['akuma_kuku_kuku','1','food'],
];
for(const [fruitId,key,kind]of cases)test(`${fruitId} ${key} exposes confirmed ${kind} artwork to peers without combat authority`,()=>{
 const f=fixture(fruitId,key);for(let ms=50;ms<=500;ms+=50)f.step(ms);
 const before=structuredClone(f.battle),visual=publicFruitVisual(f.battle,f.world(500)),item=effects(visual).find(e=>e.kind===kind);
 assert.ok(item,kind+' must survive the next network poll');
 assert.ok(item.until>item.started);assert.ok(item.until-item.started<=65);
 assert.equal(typeof item.visualId,'string');assert.ok(item.samples.length<=40);
 assert.deepEqual(f.battle,before,'presentation must be a pure read');
 const wire=JSON.stringify(visual);
 for(const field of ['attack','power','physical','elemental','penetration','wear','token','baseStats','cooldowns','path','nextHit','targetHits'])assert.ok(!wire.includes('"'+field+'":'),field+' cannot be public');
 assert.equal(publicFruitVisual(f.battle,{...f.world(500),area:'other-room'}),null);
 E.cancel(f.battle);assert.equal(publicFruitVisual(f.battle,f.world(550)),null,'cancel clears lower art');
});

test('lower projectile history has stable identities and real positions after completion and reload',()=>{
 const f=fixture('akuma_jiki_jiki','2');for(let ms=50;ms<=700;ms+=50)f.step(ms);
 assert.equal(f.battle.fruit.effects.jikiShots.length,0,'the real rocket ended between polls');
 const visual=publicFruitVisual(f.battle,f.world(700)),rocket=effects(visual).find(e=>e.kind==='rocket');
 assert.ok(rocket);assert.ok(rocket.samples.length>=2);
 assert.ok(rocket.samples.some((s:any)=>s.x!==rocket.samples[0].x));
 assert.deepEqual(publicFruitVisual(JSON.parse(JSON.stringify(f.battle)),f.world(700)),visual);
 assert.ok(!effects(publicFruitVisual(f.battle,f.world(4000))).some(e=>e.kind==='rocket'));
});

test('removing an earlier projectile does not restart the remaining clip',()=>{
 const f=fixture('akuma_bomu_bomu','2');for(let ms=50;ms<=250;ms+=50)f.step(ms);
 const first=publicFruitVisual(f.battle,f.world(250)).effects.shots;
 assert.equal(first.length,2);
 const later=first.reduce((a:any,b:any)=>a.launch>b.launch?a:b);
 let elapsed=250;
 while(elapsed<600&&f.battle.fruit.effects.shots.length>1){elapsed+=50;f.step(elapsed);}
 assert.equal(f.battle.fruit.effects.shots.length,1,'first real bomb must finish before the second');
 const active=publicFruitVisual(f.battle,f.world(elapsed)).effects.shots.filter((p:any)=>p.until>(start+elapsed)/1000);
 assert.equal(active.length,1);assert.equal(active[0].visualId,later.visualId);
 assert.deepEqual(publicFruitVisual(JSON.parse(JSON.stringify(f.battle)),f.world(elapsed)),publicFruitVisual(f.battle,f.world(elapsed)));
});

test('Doru keeps one clip identity through the confirmed flight and root phases',()=>{
 const f=fixture('akuma_doru_doru','2');for(let ms=50;ms<=250;ms+=50)f.step(ms);
 const flight=publicFruitVisual(f.battle,f.world(250)).effects.shots.find((p:any)=>p.phase==='flight');
 assert.ok(flight);
 for(let ms=300;ms<=500;ms+=50)f.step(ms);
 const root=publicFruitVisual(f.battle,f.world(500)).effects.shots.find((p:any)=>p.phase==='root');
 assert.ok(root);assert.equal(root.visualId,flight.visualId);
 assert.ok(root.samples.some((s:any)=>s.phase==='flight'));assert.ok(root.samples.some((s:any)=>s.phase==='root'));
});

for(const key of ['1','2'])test('Bomu '+key+' impact lasts only the approved impact frames',()=>{
 const f=fixture('akuma_bomu_bomu',key);for(let ms=50;ms<=1000;ms+=50)f.step(ms);
 const burst=effects(publicFruitVisual(f.battle,f.world(1000))).find(e=>e.kind==='bomu-impact');
 assert.ok(burst);
 const art=require('../../rank-c-expansion.js').effects[key==='1'?'breath':'bomb'];
 const expected=art.frames.slice(key==='1'?7:15).reduce((n:number,frame:any)=>n+frame.duration,0)/1000;
 assert.ok(Math.abs(burst.until-burst.started-expected)<1e-6);
});

test('Jiki rocket impact lasts only its approved impact frames',()=>{
 const f=fixture('akuma_jiki_jiki','2');for(let ms=50;ms<=1000;ms+=50)f.step(ms);
 const burst=effects(publicFruitVisual(f.battle,f.world(1000))).find(e=>e.kind==='jiki-impact');
 assert.ok(burst);const art=require('../../jiki-system.js');
 const expected=art.effects.rocket.frames.slice(art.rules.flightFrames).reduce((n:number,frame:any)=>n+frame.duration,0)/1000;
 assert.ok(Math.abs(burst.until-burst.started-expected)<1e-6);
});

test('released Jiki mass and empowered Hoya summon keep confirmed visual history',()=>{
 const mass=fixture('akuma_jiki_jiki','1');for(let ms=50;ms<=800;ms+=50)mass.step(ms);
 assert.ok(E.fruitCast(mass.battle,'1',{...mass.context,now:start+800}));
 for(let ms=850;ms<=1500;ms+=50)mass.step(ms);
 const released=effects(publicFruitVisual(mass.battle,mass.world(1500))).find(e=>e.kind==='mass');
 assert.ok(released);assert.ok(released.samples.some((s:any)=>s.x!==released.samples[0].x));
 const summon=fixture('akuma_hoya_hoya','1');for(let ms=50;ms<=550;ms+=50)summon.step(ms);
 const before=publicFruitVisual(summon.battle,summon.world(550)).effects.genie;
 assert.equal(before.scale,1);assert.ok(E.fruitCast(summon.battle,'2',{...summon.context,now:start+550}));
 for(let ms=600;ms<=1100;ms+=50)summon.step(ms);
 const genie=publicFruitVisual(summon.battle,summon.world(1100)).effects.genie;
 assert.equal(genie.visualId,before.visualId);assert.equal(genie.scale,1.5);
 assert.equal(genie.buffUntil,summon.battle.fruit.effects.genie.buffUntil);
 assert.ok(genie.samples.some((s:any)=>s.scale===1));assert.ok(genie.samples.some((s:any)=>s.scale===1.5));
 assert.equal(genie.baseStats,undefined);assert.equal(genie.hp,undefined);assert.equal(genie.pending,undefined);
});

test('unconsumed Kuku food keeps one identity after more than a minute on the ground',()=>{
 const f=fixture('akuma_kuku_kuku','1');for(let ms=50;ms<=1500;ms+=50)f.step(ms);
 const original=publicFruitVisual(f.battle,f.world(1500)).effects.food;
 assert.equal(original.length,1);
 for(const ms of [62000,63000,64000,65000]){
  f.step(ms);const food=publicFruitVisual(f.battle,f.world(ms)).effects.food;
  assert.equal(food.length,1,'one uneaten item must not accumulate overlapping clips');
  assert.equal(food[0].visualId,original[0].visualId);
 }
});

test('lower art whitelist rejects unknown effects and malformed persisted samples and stays bounded',()=>{
 const f=fixture('akuma_doru_doru');for(let ms=50;ms<=400;ms+=50)f.step(ms);
 f.battle.fruit.effects.shots.push({kind:'private-admin',token:'secret',x:Infinity,y:0});
 const raw=f.battle.fruit.effects.shots[0];if(raw){raw.token='secret';raw.wear={itemId:'private-item'};}
 const visual=Lower.view(f.battle.fruit,(start+400)/1000);
 assert.ok(visual);assert.ok(!JSON.stringify(visual).includes('secret'));assert.ok(!JSON.stringify(visual).includes('private-'));
 const repeated=JSON.parse(JSON.stringify(f.battle.fruit));
 repeated.lowerHistory=Array.from({length:1500},(_,i)=>({...repeated.lowerHistory[0],effect:{...repeated.lowerHistory[0]?.effect,visualId:'oversized-'+i}}));
 assert.ok(JSON.stringify(Lower.view(repeated,(start+400)/1000)).length<=24576);
});

test('Beri separation follows its confirmed 1.5 second lifetime and clears on cancellation',()=>{
 const f=fixture('akuma_beri_beri','2');for(let ms=50;ms<=500;ms+=50)f.step(ms);
 const separation=effects(publicFruitVisual(f.battle,f.world(500))).find(e=>e.kind==='beri-separation');
 assert.ok(separation);assert.equal(separation.until-separation.started,1.5);
 assert.equal(separation.until,f.battle.fruit.effects.invulnerableUntil);
 E.cancel(f.battle);f.step(550);
 assert.equal(publicFruitVisual(f.battle,f.world(550)),null,'old fruit events must not recreate cancelled separation');
});

test('persisted lower art cannot expose an arbitrary visual identifier or crash on inherited keys',()=>{
 const f=fixture('akuma_doru_doru','2');for(let ms=50;ms<=500;ms+=50)f.step(ms);
 const history=f.battle.fruit.lowerHistory;
 history[0].effect.visualId=f.battle.fruit.id+':shots:private-secret-id';
 history[0].effect.token='private-secret';history[0].effect.samples[0].token='private-secret';
 history.push({lane:'__proto__',effect:{...history[0].effect}});
 const wire=JSON.stringify(Lower.view(f.battle.fruit,(start+500)/1000));
 assert.ok(!wire.includes('private-secret'));
 assert.equal(Lower.view({...f.battle.fruit,id:'__proto__'},(start+500)/1000),null);
});

test('lower history bounds actual UTF-8 bytes as well as effects and samples',()=>{
 const f=fixture('akuma_doru_doru','2');for(let ms=50;ms<=500;ms+=50)f.step(ms);
 const original=f.battle.fruit.lowerHistory[0],now=(start+500)/1000;
 f.battle.fruit.lowerHistory=Array.from({length:48},(_,i)=>({lane:original.lane,effect:{...original.effect,
  visualId:f.battle.fruit.id+':shots:doru:'+i,sequence:i+1,targetId:'海'.repeat(100),
  samples:Array.from({length:40},(_,j)=>({at:now-1.7+j*.04,x:1200+j,y:850,targetId:'海'.repeat(100),phase:'root',elapsed:j*40}))}}));
 const wire=JSON.stringify(Lower.view(f.battle.fruit,now));
 assert.ok(Buffer.byteLength(wire,'utf8')<=24576);
});

test('lower presentation capture leaves authoritative damage, resources and movement unchanged',()=>{
 const observe=Lower.observe;
 for(const [fruitId,key]of cases){
  const normal=fixture(fruitId,key);for(let ms=50;ms<=800;ms+=50)normal.step(ms);
  let disabled:ReturnType<typeof fixture>;
  try{Lower.observe=()=>{};disabled=fixture(fruitId,key);for(let ms=50;ms<=800;ms+=50)disabled.step(ms);}
  finally{Lower.observe=observe;}
  for(const f of [normal,disabled!]){
   delete f.battle.fruit.lowerHistory;delete f.battle.fruit.lowerVisualSeq;delete f.battle.fruit.lowerNextSequence;
   for(const p of [...f.battle.fruit.effects.shots??[],...f.battle.fruit.effects.jikiShots??[]]){delete p.visualSequence;delete p.visualStarted;}
  }
  assert.deepEqual(normal.battle,disabled!.battle,fruitId+' '+key+' combat state');
  assert.deepEqual(normal.hero,disabled!.hero,fruitId+' '+key+' movement');
 }
});
