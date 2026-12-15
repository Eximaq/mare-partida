import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import type {PoolClient} from 'pg';
import {readBattle,storeBattle} from '../../apps/game-server/src/characters/battle.js';

const require=createRequire(import.meta.url),E=require('../../world-battle.cjs');
const C=require('../../character-system.js'),T=require('../../talent-system.js');

test('real battle storage and read projection retain the bounded visual envelope across a worker restart',async()=>{
 const stats={...C.derive({classId:'healer',level:40},E.catalog.classes.healer,E.catalog.factions.pirate,{attack:0,defense:0,hp:0}),
  maxHP:1000,maxEnergy:300,healthRegen:10,vitalityHealthRegen:0,vitalityRegenRate:0,energyRegen:20,healingReceivedPercent:0};
 const context={stats,classId:'healer',level:40,factionId:'pirate',hero:{x:1000,y:1000,direction:'right'},build:T.empty(),
  shared:{actorId:'self',owns:()=>false},nav:{map:{spawn:{x:1000,y:1000},width:3072,height:2304},walkable:()=>true,projectileClear:()=>true},
  now:1050,dt:.05,rng:()=>.5};
 const battle=E.create(null,stats,1000,()=>.5);Object.assign(battle,{area:'beach',auto:false,autoSkills:false,hp:500,energy:100});
 E.step(battle,context);
 assert.deepEqual(Object.keys(battle.resourceVisuals),['heal','energy']);
 assert.ok(Buffer.byteLength(JSON.stringify(battle.resourceVisuals),'utf8')<160);
 let stored:any=null;
 const client={async query(sql:string,args:any[]=[]){
  if(sql.startsWith('UPDATE mare_game.character_battles SET simulation=')){stored=JSON.parse(args[1]);return {rows:[],rowCount:1};}
  if(sql.includes("to_regclass('mare_game.character_battles')"))return {rows:[{present:true}],rowCount:1};
  if(sql.startsWith('SELECT simulation FROM mare_game.character_battles'))return {rows:[{simulation:JSON.parse(JSON.stringify(stored))}],rowCount:1};
  throw Error('Unexpected persistence query: '+sql);
 }} as unknown as PoolClient;
 await storeBattle(client,'self',battle,false);
 const resumed=await readBattle(client,'self');assert.deepEqual(resumed,battle);
 const next={...context,now:1500,dt:.45};E.step(battle,next);E.step(resumed,next);
 assert.deepEqual(resumed,battle,'serialized restart must produce identical HP, cooldowns and visual receipts');
 assert.equal(resumed.resourceVisuals,undefined);
 const heals=resumed.events.filter((e:any)=>e.type==='heal'),energy=resumed.events.filter((e:any)=>e.type==='energy');
 assert.equal(heals.length,1);assert.equal(energy.length,1);
 assert.ok(Math.abs(heals[0].amount-5)<1e-8);assert.ok(Math.abs(energy[0].amount-10)<1e-8);
 assert.equal(resumed.hp,505);assert.equal(resumed.energy,110);
 const seq=resumed.seq;E.flushRecovery(resumed,1500,{force:true});assert.equal(resumed.seq,seq);
});
