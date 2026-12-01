import type {PoolClient} from 'pg';
import {AuthFault} from '../auth/errors.js';

type CrewChatMessage={id:string;senderId:string;name:string;factionId:string;crewTag:string;body:string;sentAt:string};

export async function readCrewChat(client:PoolClient,id:string){
 const {rows:[view]}=await client.query<{messages:CrewChatMessage[]}>(`
  SELECT COALESCE((
   SELECT jsonb_agg(to_jsonb(last)-'serial' ORDER BY last.serial)
   FROM (SELECT m.id::text AS id,m.id AS serial,c.id AS "senderId",c.name,c.faction_id AS "factionId",g.tag AS "crewTag",m.body,m.sent_at AS "sentAt"
      FROM mare_game.crew_chat_messages m
      JOIN mare_game.characters c ON c.id=m.sender_id
      WHERE m.crew_id=own.crew_id AND m.sent_at>=own.joined_at
      AND NOT EXISTS(SELECT 1 FROM mare_game.social_contact_blocks b
       WHERE (b.blocker_id=$1 AND b.target_id=m.sender_id) OR (b.target_id=$1 AND b.blocker_id=m.sender_id))
      ORDER BY m.id DESC LIMIT 45) last
  ),'[]'::jsonb) AS messages
  FROM mare_game.crew_members own JOIN mare_game.crews g ON g.id=own.crew_id AND g.dissolved_at IS NULL
  WHERE own.character_id=$1`,[id]);
 return {available:!!view,messages:view?.messages??[]};
}
export async function sendCrewChat(client:PoolClient,id:string,input:{requestId:string;body:string}){
 const member=(await client.query(`
  SELECT m.crew_id FROM mare_game.crew_members m
  JOIN mare_game.crews g ON g.id=m.crew_id AND g.dissolved_at IS NULL
  WHERE m.character_id=$1 FOR SHARE OF m,g`,[id])).rows[0];
 if(!member)throw new AuthFault(403,'crew_chat_membership_required');
 const previous=(await client.query('SELECT body,crew_id FROM mare_game.crew_chat_messages WHERE sender_id=$1 AND request_id=$2',[id,input.requestId])).rows[0];
 if(previous){
  if(previous.body!==input.body||previous.crew_id!==member.crew_id)throw new AuthFault(409,'request_conflict');
  return;
 }
 const recent=await client.query<{count:number}>("SELECT count(*)::int AS count FROM mare_game.crew_chat_messages WHERE sender_id=$1 AND sent_at>clock_timestamp()-interval '1 minute'",[id]);
 if(recent.rows[0]!.count>=20)throw new AuthFault(429,'message_rate_limited');
 await client.query('INSERT INTO mare_game.crew_chat_messages(sender_id,crew_id,request_id,body) VALUES($1,$2,$3,$4)',[id,member.crew_id,input.requestId,input.body]);
}
