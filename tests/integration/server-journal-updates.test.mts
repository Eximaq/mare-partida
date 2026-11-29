import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {test} from 'node:test';
import {characterCommandSchema} from '@mare/shared';
import type {AuthService} from '../../apps/game-server/src/auth/service.js';
import {sendOfficialMail} from '../../apps/game-server/src/characters/mail.js';
import {swordAttachments} from '../../apps/game-server/src/characters/sword-collection-store.js';
import {authDatabase} from './auth-support.mjs';

async function actor(service:AuthService,name:string){
 const email=randomUUID()+'@example.invalid';
 const session=await service.login(email,'fixture');
 const {id}=await service.createCharacter(session.token,{name,classId:'sword',factionId:'pirate'});
 const {epoch,token}=await service.acquireControl(session.token,id);
 const state=()=>service.characterState(session.token,id);
 const input=async(action:string,payload={})=>characterCommandSchema.parse({
  action,payload,requestId:randomUUID(),expectedVersion:(await state()).version,control:{epoch,token},
 });
 const send=(value:Awaited<ReturnType<typeof input>>)=>service.command(session.token,id,value);
 await send(await input('items.initialize'));
 return {id,email,session,state,input,send};
}

test('one journal publication per release, with legacy reading and rewards retained across retries',async()=>authDatabase(async({pool,service})=>{
 const a=await actor(service,'Capitão A'),b=await actor(service,'Capitão B');
 const summary='Mudanças nos convés.\nAtualização geral do teste.';
 async function mail(id:string,sourceId:string,message=summary){
  const db=await pool.connect();
  try{
   return await sendOfficialMail(db,id,{
    source:'system',sourceId,rewardId:'batch-3',title:'Atualização do convés',message,
    makeAttachments:()=>swordAttachments({bamboo:2},'Teste'),
   });
  }finally{db.release();}
 }
 const idA=await mail(a.id,'release-3'),idB=await mail(b.id,'release-3');
 const personal=await mail(a.id,'recompensa-individual');
 const fetchMail=async(tab:'pending'|'claimed'='pending')=>{
  const value=await service.socialState(a.session.token,a.id,{view:'mail',tab});
  assert('letters' in value);
  return value;
 };
 const before=await fetchMail();
 assert.equal(before.pending,2);
 assert.equal(before.unread,2);
 await a.send(await a.input('mail.read',{mailId:idA}));

 const importUpdate=async(source:string,id:string)=>Number((await pool.query(
  'SELECT mare_game.import_journal_update($1,$2,$3,$4) AS total',[source,'batch-3',id,'3.0'],
 )).rows[0]?.total);
 assert.equal(await importUpdate('release-3','release-3'),2);
 assert.equal(await importUpdate('release-3','release-3'),0);
 await assert.rejects(importUpdate('release-3','release-3-copy'),{code:'22023'});
 await mail(a.id,'different','Texto A');
 await mail(b.id,'different','Texto B');
 await assert.rejects(importUpdate('different','different'),{code:'22023'});
 assert.equal((await pool.query('SELECT count(*)::int AS count FROM mare_game.journal_updates')).rows[0]?.count,1);

 // A legacy notice already verified as a publication can be retained as a read receipt without occupying the inbox.
 const noticeOnly=(await pool.query(`
  INSERT INTO mare_game.social_mail(character_id,source,source_id,reward_id,title,message,attachments,journal_update_id)
  VALUES ($1,'system','legacy-note','only-note','Nota antiga',$2,'[]','release-3') RETURNING id`,[a.id,summary])).rows[0]?.id;
 await assert.rejects(a.send(await a.input('mail.claim',{mailId:noticeOnly})),{code:'mail_not_found'});
 const mixed=await fetchMail(),reward=mixed.letters.find(letter=>letter.id===idA);
 assert(!mixed.letters.some(letter=>letter.id===noticeOnly));
 assert.equal(mixed.pending,3);
 assert.equal(mixed.unread,2);
 assert.equal(reward?.title,'Recompensas da atualização');
 assert.equal(reward?.message,'A nota da atualização está no Jornal do Morgan.');
 assert.deepEqual(reward?.attachments,before.letters.find(letter=>letter.id===idA)?.attachments);
 assert(reward?.readAt);
 assert.equal(mixed.letters.find(letter=>letter.id===personal)?.message,summary);

 const future=`INSERT INTO mare_game.journal_updates(id,title,summary,version)
  VALUES('release-4','Novo comunicado','Publicado apenas no Jornal','4.0') ON CONFLICT(id) DO NOTHING`;
 await pool.query(future);await pool.query(future);
 const journal=async(token:string,id:string)=>{
  const value=await service.socialState(token,id,{view:'journal'});
  assert('updates' in value);
  return value.updates;
 };
 const aNews=await journal(a.session.token,a.id),bNews=await journal(b.session.token,b.id);
 assert.deepEqual(aNews.map(row=>row.id),['release-4','release-3']);
 assert.deepEqual(bNews.map(row=>row.id),['release-4','release-3']);
 assert.equal(aNews[0]?.isNew,true);
 assert.equal(aNews[1]?.isNew,false);
 assert.equal(aNews[1]?.readAt,reward.readAt);
 assert.equal(bNews[1]?.readAt,null);
 assert.equal(aNews[1]?.summary,summary);
 assert.equal(aNews[1]?.version,'3.0');
 await assert.rejects(journal(a.session.token,b.id),{code:'character_not_found'});
 const renewed=await service.login(b.email,'fixture');
 assert.deepEqual(await journal(renewed.token,b.id),bNews);
 const badge=await service.socialState(a.session.token,a.id,{view:'badge'});
 assert('pending' in badge&&'unread' in badge);
 assert.equal(badge.pending,mixed.pending);
 assert.equal(badge.unread,mixed.unread);

 const claim=await a.input('mail.claim',{mailId:idA});
 const receipt=await a.send(claim);
 assert.deepEqual(receipt.mail,{claimed:[idA],pending:[]});
 assert.deepEqual(await a.send(claim),receipt);
 assert.equal((await a.state()).swords?.bamboo?.fragments,2);
 const claimed=(await fetchMail('claimed')).letters.find(letter=>letter.id===idA);
 assert(claimed?.claimedAt&&claimed.readAt);
 assert.equal((await pool.query('SELECT claimed_at FROM mare_game.social_mail WHERE id=$1',[idB])).rows[0]?.claimed_at,null);
}));
