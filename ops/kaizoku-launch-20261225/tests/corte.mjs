import pg from 'pg'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {plan} from '../motor/direitos.cjs'
import {stage,hash,collect} from '../motor/transferir.cjs'
import {initializeProfile} from '../dist/characters/profile.js'
import {readSocialMail} from '../dist/characters/mail.js'
import {randomUUID as uuid} from 'node:crypto'
const opts={host:'/var/run/postgresql',user:'postgres'}
const destino=process.argv[2];assert(/^kz25_prova_\d+$/.test(destino))
const source=new pg.Client({...opts,database:'prova'}),db=new pg.Client({...opts,database:destino})
await source.connect();await db.connect()
try{
 const b=await collect(source,fs.readFileSync(new URL('../sql/corte.sql',import.meta.url),'utf8'))
 b.cut.at='2026-12-25T03:10:00Z'
 const account=b.cut.people[0].account
 b.cut.people[0].peak=100
 b.entitlements=plan(b.cut).rights
 const review={backupRestaurado:true,estornosConciliados:true,congelado:true,autorizado:true,digest:hash(b),destino}
 await assert.rejects(()=>stage(source,b,review),/Banco proibido/)
 await assert.rejects(()=>stage(db,b,{...review,autorizado:false}))
 const modified={...b,entitlements:[]}
 await assert.rejects(()=>stage(db,modified,{...review,digest:hash(modified)}),/Direitos alterados/)
 const result=await stage(db,b,review)
 assert(!result.repeat)
 assert.equal((await db.query('select * from mare_game.capture_berry_economy_snapshot()')).rowCount,1)
 assert.equal((await db.query("select * from mare_game.coliseu_settings where season_anchor='2026-12-25 20:00:00Z'")).rowCount,1)
 assert((await stage(db,b,review)).repeat)
 const id=uuid()
 assert.equal((await db.query('select * from mare_game.characters')).rowCount,0)
 assert.equal((await db.query('select * from mare_game.crews')).rowCount,0)
 await db.query("insert into mare_game.characters(id,account_id,name,class_id,faction_id) values($1,$2,'Primeiro','sword','pirate')",[id,account])
 await initializeProfile(db,id)
 await initializeProfile(db,id)
 const all=await readSocialMail(db,id)
 assert.equal(all.letters.length,(await db.query("select 1 from mare_game.launch_rights where account_id=$1",[account])).rowCount)
 assert(all.letters.length>0)
 assert((await stage(db,b,review)).repeat)
 assert.equal((await readSocialMail(db,id)).letters.length,all.letters.length)
 // Model a pending letter and a redeemed one. Never re-issue a redeemed right.
 await db.query('update mare_game.launch_rights set claimed_at=now() where account_id=$1 and code=$2',[account,'straw-hat-v3'])
 await db.query('delete from mare_game.social_mail where character_id=$1',[id])
 await db.query('delete from mare_game.character_profile where character_id=$1',[id])
 await db.query('delete from mare_game.characters where id=$1',[id])
 const next=uuid()
 await db.query("insert into mare_game.characters(id,account_id,name,class_id,faction_id) values($1,$2,'Segundo','sword','pirate')",[next,account])
 await initializeProfile(db,next)
 const pending=await readSocialMail(db,next)
 assert.equal(pending.letters.length,all.letters.length-1)
 assert(!pending.letters.some(l=>l.sourceId==='oficial-25-straw-hat-v3'))
 console.log('PASS importação isolada, destino vazio, reexecução e novo personagem')
}finally{await source.end();await db.end()}
