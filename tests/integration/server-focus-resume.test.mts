import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {authDatabase} from './auth-support.mjs';
import {tickWorldBattles} from '../../apps/game-server/src/characters/battle.js';
const require=createRequire(import.meta.url),E=require('../../world-battle.cjs'),C=require('../../character-system.js');
async function actor(f:any){
 const login=await f.service.login(randomUUID()+'@example.invalid','fixture');
 const c=await f.service.createCharacter(login.token,{name:'Focus '+randomUUID().slice(0,6),classId:'gunner',factionId:'pirate'});
 let lease=await f.service.acquireControl(login.token,c.id);
 const read=()=>f.service.onlineState(login.token,c.id);
 const doit=async(action:string,payload:any={})=>f.service.command(login.token,c.id,{requestId:randomUUID(),expectedVersion:(await read()).state.version,action,payload,control:{epoch:lease.epoch,token:lease.token}});
 for(const action of ['items.initialize','world.initialize','battle.start'])await doit(action);
 await f.pool.query('INSERT INTO mare_game.talent_legacy_allowances(character_id,budget) VALUES($1,20)',[c.id]);
 await f.pool.query('UPDATE mare_game.character_progression SET gold=50000 WHERE character_id=$1',[c.id]);
 await doit('talents.commit',{build:{nodes:{'gunner-0-0':10},keystone:'focus',ultimate:null}});
 await doit('prison.enter',{floor:1});
 return {c,read,doit,resume:async()=>{lease=await f.service.acquireControl(login.token,c.id,lease.epoch);}};
}
function impact(b:any,build:any,{prepare=false}={}){
 const stats={...C.derive({classId:'gunner',level:1,attributes:C.empty()},E.catalog.classes.gunner,E.catalog.factions.pirate,{attack:0,defense:0,hp:0}),physical:100,elemental:100,attack:100,maxHP:1000,maxEnergy:1000,healthRegen:0,vitalityHealthRegen:0,vitalityRegenRate:0,energyRegen:0,accuracy:1,crit:0,evasion:0,defense:0,speed:1,range:180};
 const mob=b.mobs[0];if(prepare)Object.assign(mob,{maxHP:10000,hp:10000,defense:0,magicDefense:0,attack:0,attackClock:999,patrolClock:999});
 b.mobs=[mob];b.hp=1000;b.auto=false;b.autoSkills=false;
 const hero={x:mob.x-170,y:mob.y,direction:'right'},nav={map:{width:4000,height:4000,spawn:{...hero}},walkable:()=>true,clear:()=>true,move:()=>{},projectileClear:()=>true,path:()=>[],follow:()=>{}};
 let now=Date.now();const step=()=>E.step(b,{hero,nav,stats,baseStats:stats,classId:'gunner',factionId:'pirate',level:1,build,rng:()=>0,now:now+=50,dt:.05});
 b.pending={targetId:mob.id,remaining:0};step();for(let i=0;i<50&&b.projectiles.length;i++)step();
 assert.equal(b.projectiles.length,0);const hit=b.events.filter((e:any)=>e.type==='damage').at(-1);assert(hit);return {hit,hero};
}

for(const reason of ['control','clock'])test(`Focus first-hit memory survives ${reason} pause without preserving transient talent timers`,async()=>authDatabase(async f=>{
 const a=await actor(f),before=await a.read(),b=before.battle,build=before.talents!.build;
 const first=impact(b,build,{prepare:true});assert.equal(first.hit.critical,true);
 const target=b.mobs[0].id,hp=b.mobs[0].hp;
 b.talents.seen.push('retired-enemy');Object.assign(b.talents,{adaptive:7,combo:5,shield:80,shieldTime:5,bloodlust:10,combatRemaining:6});
 b.talentCooldowns.energyShieldUntil=Date.now()+90000;
 await f.pool.query('UPDATE mare_game.character_world SET x=$2,y=$3 WHERE character_id=$1',[a.c.id,first.hero.x,first.hero.y]);
 await f.pool.query("UPDATE mare_game.character_battles SET simulation=$2,tick_at=clock_timestamp()-interval '5 seconds' WHERE character_id=$1",[a.c.id,JSON.stringify(b)]);
 if(reason==='control')await a.resume();else await tickWorldBattles(f.pool);
 const after=await a.read(),paused=after.battle;
 assert.equal(paused.mobs[0].id,target);assert.equal(paused.mobs[0].hp,hp);
 assert.deepEqual(paused.talents?.seen,[target],'a still-live enemy must remember its first valid hit');
 for(const key of ['adaptive','combo','shield','shieldTime','bloodlust','combatRemaining'])assert.equal(paused.talents[key],0,key);
 assert.equal(paused.talentCooldowns.energyShieldUntil,b.talentCooldowns.energyShieldUntil);
 const second=impact(paused,build);assert.equal(second.hit.critical,false);assert(second.hit.amount<first.hit.amount);
 await a.doit('world.return');await a.doit('world.travel',{islandId:'dawn'});
 const next=(await a.read()).battle;assert.notEqual(next.mobs[0].id,target);assert.equal(next.talents,null);
 assert.equal(impact(next,build,{prepare:true}).hit.critical,true,'a genuinely new encounter receives its first hit');
}));
