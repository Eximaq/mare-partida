import pg from 'pg'
import assert from 'node:assert/strict'
import {randomUUID as uuid} from 'node:crypto'
import {readCharacterState} from '../dist/characters/state.js'
import {readContracts,recordDailyProgress,recordActivity,claimContract} from '../dist/characters/contracts.js'
import {contractsSnapshotSchema} from '@mare/shared'
const db=new pg.Client({host:'/var/run/postgresql',user:'postgres',database:'prova'})
await db.connect()
const q=async(...p)=>(await db.query(...p)).rows
try{
 await q('BEGIN');await q('SET LOCAL search_path=mare_game,public')
 const [{id}]=await q("select i.character_id id from game_inventory i join characters c on i.character_id=c.id where name like 'Prova%' and exists(select from launch_rights r where r.account_id=c.account_id and code='luffy' and claimed_at is not null) and not exists(select from contract_daily_cycles k where k.character_id=c.id) order by c.created_at desc limit 1")
 await q("update character_progression set level=21 where character_id=$1",[id])
 await recordActivity(db,id,'dismantle',uuid(),35)
 const view=await readContracts(db,id)
 assert(view.daily&&view.weekly)
 contractsSnapshotSchema.parse(view)
 for(const period of ['daily','weekly']){
 const state=view[period];for(const o of state.objectives)o.current=o.target-1
 for(const m of state.missions)m.current=m.target
 await q('update contract_'+period+'_cycles set state=$1 where character_id=$2',[state,id])
 }
 const k={id:uuid(),monster:{level:25},reward:{xp:1},berry:10}
 await recordDailyProgress(db,id,[k,k])
 await q("update character_progression set level=40 where character_id=$1",[id])
 await recordDailyProgress(db,id,[k])
 const rec=await q("select * from launch_contract_xp where character_id=$1",[id])
 assert.equal(rec.length,6)
 assert(rec.every(r=>r.base===46&&r.level===21&&r.xp===(r.period==='daily'?322:2254)))
 for(const period of ['daily','weekly']){
 const s=await readCharacterState(db,id)
 const claim=()=>claimContract(db,id,uuid(),s,period+'-reward')
 await claim();await assert.rejects(claim,/contract_already_claimed/)
 assert.equal(Number((await readCharacterState(db,id)).experience)-Number(s.experience),period==='daily'?644:4508)
 }
 console.log('PASS contratos 7/49, instantâneo de nível, XP diária e semanal, reexecução')
}finally{await q('ROLLBACK');await db.end()}
