import pg from 'pg'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {collect} from '../motor/transferir.cjs'
import {plan} from '../motor/direitos.cjs'
const c=new pg.Client({host:'/var/run/postgresql',user:'postgres',database:'prova'})
await c.connect()
try{
 assert.equal((await c.query('select inet_server_addr() as ip')).rows[0].ip,null)
 const ids=[]
 for(const [index,action] of ['world.move','world.travel','tempo','ausente','limite','ambos','outro'].entries()){
  const uid=randomUUID(),hero=randomUUID()
  ids.push(uid)
  await c.query("insert into mare_game.accounts(id,provider,subject) values($1,'local.test',$2)",[uid,randomUUID()])
  await c.query("insert into mare_game.characters(id,account_id,name,class_id,faction_id) values($1,$2,$3,'sword','pirate')",[hero,uid,'Ax'+hero.slice(0,8)])
  if(action==='tempo'||action==='ambos')await c.query("insert into mare_game.daily_login_days values($1,'2026-12-24',1)",[hero])
  if(!['tempo','ausente'].includes(action))await c.query("insert into mare_game.character_commands values($1,$2,repeat('a',64),jsonb_build_object('action',$3::text),$4)",[hero,randomUUID(),['ambos','limite'].includes(action)?'world.move':action,action==='limite'?'2026-12-25 00:00:00-03':'2026-12-24 23:59:59-03'])
 }
 const {cut}=await collect(c,fs.readFileSync(new URL('../sql/corte.sql',import.meta.url),'utf8'))
 const {rights}=plan(cut)
 assert.deepEqual(ids.map(id=>rights.filter(r=>r.code==='beta'&&r.account_id===id).length),[1,1,1,0,0,1,0])
 console.log('PASS Beta Player por tempo, caminhada ou viagem, sem repetição, com limite em Brasília')
}finally{await c.end()}
