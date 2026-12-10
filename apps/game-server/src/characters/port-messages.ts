import {staffBroadcast,readBroadcasts,confirmPatch} from './staff-broadcast.js';
import type {PoolClient} from 'pg';
import {AuthFault} from '../auth/errors.js';
import {chatWindow,rememberChat,chatText,chatDetails,markChatRead} from './live-chat.js';

export type Channel = 'all'|'crew';
export type ReplyLink = {id:string;authorId:string};
export type ChatInteraction = {replyTo?:ReplyLink;mentions:string[]};
export type ChatSend = {requestId:string;body:string;channel?:Channel|undefined;replyTo?:string|undefined;mentions?:string[]|undefined};
type Window = ReturnType<typeof chatWindow>;
type Raw = {id:string;name:string;senderId:string;factionId:string;crewTag:string|null;body:string;sentAt:Date;interaction:ChatInteraction|null};
const blocked=(who:string)=>'NOT EXISTS (SELECT 1 FROM mare_game.social_contact_blocks b WHERE (b.blocker_id=$1 AND b.target_id='+who+') OR (b.target_id=$1 AND b.blocker_id='+who+'))';
const crewMember=(who:string)=>'EXISTS (SELECT 1 FROM mare_game.crew_members cm WHERE cm.crew_id=own.crew_id AND cm.character_id='+who+')';

function channelScope(id:string,channel:Channel,window:Window,refs=window.refs){
 const crew=channel==='crew';
 const params:unknown[]=crew?[id]:[id,refs,window.since];
 return {
  params,
  table:crew?'crew_chat_messages':'port_chat_messages',
  joins:crew?'JOIN mare_game.crew_members own ON own.character_id=$1 AND own.crew_id=m.crew_id JOIN mare_game.crews g ON g.id=own.crew_id AND g.dissolved_at IS NULL':
   'LEFT JOIN mare_game.crew_members cm ON cm.character_id=m.sender_id LEFT JOIN mare_game.crews g ON g.id=cm.crew_id AND g.dissolved_at IS NULL',
  visible:(crew?'m.sent_at>=own.joined_at':'m.body=ANY($2::text[]) AND m.sent_at >= $3::timestamptz')+' AND '+blocked('m.sender_id'),
 };
}
async function rows(client:PoolClient,id:string,channel:Channel,window:Window,{focus,ids,unread=false}:{focus?:string;ids?:string[];unread?:boolean}={}){
 const crew=channel==='crew';
 const refs=unread&&!crew?window.refs.filter(ref=>{
  const entry=chatDetails(ref);
  return entry?.interaction&&(entry.interaction.replyTo?.authorId===id||entry.interaction.mentions.includes(id))&&!entry.readBy.has(id);
 }):window.refs;
 if(!crew&&!refs.length)return [];
 const {params,table,joins,visible}=channelScope(id,channel,window,refs);
 const where=[visible];
 if(unread)where.push('m.sender_id<>$1');
 if(focus){params.push(focus);where.push('m.id <= $'+params.length+'::bigint');}
 if(ids){params.push(ids);where.push('m.id = ANY($'+params.length+'::bigint[])');}
 if(unread&&crew)where.push("m.interaction IS NOT NULL AND (m.interaction->'mentions' ? $1::text OR m.interaction->'replyTo'->>'authorId'=$1::text) AND NOT EXISTS (SELECT 1 FROM mare_game.crew_chat_reads r WHERE r.message_id=m.id AND r.character_id=$1)");
 return (await client.query<Raw>(
  'SELECT m.id::text,c.name,c.faction_id AS "factionId",g.tag AS "crewTag",m.sender_id AS "senderId",m.body,m.sent_at AS "sentAt",'+(crew?'m.interaction':'NULL AS interaction')+
  ' FROM mare_game.'+table+' m JOIN mare_game.characters c ON c.id=m.sender_id '+joins+
  ' WHERE '+where.join(' AND ')+' ORDER BY m.id DESC LIMIT '+(unread?24:45),params)).rows;
}
const interaction=(m:Raw,channel:Channel)=>channel==='crew'?m.interaction:chatDetails(m.body)?.interaction;
const messageText=(m:Pick<Raw,'body'>,channel:Channel,window:Window)=>channel==='crew'?m.body:window.texts.get(m.body)??'';
async function crewMembership(client:PoolClient,id:string,lock=false){
 return (await client.query<{crew_id:string}>(
  'SELECT m.crew_id FROM mare_game.crew_members m JOIN mare_game.crews g ON g.id=m.crew_id AND g.dissolved_at IS NULL WHERE m.character_id=$1'+(lock?' FOR SHARE OF m,g':''),[id])).rows[0];
}

export async function portMessages(client:PoolClient,id:string,since:string,channel:Channel,focus?:string){
 const window=chatWindow(since);
 const recent=await rows(client,id,channel,window,focus?{focus}:{});
 const available=channel!=='crew'||recent.length>0||!!await crewMembership(client,id);
 const generalNotices=focus?[]:await rows(client,id,'all',window,{unread:true});
 const crewNotices=focus?[]:await rows(client,id,'crew',window,{unread:true});
 const quoteIds=[...new Set(recent.flatMap(m=>{const reply=interaction(m,channel)?.replyTo;return reply?[reply.id]:[];}))];
 const quotes=new Map((quoteIds.length?await rows(client,id,channel,window,{ids:quoteIds}):[]).map(m=>[m.id,m]));
 const notices=[...generalNotices.map(m=>({m,channel:'all' as const})),...crewNotices.map(m=>({m,channel:'crew' as const}))]
  .sort((a,b)=>+b.m.sentAt-+a.m.sentAt).map(({m,channel})=>({id:m.id,channel,name:m.name,kind:interaction(m,channel)?.replyTo?.authorId===id?'reply':'mention'}));
 const broadcasts=focus?[]:await readBroadcasts(client,id);
    return {
      ...(broadcasts.length?{broadcasts}:{}),
  ...(channel==='crew'?{available:!!available}:{}),
  ...(notices.length?{notices}:{}),
  messages:recent.reverse().map(({interaction:_private,...m})=>{
   const link=interaction({...m,interaction:_private},channel),original=link?.replyTo&&quotes.get(link.replyTo.id);
   const replyTo=link?.replyTo?{...link.replyTo,...(original?{name:original.name,snippet:messageText(original,channel,window).slice(0,100)}:{})}:undefined;
   return {...m,body:messageText(m,channel,window),...(link?{replyTo,mentions:link.mentions}: {})};
  }),
 };
}
const normalized=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR').trim();
export function containsChatMention(text:string,name:string){
 const body=normalized(text),tag='@'+normalized(name);
 for(let start=body.indexOf(tag);start!==-1;start=body.indexOf(tag,start+tag.length)){
  const before=body[start-1]??'',after=body[start+tag.length]??'';
  if((!before||/[\s(]/u.test(before))&&!/[\p{L}\p{N}_-]/u.test(after))return true;
 }
 return false;
}
const normalizedName="lower(regexp_replace(normalize(c.name,NFD),'[\u0300-\u036f]','','g'))";
async function audience(client:PoolClient,id:string,channel:Channel,window:Window,search:string,targetIds?:string[]){
 const {params,table,visible}=channelScope(id,channel,window);
 params.push(targetIds??normalized(search));
 const criterion=targetIds?'c.id=ANY($'+params.length+'::uuid[])':'left('+normalizedName+',length($'+params.length+'::text))=$'+params.length;
 const order=targetIds?'':' ORDER BY ('+normalizedName+'=$'+params.length+') DESC,length(c.name),c.name,c.id LIMIT 3';
 // A current controlled character is online; historical senders must be visible in this channel.
 const scope=channel==='crew'?'JOIN mare_game.crew_members own ON own.character_id=$1 JOIN mare_game.crews g ON g.id=own.crew_id AND g.dissolved_at IS NULL':'';
 const inChannel=channel==='crew'?' AND '+crewMember('c.id'):'';
 return (await client.query<{id:string;name:string}>(
  'SELECT c.id,c.name FROM mare_game.characters c '+scope+
  ' WHERE c.id<>$1 AND '+criterion+' AND '+blocked('c.id')+inChannel+
  ' AND (EXISTS(SELECT 1 FROM mare_game.character_control cc WHERE cc.character_id=c.id AND cc.expires_at>clock_timestamp())'+
  ' OR EXISTS(SELECT 1 FROM mare_game.'+table+' m WHERE m.sender_id=c.id AND '+(channel==='crew'?'m.crew_id=own.crew_id AND ':'')+visible+'))'+order,params)).rows;
}
export async function chatSuggestions(client:PoolClient,id:string,since:string,channel:Channel,search:string){
 if(!normalized(search))return {suggestions:[]};
 return {suggestions:await audience(client,id,channel,chatWindow(since),search)};
}
export async function readChatAttention(client:PoolClient,id:string,since:string,channel:Channel|'journal',messageId:string){
    if(channel==='journal')return confirmPatch(client,id,messageId);
 const [msg]=await rows(client,id,channel,chatWindow(since),{ids:[messageId]});
 if(!msg)return;
 const link=interaction(msg,channel);
 if(link?.replyTo?.authorId!==id&&!link?.mentions.includes(id))return;
 if(channel==='all')markChatRead(msg.body,id);
 else await client.query('INSERT INTO mare_game.crew_chat_reads(message_id,character_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[msg.id,id]);
}

export async function sendChatMessage(client:PoolClient,id:string,since:string,input:ChatSend){
    if(await staffBroadcast(client,id,input))return;
 const channel=input.channel??'all',crew=channel==='crew',window=chatWindow(since);
 const member=crew?await crewMembership(client,id,true):null;
 if(crew&&!member)throw new AuthFault(403,'crew_chat_membership_required');
 const table=crew?'crew_chat_messages':'port_chat_messages';
 const previous=(await client.query('SELECT body'+(crew?',crew_id,interaction':'')+' FROM mare_game.'+table+' WHERE sender_id=$1 AND request_id=$2',[id,input.requestId])).rows[0];
 const mentions=[...new Set(input.mentions??[])].sort();
 const target=input.replyTo;
 if(previous){
  const prior=crew?previous.interaction:chatDetails(previous.body)?.interaction;
  const original=crew?previous.body:chatText(previous.body);
  if((crew&&previous.crew_id!==member?.crew_id)||(original!==undefined&&(original!==input.body||(prior?.replyTo?.id??undefined)!==target||JSON.stringify(prior?.mentions??[])!==JSON.stringify(mentions))))throw new AuthFault(409,'request_conflict');
  return;
 }
 const link:ChatInteraction={mentions};
 if(target){
  const [original]=await rows(client,id,channel,window,{ids:[target]});
  if(!original)throw new AuthFault(409,'chat_reply_unavailable');
  const author=original.senderId;
  link.replyTo={id:original.id,authorId:author};
 }
 if(mentions.length){
  const candidates=await audience(client,id,channel,window,'',mentions);
  if(candidates.length!==mentions.length||candidates.some(({name})=>!containsChatMention(input.body,name)))throw new AuthFault(409,'chat_mention_unavailable');
 }
 const recent=await client.query<{count:number}>("SELECT count(*)::int AS count FROM mare_game."+table+" WHERE sender_id=$1 AND sent_at>clock_timestamp()-interval '1 minute'",[id]);
 if(recent.rows[0]!.count>=20)throw new AuthFault(429,'message_rate_limited');
 const details=target||mentions.length?link:undefined;
 if(crew)await client.query('INSERT INTO mare_game.crew_chat_messages(sender_id,crew_id,request_id,body,interaction) VALUES($1,$2,$3,$4,$5)',[id,member!.crew_id,input.requestId,input.body,details??null]);
 else await client.query('INSERT INTO mare_game.port_chat_messages(sender_id,request_id,body) VALUES($1,$2,$3)',[id,input.requestId,rememberChat(input.body,details)]);
}
