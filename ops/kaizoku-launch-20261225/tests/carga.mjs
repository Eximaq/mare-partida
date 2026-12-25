import pg from 'pg'
import {createSimulationPool} from '../dist/simulation-pool.js'
import {readColiseu} from '../dist/characters/coliseu.js'
import {readCharacterState} from '../dist/characters/state.js'
import {readSocialMail} from '../dist/characters/mail.js'
import assert from 'node:assert/strict'
const database=process.argv[2]
assert(/^kz25_lab\d+$/.test(database))
const db=new pg.Pool({database,host:'/var/run/postgresql',user:'postgres',max:9,options:'-c jit=off -c search_path=mare_game,public'})
const q=async(s,...a)=>(await db.query(s,a)).rows
const pool=createSimulationPool({counts:{solo:2,party:1,pvp:1},databaseUrl:'postgresql://postgres@localhost/'+database+'?host=%2Fvar%2Frun%2Fpostgresql'})
let beat
try{
assert.equal((await q('select inet_server_addr() ip'))[0].ip,null)
const ids=(await q("select character_id id from character_battles where tick_at>='2026-12-24 23:57:00-03' order by 1")).map(r=>r.id)
const top=(await q('select character_id id from character_progression where level>=50 order by level desc')).map(r=>r.id)
await q("update app_sessions set revoked_at=now(),token_hash=encode(sha256(gen_random_uuid()::text::bytea),'hex'),token_ciphertext='test'")
await q("update app_sessions s set kind='play',revoked_at=null,account_epoch=a.auth_epoch,expires_at=now()+interval '6 minutes',idle_expires_at=now()+interval '5 minutes',provider_valid_until=now()+interval '5 minutes' from character_control c,accounts a where s.id=c.session_id and a.id=s.account_id and c.character_id=any($1)",ids)
await q("update character_control set expires_at=now()+interval '5 minutes',background_until=null where character_id=any($1)",ids)
const presence=()=>q('update party_members set last_seen=now() where character_id=any($1)',ids)
await presence()
beat=setInterval(presence,1500)
const sample=()=>q("select character_id id,simulation->>'area' area,simulation->>'partyInstanceId' party,(simulation->>'seq')::bigint seq, tick_at from character_battles where character_id=any($1)",ids)
const rewards=async()=> (await q('select count(*) n,coalesce(sum(experience_delta),0) xp,coalesce(sum(gold_delta),0) gold from world_battle_rewards'))[0]
console.log({ids:ids.length,league:top.length,start:await rewards()})
await pool.start()
let reads=0,results=[],failures={},empty=0
for(let i=0;i<2;i++){
 const before=await sample(),begin=performance.now()
 let slots=0
 async function traffic(){
 while(slots<top.length){
 const n=slots++,conn=await db.connect(),t=performance.now()
 try{
 await conn.query("begin")
 await conn.query("set local statement_timeout='8s'")
 const sheet=await readColiseu(conn,top[n])
 if(!sheet.opponents.length)empty++
 await readCharacterState(conn,ids[n%ids.length])
 await readSocialMail(conn,ids[n%ids.length])
 await conn.query('commit');reads+=3;results.push(Math.round(performance.now()-t))
 }catch(e){await conn.query('rollback');const key=e.code||e.name;failures[key]=(failures[key]||0)+1}
 finally{conn.release()}
 }}
 await Promise.all(Array.from({length:4},traffic))
 await new Promise(r=>setTimeout(r,Math.max(0,12700-(performance.now()-begin))))
 const after=await sample(),advanced=after.filter(r=>r.tick_at>before.find(k=>k.id===r.id).tick_at)
 const gaps=after.map(r=>Date.now()-r.tick_at).sort((a,b)=>a-b)
 console.log(JSON.stringify({window:i+1,elapsed:Math.round(performance.now()-begin),advanced:advanced.length,inParty:advanced.filter(r=>r.party).length,area:advanced.filter(r=>r.area).length,p95_age:gaps[Math.floor(gaps.length*.95)],rewards:await rewards(),...pool.report()}))
}
results.sort((a,b)=>a-b)
console.log({reads,empty,failures,p50:results[Math.floor(.5*results.length)],p95:results[Math.floor(.95*results.length)],rssMB:Math.round(process.memoryUsage().rss/1048576)})
}finally{clearInterval(beat);await pool.stop();await db.end()}
