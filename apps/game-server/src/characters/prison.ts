import {reservedInventoryItems} from '../gameplay/inventory.js';
import {createRequire} from 'node:module';
import {randomInt,randomUUID} from 'node:crypto';
import type {PoolClient} from 'pg';
import {prisonActions,prisonStateSchema,type CharacterCommand,type CharacterState,type WorldSnapshot,type OriginalItemInstance} from '@mare/shared';
import {AuthFault} from '../auth/errors.js';
import {readOriginalInventory,awardWorldLoot} from '../gameplay/inventory.js';
import {getGameCatalog} from '../gameplay/catalog.js';
import {readBattle,storeBattle} from './battle.js';
import {readWorld,storeWorld} from './world.js';
import {readFighter} from './fighter.js';
import {creditProfessionPrison} from './crew-professions.js';
const require=createRequire(import.meta.url),P=require('../../../../prison-system.js'),E=require('../../../../world-battle.cjs'),maps=require('../../../../world-catalog.cjs').load;
const rng=()=>randomInt(0,0x100000000)/0x100000000;
export const isPrisonAction=(action:string)=>(prisonActions as readonly string[]).includes(action);
export async function readPrison(client:PoolClient,id:string){
 const schema=(await client.query(`SELECT to_regclass('mare_game.character_prison') AS present,
   EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('mare_game.prison_floors')
          AND attname='cycle_day' AND NOT attisdropped) AS daily`)).rows[0];
 if(!schema.present)return null;
 const row=(await client.query(`SELECT p.state,clock_timestamp() now,COALESCE(b.simulation ? 'prison',false) active FROM (SELECT $1::uuid id) c LEFT JOIN mare_game.character_prison p ON p.character_id=c.id LEFT JOIN mare_game.character_battles b ON b.character_id=c.id`,[id])).rows[0];
 const p=P.refreshDaily({impelDown:row.state},row.now.getTime(),{active:row.active}).impelDown;
 // At most 100 floor groups regardless of backlog; never truncate entitlements.
 const claims=schema.daily
   ? `SELECT f.floor,to_char(min(f.cycle_day),'YYYY-MM-DD') AS "day",count(*)::float8 quantity FROM mare_game.prison_floors f LEFT JOIN mare_game.prison_milestones m USING(character_id,cycle_day,floor) WHERE f.character_id=$1 AND m.character_id IS NULL GROUP BY f.floor ORDER BY f.floor`
   : `SELECT f.floor,to_char(f.completed_at AT TIME ZONE 'America/Sao_Paulo','YYYY-MM-DD') AS "day",1::float8 quantity
      FROM mare_game.prison_floors f LEFT JOIN mare_game.prison_milestones m USING(character_id,floor)
      WHERE f.character_id=$1 AND m.character_id IS NULL ORDER BY f.floor`;
 const pending=(await client.query(claims,[id])).rows;
 p.pendingClaims=pending.map(({floor,day,quantity})=>quantity===1?{floor,day}:{floor,day,quantity});p.pendingClaimsAuthoritative=true;
 return prisonStateSchema.parse(p);
}
async function save(client:PoolClient,id:string,state:any){const parsed=prisonStateSchema.parse(state);delete parsed.pendingClaims;delete parsed.pendingClaimsAuthoritative;await client.query('INSERT INTO mare_game.character_prison(character_id,state) VALUES($1,$2) ON CONFLICT(character_id) DO UPDATE SET state=EXCLUDED.state',[id,JSON.stringify(parsed)]);}
function prepare(p:any,floor:number){
 if(floor!==P.progress(p)+1||!P.validFloor(floor))throw new AuthFault(409,'prison_floor_locked');
 const result=P.prepareEncounter({impelDown:p},floor,E.prisonCatalog,rng);if(!result.ok)throw new AuthFault(503,'prison_encounter_unavailable');
 const next=result.state.impelDown;if(!next.encounter.spawnId)next.encounter.spawnId=randomUUID();return next;
}
const grantItem=(item:OriginalItemInstance|undefined,now:number)=>item?{...item,obtainedAt:now}:undefined;
async function milestone(client:PoolClient,id:string,requestId:string,floor:number,day:string,itemId:string){await client.query('INSERT INTO mare_game.prison_milestones(character_id,floor,request_id,item_id,cycle_day) VALUES($1,$2,$3,$4,$5)',[id,floor,requestId,itemId,day]);}
async function begin(client:PoolClient,id:string,state:CharacterState,p:any,b:any,w:WorldSnapshot,now:Date){
 const fighter=await readFighter(client,id,state);if(fighter.rulesetId!=='original-character-v1')throw new AuthFault(409,'original_inventory_required');
 const spec=P.resolveEncounter(p.encounter,E.prisonCatalog);if(!spec)throw new AuthFault(503,'prison_encounter_unavailable');
 const stolen=(await client.query('SELECT total FROM mare_game.battle_talent_steals WHERE character_id=$1 AND spawn_id=$2',[id,p.encounter.spawnId])).rows[0]?.total??0;
 const missionRunId=b.prison?.missionRunId??randomUUID();
 const hero={...maps().maps['impel-down'].spawn};E.enterPrison(b,spec,fighter.stats,hero,{id:p.encounter.spawnId,stolen,missionRunId});
 Object.assign(w,{mapId:'impel-down',area:'impel-down',position:hero,path:[],speed:0,direction:'front',serverNow:now.toISOString(),motionUntil:now.toISOString()});
 await save(client,id,p);await storeBattle(client,id,b);await storeWorld(client,id,w);
}
export async function mutatePrison(client:PoolClient,id:string,input:CharacterCommand,state:CharacterState){
 if(!prisonActions.includes(input.action as any))return;
 const floor=(input.payload as {floor:number}).floor;let p=await readPrison(client,id);if(!p)throw new AuthFault(503,'prison_unavailable');
 if(state.version>=Number.MAX_SAFE_INTEGER)throw new AuthFault(503,'state_version_exhausted');
 const b=await readBattle(client,id),w=await readWorld(client,id);if(!b||!w)throw new AuthFault(409,'battle_not_started');
 if(b.rulesHash!==E.rulesHash)throw new AuthFault(503,'battle_rules_changed');
 const now=(await client.query('SELECT clock_timestamp() now')).rows[0].now as Date;
 if(input.action==='prison.claim'){
  const stock=await readOriginalInventory(client,id);if(!stock)throw new AuthFault(409,'original_inventory_required');
  const result=P.claimMilestone({...stock,characterId:id,impelDown:p},floor,getGameCatalog().items,stock.inventory.length===getGameCatalog().capacity?await reservedInventoryItems(client,id):new Set());if(!result.ok)throw new AuthFault(409,stock.inventory.length>=getGameCatalog().capacity?'inventory_full':'prison_milestone_unavailable');
  const grant=grantItem(result.item,now.getTime());if(!grant)throw new AuthFault(503,'prison_reward_unavailable');
  await awardWorldLoot(client,id,input.requestId,state,[],undefined,0,{grant,action:'prison.claim'});await milestone(client,id,input.requestId,floor,result.claimDay,grant.id);await save(client,id,result.state.impelDown);
 }else{
  p=prepare(p,floor);
  if(input.action==='prison.enter'){
   if(b.prison)throw new AuthFault(409,'prison_already_active');
   await begin(client,id,state,p,b,w,now);await client.query('UPDATE mare_game.character_battles SET tick_at=$2,control_epoch=$3 WHERE character_id=$1',[id,now,input.control.epoch]);
  }else await save(client,id,p);
 }
 await client.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1',[id]);
}
export async function completePrisonFloor(client:PoolClient,id:string,requestId:string,b:any,kill:any,now:Date,level:number){
 const p=await readPrison(client,id),stock=await readOriginalInventory(client,id);
 if(!p||!stock||!p.encounter||p.encounter.spawnId!==kill.id||p.encounter.token!==kill.prisonToken||kill.prisonFloor!==P.progress(p)+1||b.prison.floor!==kill.prisonFloor)throw new AuthFault(503,'prison_victory_invalid');
 const result=P.completeFloor({...stock,characterId:id,impelDown:p,level},kill.prisonFloor,true,getGameCatalog().items,stock.inventory.length===getGameCatalog().capacity?await reservedInventoryItems(client,id):new Set());if(!result.ok)throw new AuthFault(503,'prison_victory_invalid');
 await client.query('INSERT INTO mare_game.prison_floors(character_id,floor,spawn_id,request_id,monster,rules_hash,cycle_day) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,kill.prisonFloor,kill.id,requestId,kill.monster.type,E.rulesHash,p.day]);
 await creditProfessionPrison(client,id,kill.id,kill.prisonFloor,now);
 const grant=grantItem(result.item,now.getTime());if(grant)await milestone(client,id,requestId,kill.prisonFloor,result.claimDay,grant.id);
 await save(client,id,result.state.impelDown);b.prison.transitionAt=now.getTime()+850;return grant;
}
export async function advancePrison(client:PoolClient,id:string,state:CharacterState,b:any,w:WorldSnapshot,now:Date){
 if(!b.prison)return false;
 if(!b.prison.transitionAt||now.getTime()<b.prison.transitionAt)return false;
 const p=await readPrison(client,id);if(!p)throw new AuthFault(503,'prison_unavailable');
 if(P.progress(p)===P.FLOOR_COUNT){E.changeArea(b,null,now.getTime(),rng);Object.assign(w,{mapId:'lobby',area:null,position:{...maps().maps.lobby.spawn},path:[],speed:0,direction:'front',serverNow:now.toISOString(),motionUntil:now.toISOString()});await storeWorld(client,id,w);await storeBattle(client,id,b);}
 else await begin(client,id,state,prepare(p,P.progress(p)+1),b,w,now);
 return true;
}
