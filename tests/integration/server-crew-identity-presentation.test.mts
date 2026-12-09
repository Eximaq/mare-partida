import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {authDatabase} from './auth-support.mjs';

const W=createRequire(import.meta.url)('../../kingdom-war.js');

test('active kingdom wars show current crew identities for opponents too without rewriting battle state or finished editions',()=>authDatabase(async({pool,service})=>{
  const login=await service.login(randomUUID()+'@example.invalid','fixture');
  const captain=await service.createCharacter(login.token,{name:'Capitão da Identidade',classId:'sword',factionId:'pirate'});
  const otherLogin=await service.login(randomUUID()+'@example.invalid','fixture');
  const other=await service.createCharacter(otherLogin.token,{name:'Capitã do Horizonte',classId:'sword',factionId:'pirate'});
  const crewId=randomUUID(),opponentId=randomUUID(),now=Date.now(),edition=new Date(now).toISOString().slice(0,10);
  const times={id:edition,prepare:now-60000,start:now-30000,cutoff:now+60000,finish:now+300000,expires:now+86400000,nextPrepare:now+86400000};
  await pool.query(`INSERT INTO mare_game.extra_event_windows(kind,edition_day,request_id,opens_at,ends_at,timing)
    VALUES('kingdom-war',$1,$2,$3,$4,$5)`,[edition,randomUUID(),new Date(times.prepare),new Date(times.finish),JSON.stringify(times)]);
  const identities=[
    {id:crewId,captainId:captain.id,name:'Aurora dos Mares',tag:'AUR',flag:'3'.repeat(1024)},
    {id:opponentId,captainId:other.id,name:'Horizonte Azul',tag:'HAZ',flag:'8'.repeat(1024)},
  ];
  for(const crew of identities){
    await pool.query(`INSERT INTO mare_game.crews(id,name,name_key,tag,flag,captain_id,policy,min_level)
      VALUES($1,$2,$3,$4,$5,$6,'open',1)`,[crew.id,crew.name,crew.name.toLowerCase(),crew.tag,crew.flag,crew.captainId]);
    await pool.query("INSERT INTO mare_game.crew_members(character_id,crew_id,role) VALUES($1,$2,'captain')",[crew.captainId,crew.id]);
  }
  const war=W.create(times);
  for(const crew of identities)war.crews[crew.id]={id:crew.id,leader:crew.captainId,name:'Nome anterior '+crew.tag,
    tag:crew.tag,flag:'1'.repeat(1024),faction:'pirate',ally:null,selected:[],roster:[],eligible:{},controlMs:12345,valid:true};
  war.phase='open';war.islands.dawn.owner=crewId;
  await pool.query('INSERT INTO mare_game.kingdom_war_editions(id,state) VALUES($1,$2)',[times.id,JSON.stringify(war)]);
  const active=await service.kingdomWar(login.token,captain.id);
  for(const crew of identities){
    const actual=active.crews.find((row:any)=>row.id===crew.id);
    assert.equal(actual.name,crew.name);
    assert.equal(actual.flag,crew.flag);
    assert.equal(actual.tag,crew.tag);
  }
  assert.equal(active.islands.find((island:any)=>island.id==='dawn').owner,crewId);
  assert.deepEqual((await pool.query('SELECT state FROM mare_game.kingdom_war_editions WHERE id=$1',[times.id])).rows[0].state,war,
    'a presentation refresh cannot rewrite participants, territory ownership or the stored edition');
  war.phase='finished';war.ranking=[];
  await pool.query('UPDATE mare_game.kingdom_war_editions SET state=$2 WHERE id=$1',[times.id,JSON.stringify(war)]);
  const finished=await service.kingdomWar(login.token,captain.id);
  assert.equal(finished.crews.find((row:any)=>row.id===crewId).name,'Nome anterior AUR');
  assert.equal(finished.crews.find((row:any)=>row.id===opponentId).flag,'1'.repeat(1024));
}));
