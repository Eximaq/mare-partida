import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {AuthFault} from '../auth/errors.js';
const R=createRequire(import.meta.url)('../../../../coliseu-rules.js');
export async function wardrobeFor(c,id){
 const {rows:[row]}=await c.query(`SELECT p.preferences,s.season_anchor,s.season_days,statement_timestamp() as now,
    ARRAY(SELECT code FROM mare_game.launch_rights WHERE account_id=ch.account_id AND claimed_at IS NOT NULL AND kind IN ('badge','banner','frame','emote')) AS unlocked
    FROM mare_game.characters ch LEFT JOIN mare_game.character_profile p ON ch.id=p.character_id
    LEFT JOIN mare_game.coliseu_settings s ON s.id WHERE ch.id=$1`,[id]);
 const frames=['default'],banners=['ocean','ember','forest'],rights=row?.unlocked||[];
 for(const k of rights)if(k.startsWith('winter-'))frames.push(k);else if(k.startsWith('snow-'))banners.push(k);
 let expires=null;
 if(row?.season_anchor){
  const season=R.season(+row.now,+row.season_anchor,row.season_days);
  if(season.open){
   const {rows:[peak]}=await c.query(`SELECT points_after FROM mare_game.coliseu_matches WHERE challenger_id=$1 AND season_id=$2 ORDER BY points_after DESC LIMIT 1`,[id,season.id]);
   if(peak)frames.push(...R.tiers.filter(t=>t.start<=+peak.points_after).map(t=>t.id));
   expires=season.endsAt;
  }
 }
 const a=row?.preferences||{},selected=frames.includes(a.profileFrame)?a.profileFrame:'default';
 return {frames,banners,selected,banner:banners.includes(a.profileBanner)?a.profileBanner:'ocean',expires,beta:rights.includes('beta'),drum:rights.includes('drum'),flakes:rights.includes('flakes')};
}
export const historic=l=>l.source==='system'&&l.reward_id==='launch-2026';
export async function locate(c,id,l){
 const {rows:[r]}=await c.query(`SELECT r.* FROM mare_game.launch_rights r JOIN mare_game.characters ch ON ch.account_id=r.account_id
 WHERE ch.id=$1 AND r.mail_id=$2 AND r.claimed_at IS NULL FOR UPDATE OF r`,[id,l.id]);
 if(!r||r.code!==l.attachments?.[0]?.launch)throw new AuthFault(409,'mail_not_found');
 return r;
}
export function pack(r,id,defs){
 const out=[];
 function add(key,count=1){
  const def=defs.findIndex(x=>x?.id===key);
  if(def<0)throw new AuthFault(503,'mail_attachment_invalid');
  for(let i=0;i<count;i++)out.push({id:randomUUID(),def,level:1,plus:0,rarity:defs[def].rarity||"epic",locked:count===1,obtainedAt:Date.now(),binding:'character',boundToCharacter:id,origin:'Lançamento oficial'});
 }
 if(r.code==='luffy'){
  add('visual_completo_luffy');add('kairoseki-xp-boost',10);add('kairoseki-drop-boost',10);
 }else if(r.code==='coby')add('visual_completo_coby');
 return out;
}
export async function redeem(c,id,r){
 const args=[id,r.code];
 if(r.kind==='title')await c.query('INSERT INTO mare_game.character_special_titles(character_id,title_id,label) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[...args,r.label]);
 if(r.kind==='cosmetic'){
  const ok=await c.query(`UPDATE mare_game.character_profile SET cosmetics=jsonb_set(cosmetics,'{owned}',(cosmetics->'owned')||jsonb_build_array($2::text)) WHERE character_id=$1 AND NOT (cosmetics->'owned' ? $2::text)`,args);
  if(!ok.rowCount&&!(await c.query("SELECT 1 FROM mare_game.character_profile WHERE character_id=$1 AND cosmetics->'owned' ? $2",args)).rowCount)throw new AuthFault(409,'cosmetics_unavailable');
 }
 if(r.kind==='credit')await c.query(`INSERT INTO mare_game.account_kairoseki AS w(account_id,balance) VALUES($1,$2)
 ON CONFLICT(account_id) DO UPDATE SET balance=w.balance+excluded.balance`,[r.account_id,r.qty]);
 if(r.code==='luffy'){
  await c.query('SELECT mare_game.staff_change_vip($1,30)',[r.account_id]);
  await c.query(`INSERT INTO mare_game.account_pet_entitlement_sources(account_id,source_key,product_id,origin,evidence,created_by)
   VALUES ($1,'supporter-luffy:'||$2,'vip-30d','verified_history','Pacote de apoiador conciliado','launch-2026') ON CONFLICT DO NOTHING`,[r.account_id,r.evidence]);
 }
 const result=await c.query('UPDATE mare_game.launch_rights SET claimed_at=statement_timestamp() WHERE account_id=$1 AND code=$2 AND claimed_at IS NULL',[r.account_id,r.code]);
 if(result.rowCount!==1)throw new AuthFault(409,'mail_not_found');
}
