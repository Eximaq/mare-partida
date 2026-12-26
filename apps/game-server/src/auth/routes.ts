import type { IncomingMessage, ServerResponse } from "node:http";
import {clientAddress} from "../client-address.js";
import { z } from "zod";
import {
  loginSchema,
  signupSchema,
  recoverSchema,
  resetSchema,
  logoutSchema,
  emptySchema,
  characterCreateSchema,
  controlSchema,
  renewControlSchema,
  characterCommandSchema,messageIdSchema,
} from "@mare/shared";
import {parseMarketRead} from "../characters/market.js";
import { AuthService } from "./service.js";
import { AuthFault, unauthorized } from "./errors.js";
import { updateAccountPreferencesSchema } from "./preferences.js";
import { equal, Vault } from "./vault.js";
const SESSION = "__Host-mare_session",
  PREAUTH = "__Host-mare_preauth",
  FLOW = "__Host-mare_flow";
function cookies(request: IncomingMessage) {
  const result = new Map<string, string>();
  for (const part of (request.headers.cookie ?? "").split(";")) {
    const at = part.indexOf("=");
    if (at < 0) continue;
    const name = part.slice(0, at).trim(),
      value = part.slice(at + 1).trim();
    if (![SESSION, PREAUTH, FLOW].includes(name)) continue;
    if (result.has(name) || !/^[A-Za-z0-9_.-]{1,180}$/.test(value))
      throw new AuthFault(400, "invalid_cookie");
    result.set(name, value);
  }
  return result;
}
function setCookie(
  response: ServerResponse,
  name: string,
  value: string,
  seconds: number,
) {
  const previous = response.getHeader("Set-Cookie");
  const headers = Array.isArray(previous)
    ? previous.map(String)
    : previous
      ? [String(previous)]
      : [];
  response.setHeader("Set-Cookie", [
    ...headers,
    `${name}=${value}; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=${seconds}`,
  ]);
}
function body(request: IncomingMessage, maxBytes = 8192): Promise<unknown> {
  if (
    !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(
      request.headers["content-type"] ?? "",
    )
  )
    throw new AuthFault(415, "json_required");
  if (Number(request.headers["content-length"]) > maxBytes)
    throw new AuthFault(413, "request_too_large");
  return new Promise((resolve, reject) => {
    let size = 0,
      failed = false;
    const chunks: Buffer[] = [];
    const timer = setTimeout(() => {
      failed = true;
      reject(new AuthFault(408, "request_timeout"));
    }, 3000);
    request.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (failed) return;
      if (size > maxBytes) {
        failed = true;
        chunks.length = 0;
        clearTimeout(timer);
        reject(new AuthFault(413, "request_too_large"));
        return;
      }
      chunks.push(chunk);
    });
    request.on("aborted", () => {
      clearTimeout(timer);
      reject(new AuthFault(400, "invalid_request"));
    });
    request.on("error", () => {
      clearTimeout(timer);
      reject(new AuthFault(400, "invalid_request"));
    });
    request.on("end", () => {
      clearTimeout(timer);
      if (failed) return;
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new AuthFault(400, "invalid_json"));
      }
    });
  });
}
const parse = <T>(schema: z.ZodType<T>, value: unknown): T => {
  const result = schema.safeParse(value);
  if (!result.success) throw new AuthFault(400, "invalid_request");
  return result.data;
};
export function createAuthHandler(options: {
  service: AuthService;
  vault: Vault;
  origin: string;
  cookieSeconds: number;
  trustedProxyIp?: string;
}) {
  const { service, vault, origin } = options;
  return async (request: IncomingMessage, response: ServerResponse) => {
    response.setHeader("Content-Type", "application/json; charset=utf-8");
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Referrer-Policy", "no-referrer");
    const started=performance.now();
    const reply = (status: number, data?: unknown) => {
      if(response.destroyed)return;
      const body=data===undefined?"":JSON.stringify(data);
      response
        .setHeader("Server-Timing", `app;dur=${(performance.now()-started).toFixed(1)}`)
        .writeHead(status)
        .end(body);
    };
    try {
      let ip:string;try{ip=clientAddress(request,options.trustedProxyIp);}catch{throw new AuthFault(400,"invalid_proxy_identity");}
      const url = new URL(request.url ?? "/", origin),
        path = url.pathname;
      const match =
        /^\/v1\/characters\/([0-9a-f-]{36})(?:\/(control)(?:\/(renew))?)?$/.exec(
          path,
        );
      const stateMatch = /^\/v1\/characters\/([0-9a-f-]{36})\/(state|online-state|game-catalog|frame|chronicles|duel|kingdom-war|coliseu|crew|social|port-chat|market|lobby-channels)$/.exec(path);
      const coliseuMatch = /^\/v1\/characters\/([0-9a-f-]{36})\/coliseu\/matches\/([0-9a-f-]{36})$/.exec(path);
      const chatSend = /^\/v1\/characters\/([0-9a-f-]{36})\/port-chat\/(send|read)$/.exec(path);
      const commandMatch = /^\/v1\/characters\/([0-9a-f-]{36})\/commands$/.exec(path);
      const known = [
        "/v1/auth/csrf",
        "/v1/auth/signup",
        "/v1/auth/login",
        "/v1/auth/google",
        "/v1/auth/recover",
        "/v1/auth/callback",
        "/v1/auth/reset",
        "/v1/auth/logout",
        "/v1/auth/rotate",
        "/v1/me",
        "/v1/me/preferences",
        "/v1/referrals",
        "/v1/referrals/purchases",
        "/v1/events/referral-report-access",
        "/v1/events/referral-commissions",
        "/v1/events/referral-commissions/update",
        "/v1/events/referral-report",
        "/v1/hierarchy/ranking",
        "/v1/crews/ranking",
        "/v1/characters",
      ];
      if (!known.includes(path) && !match && !stateMatch && !coliseuMatch && !chatSend && !commandMatch) {
        request.resume();
        reply(404, { error: "not_found" });
        return;
      }
      const get =
        path === "/v1/auth/csrf" ||
        path === "/v1/auth/callback" ||
        path === "/v1/me" || path === "/v1/referrals" || path === "/v1/referrals/purchases" ||
        path === "/v1/events/referral-report-access" || path === "/v1/events/referral-commissions" || path === "/v1/events/referral-report" || path === "/v1/hierarchy/ranking" || path === "/v1/crews/ranking" ||
        (!!match && !match[2]) || !!stateMatch || !!coliseuMatch;
      if (request.method !== (get ? "GET" : "POST")) {
        request.resume();
        response.setHeader("Allow", get ? "GET" : "POST");
        reply(405, { error: "method_not_allowed" });
        return;
      }
      // Gameplay polling and movement share an IP behind the local gateway/NAT.
      // Reserve the original authentication budget instead of letting play traffic consume it.
      const gameplay = path === "/v1/me" || path === "/v1/me/preferences" || path === "/v1/referrals" || path === "/v1/hierarchy/ranking" || path === "/v1/crews/ranking" || path === "/v1/characters" || path === "/v1/events/referral-report" || !!match || !!stateMatch || !!coliseuMatch || !!chatSend || !!commandMatch;
      await service.rateLimit((gameplay ? "game-ip:" : "ip:") + ip, gameplay ? 600 : 300, 60);
      const jar = cookies(request),
        session = jar.get(SESSION),
        preauth = jar.get(PREAUTH);
      let binding =
        session ??
        (preauth && vault.validPreauth(preauth) ? preauth : undefined);
      if (path === "/v1/auth/csrf") {
        request.resume();
        if (!binding) {
          binding = vault.preauth();
          setCookie(response, PREAUTH, binding, 600);
        }
        reply(200, { csrfToken: vault.csrf(binding) });
        return;
      }
      if (path === "/v1/auth/callback") {
        request.resume();
        const code = url.searchParams.get("code"),
          flow = jar.get(FLOW);
        if (
          !binding ||
          !flow ||
          !code ||
          url.searchParams.has("error") ||
          code.length > 2048 ||
          url.searchParams.getAll("code").length !== 1
        )
          throw new AuthFault(400, "invalid_auth_flow");
        const result = await service.callback(flow, binding, code);
        setCookie(
          response,
          SESSION,
          result.token,
          result.kind === "recovery" ? 600 : options.cookieSeconds,
        );
        setCookie(response, FLOW, "", 0);
        response.setHeader(
          "Location",
          result.kind === "recovery" ? "/online/?recovery=1" : "/online/",
        );
        reply(303);
        return;
      }
      if (get) {
        request.resume();
        if (!session) throw unauthorized();
        if(path==='/v1/events/referral-report'){
          if(request.headers['transfer-encoding']||Number(request.headers['content-length']??0)!==0)throw new AuthFault(400,'invalid_request');
          reply(200,await service.referralReport(session,url.searchParams));
          return;
        }
        if(path==='/v1/referrals/purchases'||path==='/v1/events/referral-report-access'){
          if(url.search||request.headers['transfer-encoding']||Number(request.headers['content-length']??0)!==0)
            throw new AuthFault(400,'invalid_request');
          reply(200,path==='/v1/referrals/purchases'?await service.referralPurchases(session):await service.referralReportAccess(session));
          return;
        }
        if(path==='/v1/events/referral-commissions'){
          if([...url.searchParams.keys()].join()!=='inviter'||request.headers['transfer-encoding']||Number(request.headers['content-length']??0)!==0)
            throw new AuthFault(400,'invalid_request');
          reply(200,await service.referralCommissions(session,parse(z.uuid(),url.searchParams.get('inviter'))));
          return;
        }
        if (path === "/v1/referrals") {
          if (url.search) throw new AuthFault(400,"invalid_request");
          reply(200,await service.referralState(session));
          return;
        }
        if(path === "/v1/hierarchy/ranking") {
          if(request.headers["transfer-encoding"] || Number(request.headers["content-length"]??0)!==0)throw new AuthFault(400,"invalid_request");
          const keys=[...url.searchParams.keys()];
          if(keys.length===1&&url.searchParams.get("view")==="self"){
            reply(200,await service.hierarchyPosition(session));return;
          }
          if(keys.length>1||keys.some(k=>k!=="faction"))throw new AuthFault(400,"invalid_request");
          const faction=url.searchParams.has("faction")?parse(z.enum(["pirate","marine","revolutionary","government"]),url.searchParams.get("faction")):null;
          reply(200,await service.hierarchyRanking(session,faction));return;
        }
        if(path==="/v1/crews/ranking" || stateMatch?.[2]==='crew'){
          if(request.headers["transfer-encoding"] || Number(request.headers["content-length"]??0)!==0)throw new AuthFault(400,"invalid_request");
          if(path==="/v1/crews/ranking"){
            if(url.search)throw new AuthFault(400,"invalid_request");
            reply(200,await service.crewRanking(session));return;
          }
          const q=url.searchParams.get('q')??'',view=url.searchParams.get('view');
          if(!stateMatch||q.length>96||(view!==null&&view!=='identity'&&view!=='listing')||(view==='identity'&&url.searchParams.has('q'))||[...url.searchParams.keys()].some(k=>k!=='q'&&k!=='view')||url.searchParams.getAll('q').length>1||url.searchParams.getAll('view').length>1)throw new AuthFault(400,"invalid_request");
          reply(200,await service.crewState(session,parse(z.uuid(),stateMatch[1]),q,view==='identity',view==='listing'));return;
        }
        if(stateMatch?.[2]==='lobby-channels'){
          if(url.search)throw new AuthFault(400,'invalid_request');
          reply(200,await service.lobbyChannels(session,parse(z.uuid(),stateMatch[1])));return;
        }
        if(stateMatch?.[2]==='port-chat'){
          const params=url.searchParams;
          if([...params.keys()].some(k=>!['channel','focus','suggest'].includes(k)||params.getAll(k).length>1)||params.has('focus')&&params.has('suggest'))throw new AuthFault(400,'invalid_request');
          const channel=parse(z.enum(['all','crew']),params.get('channel')??'all');
          const focus=params.has('focus')?parse(messageIdSchema,params.get('focus')):undefined;
          const suggest=params.has('suggest')?parse(z.string().trim().min(1).max(40),params.get('suggest')):undefined;
          const id=parse(z.uuid(),stateMatch[1]),ticket=String(request.headers["x-mare-chat-entry"]??"");
          const view=suggest===undefined?await service.portChat(session,id,ticket,channel,focus):await service.suggestPortChat(session,id,ticket,channel,suggest);
          reply(200,view);return;
        }
        if(stateMatch?.[2]==='market'){
          if(request.headers['transfer-encoding']||Number(request.headers['content-length']??0)!==0)throw new AuthFault(400,'invalid_request');
          reply(200,await service.marketState(session,parse(z.uuid(),stateMatch[1]),parseMarketRead(url.searchParams)));return;
        }
        if(stateMatch?.[2]==='social'){
          if(request.headers["transfer-encoding"]||Number(request.headers["content-length"]??0)!==0)throw new AuthFault(400,'invalid_request');
          const params=url.searchParams;
          const view=parse(z.enum(['badge','contacts','messages','mail','trade','profile','journal']),params.get('view')??'badge');
          const allowed={badge:[],contacts:['q'],messages:['target','before','after','focus'],mail:['tab','before'],trade:['beforeAt','beforeId'],profile:['target'],journal:['before']}[view];
          for(const key of params.keys())if((key!=='view'&&!(allowed as readonly string[]).includes(key))||params.getAll(key).length!==1)throw new AuthFault(400,'invalid_request');
          const opt=(key:string)=>params.get(key)??undefined;
          const q=opt('q'),before=opt('before'),after=opt('after'),focus=opt('focus'),tab=opt('tab'),beforeAt=opt('beforeAt'),beforeId=opt('beforeId');
          if((q&&q.length>40)||([before,after,focus].filter(v=>v!==undefined).length>1)||((beforeAt===undefined)!==(beforeId===undefined)))throw new AuthFault(400,'invalid_request');
          const query={view,search:q,targetId:view==='messages'||view==='profile'?parse(z.uuid(),params.get('target')):undefined,
            before:before===undefined?undefined:parse(view==='mail'?z.uuid():view==='journal'?z.string().regex(/^[a-z0-9][a-z0-9-]{0,95}$/):messageIdSchema,before),
            after:after===undefined?undefined:parse(messageIdSchema,after),focus:focus===undefined?undefined:parse(messageIdSchema,focus),tab:tab===undefined?undefined:parse(z.enum(['pending','claimed']),tab),
            history:beforeAt&&beforeId?{at:parse(z.iso.datetime(),beforeAt),id:parse(z.uuid(),beforeId)}:undefined};
          reply(200,await service.socialState(session,parse(z.uuid(),stateMatch[1]),query));return;
        }
        if(coliseuMatch||stateMatch?.[2]==='coliseu'){
          if(request.headers['transfer-encoding']||Number(request.headers['content-length']??0)!==0)throw new AuthFault(400,'invalid_request');
          if(coliseuMatch){
            if(url.search)throw new AuthFault(400,'invalid_request');
            reply(200,await service.coliseuReplay(session,parse(z.uuid(),coliseuMatch[1]),parse(z.uuid(),coliseuMatch[2])));return;
          }
          if([...url.searchParams.keys()].some(key=>key!=='faction')||url.searchParams.getAll('faction').length>1)throw new AuthFault(400,'invalid_request');
          const faction=parse(z.enum(['all','pirate','marine','revolutionary','government']),url.searchParams.get('faction')??'all');
          reply(200,await service.coliseu(session,parse(z.uuid(),stateMatch![1]),faction));return;
        }
        if (stateMatch) {
          if (url.search || request.headers["transfer-encoding"] || Number(request.headers["content-length"] ?? 0) !== 0)
            throw new AuthFault(400, "invalid_request");
          const id = parse(z.uuid(), stateMatch[1]);
          reply(200, stateMatch[2] === "duel" ? await service.duel(session,id) : stateMatch[2] === "chronicles" ? await service.chronicles(session,id) : stateMatch[2] === "kingdom-war" ? await service.kingdomWar(session,id) : stateMatch[2] === "game-catalog" ? await service.gameCatalog(session,id) : stateMatch[2] === "frame" ? await service.onlineFrame(session,id) : stateMatch[2] === "online-state" ? await service.onlineState(session, id) : await service.characterState(session, id));
          return;
        }
        if (path === "/v1/me") {
          reply(200, await service.me(session));
          return;
        }
        const id = parse(z.uuid(), match?.[1]);
        reply(200, await service.character(session, id));
        return;
      }
      if (
        request.headers.origin !== origin ||
        request.headers["sec-fetch-site"] === "cross-site" ||
        !binding ||
        typeof request.headers["x-csrf-token"] !== "string" ||
        !equal(request.headers["x-csrf-token"], vault.csrf(binding))
      )
        throw new AuthFault(403, "csrf_rejected");
      const value = await body(request, path === "/v1/me/preferences" ? 53248 : undefined);
      if(path==='/v1/events/referral-commissions/update'){
        if(!session)throw unauthorized();
        if(url.search)throw new AuthFault(400,'invalid_request');
        const operation=parse(z.discriminatedUnion('kind',[
          z.strictObject({kind:z.literal('creator'),inviter:z.uuid(),enabled:z.boolean()}),
          z.strictObject({kind:z.literal('settle'),inviter:z.uuid(),invitee:z.uuid(),
            amountMinor:z.string().regex(/^[1-9][0-9]{0,18}$/).pipe(z.string().refine(v=>BigInt(v)<=9223372036854775807n))}),
        ]),value);
        reply(200,await service.updateReferralCommission(session,operation));
        return;
      }
      if (path === "/v1/auth/google") {
        if (url.search) throw new AuthFault(400, "invalid_request");
        const { ref } = parse(signupSchema.pick({ ref: true }).strict(), value);
        await service.rateLimit("login-ip:" + ip, 20, 60);
        const flow = await service.startGoogle(binding, ref);
        setCookie(response, FLOW, flow.token, 600);
        reply(200, { url: flow.url });
        return;
      }
      if (path === "/v1/auth/login") {
        const credentials = parse(loginSchema, value);
        await service.rateLimit(
          "login-ip:" + ip,
          20,
          60,
        );
        await service.rateLimit("login-email:" + credentials.email, 10, 60);
        const result = await service.login(
          credentials.email,
          credentials.password,
          session,
        );
        setCookie(response, SESSION, result.token, options.cookieSeconds);
        reply(200, { authenticated: true });
        return;
      }
      if (path === "/v1/auth/signup" || path === "/v1/auth/recover") {
        const kind = path.endsWith("signup") ? "signup" : "recovery";
        const credentials =
          kind === "signup"
            ? parse(signupSchema, value)
            : parse(recoverSchema, value);
        await service.rateLimit(
          "email-ip:" + ip,
          10,
          3600,
        );
        await service.rateLimit("email:" + credentials.email, 3, 3600);
        const flow = await service.startFlow(
          kind,
          credentials.email,
          "password" in credentials && typeof credentials.password === "string"
            ? credentials.password
            : undefined,
          binding,
          "ref" in credentials && typeof credentials.ref === "string" ? credentials.ref : undefined,
        );
        setCookie(response, FLOW, flow.token, 600);
        await new Promise((resolve) =>
          setTimeout(resolve, Math.max(0, 250 - (Date.now() - started))),
        );
        reply(202, {
          message:
            "Se a solicitação puder ser atendida, você receberá as instruções por e-mail.",
        });
        return;
      }
      if (!session) throw unauthorized();
      if (path === "/v1/me/preferences") {
        if (url.search) throw new AuthFault(400, "invalid_request");
        reply(200, await service.updatePreferences(session, parse(updateAccountPreferencesSchema, value)));
        return;
      }
      if(chatSend){
        if(url.search)throw new AuthFault(400,'invalid_request');
        const id=parse(z.uuid(),chatSend[1]),ticket=String(request.headers["x-mare-chat-entry"]??"");
        if(chatSend[2]==='read'){
          const input=parse(z.union([z.strictObject({channel:z.enum(['all','crew']),messageId:messageIdSchema}),z.strictObject({channel:z.literal('journal'),messageId:z.uuid()})]),value);
          await service.readPortChatAttention(session,id,input.channel,input.messageId,ticket);
        }else{
          const input=parse(z.strictObject({requestId:z.uuid(),channel:z.enum(['all','crew']).optional(),replyTo:messageIdSchema.optional(),mentions:z.array(z.uuid()).max(8).optional(),body:z.string().trim().min(1).max(140).regex(/^[^\u0000-\u001f\u007f]+$/u)}),value);
          await service.sendPortChat(session,id,input,ticket);
        }
        reply(204);return;
      }
      if (commandMatch) {
        if (url.search) throw new AuthFault(400, "invalid_request");
        reply(200, await service.command(session, parse(z.uuid(), commandMatch[1]), parse(characterCommandSchema, value)));
        return;
      }
      if (path === "/v1/auth/logout") {
        const input = parse(logoutSchema, value);
        await service.logout(session, input.scope);
        setCookie(response, SESSION, "", 0);
        reply(204);
        return;
      }
      if (path === "/v1/auth/rotate") {
        parse(emptySchema, value);
        const result = await service.rotate(session);
        setCookie(response, SESSION, result.token, options.cookieSeconds);
        reply(200, { rotated: true });
        return;
      }
      if (path === "/v1/auth/reset") {
        const input = parse(resetSchema, value);
        try {
          await service.reset(session, input.password);
        } finally {
          setCookie(response, SESSION, "", 0);
        }
        reply(200, { reset: true });
        return;
      }
      if (path === "/v1/characters") {
        reply(
          201,
          await service.createCharacter(
            session,
            parse(characterCreateSchema, value),
          ),
        );
        return;
      }
      const id = parse(z.uuid(), match?.[1]);
      if (match?.[3]) {
        reply(
          200,
          await service.renewControl(
            session,
            id,
            parse(renewControlSchema, value),
          ),
        );
        return;
      }
      const control = parse(controlSchema, value);
      reply(
        200,
        await service.acquireControl(session, id, control.expectedEpoch, control.resume),
      );
    } catch (error) {
      request.resume();
      const fault =
        error instanceof AuthFault
          ? error
          : new AuthFault(503, "service_unavailable");
      if (request.method === "GET" && new URL(request.url ?? "/", origin).pathname === "/v1/auth/callback" &&
          /(?:^|;\s*)__Host-mare_flow=g\./.test(request.headers.cookie ?? "") &&
          /(?:^|,)\s*text\/html(?:\s*;[^,]*)?(?:,|$)/i.test(request.headers.accept ?? "")) {
        setCookie(response, FLOW, "", 0);
        const reason = ["invitation_required", "beta_not_open", "account_banned", "account_temporarily_suspended"].includes(fault.code)
          ? fault.code : "google";
        response.setHeader("Location", "/?auth_error=" + reason);
        reply(303);
        return;
      }
      if (fault.status === 413 || fault.status === 408) {
        response.setHeader("Connection", "close");
        response.once("finish", () => request.destroy());
      }
      if (fault.status === 429) response.setHeader("Retry-After", "60");
      reply(fault.status, { error: fault.code });
    }
  };
}
