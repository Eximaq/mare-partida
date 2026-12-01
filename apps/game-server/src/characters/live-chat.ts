import {randomUUID,createHmac} from 'node:crypto';

import type {ChatInteraction} from './port-messages.js';

// General chat keeps text in memory and writes only delivery references to SQL.
const messages=new Map<string,{body:string; expires:number; interaction?:ChatInteraction|undefined; readBy:Set<string>}>();
const lifetime=60*60_000;
function prune(){
 const now=Date.now();
 for(const [key,msg] of messages){
  if(msg.expires>now)break;
  messages.delete(key);
 }
}
setInterval(prune,60_000).unref();
export function rememberChat(body:string,interaction?:ChatInteraction){
 prune();
 if(messages.size>=8192)messages.delete(messages.keys().next().value!);
 const key=randomUUID();
 messages.set(key,{body,expires:Date.now()+lifetime,interaction,readBy:new Set()});
 return key;
}
export function chatDetails(key:string){return messages.get(key);}
export function chatText(key:string){return chatDetails(key)?.body;}
export function markChatRead(key:string,id:string){chatDetails(key)?.readBy.add(id);}
// The internal random session id binds the database clock to this login across API restarts.
export function chatEntry(session:string,at:string){
 const clock=Buffer.from(at).toString('base64url');
 return clock+'.'+createHmac('sha256',session).update(clock).digest('base64url');
}
export function chatSince(session:string,login:string,ticket?:string){
 if(!ticket)return login;
 const clock=Buffer.from(ticket.split('.')[0]??'', 'base64url').toString();
 if(ticket.length>150||ticket!==chatEntry(session,clock))return 'infinity';
 return clock;
}
export function chatWindow(since:string){
 prune();
 const texts=new Map<string,string>();
 for(const [key,m] of messages){
  texts.set(key,m.body);
 }
 return {refs:[...texts.keys()],texts,since};
}
