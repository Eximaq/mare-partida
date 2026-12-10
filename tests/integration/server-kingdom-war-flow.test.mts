import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import type {Pool} from 'pg';
import {authDatabase} from './auth-support.mjs';
import {tickKingdomWar} from '../../apps/game-server/src/characters/kingdom-war.js';

const require=createRequire(import.meta.url),W=require('../../kingdom-war.js'),Arena=require('../../kingdom-war-combat.cjs');

async function fixture(pool:Pool,service:any){
  const actors=[];
  for(const [name,tag] of [['Aurora','AUR'],['Bruno','BRU']] as const){
    const login=await service.login(randomUUID()+'@example.invalid','fixture');
    const character=await service.createCharacter(login.token,{name,classId:'sword',factionId:'pirate'});
    const control=await service.acquireControl(login.token,character.id);
    for(const action of ['items.initialize','world.initialize','battle.start']){
      const state=await service.onlineState(login.token,character.id);
      await service.command(login.token,character.id,{requestId:randomUUID(),action,payload:{},
        expectedVersion:state.state.version,control:{epoch:control.epoch,token:control.token}});
    }
    const crew=randomUUID(),joined=new Date(Date.now()-120000).toISOString();
    await pool.query(`INSERT INTO mare_game.crews(id,name,name_key,tag,flag,captain_id,policy,min_level)
      VALUES($1,$2,$3,$4,$5,$6,'open',1)`,[crew,'Frota '+name,'frota '+name.toLowerCase(),tag,'ede1'.repeat(256),character.id]);
    await pool.query(`INSERT INTO mare_game.crew_members(character_id,crew_id,role,joined_at)
      VALUES($1,$2,'captain',$3)`,[character.id,crew,joined]);
    actors.push({id:character.id,name,crew,joined,token:login.token});
  }
  Arena.checkArena(W.rules.arena);
  const now=Date.now(),id=new Date(now).toISOString().slice(0,10);
  const times={id,prepare:now-60000,start:now-30000,cutoff:now+60000,finish:now+300000,expires:now+86400000,nextPrepare:now+86400000};
  await pool.query(`INSERT INTO mare_game.extra_event_windows(kind,edition_day,request_id,opens_at,ends_at,timing)
    VALUES('kingdom-war',$1,$2,$3,$4,$5)`,[id,randomUUID(),new Date(times.prepare),new Date(times.finish),JSON.stringify(times)]);
  const war=W.create(times);war.phase='open';
  for(const a of actors){
    war.crews[a.crew]={id:a.crew,leader:a.id,name:'Frota '+a.name,tag:a.name.slice(0,3),flag:'ede1'.repeat(256),faction:'pirate',
      ally:null,selected:[a.id],roster:[a.id],eligible:{[a.id]:a.joined},controlMs:0,valid:true};
    war.players[a.id]={id:a.id,crew:a.crew,present:true,offline:null,state:'available',at:null,until:null};
    await pool.query(`INSERT INTO mare_game.kingdom_war_attendance(edition_id,character_id,control_epoch,seen_at)
      SELECT $1,$2,epoch,clock_timestamp() FROM mare_game.character_control WHERE character_id=$2`,[id,a.id]);
  }
  const save=()=>pool.query('INSERT INTO mare_game.kingdom_war_editions(id,state) VALUES($1,$2)',[id,JSON.stringify(war)]);
  return {war,now,actors,save};
}

test('the public island projection includes opposing defender portraits and voyage names without private inventory',async()=>authDatabase(async({pool,service})=>{
  const f=await fixture(pool,service),[observer,defender]=f.actors;
  Object.assign(f.war.islands.dawn,{owner:defender!.crew,confirmed:defender!.crew,controlSince:f.now});
  Object.assign(f.war.players[defender!.id],{state:'garrison',at:'dawn',journey:{from:'port',to:'dawn',startedAt:f.now-5000,arrivesAt:f.now,kind:'occupy'}});
  await f.save();
  const view=await service.kingdomWar(observer!.token,observer!.id);
  const guard=view.islands.find((i:any)=>i.id==='dawn').garrison[0];
  assert.equal(guard.name,'Bruno');
  assert.equal(guard.classId,'sword');
  assert.equal(guard.factionId,'pirate');
  const profile=(await pool.query('SELECT appearance,preferences FROM mare_game.character_profile WHERE character_id=$1',[defender!.id])).rows[0];
  assert.deepEqual(guard.appearance96,profile.appearance);
  assert.equal(guard.hideHeadgear,!!profile.preferences.hideHeadgear);
  assert.equal(view.voyages.find((v:any)=>v.id===defender!.id).name,'Bruno');
  for(const key of ['inventory','gold','accountId','stats','talents'])assert.equal(guard[key],undefined,key);
  assert.ok(view.roster.every((p:any)=>p.id!==defender!.id),'opposing defenders must not enter the selectable own roster');
}));

test('the public fleet uses current crew ship appearance and facility levels without treasury or member data',async()=>authDatabase(async({pool,service})=>{
  const f=await fixture(pool,service),[observer,sailor]=f.actors;
  const facilities={hull:4,infirmary:1,galley:2,command:3,workshop:1,navigation:2,warehouse:1};
  await pool.query("UPDATE mare_game.crews SET facilities=$2,ship_appearance='naval' WHERE id=$1",[sailor!.crew,JSON.stringify(facilities)]);
  Object.assign(f.war.players[sailor!.id],{state:'travel',at:'dawn',journey:{from:'port',to:'dawn',startedAt:f.now,arrivesAt:f.now+5000,kind:'occupy'}});
  await f.save();
  const view=await service.kingdomWar(observer!.token,observer!.id);
  const crew=view.crews.find((c:any)=>c.id===sailor!.crew);
  assert.deepEqual(crew.facilities,facilities);
  assert.equal(crew.shipAppearance,'naval');
  assert.deepEqual(Object.keys(crew).sort(),['ally','facilities','faction','flag','id','name','shipAppearance','tag','valid']);
  await pool.query("UPDATE mare_game.crews SET facilities=jsonb_set(facilities,'{hull}','5'),ship_appearance='corsair' WHERE id=$1",[sailor!.crew]);
  const fresh=await service.kingdomWar(observer!.token,observer!.id);
  const updated=fresh.crews.find((c:any)=>c.id===sailor!.crew);
  assert.equal(updated.facilities.hull,5);
  assert.equal(updated.shipAppearance,'corsair');
}));

test('the server hydrates both fighters when the five-second ready condition starts combat before timeout',async()=>authDatabase(async({pool,service})=>{
  const f=await fixture(pool,service),[attacker,defender]=f.actors;
  const now=Date.now(),startsAt=now-100;
  Object.assign(f.war.islands.dawn,{owner:defender!.crew,confirmed:defender!.crew,controlSince:f.now});
  for(const a of f.actors)Object.assign(f.war.players[a.id],{state:'loading',at:'dawn'});
  f.war.players[defender!.id].offline=now-2000;
  f.war.islands.dawn.battle={id:'ready-before-timeout',crew:attacker!.crew,owner:defender!.crew,arena:W.rules.arena,
    phase:'loading',startsAt,until:now+14900,attackers:[attacker!.id],defenders:[defender!.id],
    ready:{[attacker!.id]:now-1000,[defender!.id]:now-1000},actors:{},preview:null};
  await f.save();
  await tickKingdomWar(pool);
  const stored=(await pool.query('SELECT state FROM mare_game.kingdom_war_editions WHERE id=$1',[f.war.times.id])).rows[0].state;
  const battle=stored.islands.dawn.battle;
  assert.ok(battle,'early readiness must not cancel the match for missing hydrated fighters');
  assert.equal(battle.phase,'fighting');
  assert.equal(Object.keys(battle.actors).length,2);
  assert.ok(battle.actors[attacker!.id].hp>0);
  assert.ok(battle.actors[defender!.id].hp>0);
  assert.equal(battle.until,startsAt+120000);
  const view=await service.kingdomWar(attacker!.token,attacker!.id);
  assert.equal(view.arena.actors.length,2);
  assert.equal(view.arena.startsAt,startsAt);
}));
