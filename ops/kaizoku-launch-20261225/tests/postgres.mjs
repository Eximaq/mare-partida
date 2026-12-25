import {getGameCatalog} from "../dist/gameplay/catalog.js"
import pg from 'pg'
import assert from 'node:assert/strict'
import {randomUUID as uuid} from 'node:crypto'
import {executeSocialMail,readSocialMail} from '../dist/characters/mail.js'
import {wardrobeFor} from '../dist/characters/legacy.js'
import {initializeProfile,mutateProfile,readProfile} from '../dist/characters/profile.js'
import {characterKit,readOriginalInventory} from '../dist/gameplay/inventory.js'
import {huntBatch} from '../dist/characters/xp-route-1712.js'
const client=async()=>{let c=new pg.Client({host:'/var/run/postgresql',user:'postgres',database:'prova'});await c.connect();await c.query('set search_path=mare_game,public');return c}
const c=await client(),d=await client()
const q=async(...args)=>(await c.query(...args)).rows
const account=uuid(),id=uuid()
const receipt=async db=>{
 const r=uuid();await db.query("insert into character_commands(character_id,request_id,request_hash,result) values($1,$2,repeat('0',64),'{}')",[id,r]);return r
}
const claim=async(db,mid,rollback=false)=>{
 await db.query('begin')
 try{
 const state=(await db.query('select state_version::float8 version,0 as gold from characters where id=$1 for update',[id])).rows[0]
 const result=await executeSocialMail(db,id,{action:mid?'mail.claim':'mail.claim-all',payload:{mailId:mid},requestId:await receipt(db)},state)
 await db.query(rollback?'rollback':'commit');return result
 }catch(e){await db.query('rollback');throw e}
}
try{
 await q('insert into accounts(id,provider,subject) values($1,$2,$3)',[account,'test',account])
 for(const [code,kind] of Object.entries({luffy:'skin',coby:'skin',paid:'credit',beta:'badge',drum:'badge','straw-hat-v3':'cosmetic','drum-0-head':'cosmetic','beta-golden-age':'title','winter-0':'frame','snow-0':'banner'}))
 await q("insert into launch_rights(account_id,code,kind,label,qty,evidence) values($1,$2,$3,$2,$4,$5)",[account,code,kind,code==='paid'?10:1,uuid()])
 await q("insert into characters(id,account_id,name,class_id,faction_id) values($1,$2,$3,'sword','pirate')",[id,account,'Prova'+account.slice(0,6)])
 await q('insert into character_progression(character_id) values($1)',[id])
 await initializeProfile(c,id)
 const testXP=async(n,level)=>{
   const x=await huntBatch(c,id,{level,experience:0})
   const v=x.award(n,0,{xp:0,vip:false});await x.save();return v
 }
 const cost=(await import('../../../character-catalog.js')).default.xpNeeded(59)
 const batch=await huntBatch(c,id,{level:59,experience:cost-1})
 assert.equal(batch.award(3,0,{xp:0}),6n)
 assert.equal(batch.level,60)
 assert.equal(batch.award(6,0,{xp:0}),3n)
 assert.equal(await testXP(7,59),14n)
 assert.equal(await testXP(7,60),3n)
 assert.equal(await testXP(7,60),4n)
 const all=await readSocialMail(c,id)
 assert.equal(all.letters.length,10)
 const mid=k=>all.letters.find(x=>x.sourceId==='oficial-25-'+k).id
 const kit=characterKit(id,'sword'),full=Array.from({length:250},()=>({...kit[0],id:uuid()}))
 await q("insert into game_inventory(character_id,inventory,equipment,materials,potions,forge_seq,forge_history,alpha_snapshot,initialized_request_id) values($1,$2,$4,0,20,0,'[]','{}',$3)",[id,JSON.stringify(full),await receipt(c),Object.fromEntries(getGameCatalog().slots.map(k=>[k,null]))])
 assert.equal((await readOriginalInventory(c,id)).inventory.length,250)
 assert.equal((await claim(c,mid('luffy'))).reason,'inventory_full')
 assert.equal((await q("select * from account_kairoseki where account_id=$1",[account])).length,0)
 await q("update game_inventory set inventory='[]' where character_id=$1",[id])
 await claim(c,mid('paid'),true)
 const attempts=await Promise.all([claim(c,mid('paid')),claim(d,mid('paid'))])
 assert.equal(attempts.flatMap(x=>x.claimed).length,1)
 assert.equal((await claim(c)).claimed.length,9)
 assert.equal((await claim(c)).claimed.length,0)
 const w=await wardrobeFor(c,id)
 assert(w.beta&&w.drum&&w.frames.includes('winter-0')&&w.banners.includes('snow-0'))
 const wallet=(await q("select balance,vip_until>now()+interval '29 days' as active from account_kairoseki where account_id=$1",[account]))[0]
 assert.equal(+wallet.balance,10);assert(wallet.active)
 assert.equal((await q('select * from account_pet_entitlement_sources where account_id=$1',[account])).length,1)
 const inv=await readOriginalInventory(c,id)
 assert.equal(inv.inventory.reduce((sum,x)=>sum+(x.qty||x.quantity||1),0),22)
 const save=async k=>mutateProfile(c,id,{action:'profile.preferences',requestId:await receipt(c),payload:{profileFrame:k}},{version:Number((await q('select state_version from characters where id=$1',[id]))[0].state_version),gold:0})
 await assert.rejects(()=>save('lenda'))
 await save('winter-0');assert.equal((await wardrobeFor(d,id)).selected,'winter-0')
 console.log('PASS XP, inbox, inventory full, rollback/retry, concurrent claim, paid, VIP, Chouchou, outfits, title, badges, frame')
}catch(e){console.error(e.stack.slice(0,700),e.detail?.slice(0,130));process.exitCode=1}finally{await c.end();await d.end()}
