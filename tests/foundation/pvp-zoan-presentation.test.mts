import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {publicPartyAttackPoses} from '../../apps/game-server/src/characters/peer-appearance.js';

const require=createRequire(import.meta.url);
const E=require('../../world-battle.cjs');
const Character=require('../../character-system.js');
const Forge=require('../../forge-system.js');
const navigation=require('../../kingdom-war-navigation.cjs').navigation;
const start=Date.parse('2026-12-06T12:00:00Z');

// Durations match the existing authored actions. This contract changes only
// remote presentation, never the hit, cooldown, movement or resource cost.
const examples:[string,string,string,number][]=[
 ['akuma_tori_albatroz','1','attack',.75],
 ['akuma_uma_uma','2','special',.75],
 ['akuma_inu_dachshund','3','attack',.75],
 ['akuma_tori_phoenix','1','dash',.7],
 ['akuma_ryu_ryu','1','bite',20/12],
 ['akuma_ryu_ryu','2','tail',21/12],
 ['akuma_ushi_giraffe','1','headbutt',5/12],
 ['akuma_neko_leopard','1','dash',.75],
 ['akuma_neko_leopard','2','attack',.897],
 ['akuma_ushi_bison','1','dash',.67],
];

for(const [fruitId,key,action,duration] of examples)test(`${fruitId} skill ${key} publishes its authored remote pose`,()=>{
 const stats=Character.derive({classId:'sword',level:60},E.catalog.classes.sword,E.catalog.factions.pirate,Forge.aggregate({},[]));
 stats.maxEnergy=1000;
 const battle=E.create(null,stats,start),hero={x:1100,y:850,direction:'right'},nav=navigation();
 Object.assign(battle,{godValleyInstanceId:'presentation-room',area:'good-valley',auto:false,autoSkills:false,
  mobs:[{id:'enemy',alive:true,hp:100000,maxHP:100000,x:1140,y:850,defense:0,magicDefense:0}],targetId:'enemy'});
 const context={hero,nav,stats,baseStats:stats,fruitId,classId:'sword',factionId:'pirate',level:60,now:start,
  dt:.05,rng:()=>.5,shared:{actorId:'self',owns:()=>false},pvp:{hit:()=>{}}};
 assert.equal(E.fruitTransform(battle,true,context),true);
 assert.equal(E.fruitCast(battle,key,context),true);
 E.step(battle,{...context,now:start+50});
 const world:any={mapId:'good-valley',area:'good-valley',direction:'right',serverNow:new Date(start+200).toISOString()};
 const poses=publicPartyAttackPoses(battle,world,'sword');
 assert.deepEqual(poses,[{fruitId,fruitKey:key,action,special:true,startedAt:start+50,duration,direction:'right',weaponless:false}]);
 assert.deepEqual(publicPartyAttackPoses(battle,{...world,serverNow:new Date(start+50+duration*1000+1801).toISOString()},'sword'),[],'expired casts do not reappear');
 E.cancel(battle);
 assert.deepEqual(publicPartyAttackPoses(battle,world,'sword'),[],'cancellation prevents a stale special from replaying');
});

test('Wolf remote charge ends with the real collision and recovery instead of holding the timeout pose',()=>{
 const stats=Character.derive({classId:'sword',level:60},E.catalog.classes.sword,E.catalog.factions.pirate,Forge.aggregate({},[]));
 stats.maxEnergy=1000;
 const battle=E.create(null,stats,start),hero={x:1100,y:850,direction:'right'},nav=navigation();
 Object.assign(battle,{godValleyInstanceId:'presentation-room',area:'good-valley',auto:false,autoSkills:false,
  mobs:[{id:'enemy',alive:true,hp:100000,maxHP:100000,x:1340,y:850,defense:0,magicDefense:0}],targetId:'enemy'});
 const context={hero,nav,stats,baseStats:stats,fruitId:'akuma_inu_wolf',classId:'sword',factionId:'pirate',level:60,now:start,
  dt:.05,rng:()=>.5,shared:{actorId:'self',owns:()=>false},pvp:{hit:()=>{}}};
 assert.ok(E.fruitTransform(battle,true,context));
 assert.ok(E.fruitCast(battle,'1',context));
 E.step(battle,{...context,now:start+50});
 const world:any={mapId:'good-valley',area:'good-valley',direction:'right',serverNow:new Date(start+100).toISOString()};
 assert.deepEqual(publicPartyAttackPoses(battle,world,'sword'),[{
  fruitId:'akuma_inu_wolf',fruitKey:'1',action:'charge',special:true,startedAt:start+50,duration:1.5,direction:'right',weaponless:false,
 }]);
 let finished:number|undefined;
 for(let elapsed=100;elapsed<=1500;elapsed+=50){
  E.step(battle,{...context,now:start+elapsed});
  finished??=battle.fruit.effects.action?.finished;
 }
 assert.ok(finished,'the real charge hit its target');
 assert.equal(battle.fruit.effects.action,undefined,'the recovery ended');
 const [pose]=publicPartyAttackPoses(battle,{...world,serverNow:new Date(start+1500).toISOString()},'sword');
 assert.ok(pose);
 assert.ok(pose.duration<1.5,'the timeout must not keep an already completed charge on screen');
 assert.ok(Math.abs((pose.startedAt+pose.duration*1000)-(finished*1000+1000/3))<1,'the public ending follows the real impact and four recovery frames');
 assert.equal(battle.events.filter((event:any)=>event.type==='fruit'&&event.key==='1').length,1,'duration updates do not create duplicate casts');
});
