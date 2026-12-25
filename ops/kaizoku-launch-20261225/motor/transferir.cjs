'use strict';
const {plan}=require('./direitos.cjs')
const {createHash}=require('node:crypto')
const scope=['berry_economy_policy','weekly_boss_settings','item_catalog','journal_updates','accounts','account_referrals','account_staff_roles','staff_suspensions','discord_welcome','economy_developers','referral_creators','weekly_boss_operators']
const hash=o=>createHash('sha256').update(JSON.stringify(o)).digest('hex')
async function collect(source,query){
 if(!query.startsWith('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;')||!query.trim().endsWith('ROLLBACK;'))throw Error('consulta inválida')
 await source.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
 try{
  await source.query('SET LOCAL search_path=mare_game,pg_catalog');await source.query('SET LOCAL jit=off');const {rows:[row]}=await source.query(query.slice(query.indexOf(';')+1,query.lastIndexOf('ROLLBACK;')).replace(/SET LOCAL .*?;/g,''))
  const cut=row.json_build_object
  if(cut.readonly!=='on')throw Error('leitura obrigatória')
  const tables={}
  for(const t of scope)tables[t]=(await source.query('SELECT to_jsonb(a) AS data FROM mare_game.'+t+' a ORDER BY 1')).rows.map(r=>r.data)
  return {cut,tables}
 }finally{await source.query('ROLLBACK')}
}
async function stage(target,bundle,review){
 const digest=hash(bundle)
 if(!review||!review.backupRestaurado||!review.estornosConciliados||!review.congelado||!review.autorizado||review.digest!==digest)throw Error('Validação incompleta')
 const {cut,tables}=bundle
 if(!cut.readonly||cut.readonly!=='on'||!(Date.parse(cut.at)>=Date.parse('2026-12-25T03:00Z')))throw Error('Fora do corte')
 const {summary,rights,issues}=plan(cut)
 if(!Array.isArray(bundle.entitlements)||hash(bundle.entitlements)!==hash(rights))throw Error('Direitos alterados desde o corte')
 const ids=new Set(tables.accounts.map(r=>r.id))
 if(tables.berry_economy_policy.length!==1||issues.length||!ids.size||ids.size!==summary.accounts||cut.people.some(x=>!ids.has(x.account))||tables.accounts.length!==ids.size)throw Error('Conciliação pendente')
 const q=(sql,params)=>target.query(sql,params)
 await q('BEGIN ISOLATION LEVEL SERIALIZABLE')
 try{
  const {rows:[db]}=await q('select current_database() name')
  if(!/^kz25_(prova|candidato)_[a-z0-9_]+$/.test(db.name)||db.name!==review.destino)throw Error('Banco proibido')
  await q("SET LOCAL lock_timeout='2s'")
  await q('LOCK TABLE mare_game.accounts,mare_game.launch_rights,mare_game.characters,mare_game.crews IN ACCESS EXCLUSIVE MODE')
  await q('CREATE TABLE IF NOT EXISTS mare_game.launch_import(singleton boolean primary key check(singleton), digest text NOT NULL, at timestamptz NOT NULL, report jsonb NOT NULL)')
  const {rows:[old]}=await q('select digest from mare_game.launch_import')
  if(old){
   if(old.digest!==digest)throw Error('Outro corte já aplicado')
   await q('ROLLBACK')
   return {digest,repeat:true}
  }
  for(const name of [...scope,'characters','crews','launch_rights','app_sessions','account_kairoseki','game_inventory','social_mail','character_progression']){
    if((await q('SELECT 1 FROM mare_game.'+name+' LIMIT 1')).rowCount)throw Error('Destino ocupado')
  }
  for(const t of scope){
   const rows=t==='accounts'?tables.accounts.map(r=>({...r,megafone_welcome_character_id:null})):tables[t]
   const result=await q('insert into mare_game.'+t+' select * from jsonb_populate_recordset(null::mare_game.'+t+',$1::jsonb)',[JSON.stringify(rows)])
   if(result.rowCount!==rows.length)throw Error('Contagem divergente')
  }
  const r=await q('INSERT INTO mare_game.launch_rights(account_id,code,kind,label,qty,evidence) SELECT account_id,code,kind,label,qty,evidence FROM jsonb_populate_recordset(null::mare_game.launch_rights,$1::jsonb)',[JSON.stringify(rights)])
  if(r.rowCount!==rights.length)throw Error('Direitos incompletos')
  await q(`INSERT INTO mare_game.coliseu_settings(id,season_anchor) VALUES(true,'2026-12-25 17:00:00-03') ON CONFLICT(id) DO UPDATE SET season_anchor=excluded.season_anchor`)
  await q('INSERT INTO mare_game.launch_import VALUES(true,$1,$2,$3)',[digest,cut.at,summary])
  await q('COMMIT')
  return {digest,summary,repeat:false}
 }catch(e){await q('ROLLBACK');throw e}
}
module.exports={collect,stage,hash,scope}
