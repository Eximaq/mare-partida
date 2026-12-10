import type {PoolClient} from 'pg';
import type {ChatSend} from './port-messages.js';
import {AuthFault} from '../auth/errors.js';

export async function staffBroadcast(client:PoolClient,id:string,input:ChatSend){
 const command=/^\/(aviso|patch)(?:\s+|$)/iu.exec(input.body);
 if(!command)return false;
 const kind=command[1]!.toLowerCase()==='patch'?'patch':'alert';
 const body=input.body.slice(command[0].length).trim();
 if(!body||input.channel==='crew'||input.replyTo||input.mentions?.length)throw new AuthFault(400,'invalid_request');
 const {rows}=await client.query('SELECT mare_game.publish_staff_broadcast($1,$2,$3,$4) result',[id,input.requestId,kind,body]);
 const result=rows[0]?.result;
 if(result==='slow')throw new AuthFault(429,'rate_limited');
 if(result==='conflict')throw new AuthFault(409,'request_conflict');
 if(result!=='ok')throw new AuthFault(403,'staff_forbidden');
 return true;
}

// The existing chat poll carries these notices even if the chat panel is closed.
export async function readBroadcasts(client:PoolClient,id:string){
 const {rows}=await client.query(
  "(SELECT id,kind,body FROM mare_game.staff_broadcasts WHERE kind='alert' AND sent_at>now()-interval '60 seconds' ORDER BY sent_at DESC,id DESC LIMIT 12) "+
  "UNION ALL SELECT p.id,p.kind,p.body FROM (SELECT id,kind,body FROM mare_game.staff_broadcasts WHERE kind='patch' AND sent_at>now()-interval '7 days' ORDER BY sent_at DESC,id DESC LIMIT 1) p "+
  "WHERE NOT EXISTS(SELECT 1 FROM mare_game.staff_patch_reads WHERE character_id=$1 AND broadcast_id=p.id)",[id]);
 return rows;
}

export async function confirmPatch(client:PoolClient,id:string,request:string){
 await client.query("INSERT INTO mare_game.staff_patch_reads(character_id,broadcast_id) SELECT $1,id FROM mare_game.staff_broadcasts WHERE kind='patch' AND id=$2 ON CONFLICT DO NOTHING",[id,request]);
}
