import {readChronicles} from '../characters/chronicles.js';
import type { AccountPreferences, UpdateAccountPreferences } from "./preferences.js";
import {lockChronicles,touchChroniclesPresence} from '../characters/chronicles-store.js';
import {canManageEconomy,readOwnReferralPurchases,readAdministrativeCommissions,recordCreatorStatus,settleReferralCommission} from '../characters/referral-commissions.js';
import {parseReferralReport,readReferralReport} from '../characters/referral-report.js';
import {readReferrals,registerReferral} from '../characters/referral-store.js';
import {referralCodeSchema} from '@mare/shared';
import {readKingdomWar} from '../characters/kingdom-war.js';
import {readColiseu,readColiseuReplay} from '../characters/coliseu.js';
import {settleTerritoryProduction} from '../characters/kingdom-war-benefits.js';
import {readIncomingInvites} from '../characters/incoming-invites.js';
import {chatEntry,chatSince} from '../characters/live-chat.js';
import {lockWeeklyBoss} from '../characters/weekly-boss-store.js';
import {lockGodValley,readGodValley,touchGodValleyPresence} from '../characters/god-valley.js';
import {projectGodValleyBattle} from '../characters/god-valley-presentation.js';
import {lockDuel,readDuel,touchDuelPresence} from '../characters/duel.js';
import {readWeeklyBoss,touchWeeklyBossPresence} from '../characters/weekly-boss.js';
import {readCachedEventAnnouncements} from '../characters/event-announcements.js';
import {heartbeatSocialPresence,readPrivateMessages,readSocialContacts,readSocialContactBadge,readSocialProfile} from '../characters/social-contacts.js';
import {readSocialMail,readSocialMailCount} from '../characters/mail.js';
import {readJournalUpdates} from '../characters/journal.js';
import {marketAvailable,readMarket,readMarketBadge,sweepMarket,type MarketRead} from '../characters/market.js';
import {reapExpiredTrades,readTrade,readSocialTradeBadge} from '../characters/trade.js';

import {readCombatInputs} from '../characters/combat-inputs.js';
import {readPartyMotion,touchPartyPresence} from '../characters/party.js';
import {readParty} from '../characters/party.js';
import {readCrew,readCrewIdentity,readCrewRankings} from '../characters/crew.js';
import {readProfession} from '../characters/crew-professions.js';
import {lockParty} from '../characters/party-store.js';
import {ensureLobbyChannel,renewLobbyChannel,readLobbyChannels} from '../characters/lobby-channels.js';
import {autonomousHuntSql,backgroundLeaseExpiry} from '../characters/activity-presence.js';
import {chatSuggestions,portMessages,readChatAttention,sendChatMessage,type Channel,type ChatSend} from '../characters/port-messages.js';
import {readLobby} from '../characters/lobby.js';
import {initializeProfile,readProfile} from '../characters/profile.js';
import {reserveCharacterName} from '../characters/character-names.js';
import {readFruits} from '../characters/fruits.js';
import {readHierarchy,hierarchyRanking,hierarchyPosition} from '../characters/hierarchy.js';
import {hakiView} from '../characters/haki.js';
import {readDungeons,lifetimeGold} from '../characters/dungeons.js';
import {readPrison} from '../characters/prison.js';
import {readAchievements} from '../characters/achievements.js';
import {readTalents} from '../characters/talents.js';
import {readWorld,stopWorld} from '../characters/world.js';
import {readContracts} from '../characters/contracts.js';
import {heartbeatDailyLogin,readDailyLogin,startDailyLoginPresence} from '../characters/daily-login.js';
import {readBattle,pauseBattle} from '../characters/battle.js';
import {readOriginalInventory} from '../gameplay/inventory.js';
import {getGameCatalog} from "../gameplay/catalog.js";
import {readInventory,readItemCatalog} from "../characters/inventory.js";
import {readFighter} from "../characters/fighter.js";
import {readAttributes,readAttributeBuild} from "../characters/attributes.js";
import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import type { CharacterCreate, CharacterCommand } from "@mare/shared";
import { AuthFault, unauthorized } from "./errors.js";
import {
  providerSessionSchema,
  type AuthProvider,
  type ProviderSession,
} from "./provider.js";
import { digest, equal, opaque, Vault } from "./vault.js";
import type { SessionPolicy } from "./config.js";
import { initializeCharacterState, readCharacterState } from "../characters/state.js";
import { executeCharacterCommand } from "../characters/commands.js";
import {readKairoseki} from '../characters/kairoseki.js';
import { readHunt } from "../characters/hunt.js";
import {readBounty} from '../characters/bounty.js';
import { readLevelProgression } from "../characters/progression.js";
import { readCombat } from "../characters/combat.js";
async function hasSocial(client:PoolClient){
  return (await client.query(`SELECT to_regclass('mare_game.social_friend_requests') IS NOT NULL AND to_regclass('mare_game.social_mail') IS NOT NULL AND to_regclass('mare_game.social_trades') IS NOT NULL AS enabled`)).rows[0]?.enabled===true;
}
type SocialRead={view:'badge'|'contacts'|'messages'|'mail'|'trade'|'profile'|'journal';search?:string|undefined;targetId?:string|undefined;before?:string|undefined;after?:string|undefined;focus?:string|undefined;tab?:'pending'|'claimed'|undefined;history?:{at:string;id:string}|undefined};

type SessionRow = {
  chat_login_at:string;
  chat_now:string;
  id: string;
  account_id: string;
  account_epoch: string;
  provider_session_id: string;
  token_ciphertext: string;
  kind: "play" | "recovery";
  expires_at: Date;
  idle_expires_at: Date;
  provider_valid_until: Date;
  revoked_at: Date | null;
  now: Date;
};
type Character = {
  id: string;
  name: string;
  classId: string;
  factionId: string;
};
// Only the signup endpoint can issue a proof. Bind it to the verified email
// so metadata supplied directly to the provider cannot attach a referral.
const signupReferralContext=(email:string)=>'signup-referral:'+email.trim().toLowerCase();
const columns = 'id,name,class_id AS "classId",faction_id AS "factionId"';
export class AuthService {
  constructor(
    private readonly options: {
      pool: Pool;
      provider: AuthProvider;
      vault: Vault;
      policy: SessionPolicy;
      origin: string;
    },
  ) {}
  private async tx<T>(
    run: (client: PoolClient) => Promise<T | AuthFault>,
    readOnly = false,
  ): Promise<T> {
    const client = await this.options.pool.connect();
    let result: T | AuthFault;
    try {
      await client.query(readOnly ? "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY" : "BEGIN");
      await client.query(
        "SET LOCAL lock_timeout='3s'; SET LOCAL idle_in_transaction_session_timeout='10s'",
      );
      result = await run(client);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    if (result instanceof AuthFault) throw result;
    return result;
  }
  private tokens(row: SessionRow) {
    return providerSessionSchema.parse(
      this.options.vault.open(row.token_ciphertext, "session:" + row.id),
    );
  }
  private async queue(
    client: PoolClient,
    tokens: ProviderSession,
    scope: "local" | "all",
  ) {
    const id = randomUUID();
    await client.query(
      "INSERT INTO mare_game.provider_revocations(id,payload_ciphertext,scope) VALUES($1,$2,$3)",
      [id, this.options.vault.seal(tokens, "revoke:" + id), scope],
    );
  }
  private async makeSession(
    client: PoolClient,
    tokens: ProviderSession,
    kind: "play" | "recovery",
    googleReferral?: string,
  ) {
    if (tokens.expiresAt <= Date.now()) return unauthorized();
    const created=await client.query(
      "INSERT INTO mare_game.accounts(id,provider,subject) VALUES($1,$2,$3) ON CONFLICT(provider,subject) DO NOTHING",
      [randomUUID(), tokens.provider, tokens.subject],
    );
    const account = (
      await client.query<{ id: string; auth_epoch: string }>(
        "SELECT id,auth_epoch FROM mare_game.accounts WHERE provider=$1 AND subject=$2 FOR UPDATE",
        [tokens.provider, tokens.subject],
      )
    ).rows[0]!;
    if (created.rowCount && tokens.signupReferral) {
      const {email,proof}=tokens.signupReferral;
      let value:unknown;
      try { value=this.options.vault.open(proof,signupReferralContext(email)); }
      catch { /* Untrusted provider metadata cannot prove a referral. */ }
      const referral=referralCodeSchema.safeParse(value);
      if (referral.success) await registerReferral(client,account.id,referral.data);
    }
    if (created.rowCount && !tokens.signupReferral && googleReferral)
      await registerReferral(client, account.id, googleReferral);
    const id = randomUUID(),
      token = opaque();
    const ttl = kind === "recovery" ? 600000 : this.options.policy.absoluteMs;
    await client.query(
      `INSERT INTO mare_game.app_sessions(id,account_id,account_epoch,token_hash,provider_session_id,token_ciphertext,kind,
      expires_at,idle_expires_at,provider_valid_until) VALUES($1,$2,$3,$4,$5,$6,$7,
      clock_timestamp()+$8::bigint*interval '1 millisecond',clock_timestamp()+$9::bigint*interval '1 millisecond',
      LEAST($10::timestamptz,clock_timestamp()+$11::bigint*interval '1 millisecond'))`,
      [
        id,
        account.id,
        account.auth_epoch,
        digest(token),
        tokens.providerSessionId,
        this.options.vault.seal(providerSessionSchema.parse(tokens), "session:" + id),
        kind,
        ttl,
        Math.min(ttl, this.options.policy.idleMs),
        new Date(tokens.expiresAt),
        this.options.policy.recheckMs,
      ],
    );
    return { token, kind };
  }
  private async withSession<T>(
    token: string,
    kind: "play" | "recovery",
    run: (client: PoolClient, row: SessionRow) => Promise<T | AuthFault>,
  ): Promise<T> {
    return this.withSessionHash(digest(token),kind,run);
  }
  private async withSessionHash<T>(
    tokenHash: ReturnType<typeof digest>,
    kind: "play" | "recovery",
    run: (client: PoolClient, row: SessionRow) => Promise<T | AuthFault>,
    background = false,
  ): Promise<T> {
    const outcome = await this.tx<{ ok: true; value: T } | { ok: false; error: unknown }>(async (client) => {
      const row = (
        await client.query<SessionRow>(
          `SELECT s.*,s.created_at::text AS chat_login_at,clock_timestamp()::text AS chat_now,clock_timestamp() AS now FROM mare_game.app_sessions s
        JOIN mare_game.accounts a ON a.id=s.account_id AND a.auth_epoch=s.account_epoch
        WHERE s.token_hash=$1 FOR UPDATE OF s`,
          [tokenHash],
        )
      ).rows[0];
      if (
        !row ||
        row.revoked_at ||
        row.kind !== kind ||
        row.expires_at <= row.now ||
        row.idle_expires_at <= row.now
      )
        return unauthorized();
      if (background) {
        const stillHunting = await client.query(`SELECT 1 FROM mare_game.character_control c
          JOIN mare_game.character_battles b ON b.character_id=c.character_id
          WHERE c.session_id=$1 AND ${autonomousHuntSql('b','c')} LIMIT 1`,[row.id]);
        if (!stillHunting.rowCount) return unauthorized();
      }
      const refreshAhead = background ? Math.min(30000, Math.floor(this.options.policy.recheckMs/4)) : 0;
      if (row.provider_valid_until.getTime() <= row.now.getTime()+refreshAhead) {
        const previous = this.tokens(row);
        let refreshed: ProviderSession;
        try {
          refreshed = await this.options.provider.refresh(
            previous.refreshToken,
          );
        } catch (error) {
          if (error instanceof AuthFault && error.status === 401) {
            await client.query(
              "UPDATE mare_game.app_sessions SET revoked_at=now() WHERE id=$1",
              [row.id],
            );
            return unauthorized();
          }
          return new AuthFault(503, "authentication_unavailable");
        }
        if (
          refreshed.subject !== previous.subject ||
          refreshed.provider !== previous.provider ||
          refreshed.providerSessionId !== row.provider_session_id ||
          refreshed.expiresAt <= Date.now()
        ) {
          await client.query(
            "UPDATE mare_game.app_sessions SET revoked_at=now() WHERE id=$1",
            [row.id],
          );
          return unauthorized();
        }
        row.token_ciphertext = this.options.vault.seal(
          providerSessionSchema.parse(refreshed),
          "session:" + row.id,
        );
        await client.query(
          `UPDATE mare_game.app_sessions SET token_ciphertext=$2,provider_valid_until=LEAST($3::timestamptz,
          clock_timestamp()+$4::bigint*interval '1 millisecond') WHERE id=$1`,
          [
            row.id,
            row.token_ciphertext,
            new Date(refreshed.expiresAt),
            this.options.policy.recheckMs,
          ],
        );
      }
      // Serialize the authorization/write boundary with global logout and recovery.
      // Acquire after external refresh so revocation can proceed during provider I/O.
      await client.query(
        "SELECT id FROM mare_game.accounts WHERE id=$1 FOR UPDATE",
        [row.account_id],
      );
      const valid = await client.query(
        `UPDATE mare_game.app_sessions s SET idle_expires_at=LEAST(expires_at,clock_timestamp()+$2::bigint*interval '1 millisecond')
        WHERE id=$1 AND revoked_at IS NULL AND expires_at>clock_timestamp() AND idle_expires_at>clock_timestamp()
        AND account_epoch=(SELECT auth_epoch FROM mare_game.accounts WHERE id=s.account_id) RETURNING id`,
        [row.id, this.options.policy.idleMs],
      );
      if (!valid.rowCount) return unauthorized();
      // A provider refresh may already have consumed its old token. Domain errors
      // must roll back only the operation, not the accepted session rotation.
      await client.query("SAVEPOINT authorized_operation");
      try {
        const value = await run(client, row);
        return value instanceof AuthFault ? value : { ok: true, value };
      } catch (error) {
        await client.query("ROLLBACK TO SAVEPOINT authorized_operation");
        return { ok: false, error };
      }
    });
    if (!outcome.ok) throw outcome.error;
    return outcome.value;
  }
  async login(email: string, password: string, oldToken?: string) {
    const tokens = await this.options.provider.login(email, password);
    return this.tx(async (client) => {
      if (oldToken) {
        const old = (
          await client.query<SessionRow>(
            "SELECT * FROM mare_game.app_sessions WHERE token_hash=$1 FOR UPDATE",
            [digest(oldToken)],
          )
        ).rows[0];
        if (old && !old.revoked_at) {
          await client.query(
            "UPDATE mare_game.app_sessions SET revoked_at=now() WHERE id=$1",
            [old.id],
          );
          await this.queue(client, this.tokens(old), "local");
        }
      }
      return this.makeSession(client, tokens, "play");
    });
  }
  async me(token: string) {
    return this.withSession(token, "play", async (client, row) => {
      const { character, hasPreferences } = (await client.query<{
        character: Character | null;
        hasPreferences: boolean;
      }>(
        `SELECT (SELECT to_jsonb(c) FROM (
           SELECT ${columns} FROM mare_game.characters WHERE account_id=$1
         ) AS c) AS character,
         to_regclass('mare_game.account_preferences') IS NOT NULL AS "hasPreferences"`,
        [row.account_id],
      )).rows[0]!;
      const session = { chatEntry: chatEntry(row.id,row.chat_now), account: { id: row.account_id }, character };
      if (!hasPreferences) return session;
      const preferences = (await client.query<{ preferences: AccountPreferences }>(
        "SELECT preferences FROM mare_game.account_preferences WHERE account_id=$1",
        [row.account_id],
      )).rows[0]?.preferences ?? null;
      return { ...session, preferences };
    });
  }
  async updatePreferences(token: string, input: UpdateAccountPreferences) {
    return this.withSession(token, "play", async (client, row) => {
      // A different tab may have changed the shared session cookie since /v1/me.
      if (input.accountId !== row.account_id) throw new AuthFault(403, "session_changed");
      const result = await client.query<{ preferences: AccountPreferences }>(
        `INSERT INTO mare_game.account_preferences AS saved (account_id, preferences)
         VALUES ($1, $2::jsonb || $3::jsonb)
         ON CONFLICT (account_id) DO UPDATE SET preferences = saved.preferences || $3::jsonb
         RETURNING preferences`,
        [row.account_id, JSON.stringify(input.initial ?? {}), JSON.stringify(input.patch)],
      );
      return result.rows[0]!;
    });
  }
  async referralReport(token:string,filters:URLSearchParams){
    return this.withSession(token,'play',async(client,row)=>{
      if(!await canManageEconomy(client,row.account_id))throw new AuthFault(403,'economy_developer_required');
      return readReferralReport(client,parseReferralReport(filters));
    });
  }
  async referralReportAccess(token:string){
    return this.withSession(token,'play',async(client,row)=>({allowed:await canManageEconomy(client,row.account_id)}));
  }
  async referralPurchases(token:string){
    return this.withSession(token,'play',(client,row)=>readOwnReferralPurchases(client,row.account_id));
  }
  async referralCommissions(token:string,inviter:string){
    return this.withSession(token,'play',async(client,row)=>{
      if(!await canManageEconomy(client,row.account_id))throw new AuthFault(403,'economy_developer_required');
      return readAdministrativeCommissions(client,inviter);
    });
  }
  async updateReferralCommission(token:string,operation:{kind:'creator';inviter:string;enabled:boolean}|{kind:'settle';inviter:string;invitee:string;amountMinor:string}){
    return this.withSession(token,'play',async(client,row)=>{
      if(!await canManageEconomy(client,row.account_id))throw new AuthFault(403,'economy_developer_required');
      return operation.kind==='creator'
        ? recordCreatorStatus(client,row.account_id,operation.inviter,operation.enabled)
        : settleReferralCommission(client,row.account_id,operation.inviter,operation.invitee,operation.amountMinor);
    });
  }
  async referralState(token:string) {
    return this.withSession(token,'play',async(client,row)=>{
      const {code,...progress}=await readReferrals(client,row.account_id);
      const link=new URL('/online/',this.options.origin);
      link.searchParams.set('ref',code);
      return {link:link.href,...progress};
    });
  }
  async character(token: string, id: string) {
    return this.withSession(token, "play", async (client, row) => {
      const character = await this.owned(client, row.account_id, id);
      const control = (
        await client.query<{ epoch: string; active: boolean }>(
          "SELECT epoch,expires_at>clock_timestamp() AS active FROM mare_game.character_control WHERE character_id=$1",
          [id],
        )
      ).rows[0];
      return {
        ...character,
        control: {
          epoch: Number(control?.epoch ?? 0),
          active: control?.active ?? false,
        },
      };
    });
  }
  async gameCatalog(token:string,id:string){
    return this.withSession(token,"play",async(client,row)=>{await this.owned(client,row.account_id,id);return getGameCatalog();});
  }
  async characterState(token: string, id: string) {
    return this.withSession(token, "play", async (client, row) => {
      await this.owned(client, row.account_id, id);
      return readCharacterState(client, id);
    });
  }
  async command(token: string, id: string, input: CharacterCommand) {
    return this.withSession(token, "play", async (client, row) => {
      await this.owned(client,row.account_id,id);
      await lockDuel(client,id,input);
      await lockGodValley(client,id,input);
      await this.owned(client, row.account_id, id, true);
      return executeCharacterCommand(client, id, row.id, input);
    });
  }
  async hierarchyRanking(token:string,faction:string|null){return this.withSession(token,"play",client=>hierarchyRanking(client,faction));}
  async hierarchyPosition(token:string){return this.withSession(token,'play',(client,row)=>hierarchyPosition(client,row.account_id));}
  async marketState(token:string,id:string,query:MarketRead){
    return this.withSession(token,'play',async(client,row)=>{
      await this.owned(client,row.account_id,id);
      const developer=query.view!=='badge'&&await canManageEconomy(client,row.account_id);
      return readMarket(client,id,query,developer);
    });
  }
  async portChat(token:string,id:string,ticket?:string,channel:Channel='all',focus?:string){
    return this.withSession(token,'play',async(client,row)=>{
      await this.owned(client,row.account_id,id);
      const since=chatSince(row.id,row.chat_login_at,ticket);
      return portMessages(client,id,since,channel,focus);
    });
  }
  async suggestPortChat(token:string,id:string,ticket:string,channel:Channel,suggest:string){
    return this.withSession(token,'play',async(client,row)=>{
      await this.owned(client,row.account_id,id);
      return chatSuggestions(client,id,chatSince(row.id,row.chat_login_at,ticket),channel,suggest);
    });
  }
  async sendPortChat(token:string,id:string,input:ChatSend,ticket?:string){
    return this.withSession(token,'play',async(client,row)=>{
      await this.owned(client,row.account_id,id,true);
      const control=await client.query('SELECT 1 FROM mare_game.character_control WHERE character_id=$1 AND session_id=$2 AND expires_at>clock_timestamp()',[id,row.id]);
      if(!control.rowCount)throw new AuthFault(409,'control_required');
      await sendChatMessage(client,id,chatSince(row.id,row.chat_login_at,ticket),input);
    });
  }
  async readPortChatAttention(token:string,id:string,channel:Channel|'journal',messageId:string,ticket?:string){
    return this.withSession(token,'play',async(client,row)=>{
      await this.owned(client,row.account_id,id);
      await readChatAttention(client,id,chatSince(row.id,row.chat_login_at,ticket),channel,messageId);
    });
  }
  async socialState(token:string,id:string,query:SocialRead){
    return this.withSession(token,'play',async(client,row)=>{
      await this.owned(client,row.account_id,id);
      if(query.view==='journal')return readJournalUpdates(client,id,query.before);
      if(!await hasSocial(client))throw new AuthFault(503,'social_unavailable');
      if(query.view==='badge'){
        await heartbeatSocialPresence(client,id,row.id);
        return {...await readSocialContactBadge(client,id),...await readSocialMailCount(client,id),...await readSocialTradeBadge(client,id),incomingInvites:await readIncomingInvites(client,id),marketPending:await marketAvailable(client)?(await readMarketBadge(client,id)).pending:0};
      }
      if(query.view==='contacts')return readSocialContacts(client,id,{search:query.search??''});
      if(query.view==='profile')return readSocialProfile(client,id,query.targetId!);
      if(query.view==='messages')return readPrivateMessages(client,id,query.targetId!,{...(query.before?{before:query.before}:{}),...(query.after?{after:query.after}:{}),...(query.focus?{focus:query.focus}:{})});
      if(query.view==='mail')return readSocialMail(client,id,query.tab,query.before);
      return readTrade(client,id,query.history);
    });
  }
  async crewState(token:string,id:string,search:string,identityOnly=false,includeListing=false){
    return this.withSession(token,"play",async(client,row)=>{
      await this.owned(client,row.account_id,id,!identityOnly);
      if(identityOnly)return {identity:await readCrewIdentity(client,id)};
      return {crew:await readCrew(client,id,search,includeListing),profession:await readProfession(client,id)};
    });
  }
  async crewRanking(token:string){return this.withSession(token,"play",async client=>({leaderboard:await readCrewRankings(client)}));}
  private async assertFrameAuthorization(client:Pool|PoolClient,token:string,id:string,sessionId:string,accountId:string){
    const valid=await client.query(`SELECT s.provider_valid_until>clock_timestamp() AS provider_fresh FROM mare_game.app_sessions s
      JOIN mare_game.accounts a ON a.id=s.account_id AND a.auth_epoch=s.account_epoch
      JOIN mare_game.characters ch ON ch.account_id=a.id AND ch.id=$3
      WHERE s.id=$1 AND s.account_id=$4 AND s.token_hash=$2 AND s.kind='play'
      AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp()
      AND s.idle_expires_at>clock_timestamp()`,
      [sessionId,digest(token),id,accountId]);
    if(!valid.rowCount)throw unauthorized();
    return valid.rows[0].provider_fresh===true;
  }
  /** Authenticate and touch presence briefly, then read one coherent presentation
   * snapshot without holding the session/character/room locks needed by combat. */
  async onlineFrame(token:string,id:string){
    const authorization=await this.withSession(token,'play',async(client,row)=>{
      await this.owned(client,row.account_id,id);
      await touchWeeklyBossPresence(client,id,row.id);
      await touchGodValleyPresence(client,id,row.id);
      await touchDuelPresence(client,id,row.id);
      await touchPartyPresence(client,id,row.id);
      await touchChroniclesPresence(client,id,row.id);
      return {sessionId:row.id,accountId:row.account_id};
    });
    const frame=await this.tx(async client=>{
      await this.assertFrameAuthorization(client,token,id,authorization.sessionId,authorization.accountId);
      const chronicles=await readChronicles(client,id,authorization.sessionId,{readOnly:true});
      const weeklyBoss=await readWeeklyBoss(client,id,authorization.sessionId,{readOnly:true});
      const godValley=await readGodValley(client,id,authorization.sessionId,{readOnly:true});
      const duel=await readDuel(client,id,authorization.sessionId,{readOnly:true});
      const state=await readCharacterState(client,id),partyMotion=await readPartyMotion(client,id,authorization.sessionId,{readOnly:true});
      const world=await readWorld(client,id),battle=await readBattle(client,id),lobby=await readLobby(client,id,world);
      const timing=(await client.query("SELECT clock_timestamp() now,tick_at FROM mare_game.character_battles WHERE character_id=$1",[id])).rows[0];
      const eventAnnouncements=await readCachedEventAnnouncements(client,this.options.pool,timing?.now);
      return {protocol:2,characterId:id,version:state.version,serverNow:(timing?.now??new Date()).toISOString(),simulationAgeMs:timing?Math.max(0,timing.now.getTime()-timing.tick_at.getTime()):null,world,battle:projectGodValleyBattle(battle,id,godValley),haki:battle?hakiView(battle):null,lobby,partyMotion,chronicles,weeklyBoss,godValley,duel,eventAnnouncements};
    },true);
    // This query must be outside the repeatable-read transaction: logout or an
    // auth-epoch change during a slow projection invalidates its response.
    const providerFresh=await this.assertFrameAuthorization(this.options.pool,token,id,authorization.sessionId,authorization.accountId);
    // The provider deadline is a cache/recheck TTL, not session revocation.
    // If it elapsed while reading, use the existing protected refresh path.
    if(!providerFresh)await this.withSession(token,'play',async(client,row)=>{
      await this.owned(client,row.account_id,id);return true;
    });
    return frame;
  }
  async chronicles(token:string,id:string){return this.withSession(token,'play',async(client,row)=>{await this.owned(client,row.account_id,id);return readChronicles(client,id,row.id);});}
  async kingdomWar(token:string,id:string){
    return this.withSession(token,'play',async(client,row)=>{
      await this.owned(client,row.account_id,id);
      return readKingdomWar(client,id,row.id);
    });
  }
  async coliseu(token:string,id:string,faction:'all'|'pirate'|'marine'|'revolutionary'|'government'='all'){
    return this.withSession(token,'play',async(client,row)=>{
      await this.owned(client,row.account_id,id,true);
      return readColiseu(client,id,faction);
    });
  }
  async duel(token:string,id:string){
    return this.withSession(token,'play',async(client,row)=>{
      await this.owned(client,row.account_id,id);return readDuel(client,id,row.id);
    });
  }
  async coliseuReplay(token:string,id:string,matchId:string){
    return this.withSession(token,'play',async(client,row)=>{
      await this.owned(client,row.account_id,id);
      return readColiseuReplay(client,id,matchId);
    });
  }
  async onlineState(token: string, id: string) {
    return this.withSession(token, "play", async (client, row) => {
      await this.owned(client, row.account_id, id,true);
      await settleTerritoryProduction(client,id);
      const state = await readCharacterState(client, id);
      await lockParty(client,id);await lockWeeklyBoss(client,id);await lockChronicles(client,id);
      const chronicles=await readChronicles(client,id,row.id);
      const weeklyBoss=await readWeeklyBoss(client,id,row.id);
      const godValley=await readGodValley(client,id,row.id);
      const duel=await readDuel(client,id,row.id);
      const eventAnnouncements=await readCachedEventAnnouncements(client,this.options.pool);
      const party=await readParty(client,id,row.id);
      const journey = (await client.query<{ started: boolean }>(
        "SELECT EXISTS(SELECT 1 FROM mare_game.character_journey_ledger WHERE character_id=$1) AS started", [id],
      )).rows[0]!;
      const premium=await readKairoseki(client,row.account_id,id);
      const {profile,cosmetics}=await readProfile(client,id)??{profile:null,cosmetics:null};
      // Profile is introduced after every input table. Earlier migration fixtures
      // retain the ordinary readers; the live schema batches only under its locks.
      const inputs=profile?(await readCombatInputs(client,[id])).get(id):undefined;
      const originalInventory=inputs?inputs.inventory:await readOriginalInventory(client,id);
      const dungeons=await readDungeons(client,id);
      const world=await readWorld(client,id),lobby=await readLobby(client,id,world);
      const battle=await readBattle(client,id),haki=battle?hakiView(battle):null,prison=await readPrison(client,id);
      const fruits=inputs?.fruits??await readFruits(client,id),talents=inputs?.talents??await readTalents(client,id,state),power=inputs?.permanentPower();
      const combatPreview=inputs?.inventory?inputs.fighter(battle):await readFighter(client,id,state);
      const hierarchy=await readHierarchy(client,id,state,power);
      const achievements=await readAchievements(client,id,state,{power,prison,haki,fruits});
      const bounty=originalInventory&&hierarchy&&combatPreview.rulesetId==='original-character-v1'?await readBounty(client,state,{
        power:hierarchy.power,factionId:combatPreview.factionId,crewAvailable:!!inputs?.crewAvailable,
        hierarchy,achievements,prison,haki
      }):null;
      return { sync:{protocol:2,backgroundPresence:true,autonomousHunt:true}, dailyLogin:await readDailyLogin(client,id), ...premium, bounty, ...(cosmetics?{cosmetics}:{}), ...(inputs?.crewAvailable?{crewAvailable:true}:{}), ...((inputs?.socialAvailable??await hasSocial(client))?{socialAvailable:true}:{}), ...((inputs?.marketAvailable??await marketAvailable(client))?{marketAvailable:true}:{}), state, party, chronicles, weeklyBoss, godValley, duel, eventAnnouncements, profile, fruits, hierarchy, haki,dungeons, dungeonGoldEarned:dungeons?await lifetimeGold(client,id,state.gold,true):null,prison, achievements, talents, contracts:await readContracts(client,id,{state,...(inputs?.inventory?{legacyFighter:()=>inputs.fighter(battle,true)}:{})}), battle:projectGodValleyBattle(battle,id,godValley), world,lobby, ...(originalInventory?{originalInventory}:{}), inventory: await readInventory(client,id), itemCatalog: await readItemCatalog(client), combatPreview, attributes: {...(inputs?.attributes??await readAttributes(client,id,state)),build:await readAttributeBuild(client,id)}, progression: await readLevelProgression(client,state,!!originalInventory), journey, hunt: await readHunt(client, id), combat: await readCombat(client, id) };
    });
  }
  private async owned(
    client: PoolClient,
    account: string,
    id: string,
    lock = false,
  ) {
    const character = (
      await client.query<Character>(
        `SELECT ${columns} FROM mare_game.characters WHERE id=$1 AND account_id=$2`,
        [id, account],
      )
    ).rows[0];
    if (!character) throw new AuthFault(404, "character_not_found");
    // Ownership is immutable to runtime. Serialize commands and lease changes.
    if (lock)
      await client.query(
        "SELECT pg_advisory_xact_lock(hashtextextended(($1::uuid)::text,1296126533))",
        [id],
      );
    return character;
  }
  async createCharacter(token: string, input: CharacterCreate) {
    return this.withSession(token, "play", async (client, row) => {
      const existing=(await client.query('SELECT id FROM mare_game.characters WHERE account_id=$1',[row.account_id])).rows[0];
      if(!existing)await reserveCharacterName(client,input.name);
      const created = await client.query(
        `INSERT INTO mare_game.characters(id,account_id,name,class_id,faction_id) VALUES($1,$2,$3,$4,$5) ON CONFLICT(account_id) DO NOTHING RETURNING id`,
        [
          randomUUID(),
          row.account_id,
          input.name,
          input.classId,
          input.factionId,
        ],
      );
      const character = (
        await client.query<Character>(
          `SELECT ${columns} FROM mare_game.characters WHERE account_id=$1`,
          [row.account_id],
        )
      ).rows[0]!;
      if (
        character.name !== input.name ||
        character.classId !== input.classId ||
        character.factionId !== input.factionId
      )
        return new AuthFault(409, "character_exists");
      if (created.rowCount) {await initializeCharacterState(client, character.id);await initializeProfile(client,character.id,input.appearance);}
      return character;
    });
  }
  async rotate(token: string) {
    return this.withSession(token, "play", async (client, row) => {
      const next = opaque();
      await client.query(
        "UPDATE mare_game.app_sessions SET token_hash=$2 WHERE id=$1",
        [row.id, digest(next)],
      );
      return { token: next };
    });
  }
  async lobbyChannels(token:string,id:string){
    return this.withSession(token,'play',async(client,row)=>{
      await this.owned(client,row.account_id,id);
      const world=await readWorld(client,id);
      if(world?.mapId!=='lobby')throw new AuthFault(409,'lobby_required');
      return readLobbyChannels(client,id);
    });
  }
  async acquireControl(token: string, id: string, expectedEpoch?: number, resume?: {epoch:number;token:string}) {
    return this.withSession(token, "play", async (client, row) => {
      await this.owned(client, row.account_id, id, true);
      const current = (
        await client.query<{ epoch: string; session_id:string; token_hash:string; active: boolean; resume: boolean }>(
          `SELECT c.epoch,c.session_id,c.token_hash,(c.expires_at>clock_timestamp() AND s.revoked_at IS NULL
      AND s.expires_at>clock_timestamp() AND s.idle_expires_at>clock_timestamp() AND s.account_epoch=a.auth_epoch) AS active,
      (c.session_id=$2 AND c.expires_at<=clock_timestamp()
        AND (${backgroundLeaseExpiry("c")})>clock_timestamp()-interval '60 seconds') AS resume
      FROM mare_game.character_control c JOIN mare_game.app_sessions s ON s.id=c.session_id JOIN mare_game.accounts a ON a.id=s.account_id
      WHERE c.character_id=$1`,
          [id, row.id],
        )
      ).rows[0];
      const epoch = Number(current?.epoch ?? 0);
      const ownsGrant = resume?.epoch===epoch && current?.session_id===row.id
        && equal(current.token_hash,digest(resume.token));
      if (
        (current?.active && expectedEpoch === undefined && !ownsGrant) ||
        (expectedEpoch !== undefined && expectedEpoch !== epoch) ||
        epoch >= Number.MAX_SAFE_INTEGER
      )
        return new AuthFault(409, "control_conflict");
      const resumedHunt = expectedEpoch===undefined && current
        && await this.resumeAutonomousHunt(client,id,row.id,epoch);
      if (!resumedHunt) {
        await stopWorld(client,id);
        await pauseBattle(client,id,expectedEpoch===undefined&&current?.resume?epoch+1:null);
      }
      const control = opaque();
      await client.query(
        `INSERT INTO mare_game.character_control(character_id,session_id,token_hash,epoch,expires_at)
      VALUES($1,$2,$3,$4,clock_timestamp()+interval '120 seconds') ON CONFLICT(character_id) DO UPDATE
      SET session_id=EXCLUDED.session_id,token_hash=EXCLUDED.token_hash,epoch=EXCLUDED.epoch,expires_at=EXCLUDED.expires_at`,
        [id, row.id, digest(control), epoch + 1],
      );
      await ensureLobbyChannel(client,id);
      await startDailyLoginPresence(client,id,epoch+1);
      return { epoch: epoch + 1, token: control, leaseSeconds: 120 };
    });
  }
  private async resumeAutonomousHunt(client: PoolClient, id: string, sessionId: string, epoch: number) {
    if (!(await client.query("SELECT to_regclass('mare_game.character_battles') present")).rows[0].present)
      return false;
    const resumed = await client.query(`
      UPDATE mare_game.character_battles b SET control_epoch=$4
      FROM mare_game.character_control c
      WHERE b.character_id=$1 AND c.character_id=b.character_id AND c.session_id=$2 AND c.epoch=$3
      AND ${autonomousHuntSql('b','c')}`, [id, sessionId, epoch, epoch+1]);
    return resumed.rowCount===1;
  }
  async renewControl(
    token: string,
    id: string,
    control: { epoch: number; token: string; background?: boolean | undefined },
  ) {
    return this.withSession(token, "play", async (client, row) => {
      await this.owned(client, row.account_id, id, true);
      const expiry="statement_timestamp()+interval '120 seconds'";
      const background=control.background===undefined?'':`,background_until=CASE WHEN $5::boolean THEN ${expiry} END`;
      const result = await client.query(
        `UPDATE mare_game.character_control SET expires_at=${expiry}${background}
        WHERE character_id=$1 AND session_id=$2 AND token_hash=$3 AND epoch=$4 AND expires_at>clock_timestamp() RETURNING epoch`,
        [id, row.id, digest(control.token), control.epoch, ...(control.background===undefined?[]:[control.background])],
      );
      if (!result.rowCount) return new AuthFault(409, "control_conflict");
      if(control.background!==true)await renewLobbyChannel(client,id);
      const dailyLogin=await heartbeatDailyLogin(client,id,control.epoch);
      return { epoch: control.epoch, leaseSeconds: 120, ...(dailyLogin?{dailyLogin}:{}) };
    });
  }
  async logout(token: string, scope: "local" | "all") {
    await this.tx(async (client) => {
      const row = (
        await client.query<SessionRow>(
          "SELECT * FROM mare_game.app_sessions WHERE token_hash=$1 FOR UPDATE",
          [digest(token)],
        )
      ).rows[0];
      if (!row || row.revoked_at) return;
      if (scope === "all")
        await client.query(
          "UPDATE mare_game.accounts SET auth_epoch=auth_epoch+1 WHERE id=$1",
          [row.account_id],
        );
      await client.query(
        "UPDATE mare_game.app_sessions SET revoked_at=now() WHERE id=$1",
        [row.id],
      );
      await client.query(
        `UPDATE mare_game.character_control SET expires_at=clock_timestamp() WHERE session_id=$1
         OR ($2::boolean AND character_id IN (SELECT id FROM mare_game.characters WHERE account_id=$3))`,
        [row.id,scope === "all",row.account_id],
      );
      await this.queue(client, this.tokens(row), scope);
    });
  }
  async startGoogle(binding: string, referralCode?: string) {
    const { provider, origin, pool, vault } = this.options;
    if (!provider.startGoogle) throw new AuthFault(503, "authentication_unavailable");
    const { state, url } = await provider.startGoogle(origin + "/v1/auth/callback");
    const token = "g." + opaque();
    // The existing signup kind grants play only. Google has no email OTP
    // or recovery state. Keep its verifier and optional referral sealed.
    const payload = {
      ...state,
      __mare_google: "1",
      ...(referralCode ? { __mare_google_ref: referralCodeSchema.parse(referralCode) } : {}),
    };
    await pool.query(
      `INSERT INTO mare_game.auth_flows(token_hash,binding_hash,kind,payload_ciphertext,expires_at)
       VALUES($1,$2,$3,$4,clock_timestamp()+interval '10 minutes')`,
      [digest(token), digest(binding), "signup", vault.seal(payload, "flow:" + digest(token))],
    );
    return { token, url };
  }
  async startFlow(
    kind: "signup" | "recovery",
    email: string,
    password: string | undefined,
    binding: string,
    referralCode?: string,
  ) {
    const token = opaque();
    let state: Record<string, string> = {};
    try {
      state = await this.options.provider.start(
        kind,
        email,
        password,
        this.options.origin + "/v1/auth/callback",
        kind==='signup'&&referralCode
          ? this.options.vault.seal(referralCode,signupReferralContext(email))
          : undefined,
      );
    } catch {
      /* Same response for unknown/existing/unavailable accounts. */
    }
    await this.options.pool.query(
      `INSERT INTO mare_game.auth_flows(token_hash,binding_hash,kind,payload_ciphertext,expires_at)
      VALUES($1,$2,$3,$4,clock_timestamp()+interval '10 minutes')`,
      [
        digest(token),
        digest(binding),
        kind,
        this.options.vault.seal(state, "flow:" + digest(token)),
      ],
    );
    return { token };
  }
  async callback(token: string, binding: string, code: string) {
    return this.tx(async (client) => {
      const flow = (
        await client.query<{
          kind: "signup" | "recovery";
          payload_ciphertext: string;
        }>(
          `DELETE FROM mare_game.auth_flows WHERE token_hash=$1 AND binding_hash=$2
      AND expires_at>clock_timestamp() RETURNING kind,payload_ciphertext`,
          [digest(token), digest(binding)],
        )
      ).rows[0];
      if (!flow) return new AuthFault(400, "invalid_auth_flow");
      try {
        const state = z
          .record(z.string(), z.string())
          .parse(
            this.options.vault.open(
              flow.payload_ciphertext,
              "flow:" + digest(token),
            ),
          );
        const google = state.__mare_google === "1";
        if (google !== token.startsWith("g.") || (google && flow.kind !== "signup"))
          return new AuthFault(400, "invalid_auth_flow");
        const googleReferral = google ? state.__mare_google_ref : undefined;
        delete state.__mare_google;
        delete state.__mare_google_ref;
        const session = await this.options.provider.exchange(state, code);
        return this.makeSession(
          client,
          session,
          flow.kind === "recovery" ? "recovery" : "play",
          googleReferral,
        );
      } catch {
        return new AuthFault(400, "invalid_auth_flow");
      }
    });
  }
  async reset(token: string, password: string) {
    return this.withSession(token, "recovery", async (client, row) => {
      // Consume recovery and revoke local sessions even when the provider response is lost.
      let changed = false;
      try {
        await this.options.provider.reset(this.tokens(row), password);
        changed = true;
      } catch {
        /* outcome may be unknown */
      }
      await client.query(
        "UPDATE mare_game.accounts SET auth_epoch=auth_epoch+1 WHERE id=$1",
        [row.account_id],
      );
      await client.query(
        "UPDATE mare_game.app_sessions SET revoked_at=now() WHERE id=$1",
        [row.id],
      );
      await client.query(
        "UPDATE mare_game.character_control SET expires_at=clock_timestamp() WHERE character_id IN (SELECT id FROM mare_game.characters WHERE account_id=$1)",
        [row.account_id],
      );
      await this.queue(client, this.tokens(row), "all");
      if (!changed) return new AuthFault(503, "password_reset_unconfirmed");
      return { reset: true };
    });
  }
  async rateLimit(key: string, limit: number, seconds: number) {
    const result = await this.options.pool.query<{ count: number }>(
      `INSERT INTO mare_game.auth_rate_limits(key,bucket,count,expires_at)
      VALUES($1,floor(extract(epoch FROM clock_timestamp())/$2)::bigint,1,clock_timestamp()+$2::int*interval '1 second')
      ON CONFLICT(key) DO UPDATE SET count=CASE WHEN auth_rate_limits.bucket=EXCLUDED.bucket THEN LEAST(auth_rate_limits.count+1,100000) ELSE 1 END,
      bucket=EXCLUDED.bucket,expires_at=EXCLUDED.expires_at RETURNING count`,
      [this.options.vault.rateKey(key), seconds],
    );
    if (result.rows[0]!.count > limit) throw new AuthFault(429, "rate_limited");
  }
  async refreshAutonomousHuntSessions() {
    const due = await this.options.pool.query<{ token_hash: ReturnType<typeof digest> }>(`
      SELECT s.token_hash FROM mare_game.app_sessions s
      JOIN mare_game.accounts a ON a.id=s.account_id AND a.auth_epoch=s.account_epoch
      WHERE s.kind='play' AND s.revoked_at IS NULL AND s.idle_expires_at>clock_timestamp()
      AND s.expires_at>clock_timestamp()
      AND s.provider_valid_until<=clock_timestamp()+$1::int*interval '1 millisecond'
      AND EXISTS (SELECT 1 FROM mare_game.character_control c
        JOIN mare_game.character_battles b ON b.character_id=c.character_id
        WHERE c.session_id=s.id AND ${autonomousHuntSql('b','c')})
      ORDER BY s.provider_valid_until LIMIT 24`, [Math.min(30000,Math.floor(this.options.policy.recheckMs/4))]);
    for (let i=0;i<due.rows.length;i+=4) {
      const attempts=await Promise.allSettled(due.rows.slice(i,i+4).map(row=>
        this.withSessionHash(row.token_hash,"play",async()=>undefined,true)));
      if (attempts.some(attempt=>attempt.status==="rejected"
        && !(attempt.reason instanceof AuthFault && attempt.reason.status===401))) {
        console.error(JSON.stringify({event:"autonomous_hunt_auth_retry_pending"}));
        break;
      }
    }
  }
  async drainRevocations() {
    for (let i = 0; i < 5; i++) {
      const found = await this.tx(async (client) => {
        const row = (
          await client.query<{
            id: string;
            payload_ciphertext: string;
            scope: "local" | "all";
          }>(
            "SELECT * FROM mare_game.provider_revocations WHERE retry_at<=now() ORDER BY retry_at LIMIT 1 FOR UPDATE SKIP LOCKED",
          )
        ).rows[0];
        if (!row) return false;
        try {
          let tokens = providerSessionSchema.parse(
            this.options.vault.open(row.payload_ciphertext, "revoke:" + row.id),
          );
          if (tokens.expiresAt <= Date.now()) {
            tokens = await this.options.provider.refresh(tokens.refreshToken);
            // Persist rotation before attempting logout, including its retry path.
            await client.query(
              "UPDATE mare_game.provider_revocations SET payload_ciphertext=$1 WHERE id=$2",
              [this.options.vault.seal(tokens, "revoke:" + row.id), row.id],
            );
          }
          await this.options.provider.logout(tokens, row.scope);
          await client.query(
            "DELETE FROM mare_game.provider_revocations WHERE id=$1",
            [row.id],
          );
        } catch (error) {
          if (error instanceof AuthFault && error.status === 401)
            await client.query(
              "DELETE FROM mare_game.provider_revocations WHERE id=$1",
              [row.id],
            );
          else
            await client.query(
              "UPDATE mare_game.provider_revocations SET retry_at=now()+interval '1 minute' WHERE id=$1",
              [row.id],
            );
        }
        return true;
      });
      if (!found) break;
    }
    await this.options.pool.query(
      "DELETE FROM mare_game.auth_flows WHERE token_hash IN (SELECT token_hash FROM mare_game.auth_flows WHERE expires_at<now() LIMIT 1000)",
    );
    await this.options.pool.query(
      "DELETE FROM mare_game.auth_rate_limits WHERE key IN (SELECT key FROM mare_game.auth_rate_limits WHERE expires_at<now() LIMIT 1000)",
    );
    await this.options.pool
      .query(`UPDATE mare_game.app_sessions SET token_ciphertext='',revoked_at=COALESCE(revoked_at,now())
      WHERE id IN (SELECT s.id FROM mare_game.app_sessions s JOIN mare_game.accounts a ON a.id=s.account_id
      WHERE token_ciphertext<>'' AND (revoked_at IS NOT NULL OR expires_at<now() OR idle_expires_at<now()
      OR account_epoch<>a.auth_epoch) LIMIT 1000 FOR UPDATE OF s SKIP LOCKED)`);
    await reapExpiredTrades(this.options.pool);
    await sweepMarket(this.options.pool);
  }
}
