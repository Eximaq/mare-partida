import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { copyFile, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { authDatabase } from './auth-support.mjs';
import { applyMigrations } from '../../apps/game-server/src/db/migrations.js';
import { readWorlds } from '../../apps/game-server/src/characters/world.js';

const require=createRequire(import.meta.url),W=require('../../world-catalog.cjs').load(),E=require('../../world-battle.cjs');
const migration='0094_east_blue_modular_maps.sql';
const previousWorld='3669f4a8f31fda7cbc22d3e9d16a69b216739ffd57ab7e76b73b153f6dcc0b7f';
const previousBattle='0c6eed19d6c5218066779d482f7027c8a39a5b2be664faeca1c369c044969f5d';
const source=new URL('../../apps/game-server/migrations/',import.meta.url);
type Fixture={id:string;mapId:string;area:string;x:number;y:number;hash:string;valid:boolean;changed:boolean};

test('modular map migration preserves valid positions, progress and receipts, repairs invalid feet and weekly returns, and repeats safely',async(t)=>{
 const directory=await mkdtemp(join(tmpdir(),'mare-east-blue-'));
 try{
  for(const name of (await readdir(source)).filter(name=>name.endsWith('.sql')&&name<migration))
   await copyFile(new URL(name,source),join(directory,name));
  await authDatabase(async({pool,service})=>{
   const session=await service.login(randomUUID()+'@example.invalid','fixture');
   const hero=await service.createCharacter(session.token,{name:'Modular traveller',classId:'sword',factionId:'pirate'});
   const control=await service.acquireControl(session.token,hero.id),requestId=randomUUID();
   await service.command(session.token,hero.id,{action:'items.initialize',expectedVersion:0,payload:{},requestId,control:{epoch:control.epoch,token:control.token}});
   await pool.query('UPDATE mare_game.character_progression SET gold=77 WHERE character_id=$1',[hero.id]);
   await pool.query(`INSERT INTO mare_game.world_battle_rewards(character_id,spawn_id,request_id,area,monster,experience_delta,gold_delta,rules_hash)
    VALUES($1,$2,$3,'beach','cesar',11,13,$4)`,[hero.id,randomUUID(),requestId,previousBattle]);

   const fixtures:Fixture[]=[];
   const areas={dawn:'beach',conchas:'swamp',orange:'orange',rare:'rare'};
   for(const [mapId,area]of Object.entries(areas)){
    const nav=W.navigation(mapId),map=W.maps[mapId];
    const points=[map.spawn,map.returnPoint,...map.navigationGoals,{x:3000,y:2200},{x:5,y:5}];
    // Independent off-grid samples and both sides of real object boundaries
    // catch radius/rounding differences between SQL and authoritative movement.
    for(let n=0;n<32;n++)points.push({x:12+(n*719.125)%3048,y:12+(n*347.375)%2280});
    for(const rect of map.colliders.filter((_:unknown,i:number)=>i%5===0))
     for(const offset of [-10.01,-9.99,0])points.push({x:rect.x+offset,y:rect.y+rect.h/2});
    for(const p of points.filter((p:{x:number;y:number})=>p.x>=0&&p.y>=0))
     fixtures.push({id:randomUUID(),mapId,area,x:p.x,y:p.y,hash:previousWorld,valid:nav.walkable(p.x,p.y),changed:true});
   }
   fixtures[0]!.id=hero.id;
   fixtures.push({id:randomUUID(),mapId:'syrup',area:'syrup',...W.maps.syrup.spawn,hash:previousWorld,valid:true,changed:false});
   for(const hash of ['f'.repeat(64),W.rulesHash])fixtures.push({id:randomUUID(),mapId:'dawn',area:'beach',x:3000,y:2200,hash,valid:false,changed:false});
   const encoded=JSON.stringify(fixtures.filter(f=>f.id!==hero.id));
   await pool.query(`INSERT INTO mare_game.accounts(id,provider,subject)
    SELECT (f->>'id')::uuid,'test-modular',f->>'id' FROM jsonb_array_elements($1::jsonb) f`,[encoded]);
   await pool.query(`INSERT INTO mare_game.characters(id,account_id,name,class_id,faction_id,state_version)
    SELECT (f->>'id')::uuid,(f->>'id')::uuid,'Map fixture','sword','pirate',7 FROM jsonb_array_elements($1::jsonb) f`,[encoded]);
   await pool.query(`INSERT INTO mare_game.character_world(character_id,rules_hash,map_id,area,x,y,path,speed,direction,started_at,motion_until)
    SELECT (f->>'id')::uuid,f->>'hash',f->>'mapId',f->>'area',(f->>'x')::float8,(f->>'y')::float8,
    '[{"x":1536,"y":1712}]',123,'left','2026-12-01T12:00:00Z','2026-12-01T12:01:00Z' FROM jsonb_array_elements($1::jsonb) f`,[JSON.stringify(fixtures)]);
   const battle=E.create('beach',{maxHP:100,maxEnergy:100},1796126400000,()=>.5);battle.rulesHash=previousBattle;battle.hp=43;battle.hunts.areas.beach.kills=17;battle.mobs[0].hp=0;battle.mobs[0].alive=false;
   await pool.query('INSERT INTO mare_game.character_battles(character_id,simulation,control_epoch) VALUES($1,$2,1)',[hero.id,battle]);
   const owner=(await pool.query('SELECT account_id FROM mare_game.characters WHERE id=$1',[hero.id])).rows[0].account_id,event=randomUUID();
   await pool.query(`INSERT INTO mare_game.weekly_boss_events(id,mode,map_id,cycle_key,config,simulation,created_by,opened_at,closes_at)
    VALUES($1,'test','quest-dungeons','2026-12-01','{}','{}',$2,'2026-12-01T12:00:00Z','2026-12-01T12:15:00Z')`,[event,owner]);
   await pool.query(`INSERT INTO mare_game.weekly_boss_members(character_id,event_id,control_epoch,return_world,return_battle)
    SELECT character_id,$1,1,jsonb_build_object('rulesetId','original-world-v1','rulesHash',rules_hash,'mapId',map_id,'area',area,
    'position',jsonb_build_object('x',x,'y',y),'path',path,'speed',speed,'direction',direction,
    'serverNow','2026-12-01T12:00:00.000Z','motionUntil','2026-12-01T12:01:00.000Z'),$2::jsonb FROM mare_game.character_world`,[event,JSON.stringify(battle)]);
   const tables=['characters','character_progression','character_battles','character_commands','game_inventory','game_inventory_events','world_battle_rewards'];
   const snapshot=async()=>Object.fromEntries(await Promise.all(tables.map(async table=>[table,(await pool.query(`SELECT to_jsonb(t) data FROM mare_game.${table} t ORDER BY to_jsonb(t)::text`)).rows])));
   const preserved=await snapshot(),before=(await pool.query('SELECT * FROM mare_game.character_world ORDER BY character_id')).rows;
   const returnsBefore=(await pool.query('SELECT * FROM mare_game.weekly_boss_members ORDER BY character_id')).rows;
   assert.deepEqual(await applyMigrations(pool),[migration]);
   const after=(await pool.query('SELECT * FROM mare_game.character_world ORDER BY character_id')).rows;
   const returns=(await pool.query('SELECT * FROM mare_game.weekly_boss_members ORDER BY character_id')).rows;
   for(let i=0;i<after.length;i++){
    const old=before[i],actual=after[i],fixture=fixtures.find(f=>f.id===actual.character_id)!,oldReturn=returnsBefore[i],actualReturn=returns[i];
    const hash=fixture.hash===previousWorld?W.rulesHash:fixture.hash;
    const expected={...old,rules_hash:hash};
    let returnWorld={...oldReturn.return_world,rulesHash:hash};
    if(fixture.changed){
     const p=fixture.valid?{x:old.x,y:old.y}:W.maps[fixture.mapId].spawn;
     Object.assign(expected,{x:p.x,y:p.y,path:[],speed:0,motion_until:old.started_at});
     returnWorld={...returnWorld,position:{x:p.x,y:p.y},path:[],speed:0,motionUntil:returnWorld.serverNow};
     assert(W.navigation(fixture.mapId).walkable(actual.x,actual.y),fixture.mapId+' returns on valid feet');
    }
    assert.deepEqual(actual,expected,fixture.mapId+' '+fixture.x+','+fixture.y);
    assert.deepEqual(actualReturn,{...oldReturn,return_world:returnWorld});
   }
   assert.deepEqual(await snapshot(),preserved,'migration cannot alter HP, corpses, XP, currency, inventory, command versions or reward receipts');
   const client=await pool.connect();try{
    const restored=await readWorlds(client,fixtures.filter(f=>f.hash===previousWorld).map(f=>f.id),new Date('2026-12-01T12:02:00Z'));
    assert.equal(restored.size,fixtures.filter(f=>f.hash===previousWorld).length,'server can resume every recognized world');
   }finally{client.release();}
   assert.deepEqual(await applyMigrations(pool),[]);
   // Also verify replaying the additive SQL itself, independently of history.
   await pool.query('BEGIN;\n'+await readFile(new URL(migration,source),'utf8')+'\nCOMMIT;');
   assert.deepEqual((await pool.query('SELECT * FROM mare_game.character_world ORDER BY character_id')).rows,after);
   assert.deepEqual((await pool.query('SELECT * FROM mare_game.weekly_boss_members ORDER BY character_id')).rows,returns);
   assert.deepEqual(await snapshot(),preserved);
   t.diagnostic(`${fixtures.length} worlds and weekly return snapshots: ${fixtures.filter(f=>f.changed&&f.valid).length} valid positions retained, ${fixtures.filter(f=>f.changed&&!f.valid).length} invalid positions repaired, 3 control cases preserved`);
  },directory);
 }finally{await rm(directory,{recursive:true,force:true});}
});
