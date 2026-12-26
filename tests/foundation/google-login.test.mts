import assert from "node:assert/strict";
import {test} from "node:test";
import {createHash,randomUUID} from "node:crypto";
import {createServer} from "node:http";
import {once} from "node:events";
import {readFileSync} from "node:fs";
import {SupabaseProvider} from "../../apps/game-server/src/auth/supabase.js";
import {AuthService} from "../../apps/game-server/src/auth/service.js";
import {Vault,digest} from "../../apps/game-server/src/auth/vault.js";
import {createAuthHandler} from "../../apps/game-server/src/auth/routes.js";

const origin="https://kaizokuidle2d.com.br", redirect=origin+"/v1/auth/callback";
const vault=new Vault(Buffer.alloc(32,7));
const provider=new SupabaseProvider({url:"https://exampledev.supabase.co",publishableKey:"sb_publishable_fixture",algorithm:"ES256"});

test("Google starts with a fresh S256 verifier, a fixed callback and no browser session",async()=>{
 assert.equal(typeof provider.startGoogle,"function");
 const {url,state}=await provider.startGoogle(redirect);
 const u=new URL(url);
 assert.equal(u.origin+u.pathname,"https://exampledev.supabase.co/auth/v1/authorize");
 assert.equal(u.searchParams.get("provider"),"google");
 assert.equal(u.searchParams.get("redirect_to"),redirect);
 assert.equal(u.searchParams.get("code_challenge_method")?.toLowerCase(),"s256");
 assert.deepEqual(Object.keys(state),["mare-auth-code-verifier"]);
 // Auth-js stores strings as JSON and decodes them again during exchange.
 const verifier=JSON.parse(state["mare-auth-code-verifier"]!);
 assert.ok(verifier.length>=43);
 assert.equal(u.searchParams.get("code_challenge"),createHash("sha256").update(verifier).digest("base64url"));
 assert.ok(!url.includes(verifier)&&!url.includes("sb_publishable"));
 assert.notEqual((await provider.startGoogle(redirect)).url,url);
});
test("Google is browser-bound, one use, and creates a play session for the same existing subject",async()=>{
 const account=randomUUID(),subject=randomUUID();
 let flow:any, exchanges=0, sessions=0;
 const query=async(sql:string,args:any[]=[])=>{
  if(sql.includes("INSERT INTO mare_game.auth_flows")){
   const [token,binding,kind,payload_ciphertext]=args;
   flow={token,binding,kind,payload_ciphertext};return {rows:[]};
  }
  if(sql.includes("DELETE FROM mare_game.auth_flows")){
   if(flow&&flow.token===args[0]&&flow.binding===args[1]){const used=flow;flow=null;return {rows:[used]};}
   return {rows:[]};
  }
  if(sql.includes("INSERT INTO mare_game.accounts")){assert.equal(args[2],subject);return {rowCount:0};}
  if(sql.includes("SELECT id,auth_epoch"))return {rows:[{id:account,auth_epoch:0}]};
  if(sql.includes("INSERT INTO mare_game.app_sessions")){sessions++;assert.equal(args[1],account);assert.equal(args[6],"play");return {};}
  assert.match(sql,/^(BEGIN|COMMIT|ROLLBACK|SET LOCAL)/);return {};
 };
 const service=new AuthService({origin,vault,policy:{absoluteMs:600000,idleMs:600000,recheckMs:60000},
   pool:{query,connect:async()=>({query,release(){}})} as any,
   provider:{startGoogle:(url:string)=>provider.startGoogle(url),exchange:async(state:Record<string,string>,code:string)=>{
     exchanges++;assert.equal(code,"auth-code");assert.deepEqual(Object.keys(state),["mare-auth-code-verifier"]);
     return {subject,provider:"exampledev.supabase.co",providerSessionId:randomUUID(),expiresAt:Date.now()+60000,accessToken:"fixture",refreshToken:"sample"};
   }} as any});
 assert.equal(typeof service.startGoogle,"function");
 const {token,url}=await service.startGoogle("browser");
 assert.equal(flow.binding,digest("browser"));assert.equal(flow.token,digest(token));assert.equal(flow.kind,"signup");
 assert.ok(!flow.payload_ciphertext.includes("verifier"));assert.ok(!url.includes(token));
 await assert.rejects(service.callback(token,"other","auth-code"),{code:"invalid_auth_flow"});
 assert.equal(exchanges,0);
 assert.equal((await service.callback(token,"browser","auth-code")).kind,"play");
 await assert.rejects(service.callback(token,"browser","auth-code"),{code:"invalid_auth_flow"});
 assert.equal(exchanges,1);assert.equal(sessions,1);
});
test("Google route requires CSRF, blocks custom redirect targets and never reveals the flow cookie in JSON",async(t)=>{
 const binding=vault.preauth(), flow="g."+"x".repeat(43), authUrl="https://exampledev.supabase.co/auth/v1/authorize?provider=google";
 let starts=0;
 const svc={rateLimit:async()=>{},startGoogle:async(b:string)=>{assert.equal(b,binding);starts++;return {url:authUrl,token:flow};},
   callback:async(f:string,b:string,c:string)=>{assert.equal(f,flow);assert.equal(b,binding);assert.equal(c,"one");return {kind:"play",token:"session2"};}};
 const server=createServer(createAuthHandler({service:svc as any,vault,origin,cookieSeconds:600}));
 server.listen(0,"127.0.0.1"); await once(server,"listening");
 t.after(()=>{server.closeAllConnections();server.close()});
 const base="http://127.0.0.1:"+(server.address() as any).port;
 const cookie="__Host-mare_preauth="+binding;
 const post=(data:unknown,csrf=vault.csrf(binding))=>fetch(base+"/v1/auth/google",{method:"POST",headers:{origin,cookie,"content-type":"application/json","x-csrf-token":csrf},body:JSON.stringify(data)});
 assert.equal((await post({},"bad")).status,403);
 assert.equal((await post({redirectTo:"https://example.invalid"})).status,400);
 const answer=await post({});
 assert.equal(answer.status,200);assert.deepEqual(await answer.json(),{url:authUrl});
 assert.match(answer.headers.get("set-cookie")!,/__Host-mare_flow=g\..+; Secure; HttpOnly; SameSite=Lax; Path=\/; Max-Age=600/);
 assert.equal(starts,1);
 const callback=(query:string)=>fetch(base+"/v1/auth/callback?"+query,{redirect:"manual",headers:{accept:"text/html",cookie:cookie+"; __Host-mare_flow="+flow}});
 for(const args of ["error=access_denied","code=a&code=b","code=one&error=failed"]){
  const failure=await callback(args);assert.equal(failure.status,303);
  assert.equal(failure.headers.get("location"),"/?auth_error=google");
  assert.doesNotMatch(failure.headers.get("set-cookie")??"",/mare_session=/);
 }
 const ok=await callback("code=one");assert.equal(ok.status,303);
 assert.equal(ok.headers.get("location"),"/online/");assert.match(ok.headers.get("set-cookie")!,/mare_session=session2/);
});
test("account entry offers Google independently of password submit",()=>{
 const js=readFileSync("apps/account-client/login.js","utf8");
 assert.ok(js.includes("Continuar com o Google"));assert.ok(js.includes("/v1/auth/google"));
 assert.ok(!js.includes("GOCSPX-")&&!js.includes("access_token"));
});

test("login links to a public privacy notice that works without an account",()=>{
 const html=readFileSync("apps/account-client/index.html","utf8");
 assert.ok(html.includes('href="/online/privacidade.html"'));
 const notice=readFileSync("apps/account-client/privacidade.html","utf8");
 for(const label of ["Supabase","Google","cookies","suporte@kaizokuidle2d.com.br","exclusão"])assert.ok(notice.includes(label));
 assert.ok(!notice.includes("<script"));
});
