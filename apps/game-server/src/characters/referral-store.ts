import type {PoolClient} from 'pg';
import {AuthFault} from '../auth/errors.js';

const available = new WeakSet<PoolClient>();
async function hasReferrals(client:PoolClient) {
  if (available.has(client)) return true;
  const {rows:[row]} = await client.query<{present:boolean}>(
    "SELECT to_regclass('mare_game.account_referrals') IS NOT NULL AS present",
  );
  if (row!.present) available.add(client);
  return row!.present;
}

export async function registerReferral(client:PoolClient,accountId:string,code:string) {
  if (!await hasReferrals(client)) return;
  const identifier = /^[a-f0-9]{32}$/i.test(code)
    ? 'referral_code=$2::uuid'
    : 'lower(referral_alias)=lower(normalize($2))';
  await client.query(`
    INSERT INTO mare_game.account_referrals(invited_account_id,inviter_account_id)
    SELECT $1,id FROM mare_game.accounts WHERE ${identifier} AND id<>$1
    ON CONFLICT(invited_account_id) DO NOTHING
  `,[accountId,code]);
}

export async function takeWelcomeBoost(client:PoolClient,characterId:string) {
  if (!await hasReferrals(client)) return false;
  const result=await client.query(`
    UPDATE mare_game.account_referrals r SET welcome_delivered_at=statement_timestamp()
    FROM mare_game.characters c
    WHERE c.id=$1 AND r.invited_account_id=c.account_id AND r.welcome_delivered_at IS NULL
  `,[characterId]);
  return result.rowCount===1;
}

export async function readReferrals(client:PoolClient,accountId:string) {
  if (!await hasReferrals(client)) throw new AuthFault(503,'referrals_unavailable');
  const {rows:[row]}=await client.query<{code:string;registered:number;qualified:number;claimed:number[]}>(`
    SELECT coalesce(to_jsonb(a)->>'referral_alias',replace(a.referral_code::text,'-','')) AS code, totals.registered, totals.qualified,
      ARRAY(SELECT milestone FROM mare_game.referral_claims WHERE account_id=a.id ORDER BY milestone) AS claimed
    FROM mare_game.accounts a
    CROSS JOIN LATERAL (
      SELECT count(*)::int AS registered, count(qualified_at)::int AS qualified
      FROM mare_game.account_referrals WHERE inviter_account_id=a.id
    ) totals WHERE a.id=$1
  `,[accountId]);
  return row!;
}
