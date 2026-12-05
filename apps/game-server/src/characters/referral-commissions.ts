import type {PoolClient} from 'pg';
import {AuthFault} from '../auth/errors.js';

export async function canManageEconomy(client:PoolClient,accountId:string) {
  const {rows:[capability]}=await client.query<{available:boolean}>(
    "SELECT to_regclass('mare_game.economy_developers') IS NOT NULL available",
  );
  if(!capability?.available)return false;
  const result=await client.query('SELECT 1 FROM mare_game.economy_developers WHERE account_id=$1',[accountId]);
  return result.rowCount===1;
}

async function serialize(client:PoolClient,accountId:string) {
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended('referral-commission:'||$1::text,0))",[accountId]);
}

const firstOrders=`WITH latest AS MATERIALIZED (
 SELECT DISTINCT ON (p.order_id) p.order_id,p.buyer_account_id,p.paid_at,p.paid_minor,p.currency,p.payment_status,p.refunded_minor
 FROM mare_game.referral_payment_orders p
 JOIN mare_game.account_referrals r ON r.invited_account_id=p.buyer_account_id AND r.inviter_account_id=$1
 WHERE p.order_id IS NOT NULL AND p.revision_at IS NOT NULL
 ORDER BY p.order_id,p.revision_at DESC
), first_order AS (
 SELECT DISTINCT ON (buyer_account_id) *
 FROM latest
 WHERE paid_at IS NOT NULL AND currency='BRL'
   AND lower(coalesce(payment_status,'')) NOT IN ('pending','declined','failed','rejected','expired')
 ORDER BY buyer_account_id,paid_at,order_id
)`;
const refund=`CASE WHEN lower(coalesce(p.payment_status,'')) IN ('chargeback','charged_back','canceled','cancelled','void','reversed')
 OR (lower(coalesce(p.payment_status,''))='refunded' AND p.refunded_minor IS NULL)
 THEN c.paid_minor ELSE LEAST(c.paid_minor,GREATEST(coalesce(p.refunded_minor,0),0)) END`;

async function reconcile(client:PoolClient,inviterId:string) {
  const {rows:[view]}=await client.query<{available:boolean}>(`
    SELECT coalesce(has_table_privilege(to_regclass('mare_game.referral_payment_orders'),'SELECT'),false) available
  `);
  if(!view?.available)throw new AuthFault(503,'referral_payments_unavailable');

  // A row for this account pins the original payment and rate; a later order never takes its place.
  await client.query(firstOrders+`
   INSERT INTO mare_game.referral_commissions
    (invited_account_id,inviter_account_id,order_id,confirmed_at,paid_minor,rate_percent,refunded_minor,commission_minor)
   SELECT buyer_account_id,$1,order_id,paid_at,paid_minor,
    CASE WHEN EXISTS(SELECT 1 FROM mare_game.referral_creators WHERE account_id=$1) THEN 30 ELSE 10 END,0,0
   FROM first_order WHERE paid_minor>0
   ON CONFLICT(invited_account_id) DO NOTHING
  `,[inviterId]);
  // Revisions keep the original payment even for full reversals. Payout receipts remain immutable.
  await client.query(firstOrders+`, revised AS (
   SELECT c.invited_account_id,${refund} refunded
   FROM mare_game.referral_commissions c
   LEFT JOIN latest p ON p.order_id=c.order_id AND p.buyer_account_id=c.invited_account_id
   WHERE c.inviter_account_id=$1 AND p.order_id IS NOT NULL
  ) UPDATE mare_game.referral_commissions c
   SET refunded_minor=r.refunded,commission_minor=round((c.paid_minor-r.refunded)::numeric*c.rate_percent/100)::bigint,
       checked_at=statement_timestamp()
   FROM revised r WHERE c.invited_account_id=r.invited_account_id
    AND (c.refunded_minor<>r.refunded OR c.commission_minor<>round((c.paid_minor-r.refunded)::numeric*c.rate_percent/100))
  `,[inviterId]);
}

const named=`
 FROM mare_game.referral_commissions c
 LEFT JOIN LATERAL (
  SELECT name FROM mare_game.characters WHERE account_id=c.invited_account_id ORDER BY id LIMIT 1
 ) invited ON true
 WHERE c.inviter_account_id=$1`;

async function isCreator(client:PoolClient,accountId:string) {
  return (await client.query('SELECT 1 FROM mare_game.referral_creators WHERE account_id=$1',[accountId])).rowCount===1;
}

export async function readOwnReferralPurchases(client:PoolClient,accountId:string) {
  await serialize(client,accountId);
  const creator=await isCreator(client,accountId);
  const hasReferrals=(await client.query('SELECT 1 FROM mare_game.account_referrals WHERE inviter_account_id=$1 LIMIT 1',[accountId])).rowCount;
  if(!hasReferrals)return {creator,commissionPercent:creator?30:10,redeemableMinor:'0',firstPurchases:[]};
  await reconcile(client,accountId);
  const {rows: firstPurchases}=await client.query<{name:string; amountMinor:string}>(`
    SELECT coalesce(invited.name,'Jogador indicado') name,c.paid_minor::text "amountMinor"
    ${named} AND c.refunded_minor<c.paid_minor ORDER BY c.confirmed_at,c.invited_account_id
  `,[accountId]);
  const {rows:[balance]}=await client.query<{amount:string}>(`
    SELECT coalesce(sum(commission_minor),0)::text amount FROM mare_game.referral_commissions
    WHERE inviter_account_id=$1 AND settled_at IS NULL
  `,[accountId]);
  return {creator,commissionPercent:creator?30:10,redeemableMinor:balance!.amount,firstPurchases};
}

export async function readAdministrativeCommissions(client:PoolClient,inviterId:string) {
  await serialize(client,inviterId);
  const creator=await isCreator(client,inviterId);
  try { await reconcile(client,inviterId); }
  catch(error) { if(!(error instanceof AuthFault&&error.code==='referral_payments_unavailable'))throw error;
    return {creator,paymentsAvailable:false,rows:[]};
  }
  const {rows}=await client.query(`
    SELECT c.invited_account_id id,c.order_id "orderId",invited.name,c.paid_minor::text "amountMinor",
           c.refunded_minor::text "refundedMinor",c.rate_percent "ratePercent",
           c.commission_minor::text "commissionMinor",c.settled_minor::text "settledMinor",c.settled_at "settledAt"
    ${named} ORDER BY c.confirmed_at,c.invited_account_id
  `,[inviterId]);
  return {creator,paymentsAvailable:true,rows};
}

export async function recordCreatorStatus(client:PoolClient,actorId:string,inviterId:string,creator:boolean) {
  await serialize(client,inviterId);
  if(creator){
    const result=await client.query(`
      INSERT INTO mare_game.referral_creators(account_id,changed_by)
      SELECT id,$1 FROM mare_game.accounts WHERE id=$2 ON CONFLICT DO NOTHING
    `,[actorId,inviterId]);
    if(!result.rowCount&&!(await isCreator(client,inviterId)))throw new AuthFault(404,'referral_account_missing');
  }else await client.query('DELETE FROM mare_game.referral_creators WHERE account_id=$1',[inviterId]);
  return {creator};
}

export async function settleReferralCommission(client:PoolClient,actorId:string,inviterId:string,inviteeId:string,expectedMinor:string) {
  await serialize(client,inviterId);
  await reconcile(client,inviterId);
  const {rows:[receipt]}=await client.query<{amount:string}>(`
    UPDATE mare_game.referral_commissions SET settled_at=statement_timestamp(),settled_by=$1,settled_minor=commission_minor
    WHERE inviter_account_id=$2 AND invited_account_id=$3 AND settled_at IS NULL
      AND commission_minor>0 AND commission_minor=$4::bigint RETURNING settled_minor::text amount
  `,[actorId,inviterId,inviteeId,expectedMinor]);
  if(!receipt)throw new AuthFault(409,'referral_commission_changed');
  return {settledMinor:receipt.amount};
}
