import assert from 'node:assert/strict'
import pg from 'pg'
import {readBattle} from '../dist/characters/battle.js'
import {readColiseuReplay} from '../dist/characters/coliseu.js'
import {readWorld} from '../dist/characters/world.js'
import {readOriginalInventory} from '../dist/gameplay/inventory.js'
import E from '/app/world-battle.cjs'
const db=new pg.Client({host:'/var/run/postgresql',user:'postgres',database:'prova'})
await db.connect()
try{
await db.query('begin read only')
const {rows}=await db.query("select character_id id,simulation->>'rulesHash' hash from mare_game.character_battles")
let worlds=0,valid=0,errors={}
for(const r of rows){
 try{
 const w=await readWorld(db,r.id,new Date())
 if(w)worlds++
 const inv=await readOriginalInventory(db,r.id)
 if(inv)for(const item of [...inv.inventory,...(inv.warehouse||[]),...Object.values(inv.equipment)])assert.equal(item?.reforgeAttempts,undefined)
 const b=await readBattle(db,r.id)
 if(b.rulesHash!==E.rulesHash) throw Error('incompatible')
 valid++
 }catch(e){const k=r.hash.slice(0,8)+'-'+(e.code||e.message.slice(0,15));errors[k]=(errors[k]||0)+1}
}
console.log({worlds,valid,total:rows.length,errors,hash:E.rulesHash})
if(valid!==rows.length||worlds!==rows.length||!rows.length)throw Error('Histórico incompatível')
const matches=await db.query('select id,challenger_id from mare_game.coliseu_matches')
let frames=0
for(const match of matches.rows){
 const replay=await readColiseuReplay(db,match.challenger_id,match.id)
 assert(Array.isArray(replay.frames)&&replay.frames.length>1)
 frames+=replay.frames.length
}
const duels=await db.query("select state->>'phase' phase from mare_game.duel_matches")
console.log({replays:matches.rowCount,frames,finishedDuels:duels.rows.filter(row=>row.phase==='finished').length})
}finally{await db.end()}
