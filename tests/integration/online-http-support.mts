import assert from 'node:assert/strict';
import {once} from 'node:events';
import {authDatabase} from './auth-support.mjs';
import {createHttpServer} from '../../apps/game-server/src/http.js';
import {createAuthHandler} from '../../apps/game-server/src/auth/routes.js';

type Fixture=Parameters<Parameters<typeof authDatabase>[0]>[0];

// Keep the established PostgreSQL/clock fixtures, but carry gameplay commands
// and presentation reads through the shipped HTTP router with separate cookies.
// Only external identity-provider setup remains a fixture, as in authDatabase.
export async function authHttpDatabase(run:(fixture:Fixture)=>Promise<void>,label:string){
 await authDatabase(async fixture=>{
  const origin='https://localhost:9443';
  const server=createHttpServer({isReady:async()=>true,handle:createAuthHandler({service:fixture.service,vault:fixture.vault,origin,cookieSeconds:3600})});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const base='http://127.0.0.1:'+(server.address() as {port:number}).port;
  const clients=new Set<string>(),requests:Record<string,number>={},csrfTokens=new Map<string,string>();
  const request=async(token:string,path:string,input?:unknown):Promise<any>=>{
   if(input!==undefined&&!csrfTokens.has(token))csrfTokens.set(token,(await request(token,'/v1/auth/csrf')).csrfToken);
   const response=await fetch(base+path,{method:input===undefined?'GET':'POST',headers:{origin,cookie:'__Host-mare_session='+token,'content-type':'application/json',...(input===undefined?{}:{'x-csrf-token':csrfTokens.get(token)!})},...(input===undefined?{}:{body:JSON.stringify(input)})});
   const body=await response.json();
   const endpoint=path.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g,':id'),key=(input===undefined?'GET ':'POST ')+endpoint+' '+response.status;
   requests[key]=(requests[key]??0)+1;
   if(!response.ok)throw Object.assign(Error(body.error??'HTTP '+response.status),{code:body.error,status:response.status});
   clients.add(token);return body;
  };
  const methods:Record<string,(...args:any[])=>Promise<any>>={
   onlineState:(token,id)=>request(token,`/v1/characters/${id}/online-state`),
   onlineFrame:(token,id)=>request(token,`/v1/characters/${id}/frame`),
   characterState:(token,id)=>request(token,`/v1/characters/${id}/state`),
   kingdomWar:(token,id)=>request(token,`/v1/characters/${id}/kingdom-war`),
   command:(token,id,input)=>request(token,`/v1/characters/${id}/commands`,input),
  };
  const service=new Proxy(fixture.service,{get(target,key){
   if(typeof key==='string'&&methods[key])return methods[key];
   const value=Reflect.get(target,key);return typeof value==='function'?value.bind(target):value;
  }});
  try{
   await run({...fixture,service});
   assert(clients.size>=2,'the HTTP scenario must receive successful responses for at least two independent sessions');
   console.log('Authenticated HTTP clients',JSON.stringify({mode:label,clients:clients.size,requests,rendered:false}));
  }finally{server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));}
 });
}
