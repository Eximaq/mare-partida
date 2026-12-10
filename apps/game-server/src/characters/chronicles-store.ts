import type {PoolClient} from 'pg';
import {activitySeenSql} from './activity-presence.js';

export async function chroniclesAvailable(c:PoolClient){
 return !!(await c.query("SELECT to_regclass('mare_game.chronicles_encounters') present")).rows[0].present;
}
export async function chroniclesMembership(c:PoolClient,id:string){
 if(!await chroniclesAvailable(c))return null;
 return (await c.query('SELECT * FROM mare_game.chronicles_members WHERE character_id=$1 AND returned_at IS NULL',[id])).rows[0]??null;
}
export async function chroniclesRoom(c:PoolClient,id:string){
 return (await c.query('SELECT *,clock_timestamp() now FROM mare_game.chronicles_encounters WHERE id=$1',[id])).rows[0]??null;
}
export async function lockChronicles(c:PoolClient,id:string){
 const membership=await chroniclesMembership(c,id);
 if(!membership)return null;
 return (await c.query('SELECT *,clock_timestamp() now FROM mare_game.chronicles_encounters WHERE id=$1 FOR UPDATE',[membership.encounter_id])).rows[0]??null;
}
export async function storeChroniclesRoom(c:PoolClient,room:any){
 await c.query('UPDATE mare_game.chronicles_encounters SET simulation=$2::jsonb WHERE id=$1',[room.id,JSON.stringify(room)]);
}
export async function chroniclesRoster(c:PoolClient,id:string){
 return (await c.query(`SELECT m.*,ch.name,ch.class_id,ch.faction_id,ch.account_id,p.level,cc.epoch,cc.session_id,
 ${activitySeenSql} AS activity_seen,
 (m.returned_at IS NULL AND (${activitySeenSql})>clock_timestamp()-interval '10 seconds'
 AND cc.expires_at>clock_timestamp() AND s.kind='play' AND s.revoked_at IS NULL
 AND s.expires_at>clock_timestamp() AND s.idle_expires_at>clock_timestamp()
 AND s.provider_valid_until>clock_timestamp() AND s.account_epoch=a.auth_epoch) AS connected
 FROM mare_game.chronicles_members m JOIN mare_game.characters ch ON ch.id=m.character_id
 JOIN mare_game.character_progression p ON p.character_id=ch.id
 LEFT JOIN mare_game.character_control cc ON cc.character_id=ch.id
 LEFT JOIN mare_game.app_sessions s ON s.id=cc.session_id
 LEFT JOIN mare_game.accounts a ON a.id=ch.account_id
 WHERE m.encounter_id=$1 ORDER BY m.character_id`,[id])).rows;
}
export async function touchChroniclesPresence(c:PoolClient,id:string,sessionId:string){
 if(!await chroniclesAvailable(c))return;
 await c.query(`UPDATE mare_game.chronicles_members SET last_seen=clock_timestamp()
 WHERE character_id=$1 AND returned_at IS NULL AND EXISTS(SELECT 1 FROM mare_game.character_control
 WHERE character_id=$1 AND session_id=$2 AND expires_at>clock_timestamp())`,[id,sessionId]);
}
