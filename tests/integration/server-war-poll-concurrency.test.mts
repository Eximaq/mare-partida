import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import pg from 'pg';
import {authHttpDatabase} from './online-http-support.mjs';
import {tickKingdomWar} from '../../apps/game-server/src/characters/kingdom-war.js';

const require=createRequire(import.meta.url),W=require('../../kingdom-war.js'),Arena=require('../../kingdom-war-combat.cjs');
const E=require('../../world-battle.cjs'),Character=require('../../character-system.js'),Forge=require('../../forge-system.js');

function pauseArenaProjection(){
 let enter!:()=>void,release!:()=>void;
 const entered=new Promise<void>(resolve=>{enter=resolve;}),waiting=new Promise<void>(resolve=>{release=resolve;});
 const prototype=pg.Client.prototype as any,query=prototype.query;let once=true;
 prototype.query=function(...args:any[]){
  const result=query.apply(this,args),sql=typeof args[0]==='string'?args[0]:args[0]?.text;
  if(once&&sql==='SELECT state FROM mare_game.kingdom_war_editions WHERE id=$1'){
   once=false;return Promise.resolve(result).then(async value=>{enter();await waiting;return value;});
  }
  return result;
 };
 return {entered,release:()=>release(),restore:()=>{release();prototype.query=query;}};
}

test('twenty-four war viewers allow real arena ticks and cannot duplicate a concurrent result',async t=>authHttpDatabase(async f=>{
 const players=await Promise.all(Array.from({length:24},async(_,index)=>{
  const login=await f.service.login(randomUUID()+'@example.invalid','fixture'),factionId=index<12?'pirate':'marine';
  const character=await f.service.createCharacter(login.token,{name:'War poll '+index,classId:'sword',factionId});
  await f.service.acquireControl(login.token,character.id);
  return {id:character.id,token:login.token,factionId,name:character.name};
 }));
 const now=Date.now(),joined=new Date(now-120000).toISOString(),crews=[randomUUID(),randomUUID()];
 for(const [side,crew]of crews.entries()){
  await f.pool.query(`INSERT INTO mare_game.crews(id,name,name_key,tag,flag,captain_id,policy,min_level)
   VALUES($1,$2,$3,$4,$5,$6,'open',1)`,[crew,'Polling '+side,'polling '+side,'P'+side,'ede1'.repeat(256),players[side*12]!.id]);
  await f.pool.query(`INSERT INTO mare_game.crew_members(character_id,crew_id,role,joined_at)
   SELECT v.id,$2,CASE WHEN v.id=$3 THEN 'captain' ELSE 'member' END,$4 FROM unnest($1::uuid[]) v(id)`,
   [players.slice(side*12,side*12+12).map(p=>p.id),crew,players[side*12]!.id,joined]);
 }
 const stats=Character.derive({classId:'sword',level:60},E.catalog.classes.sword,E.catalog.factions.pirate,Forge.aggregate({},[]));
 stats.maxHP=1e6;stats.maxEnergy=1000;stats.speed=2;
 const inputs=Object.fromEntries(players.map(p=>[p.id,{name:p.name,classId:'sword',factionId:p.factionId,level:60,stats:{...stats},baseStats:{...stats},fruitId:'akuma_mera_mera',haki:{unlocked:false}}]));
 const match={id:'concurrent-12x12',crew:crews[0],owner:crews[1],arena:'kingdom-war-bastion',phase:'fighting',tick:now-250,until:now+60000,
  attackers:players.slice(0,12).map(p=>p.id),defenders:players.slice(12).map(p=>p.id),ready:Object.fromEntries(players.map(p=>[p.id,true])),
  actors:Arena.create(players.slice(0,12).map(p=>p.id),players.slice(12).map(p=>p.id),now-250,'kingdom-war-bastion',inputs),preview:null};
 for(const [index,p]of players.entries())Object.assign(match.actors[p.id].hero,{x:1100+(index<12?0:40),y:850+(index%12)*5});
 const war=W.create({...W.calendar(now),prepare:now-120000,start:now-60000,cutoff:now+90000,finish:now+120000});war.phase='open';
 for(const [side,crew]of crews.entries()){
  const roster=players.slice(side*12,side*12+12).map(p=>p.id);
  war.crews[crew]={id:crew,leader:roster[0],name:'Polling '+side,tag:'P'+side,faction:side?'marine':'pirate',valid:true,roster,eligible:Object.fromEntries(roster.map(id=>[id,joined]))};
  for(const id of roster)war.players[id]={id,crew,present:true,state:'fighting',at:'dawn',offline:null};
 }
 war.islands.dawn.owner=war.islands.dawn.confirmed=crews[1];war.islands.dawn.battle=match;
 await f.pool.query('INSERT INTO mare_game.kingdom_war_editions(id,state) VALUES($1,$2)',[war.times.id,JSON.stringify(war)]);
 await f.pool.query(`INSERT INTO mare_game.kingdom_war_attendance(edition_id,character_id,control_epoch,seen_at)
  SELECT $1,character_id,epoch,clock_timestamp() FROM mare_game.character_control`,[war.times.id]);
 const state=async()=>(await f.pool.query('SELECT state FROM mare_game.kingdom_war_editions WHERE id=$1',[war.times.id])).rows[0].state;
 const first=players[0]!,pause=pauseArenaProjection(),pending=f.service.kingdomWar(first.token,first.id);
 try{
  await pause.entered;
  assert.equal(await tickKingdomWar(f.pool),1,'an arena poll does not hold the edition lock needed by simulation');
  const advanced=await state();assert.ok(advanced.islands.dawn.battle.tick>match.tick);
  pause.release();assert.equal((await pending).arena.actors.length,24);
 }finally{pause.restore();await pending.catch(()=>{});}
 const timings:number[]=[],payloads:number[]=[];let progressed=0;
 for(let round=0;round<3;round++){
  const before=(await state()).islands.dawn.battle.tick;
  await f.pool.query('SELECT pg_sleep(0.06)');
  await Promise.all([...players.map(async p=>{const at=performance.now(),view=await f.service.kingdomWar(p.token,p.id);timings.push(performance.now()-at);assert.equal(view.arena.actors.length,24);payloads.push(Buffer.byteLength(JSON.stringify(view)));}),tickKingdomWar(f.pool)]);
  if((await state()).islands.dawn.battle.tick>before)progressed++;
 }
 assert.equal(progressed,3,'all three poll bursts leave room for the authoritative combat worker');
 const final=await state();
 assert.ok(Object.values(final.islands.dawn.battle.actors).some((a:any)=>a.battle.events.some((event:any)=>event.type==='damage')),'the real 12×12 simulation confirms hits');
 final.islands.dawn.battle.until=Date.now()-10;final.islands.dawn.battle.tick=final.islands.dawn.battle.until-50;
 await f.pool.query('UPDATE mare_game.kingdom_war_editions SET state=$2 WHERE id=$1',[war.times.id,JSON.stringify(final)]);
 await Promise.all([tickKingdomWar(f.pool),tickKingdomWar(f.pool),...players.map(p=>f.service.kingdomWar(p.token,p.id))]);
 assert.equal((await state()).battleResults.filter((r:any)=>r.id===match.id).length,1);
 const ledger=(await f.pool.query('SELECT crew_id,kind,points FROM mare_game.crew_elo_ledger ORDER BY crew_id,kind')).rows;
 assert.ok(ledger.length>0,'the committed match has authoritative Elo receipts');
 await Promise.all([tickKingdomWar(f.pool),tickKingdomWar(f.pool)]);
 assert.equal((await state()).battleResults.filter((r:any)=>r.id===match.id).length,1);
 assert.deepEqual((await f.pool.query('SELECT crew_id,kind,points FROM mare_game.crew_elo_ledger ORDER BY crew_id,kind')).rows,ledger,'repeated ticks cannot duplicate the outcome reward');
 timings.sort((a,b)=>a-b);t.diagnostic(JSON.stringify({players:24,frames:timings.length,workerBursts:progressed,p95Ms:timings[Math.floor(timings.length*.95)],maxBytes:Math.max(...payloads)}));
},'kingdom-war'));
