import type {PoolClient} from 'pg';
import {z} from 'zod';
import {AuthFault} from '../auth/errors.js';

const filterSchema=z.strictObject({
 q:z.string().trim().max(60).default(''),
 inviter:z.uuid().optional(),invitee:z.uuid().optional(),
 from:z.iso.date().optional(),to:z.iso.date().optional(),
 page:z.string().regex(/^\d{1,4}$/).transform(Number).optional(),
}).refine(f=>(!f.invitee||f.inviter)&&(!f.from||!f.to||f.from<=f.to));

export function parseReferralReport(filters:URLSearchParams){
 if(new Set(filters.keys()).size!==[...filters.keys()].length)throw new AuthFault(400,'invalid_request');
 const result=filterSchema.safeParse(Object.fromEntries(filters));
 if(!result.success)throw new AuthFault(400,'invalid_request');
 return result.data;
}

const pageSize=20;
const withoutPayments={buyers:null,orders:null,money:null,incomplete:true};
const normalize=(row:Record<string,unknown>,available:boolean)=>available?row:{...row,...withoutPayments};
const cohortsSQL=`WITH params AS (
 SELECT $1::uuid inviter,$2::uuid invitee,$3::text term,$4::date date_from,$5::date date_to
), cohort AS MATERIALIZED (
 SELECT r.inviter_account_id,r.invited_account_id,r.registered_at,r.qualified_at,
   inviter.name inviter_name,invited.name invited_name,invited.level invited_level
 FROM mare_game.account_referrals r CROSS JOIN params p
 LEFT JOIN LATERAL (
   SELECT name FROM mare_game.characters WHERE account_id=r.inviter_account_id ORDER BY id LIMIT 1
 ) inviter ON true
 LEFT JOIN LATERAL (
   SELECT c.name,g.level FROM mare_game.characters c LEFT JOIN mare_game.character_progression g ON g.character_id=c.id
   WHERE c.account_id=r.invited_account_id ORDER BY g.level DESC NULLS LAST,c.id LIMIT 1
 ) invited ON true
 WHERE (p.inviter IS NULL OR r.inviter_account_id=p.inviter)
   AND (p.invitee IS NULL OR r.invited_account_id=p.invitee)
   AND (p.term='' OR strpos(lower(coalesce(inviter.name,'')),p.term)>0 OR strpos(r.inviter_account_id::text,p.term)>0)
),`;
const paymentView=`SELECT DISTINCT ON (order_id) order_id,buyer_account_id,product,ordered_at,paid_at,
 paid_minor,currency,payment_status,delivery_status,refunded_minor
 FROM mare_game.referral_payment_orders JOIN cohort ON invited_account_id=buyer_account_id
 ORDER BY order_id,revision_at DESC`;
const noPaymentRows=`SELECT NULL::text order_id,NULL::uuid buyer_account_id,NULL::text product,NULL::timestamptz ordered_at,
 NULL::timestamptz paid_at,NULL::bigint paid_minor,NULL::text currency,NULL::text payment_status,
 NULL::text delivery_status,NULL::bigint refunded_minor WHERE false`;
const orderSQL=`orders AS MATERIALIZED (
 SELECT o.*,co.inviter_account_id FROM latest o JOIN cohort co ON co.invited_account_id=o.buyer_account_id CROSS JOIN params p
 WHERE (p.date_from IS NULL OR COALESCE(o.paid_at,o.ordered_at)>=p.date_from::timestamp AT TIME ZONE 'America/Sao_Paulo')
   AND (p.date_to IS NULL OR COALESCE(o.paid_at,o.ordered_at)<(p.date_to+1)::timestamp AT TIME ZONE 'America/Sao_Paulo')
),`;
const metricsSQL=`counts AS (
 SELECT group_id,count(DISTINCT buyer_account_id)::int buyers,count(*)::int orders,
   bool_or(paid_minor IS NULL OR paid_minor<0 OR currency IS NULL OR currency !~ '^[A-Z]{3}$') incomplete
 FROM paid GROUP BY GROUPING SETS ((),(group_id))
), by_currency AS (
 SELECT group_id,currency,sum(paid_minor)::text gross,
   CASE WHEN bool_or(refunded_minor IS NULL OR refunded_minor<0) THEN NULL ELSE sum(refunded_minor)::text END refunded
 FROM paid WHERE paid_minor>=0 AND currency ~ '^[A-Z]{3}$'
 GROUP BY GROUPING SETS ((currency),(group_id,currency))
), currency_totals AS (
 SELECT group_id,jsonb_agg(jsonb_build_object('currency',currency,'gross',gross,'refunded',refunded) ORDER BY currency) money
 FROM by_currency GROUP BY group_id
), metrics AS (
 SELECT counts.group_id,buyers,orders,coalesce(incomplete,false) incomplete,coalesce(money,'[]') money
 FROM counts LEFT JOIN currency_totals ON counts.group_id IS NOT DISTINCT FROM currency_totals.group_id
)`;
const inviterPage=`SELECT i.id,i.name,i.registered,i.qualified,coalesce(m.buyers,0) buyers,coalesce(m.orders,0) orders,
 coalesce(m.incomplete,false) incomplete,coalesce(m.money,'[]') money
 FROM (
  SELECT inviter_account_id id,max(inviter_name) name,count(*)::int registered,count(qualified_at)::int qualified
  FROM cohort GROUP BY inviter_account_id
 ) i LEFT JOIN metrics m ON m.group_id=i.id
 ORDER BY i.registered DESC,i.id LIMIT 21 OFFSET $6`;
const inviteePage=`SELECT i.invited_account_id id,i.invited_name name,i.invited_level level,i.registered_at "registeredAt",
 i.qualified_at IS NOT NULL qualified,coalesce(m.buyers,0) buyers,coalesce(m.orders,0) orders,
 coalesce(m.incomplete,false) incomplete,coalesce(m.money,'[]') money
 FROM cohort i LEFT JOIN metrics m ON m.group_id=i.invited_account_id
 ORDER BY i.registered_at DESC,i.invited_account_id LIMIT 21 OFFSET $6`;
const ordersPage=`SELECT order_id id,product,ordered_at "orderedAt",paid_at "paidAt",paid_minor::text "paidMinor",currency,
 payment_status "paymentStatus",delivery_status "deliveryStatus",refunded_minor::text "refundedMinor"
 FROM orders ORDER BY COALESCE(paid_at,ordered_at) DESC NULLS LAST,order_id LIMIT 21 OFFSET $6`;

// This view must be owned and populated by the canonical billing installation.
export async function readReferralReport(client:PoolClient,f:ReturnType<typeof parseReferralReport>){
 const {rows:[capability]}=await client.query<{referrals:boolean;payments:boolean}>(`
  SELECT to_regclass('mare_game.account_referrals') IS NOT NULL referrals,
   COALESCE(has_table_privilege(to_regclass('mare_game.referral_payment_orders'),'SELECT'),false) payments
 `);
 if(!capability!.referrals)throw new AuthFault(503,'referrals_unavailable');
 const available=capability!.payments,group=f.inviter?'buyer_account_id':'inviter_account_id';
 const page=f.page??0,rowsSQL=f.invitee?ordersPage:f.inviter?inviteePage:inviterPage;
 const sql=cohortsSQL+'latest AS MATERIALIZED ('+(available?paymentView:noPaymentRows)+'),'+orderSQL+
  'paid AS (SELECT *, '+group+' AS group_id FROM orders WHERE paid_at IS NOT NULL),'+metricsSQL+
  ` SELECT (SELECT jsonb_build_object('buyers',buyers,'orders',orders,'money',money,'incomplete',incomplete)
      FROM metrics WHERE group_id IS NULL) summary,
      (SELECT jsonb_agg(r) FROM (`+rowsSQL+`) r) rows,
      (SELECT max(inviter_name) FROM cohort) AS "inviterName",
      (SELECT max(invited_name) FROM cohort) AS "inviteeName"`;
 const result=(await client.query(sql,[f.inviter??null,f.invitee??null,f.q.toLowerCase(),f.from??null,f.to??null,page*pageSize])).rows[0];
 const rows:Record<string,unknown>[]=result.rows??[];
 const summary=normalize(result.summary??{},available);
 const attributionIncomplete=available&&(await client.query(`
   SELECT EXISTS (SELECT 1 FROM mare_game.referral_payment_orders p WHERE p.paid_at IS NOT NULL
    AND buyer_account_id IS NULL AND ($1::date IS NULL OR p.paid_at>=$1::date::timestamp AT TIME ZONE 'America/Sao_Paulo')
    AND ($2::date IS NULL OR p.paid_at<($2::date+1)::timestamp AT TIME ZONE 'America/Sao_Paulo')) incomplete
  `,[f.from??null,f.to??null])).rows[0].incomplete;
 return {payments:available?'available':'unavailable',attributionIncomplete,summary,page,hasNext:rows.length>pageSize,
  rows:rows.slice(0,pageSize).map(row=>f.invitee?row:normalize(row,available)),
  inviterName:f.inviter?result.inviterName:null,inviteeName:f.invitee?result.inviteeName:null};
}
