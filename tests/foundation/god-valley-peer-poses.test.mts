import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {publicPartyAttackPoses} from '../../apps/game-server/src/characters/peer-appearance.js';

const require=createRequire(import.meta.url);
const E=require('../../world-battle.cjs');
const UI=require('../../apps/account-client/game-ui.js');
const C=require('../../character-system.js');
const catalog=require('../../character-catalog.js').create({characters:C});
const sampled=Date.parse('2026-12-03T21:00:01Z');
const world:any={mapId:'good-valley',area:'good-valley',direction:'right',serverNow:new Date(sampled).toISOString()};

test('God Valley preserves a short remote attack between polling frames',()=>{
 const battle={godValleyInstanceId:'god-valley:2026-12-03',hp:100,seq:2,peerPoseFloor:0,
  events:[{type:'attack',seq:2,id:'enemy',startedAt:sampled-600,duration:.5,direction:'left'}]};
 assert.deepEqual(publicPartyAttackPoses(battle,world,'sword'),[
  {startedAt:sampled-600,duration:.5,direction:'left',weaponless:false},
 ]);
 battle.peerPoseFloor=2;
 assert.deepEqual(publicPartyAttackPoses(battle,world,'sword'),[],'cancelled poses must not replay');
});

test('God Valley fruit casts record their unarmed pose for remote players',()=>{
 const stats=C.derive({classId:'sword',level:30,attributes:C.empty()},catalog.classes.sword,catalog.factions.pirate,{attack:0,defense:0,hp:0});
 const b=E.create(null,stats,sampled-600),hero={x:600,y:800,direction:'right'};
 Object.assign(b,{godValleyInstanceId:'god-valley:2026-12-03',area:'good-valley',energy:1000,auto:false,autoSkills:false,
  mobs:[{id:'enemy',alive:true,hp:1000,maxHP:1000,x:630,y:800,defense:0,magicDefense:0}],targetId:'enemy'});
 const nav={map:{width:3840,height:3072,spawn:hero},walkable:()=>true,projectileClear:()=>true};
 assert(E.fruitCast(b,'1',{hero,nav,stats,baseStats:stats,fruitId:'akuma_mera_mera',classId:'sword',factionId:'pirate',level:30,now:sampled-600,rng:()=>.5}));
 const pose=b.events.find((event:any)=>event.type==='fruitPose');
 assert(pose,'the real fruit command must publish a pose event');
 assert.equal(pose.startedAt,sampled-600);
 const visible=publicPartyAttackPoses(b,world,'sword');
 assert.equal(visible.length,1);
 assert.equal(visible[0]?.weaponless,true);
 assert.equal(visible[0]?.direction,'right');
 assert.equal(pose.area,'good-valley');
 const lateFrame={...b,fruit:{...b.fruit,castVisual:null}};
 assert.deepEqual(UI.fruitCastPose(lateFrame,sampled),{
  fruitId:'akuma_mera_mera',startedAt:pose.startedAt,duration:pose.duration,direction:'right',weaponless:true,
 });
 assert.equal(UI.fruitCastPose({...lateFrame,area:'beach'},sampled),null);
});
