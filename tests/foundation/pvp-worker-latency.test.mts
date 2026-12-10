import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {EventEmitter} from 'node:events';
import vm from 'node:vm';
import {createTickLane} from '../../apps/game-server/src/tick-lane.js';
import {createSimulationPool} from '../../apps/game-server/src/simulation-pool.js';

test('the default supervisor starts and drains a dedicated PvP worker alongside PvE',async()=>{
 const spawned:any[]=[];
 const pool=createSimulationPool({databaseUrl:'postgresql://test@127.0.0.1/test',counts:{solo:2,party:1},spawn:(_url,options)=>{
  const worker=new EventEmitter() as any;worker.threadId=spawned.length+1;
  worker.postMessage=()=>{worker.threadId=-1;queueMicrotask(()=>worker.emit('exit',0));};
  worker.terminate=async()=>{worker.threadId=-1;worker.emit('exit',0);return 0;};
  spawned.push({worker,kind:(options.workerData as any).kind});queueMicrotask(()=>worker.emit('message',{type:'ready'}));return worker;
 }});
 try{await pool.start();assert.equal(pool.healthy(),true);assert.equal(spawned.filter(x=>x.kind==='pvp').length,1);}
 finally{await pool.stop();}
 assert.ok(spawned.every(x=>x.worker.threadId===-1));
});

test('a busy PvE task cannot delay either PvP job and a busy PvP lane never queues catch-up',async()=>{
 const source=readFileSync(new URL('../../apps/game-server/src/simulation-worker.ts',import.meta.url),'utf8');
 const block=source.slice(source.indexOf('const lane='),source.indexOf('let stopped='));
 assert.ok(block);
 let release!:()=>void;const held=new Promise<void>(resolve=>{release=resolve;}),calls:string[]=[],budgets:number[]=[];
 const job=(name:string,busy=false)=>async(_pool:any,_shard:any,budget:number)=>{calls.push(name);budgets.push(budget);if(busy)await held;return 1;};
 const lane=vm.runInNewContext(block+';lane',{kind:'pvp',pool:{},shard:{index:0,count:1},index:0,createTickLane,
  tickWorldBattles:job('solo',true),tickPartyBattles:job('party',true),tickChroniclesBattles:job('chronicles',true),
  tickWeeklyBosses:job('weekly',true),tickKingdomWar:job('kingdom',true),tickGodValley:job('valley',true),tickDuels:job('duel',true)});
 try{
  lane.tick();await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(calls.sort(),['duel','valley']);assert.ok(budgets.every(ms=>ms>0&&ms<=40));
  lane.tick();lane.tick();await new Promise(resolve=>setImmediate(resolve));assert.equal(calls.length,2);
 }finally{release();await lane.stop();}
 assert.equal(lane.flush().skipped,2);
});

test('one rejected PvP job cannot release the lane while the other job still owns its room',async()=>{
 const source=readFileSync(new URL('../../apps/game-server/src/simulation-worker.ts',import.meta.url),'utf8');
 const block=source.slice(source.indexOf('const lane='),source.indexOf('let stopped='));
 let release!:()=>void;const held=new Promise<void>(resolve=>{release=resolve;});
 let duels=0,valleys=0;
 const lane=vm.runInNewContext(block+';lane',{kind:'pvp',pool:{},shard:{index:0,count:1},index:0,createTickLane,
  tickDuels:async()=>{duels++;throw Error('database failure');},tickGodValley:async()=>{valleys++;await held;return 1;}});
 try{
  lane.tick();await new Promise(resolve=>setImmediate(resolve));
  lane.tick();lane.tick();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(duels,1,'the next timer cannot launch another duel job during the previous room job');
  assert.equal(valleys,1,'an unsettled God Valley job cannot overlap itself after its sibling fails');
 }finally{release();await lane.stop();}
 const metrics=lane.flush();assert.equal(metrics.runs,1);assert.equal(metrics.failed,1);assert.equal(metrics.skipped,2);
});
