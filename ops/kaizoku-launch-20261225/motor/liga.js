// No client-supplied gear values, no transient HP/position, no cosmetics.
function fingerprint(f){
 const {id,classId,factionId,level,stats,baseStats,fruitId,build,haki,humanZoan}=f.combat;
 const stable=(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
   Object.fromEntries(Object.keys(v).sort().map(key=>[key,v[key]])):v;
 return createHash('sha256').update(JSON.stringify({id,classId,factionId,level,stats,baseStats,fruitId,build,haki,humanZoan},stable)).digest('hex');
}
async function issueHall(c,id,mine,seasonId){
 // Refresh a bounded rotating sample. Stale candidates are always projected again.
 const stale=(await c.query(`SELECT character_id id FROM mare_game.league_search
   WHERE refreshed<statement_timestamp()-interval '120 seconds'
   ORDER BY refreshed,character_id LIMIT 16 FOR UPDATE SKIP LOCKED`)).rows;
 if(stale.length){
   const rows=await hallCandidates(c,stale.map(r=>r.id),seasonId);
   const values=new Map(rows.map(p=>[p.id,p.power]));
   await c.query(`UPDATE mare_game.league_search s SET power=t.pc,refreshed=statement_timestamp()
     FROM unnest($1::uuid[],$2::int[]) t(id,pc) WHERE s.character_id=t.id`,
     [stale.map(r=>r.id),stale.map(r=>values.get(r.id)||null)]);
 }
 const pc=mine.public.power;
 const ids=(await c.query(`(SELECT character_id id FROM mare_game.league_search
    WHERE power BETWEEN $2 AND $3 AND character_id<>$1 ORDER BY power DESC,character_id DESC LIMIT 16)
    UNION ALL (SELECT character_id FROM mare_game.league_search WHERE power>$3 AND power<=$4 AND character_id<>$1
    ORDER BY power,character_id LIMIT 16)`,[id,Math.ceil(.75*pc),pc,Math.floor(1.25*pc)])).rows;
 const recent=(await c.query('SELECT defender_id FROM mare_game.coliseu_matches WHERE challenger_id=$1 ORDER BY created_at DESC,id DESC LIMIT 5',[id])).rows;
 const candidates=await hallCandidates(c,ids.map(p=>p.id),seasonId);
 return R.opponentHall({...mine.public,accountId:mine.who.account_id},candidates,{recentIds:recent.map(r=>r.defender_id)});
}
