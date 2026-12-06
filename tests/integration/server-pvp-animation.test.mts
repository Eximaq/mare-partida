import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {authDatabase} from './auth-support.mjs';

const require=createRequire(import.meta.url);
const W=require('../../kingdom-war.js');
const Arena=require('../../kingdom-war-combat.cjs');
const E=require('../../world-battle.cjs');
const Character=require('../../character-system.js');
const Forge=require('../../forge-system.js');
const UI=require('../../apps/account-client/game-ui.js');

test('kingdom war publishes completed attacks and fruit casts without replaying repeated snapshots',async()=>authDatabase(async({pool,service})=>{
 const players=[];
 for(const [name,factionId] of [['Atacante','pirate'],['Defensor','marine']]){
  const login=await service.login(randomUUID()+'@example.invalid','fixture');
  const character=await service.createCharacter(login.token,{name:name!,classId:'sword',factionId:factionId!} as any);
  await service.acquireControl(login.token,character.id);
  players.push({id:character.id,token:login.token,name:name!,factionId:factionId!});
 }
 const [attacker,defender]=players,crewId=randomUUID();
 await pool.query(`INSERT INTO mare_game.crews(id,name,name_key,tag,flag,captain_id,policy,min_level)
  VALUES($1,'Animacao PVP','animacao pvp','ANIM',$2,$3,'open',1)`,[crewId,'ede1'.repeat(256),attacker!.id]);
 await pool.query("INSERT INTO mare_game.crew_members(character_id,crew_id,role) VALUES($1,$2,'captain')",[attacker!.id,crewId]);

 const started=Date.now()-1000;
 const inputs=Object.fromEntries(players.map(p=>{
  const stats=Character.derive({classId:'sword',level:60},E.catalog.classes.sword,E.catalog.factions[p.factionId],Forge.aggregate({},[]));
  stats.speed=2;stats.maxHP=100000;
  return [p.id,{name:p.name,classId:'sword',factionId:p.factionId,level:60,stats,haki:{unlocked:false}}];
 }));
 const actors=Arena.create([attacker!.id],[defender!.id],started,'kingdom-war-bastion',inputs);
 for(const [index,p] of players.entries()){
  Object.assign(actors[p.id].hero,{x:1100+index*40,y:850});
  actors[p.id].battle.autoSkills=false;
 }
 const match={id:'animation-match',arena:'kingdom-war-bastion',phase:'fighting',tick:started,until:started+60000,
  actors,attackers:[attacker!.id],defenders:[defender!.id],ready:{[attacker!.id]:true,[defender!.id]:true},preview:null};
 Arena.step(match,started+50,()=>Infinity,()=>.5);
 const attack=actors[attacker!.id].battle.events.find((event:any)=>event.type==='attack');
 assert.ok(attack,'the real PVP engine starts an attack');
 assert.equal(attack.duration,.5);
 for(const actor of Object.values(actors) as any[])actor.battle.nextBasicAt=started+10000;
 Arena.step(match,started+700,()=>Infinity,()=>.5);
 assert.ok(actors[defender!.id].hp<inputs[defender!.id]!.stats.maxHP,'the real hit changes the opposing actor');

 const war=W.create(W.calendar(Date.now()));
 war.phase='open';
 war.crews[crewId]={id:crewId,name:'Animacao PVP',tag:'ANIM',leader:attacker!.id,faction:'pirate',valid:true,roster:[attacker!.id],eligible:{}};
 war.players[attacker!.id]={id:attacker!.id,crew:crewId,present:true,state:'fighting',at:'dawn',offline:null};
 war.islands.dawn.battle=match;
 await pool.query('INSERT INTO mare_game.kingdom_war_editions(id,state) VALUES($1,$2)',[war.times.id,JSON.stringify(war)]);
 const read=()=>service.kingdomWar(attacker!.token,attacker!.id) as Promise<any>;
 const view=await read(),remote=view.arena.actors.find((actor:any)=>actor.id===attacker!.id);
 assert.equal(remote.pose,null,'the attack ended before this poll');
 assert.deepEqual(remote.attackPoses,[{startedAt:started+50,duration:.5,direction:'right',weaponless:false}]);
 assert.equal(view.arena.serverNow,new Date(started+700).toISOString());

 const playback=UI.createPeerAttackPresentation(325);
 playback.update([],new Date(started).toISOString(),0);
 playback.update(remote.attackPoses,view.arena.serverNow,700,remote.impacts);
 assert.ok(playback.sample(700),'the completed attack remains visible on the buffered timeline');
 const repeat=await read(),again=repeat.arena.actors.find((actor:any)=>actor.id===attacker!.id);
 playback.update(again.attackPoses,repeat.arena.serverNow,1100,again.impacts);
 assert.equal(playback.sample(1100),null,'an unchanged snapshot cannot restart the attack');
 assert.equal(playback.sample(1800),null);

 const caster=actors[attacker!.id],target=actors[defender!.id];
 caster.fruitId='akuma_mera_mera';
 caster.battle.mobs=[{id:target.id,...target.hero,alive:true,hp:target.hp,maxHP:target.stats.maxHP,defense:target.stats.defense,magicDefense:target.stats.magicDefense}];
 caster.battle.targetId=target.id;
 assert.ok(E.fruitCast(caster.battle,'1',{...caster,baseStats:caster.stats,nav:require('../../kingdom-war-navigation.cjs').navigation(),now:started+750}));
 Arena.step(match,started+1450,()=>Infinity,()=>.5);
 await pool.query('UPDATE mare_game.kingdom_war_editions SET state=$2 WHERE id=$1',[war.times.id,JSON.stringify(war)]);
 const fruitView=await read(),fruitCaster=fruitView.arena.actors.find((actor:any)=>actor.id===attacker!.id);
 assert.equal(fruitCaster.pose,null,'the fruit punch also ended before this poll');
 assert.deepEqual(fruitCaster.attackPoses.find((pose:any)=>pose.weaponless),{
  startedAt:started+750,duration:.5,direction:'right',weaponless:true,
 });
 assert.equal(fruitView.arena.serverNow,new Date(started+1450).toISOString());
 assert.equal(fruitCaster.battle,undefined,'private battle state is not published');
 assert.equal(fruitCaster.stats,undefined,'private combat builds are not published');
 assert.equal(fruitCaster.fruitVisual?.fruitId,'akuma_mera_mera');
 const flame=fruitCaster.fruitVisual.advanced.rankS.jobs.find((job:any)=>job.kind==='fireFist');
 assert.ok(flame?.samples.length>1,'remote fruit art follows the real projectile positions');
 assert.ok(!JSON.stringify(fruitCaster.fruitVisual).includes('"wear":'));

 const beforeCountdown=Date.now();
 war.islands.dawn.battle={...match,phase:'countdown',tick:undefined,until:beforeCountdown+5000,
  actors:Arena.create([attacker!.id],[defender!.id],beforeCountdown,'kingdom-war-bastion',inputs)};
 await pool.query('UPDATE mare_game.kingdom_war_editions SET state=$2 WHERE id=$1',[war.times.id,JSON.stringify(war)]);
 const countdown=await read(),countdownClock=Date.parse(countdown.arena.serverNow);
 assert.ok(countdownClock>=beforeCountdown&&countdownClock<=Date.now(),'a not-yet-ticked arena uses the read clock, never epoch zero');
 assert.ok(countdown.arena.actors.every((actor:any)=>actor.attackPoses.length===0));
}));
