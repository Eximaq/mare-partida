import type {PoolClient} from 'pg';

type UpdateRow = {
 id:string;
 title:string;
 summary:string;
 version:string|null;
 published_at:Date;
 read_at:Date|null;
 is_new:boolean;
};

const pageSize=40;

export async function readJournalUpdates(client:PoolClient,characterId:string,before?:string){
 const {rows}=await client.query<UpdateRow>(`
  SELECT u.id,u.title,u.summary,u.version,u.published_at,receipt.read_at,
   NOT u.imported_from_mail AND u.published_at > now() - interval '7 days' AND receipt.read_at IS NULL AS is_new
  FROM mare_game.journal_updates u
  LEFT JOIN LATERAL (
   SELECT greatest(max(m.read_at),(SELECT r.read_at FROM mare_game.staff_patch_reads r
    WHERE r.character_id=$1 AND 'patch-'||r.broadcast_id::text=u.id)) AS read_at FROM mare_game.social_mail m
   WHERE m.character_id=$1 AND m.journal_update_id=u.id AND m.read_at IS NOT NULL
  ) receipt ON true
  WHERE u.published_at <= now()
   AND ($2::text IS NULL OR (u.published_at,u.id)<(
    SELECT published_at,id FROM mare_game.journal_updates WHERE id=$2 AND published_at <= now()
   ))
  ORDER BY u.published_at DESC,u.id DESC LIMIT $3`,[characterId,before??null,pageSize+1]);
 const page=rows.slice(0,pageSize);
 return {
  updates:page.map(row=>({
   id:row.id,type:'update' as const,title:row.title,summary:row.summary,version:row.version,
   publishedAt:row.published_at.toISOString(),readAt:row.read_at?.toISOString()??null,isNew:row.is_new,
  })),
  nextCursor:rows.length>pageSize?page.at(-1)!.id:null,
 };
}
