import {test} from 'node:test';
import assert from 'node:assert/strict';
import {settleKingdomWarParticipation} from '../../apps/game-server/src/characters/kingdom-war.js';
import {itemTradeQuantity,itemTradeRestriction} from '../../apps/game-server/src/characters/item-negotiability.js';
import {marketItemDetails} from '../../apps/game-server/src/characters/market.js';
import {commanderCoinIndex} from '../../apps/game-server/src/characters/hierarchy.js';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {authDatabase} from './auth-support.mjs';
import {territoryBenefits} from '../../apps/game-server/src/characters/kingdom-war-benefits.js';

test('territory production credits completed hours once and stays revoked after rejoining',async()=>authDatabase(async({pool,service})=>{
  const login=await service.login(randomUUID()+'@example.invalid','fixture');
  const player=await service.createCharacter(login.token,{name:'Navegante',classId:'sword',factionId:'pirate'});
  const crew=randomUUID(),other=await service.login(randomUUID()+'@example.invalid','fixture');
  const stranger=await service.createCharacter(other.token,{name:'Visitante',classId:'sword',factionId:'marine'});
  await pool.query(`INSERT INTO mare_game.crews(id,name,name_key,tag,flag,captain_id,policy,min_level)
    VALUES($1,'Frota Teste','frota teste','FRT',$2,$3,'open',1)`,[crew,'ede1'.repeat(256),player.id]);
  await pool.query(`INSERT INTO mare_game.crew_members(character_id,crew_id,role,joined_at)
    VALUES($1,$2,'captain',clock_timestamp()-interval '1 day')`,[player.id,crew]);
  const W=createRequire(import.meta.url)('../../kingdom-war.js');
  const times=W.calendar(Date.now());
  await pool.query("INSERT INTO mare_game.kingdom_war_editions(id,state) VALUES($1,'{}')",[times.id]);
  await pool.query(`INSERT INTO mare_game.kingdom_war_grants(edition_id,character_id,crew_id,joined_at,starts_at,expires_at,benefits)
    SELECT $2,character_id,crew_id,joined_at,clock_timestamp()-interval '2 hours 20 minutes',
    clock_timestamp()+interval '2 days','{"berry":1000,"xp":500,"attack":0.05}'
    FROM mare_game.crew_members WHERE character_id=$1`,[player.id,times.id]);
  const edition=W.create(times);
  edition.phase='finished';edition.ranking=[];
  edition.crews[crew]={id:crew,leader:player.id,name:'Frota Teste',faction:'pirate',valid:true,roster:[player.id],eligible:{}};
  edition.players[player.id]={id:player.id,crew,present:true,state:'finished',at:null};
  await pool.query('UPDATE mare_game.kingdom_war_editions SET state=$1 WHERE id=$2',[JSON.stringify(edition),times.id]);
  const view=await service.kingdomWar(login.token,player.id);
  assert.equal(view.territories.length,9);
  assert.equal(view.roster.find((p:any)=>p.id===player.id)?.factionId,'pirate');
  await assert.rejects(service.kingdomWar(other.token,player.id),{code:'character_not_found'});
  const initial=await service.characterState(login.token,player.id);
  await Promise.all([service.onlineState(login.token,player.id),service.onlineState(login.token,player.id)]);
  const credited=await service.characterState(login.token,player.id);
  assert.equal(BigInt(credited.gold)-BigInt(initial.gold),2000n);
  assert.equal(BigInt(credited.experience)-BigInt(initial.experience),1000n);
  const c=await pool.connect();
  try{
    const active=await territoryBenefits(c,[player.id,stranger.id]);
    assert.equal(active.get(player.id)?.attack,.05);assert.equal(active.has(stranger.id),false);
    await c.query('DELETE FROM mare_game.crew_members WHERE character_id=$1',[player.id]);
    await c.query("INSERT INTO mare_game.crew_members(character_id,crew_id,role) VALUES($1,$2,'captain')",[player.id,crew]);
    assert.equal((await territoryBenefits(c,[player.id])).has(player.id),false);
    await c.query("UPDATE mare_game.kingdom_war_grants SET starts_at=starts_at-interval '5 hours',revoked_at=revoked_at-interval '5 hours' WHERE character_id=$1",[player.id]);
  }finally{c.release();}
  const after=await service.onlineState(login.token,player.id);
  assert.equal(after.state.gold,credited.gold);
  assert.equal(after.state.experience,credited.experience);
}));

test('participation is rewarded once by mail, regardless of outcome or disconnection',async()=>authDatabase(async({pool,service})=>{
 const W=createRequire(import.meta.url)('../../kingdom-war.js');
 const players=[],tokens=[];
 for(const name of ['Ativo','Suporte','Ausente']){
   const login=await service.login(randomUUID()+'@example.invalid','fixture');
   const character=await service.createCharacter(login.token,{name,classId:'healer',factionId:'pirate'});
   players.push(character.id);tokens.push(login.token);
 }
 const ids=players;
 const edition=W.create(W.calendar(Date.now()));
 for(const id of ids)edition.players[id]={id,present:true};
 W.participate(edition,ids[0],'damage');W.participate(edition,ids[1],'support');
 edition.players[ids[0]!].withdrawn=true;
 edition.phase='finished';
 await pool.query('INSERT INTO mare_game.kingdom_war_editions(id,state) VALUES($1,$2)',[edition.times.id,JSON.stringify(edition)]);
 async function settle(){const c=await pool.connect();try{await c.query('BEGIN');const count=await settleKingdomWarParticipation(c);await c.query('COMMIT');return count;}finally{await c.query('ROLLBACK');c.release();}}
 assert.equal((await Promise.all([settle(),settle()])).reduce((a,b)=>a+b),2);
 assert.equal(await settle(),0);
 const {rows}=await pool.query("SELECT id, character_id, attachments FROM mare_game.social_mail WHERE reward_id='commander-coin'");
 assert.deepEqual(rows.map(r=>r.character_id).sort(),ids.slice(0,2).sort());
 for(const row of rows){
   assert.equal(row.attachments.length,1);
   const [item]=row.attachments;
   assert.equal(item.def,commanderCoinIndex());assert.equal(item.qty,1);
   assert.equal(item.binding,undefined);
   assert.equal(itemTradeRestriction(item),null);
   assert.equal(itemTradeQuantity({...item,qty:2}),2);
   assert.equal(marketItemDetails(item).category,'materials');
 }
 const id=ids[0]!,token=tokens[0]!;
 const lease=await service.acquireControl(token,id);
 const command=async(action:'items.initialize'|'mail.claim',payload:{}|{mailId:string})=>service.command(token,id,{
   action,payload,requestId:randomUUID(),expectedVersion:(await service.characterState(token,id)).version,
   control:{epoch:lease.epoch,token:lease.token},
 } as any);
 await command('items.initialize',{});
 const filler=Array.from({length:120},()=>({id:randomUUID(),def:8,level:1,plus:0,locked:false,obtainedAt:1}));
 const fill=async(items:unknown[])=>pool.query('UPDATE mare_game.game_inventory SET inventory=$2 WHERE character_id=$1',[id,JSON.stringify(items)]);
 const mailId=rows.find(row=>row.character_id===id).id;
 await fill(filler);
 await command('mail.claim',{mailId});
 assert.equal((await pool.query('SELECT claimed_at FROM mare_game.social_mail WHERE id=$1',[mailId])).rows[0].claimed_at,null);
 await fill(filler.slice(1));
 await command('mail.claim',{mailId});
 const next=W.create(W.calendar(Date.now()+7*86400000));
 next.phase='finished';next.players[id]={id};W.participate(next,id,'damage');
 await pool.query('INSERT INTO mare_game.kingdom_war_editions(id,state) VALUES($1,$2)',[next.times.id,JSON.stringify(next)]);
 assert.equal(await settle(),1);
 const nextMail=(await pool.query("SELECT id FROM mare_game.social_mail WHERE character_id=$1 AND claimed_at IS NULL AND reward_id='commander-coin'",[id])).rows[0].id;
 await command('mail.claim',{mailId:nextMail});
 const inventory=(await service.onlineState(token,id)).originalInventory!.inventory;
 assert.equal(inventory.length,120);
 assert.equal(inventory.find(item=>item.def===commanderCoinIndex())?.qty,2);
}));
