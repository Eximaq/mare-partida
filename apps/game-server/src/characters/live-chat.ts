import {randomUUID,createHmac} from 'node:crypto';

// Only opaque delivery references enter SQL. Text belongs to this API process.
const messages=new Map<string,{body:string; peers:readonly string[]; expires:number}>();
const lifetime=60*60_000;
function prune(){
 const now=Date.now();
 for(const [key,msg] of messages){
  if(msg.expires>now)break;
  messages.delete(key);
 }
}
setInterval(prune,60_000).unref();
export function rememberChat(body:string,peers:readonly string[]=[]){
 prune();
 if(messages.size>=8192)messages.delete(messages.keys().next().value!);
 const key=randomUUID();
 messages.set(key,{body,peers,expires:Date.now()+lifetime});
 return key;
}
export function chatText(key:string){return messages.get(key)?.body;}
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
export function chatWindow(actor:string,since:string){
 prune();
 const texts=new Map<string,string>();
 for(const [key,m] of messages){
  if(actor?m.peers.includes(actor):m.peers.length===0)texts.set(key,m.body);
 }
 return {refs:[...texts.keys()],texts,since};
}
