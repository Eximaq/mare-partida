import type {PoolClient} from 'pg';

export async function readIncomingInvites(client:PoolClient,id:string){
 const tables=(await client.query(`SELECT to_regclass('mare_game.social_trades') trade,
  to_regclass('mare_game.party_invites') party,to_regclass('mare_game.crew_requests') crew`)).rows[0];
 const pending=[
  tables.trade&&"SELECT id,'trade' kind,initiator_id sender_id,expires_at FROM mare_game.social_trades WHERE target_id=$1 AND status='pending'",
  tables.party&&"SELECT id,'party' kind,sender_id,expires_at FROM mare_game.party_invites WHERE target_id=$1 AND status='pending'",
  tables.crew&&"SELECT r.id,'crew' kind,r.sender_id,r.expires_at FROM mare_game.crew_requests r JOIN mare_game.crews g ON g.id=r.crew_id WHERE r.character_id=$1 AND r.kind='invitation' AND r.status='pending' AND g.dissolved_at IS NULL",
 ].filter(Boolean);
 if(!pending.length)return [];
 const membership=tables.crew?"LEFT JOIN mare_game.crew_members m ON m.character_id=s.id LEFT JOIN mare_game.crews g ON g.id=m.crew_id AND g.dissolved_at IS NULL":"";
 const {rows}=await client.query(`SELECT i.id,i.kind,i.expires_at,s.name,
  ${tables.crew?'g.name crew_name,g.tag crew_tag':'NULL crew_name,NULL crew_tag'}
  FROM (${pending.join(' UNION ALL ')}) i JOIN mare_game.characters s ON s.id=i.sender_id
  ${membership} WHERE i.expires_at>clock_timestamp()
  ORDER BY i.expires_at,i.id LIMIT 8`,[id]);
 return rows.map(row=>({id:row.id,kind:row.kind,name:row.name,crewName:row.crew_name,crewTag:row.crew_tag,expiresAt:row.expires_at.toISOString()}));
}
