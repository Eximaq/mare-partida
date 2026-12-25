import {createSimulationPool} from '../dist/simulation-pool.js'
import {AuthService} from '../dist/auth/service.js'
import {Vault} from '../dist/auth/vault.js'
import {readSocialProfile,heartbeatSocialPresence} from '../dist/characters/social-contacts.js'
import {readCharacterState} from '../dist/characters/state.js'
import {readBattle} from '../dist/characters/battle.js'
import {randomBytes,randomUUID} from 'node:crypto'
import {characterCreateSchema} from '@mare/shared'
import assert from 'node:assert/strict'
import A from '/app/archipelago.js'
import pg from 'pg'
const database=process.argv[2]||'prova'
assert(/^(prova|kz25_lab[0-9]+)$/.test(database))
const db=new pg.Pool({host:'/var/run/postgresql',user:'postgres',database,options:'-c jit=off',max:4})
const q=async(s,...p)=>(await db.query(s,p)).rows
const service=new AuthService({pool:db,vault:new Vault(randomBytes(32)),policy:{absoluteMs:3600000,idleMs:1800000,recheckMs:600000},provider:{async login(){return {provider:'local.test',subject:randomUUID(),providerSessionId:randomUUID(),accessToken:'simulated',refreshToken:'simulated',expiresAt:Date.now()+1200000}}}})
let pool,timer
try{
 assert.equal((await q('select inet_server_addr() as host'))[0].host,null)
 const create=async classId=>{
 const s=await service.login('game@example.invalid','local',null)
 const {id}=await service.createCharacter(s.token,characterCreateSchema.parse({classId,factionId:'pirate',name:'Prova'+randomBytes(3).toString('hex')}))
 const {epoch,token}=await service.acquireControl(s.token,id)
 const {session_id}= (await q('select session_id from mare_game.character_control where character_id=$1',id))[0]
 await heartbeatSocialPresence(db,id,session_id)
 const act=async(action,payload={})=>{
  for(let i=0;;i++)try{return await service.command(s.token,id,{action,payload,expectedVersion:(await readCharacterState(db,id)).version,requestId:randomUUID(),control:{epoch,token}})}
  catch(e){
    if(i<6&&['party_member_busy','duel_player_busy','version_conflict','stale_version'].includes(e.code)){console.log('Retry',e.code);await new Promise(r=>setTimeout(r,170));continue}
    console.log('action',action);throw e
   }
 }
 await act('world.initialize')
 await act('items.initialize')
 await act('battle.start')
 return {id,act,beat:()=>heartbeatSocialPresence(db,id,session_id)}
 }
 const [solo,a,b,c,d]=await Promise.all(['sword','rogue','gunner','cyborg','healer'].map(create))
 timer=setInterval(()=>Promise.all([solo,a,b,c,d].map(p=>p.beat())).catch(e=>console.error(e.message)),2000)
 await a.act('profile.preferences',{hideItems:true})
 const contact=(await readSocialProfile(db,b.id,a.id)).character
 assert(contact.publicProfile.equipmentHidden)
 assert.deepEqual(contact.publicProfile.items,{})
 assert(!contact.equipment.akuma_no_mi)
 await a.act('party.invite',{targetId:b.id})
 const invite=(await q("select id from mare_game.party_invites where sender_id=$1 and target_id=$2 and status='pending'",a.id,b.id))[0]
 await b.act('party.respond',{accept:true,inviteId:invite.id})
 await q("update mare_game.party_members set auto_follow=true where character_id=$1",b.id)
 const island=A.islands.find(x=>x.area&&A.canTravel(x.id,1))
 assert(island)
 await a.act('world.travel',{islandId:island.id})
 await solo.act('world.travel',{islandId:island.id})
 pool=createSimulationPool({counts:{solo:1,party:1,pvp:1},databaseUrl:'postgresql://postgres@localhost/'+database+'?host=%2Fvar%2Frun%2Fpostgresql'})
 await pool.start()
 await c.act('profile.preferences',{autoHealthPotion:false,autoManaPotion:false})
 await c.act('duel.execute',{op:'invite',targetId:d.id,rules:{allowPotions:true,allowAkuma:true}})
 const duel=(await q("select id from mare_game.duel_invites where sender_id=$1 and target_id=$2 and status='pending'",c.id,d.id))[0]
 await d.act('duel.execute',{op:'respond',inviteId:duel.id,accept:true})
 const party=(await readBattle(db,a.id)).partyInstanceId
 assert(party)
 assert.equal((await readBattle(db,b.id)).partyInstanceId,party)
 const report=async()=>{
 const [r]=await q("select tick_at as at,simulation->>'seq' as seq from mare_game.party_instances where id=$1",party)
 const [du]=await q('select state from mare_game.duel_matches where challenger_id=$1',c.id)
 const [w]=await q("select tick_at as at,simulation->>'seq' as seq from mare_game.character_battles where character_id=$1",solo.id)
 return {solo:+w.at,group:+r.at,phase:du.state.phase,pvp:du.state.tick,soloSeq:w.seq,groupSeq:r.seq}
 }
 for(let i=0;i<2;i++){
 const before=await report()
 if(i===1){
  const [stock]=await q('select potions from mare_game.game_inventory where character_id=$1',c.id)
  const changed=await q("update mare_game.duel_matches set state=jsonb_set(jsonb_set(state,array['actors',$1::text,'battle','hp'],'1'),array['actors',$1::text,'hp'],'1') where challenger_id=$1::uuid and ended_at is null and jsonb_exists(state->'actors',$1::text) returning true as ok",c.id)
  assert(changed[0]?.ok)
  await c.act('potions.use',{kind:'health'})
  const [paid]=await q('select potions from mare_game.game_inventory where character_id=$1',c.id)
  assert.equal(paid.potions,stock.potions-1)
  console.log('PASS consumo de uma poção no duelo isolado')
  await c.act('duel.execute',{op:'attack',targetId:d.id})
 }
 await new Promise(ok=>setTimeout(ok,5200))
 const after=await report()
 const metrics=pool.report();console.log({before,after,restarts:metrics.restarts,exits:metrics.unexpectedExits})
 assert(after.solo>before.solo&&after.group>before.group&&after.pvp>before.pvp)
 assert(!metrics.restarts&&!metrics.unexpectedExits)
 assert(after.phase==='active');assert(+after.soloSeq>+before.soloSeq&&+after.groupSeq>+before.groupSeq)
 }
 const [prizes]=await q('select count(*) n, sum(experience_delta) xp,sum(gold_delta) gold from mare_game.world_battle_rewards where character_id=$1',solo.id)
 const [s]=await q('select experience xp from mare_game.character_progression where character_id=$1',solo.id)
 const [partyPrize]=await q('select sum(experience) xp from mare_game.character_progression where character_id=any($1::uuid[])',[a.id,b.id])
 console.log({prizes,soloXp:s.xp,partyXp:partyPrize.xp})
 assert(+prizes.n>0&&+prizes.gold>0&&+prizes.xp>0&&+prizes.xp===+s.xp&&+partyPrize.xp>0)
 console.log('PASS solo, grupo e PvP retomados pelos processos de simulação em duas janelas')
}finally{clearInterval(timer);if(pool)await pool.stop();await db.end()}
