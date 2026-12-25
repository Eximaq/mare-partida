import pg from 'pg'
import assert from 'node:assert/strict'
import {randomUUID as uuid} from 'node:crypto'
import {readColiseu,executeColiseu,readColiseuReplay} from '../dist/characters/coliseu.js'
import {wardrobeFor} from '../dist/characters/legacy.js'
import {mutateBattle,readBattle} from '../dist/characters/battle.js'
import {characterKit} from '../dist/gameplay/inventory.js'
import {readCharacterState} from '../dist/characters/state.js'
import {spawnWorld,storeWorld} from '../dist/characters/world.js'
const c=new pg.Client({host:'/var/run/postgresql',user:'postgres',database:'prova'})
await c.connect()
const q=async(...args)=>(await c.query(...args)).rows
try{
 await q('BEGIN')
 await q('set local search_path=mare_game,public')
 await q('insert into coliseu_settings(id) values(true) on conflict do nothing')
 const [{id},{id:other}]=await q("select character_id id from game_inventory i where exists(select from characters c join launch_rights r on r.account_id=c.account_id where c.id=i.character_id and r.code='luffy' and r.claimed_at is not null) order by created_at desc limit 2")
 assert(other)
 await q("update character_progression set level=49 where character_id=any($1)",[[id,other]])
 await storeWorld(c,id,spawnWorld('lobby',null,new Date()))
 const state=await readCharacterState(c,id)
 await mutateBattle(c,id,{action:'battle.start',control:{epoch:1}},state)
 assert((await readBattle(c,id)).hp>0)
 assert.equal((await readColiseu(c,id)).opponents.length,0)
 await q("update character_progression set level=50 where character_id=any($1)",[[id,other]])
 const h=await readColiseu(c,id)
 console.log('LIGA',h.self.power,h.opponents.length,h.challengeBlockedReason)
 assert.equal(h.opponents[0].id,other)
 assert.equal((await readColiseu(c,id)).hall.id,h.hall.id)
 const r=uuid(),cmd={action:'coliseu.execute',requestId:r,payload:{op:'challenge',hallId:h.hall.id,opponentId:other}}
 await q("insert into character_commands(character_id,request_id,request_hash,result) values($1,$2,repeat('0',64),'{}')",[id,r])
 await q('savepoint equip')
 await q("update game_inventory set equipment=jsonb_set(equipment,'{weapon}',$2::jsonb) where character_id=$1",[other,characterKit(other,'sword')[0]])
 await assert.rejects(()=>executeColiseu(c,id,cmd,state),/coliseu_hall_changed|opponent_unavailable/)
 await q('rollback to equip')
 await q('savepoint kit')
 await q('update character_progression set level=51 where character_id=$1',[other])
 await assert.rejects(()=>executeColiseu(c,id,cmd,state),/coliseu_hall_changed|opponent_unavailable/)
 await q('rollback to kit')
 assert.equal((await readColiseu(c,id)).daily.used,0)
 const m=await executeColiseu(c,id,cmd,state)
 assert(m.matchId);assert(await readColiseuReplay(c,id,m.matchId))
 assert.equal((await readColiseu(c,id)).daily.used,1)
 assert((await wardrobeFor(c,id)).frames.includes('bronze'))
 await q("update coliseu_matches set points_after=2500,points_before=2500-point_delta where id=$1",[m.matchId])
 assert((await wardrobeFor(c,id)).frames.includes('lenda'))
 await q("update coliseu_settings set season_anchor=season_anchor-interval '56 days'")
 assert(!(await wardrobeFor(c,id)).frames.includes('bronze'))
 console.log('PASS Liga 49/50, hall, stale fighter, attempt, match, replay, peak and rollover')
}catch(e){console.error(e.stack.slice(-750),e.detail?.slice(0,130));process.exitCode=1}finally{await q('ROLLBACK');await c.end()}
