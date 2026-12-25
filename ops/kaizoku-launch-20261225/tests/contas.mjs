import assert from 'node:assert/strict'
import {createLink} from '../dist/auth/discord-link.mjs'
import {readCharacterState} from "../dist/characters/state.js"; import {Vault} from "../dist/auth/vault.js";import {randomUUID,randomBytes} from "node:crypto";
import {AuthService} from "../dist/auth/service.js";import {readCrewMemberContacts,isSocialCharacterOnline} from "../dist/characters/social-contacts.js";
import {createRequire} from 'node:module';
import {tickWorldBattles,projectPersonalBattle} from '../dist/characters/battle.js';
import {tickPartyBattles} from '../dist/characters/party-worker.js';
import {tickDuels} from '../dist/characters/duel.js';
import {tickGodValley} from '../dist/characters/god-valley.js';
const pg=createRequire('/app/apps/game-server/dist/db/pool.js')('pg');
const db=new pg.Pool({host:'/var/run/postgresql',user:'postgres',database:(/^kz25_prova_\d+$/.test(process.argv[2])?process.argv[2]:'prova'),max:5,options:'-c jit=off'});
try{
const q=async sql=>(await db.query(sql)).rows;
assert.equal((await q('select inet_server_addr() as host'))[0].host,null)
const service=new AuthService({pool:db,vault:new Vault(randomBytes(32)),policy:{absoluteMs:3600000,idleMs:1800000,recheckMs:600000},provider:{async login(){return {provider:'local.test',subject:randomUUID(),providerSessionId:randomUUID(),accessToken:'simulated',refreshToken:'simulated',expiresAt:Date.now()+1200000}}}})
const {characterCreateSchema,attributeSnapshotSchema}=await import('@mare/shared')
for(const classId of ['rogue','gunner','strategist','healer','cyborg','brawler','sword']){
 const s=await service.login('lab@example.invalid','local',null)
 const input=characterCreateSchema.parse({name:'Lab'+randomBytes(4).toString('hex'),classId,factionId:'pirate'})
 const ch=await service.createCharacter(s.token,input)
 const data=await service.onlineState(s.token,ch.id)
 assert.equal(attributeSnapshotSchema.parse(data.attributes).balanceReset,undefined)
 assert.equal(data.attributes.spent,0)
 await assert.rejects(()=>service.onlineState(randomUUID(),ch.id))
 
 const next=await service.rotate(s.token)
 const back=await service.onlineState(next.token,ch.id)
 assert.deepEqual(data.attributes,back.attributes)
 assert.equal(data.state.gold,back.state.gold)
 assert.equal(data.combatPreview.classId,classId)
 console.log(classId,'new + resume OK')
}
}finally{await db.end()}
