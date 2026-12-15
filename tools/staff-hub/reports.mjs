// Pure helpers used by the deployed staff adapter. All read endpoints reuse
// the authenticated play session, actorRank and canManageEconomy.
export function reportSchema(z) {
  const base = {
    query: z.string().trim().max(80).optional(),
    from: z.iso.date().optional(), to: z.iso.date().optional(),
    page: z.number().int().min(0).max(100000).default(0)
  };
  return z.discriminatedUnion('report', [
    z.strictObject({ ...base, report:z.literal('invites'), status:z.enum(['qualified','waiting']).optional() }),
    z.strictObject({ ...base, report:z.literal('payments'),
      status:z.enum(['paid','pending','review','expired','closed','creating']).optional(),
      product:z.enum(['pack','topup']).optional() })
  ]).refine(x => !x.from || !x.to || x.from <= x.to);
}

export function describeItem(item,id) {
  const slot=item.slot??'', kind=item.kind??'';
  let group='other';
  if(item.type==='akuma_no_mi'||slot==='akuma_no_mi')group='fruit';
  else if(/fragment|material|ingredient|ore|shard/.test(kind)||item.materialId)group='material';
  else if(/visual|skin|cosmetic/.test(kind))group='visual';
  else if(slot==='consumable')group='consumable';
  else if(slot)group='equipment';
  return {id,name:item.name,rarity:item.rarity??'common',slot,group};
}
export function describeInstance(item,definitions) {
  return {...describeItem(definitions[item.def]??{name:'#'+item.def},item.id),def:item.def,
    quantity:item.qty??item.quantity??1,level:item.level??null,plus:item.plus??0,
    locked:!!item.locked,rarity:item.rarity??definitions[item.def]?.rarity??'common'};
}
export function stockInfo(stock,definitions) {
  return {
    equipment:Object.values(stock.equipment??{}).filter(Boolean).map(i=>describeInstance(i,definitions)),
    warehouse:(stock.warehouse??[]).map(i=>describeInstance(i,definitions)),
    potions:stock.potions??0,mana:stock.manaPotions??0,materials:stock.materials??0
  };
}

// Direct receipts only. A second copy in referral reports or the wallet is not a sale.
// Credited time is authoritative for topups. A halted poll does not prove a refund.
const hubOrders = `
  SELECT o.id AS "order",o.account_id,o.character_id,'pack' AS product,NULL::integer AS units,
    o.amount_cents::text cents,o.created_at AS created,o.paid_at AS confirmed,
    CASE WHEN o.status='review' THEN 'review' WHEN o.paid_at IS NOT NULL THEN 'paid'
         WHEN o.status='pending' AND o.expires_at<=statement_timestamp() THEN 'expired'
         ELSE o.status END AS status
    FROM mare_game.supporter_orders o
  UNION ALL
  SELECT t.id,t.account_id,NULL::uuid,'topup',t.units,t.amount_cents::text,t.created_at,t.credited_at,
    CASE WHEN t.credited_at IS NOT NULL THEN 'paid' WHEN t.poll_after IS NULL THEN 'closed'
         WHEN t.provider_id IS NULL THEN 'creating' ELSE 'pending' END
    FROM mare_game.kairoseki_topups t`;

// Use a single statement per report for consistent totals and page contents.
// Retain accounts without a character. One representative per account prevents
// duplicate receipts, preferring the actual recipient of a supporter pack.
const hubPaymentRows = `
  SELECT o.account_id,o."order",o.product,o.units,o.cents,o.created,o.confirmed,o.status,
         coalesce(o.confirmed,o.created) AS moment,c.id,c.name,inv.name AS inviter,inv.id AS "inviterId"
    FROM receipts o
    LEFT JOIN LATERAL (
      SELECT c.id,c.name FROM mare_game.characters c WHERE c.account_id=o.account_id
      ORDER BY (c.id=o.character_id) DESC,c.id LIMIT 1
    ) c ON true
    LEFT JOIN mare_game.account_referrals r ON r.invited_account_id=o.account_id
    LEFT JOIN LATERAL (SELECT i.id,i.name FROM mare_game.characters i
      WHERE i.account_id=r.inviter_account_id ORDER BY i.id LIMIT 1) inv ON true
    WHERE ($1='' OR strpos(lower(c.name),lower($1))>0 OR o."order"::text=lower($1)
           OR c.id::text=lower($1) OR o.account_id::text=lower($1))
      AND ($2='' OR o.status=$2) AND ($3='' OR o.product=$3)`;

const hubInviteRows = `
  SELECT r.registered_at AS moment,r.qualified_at AS qualified,c.id,c.name,c.level,
         inv.name AS inviter,inv.id AS "inviterId",coalesce(b.orders,0) AS orders,
         r.invited_account_id AS sort_key
    FROM mare_game.account_referrals r
    LEFT JOIN LATERAL (
      SELECT c.id,c.name,g.level FROM mare_game.characters c
        LEFT JOIN mare_game.character_progression g ON g.character_id=c.id
       WHERE c.account_id=r.invited_account_id ORDER BY g.level DESC NULLS LAST,c.id LIMIT 1
    ) c ON true
    LEFT JOIN LATERAL (SELECT i.id,i.name FROM mare_game.characters i
      WHERE i.account_id=r.inviter_account_id ORDER BY i.id LIMIT 1) inv ON true
    LEFT JOIN (SELECT account_id,count(*)::int AS orders FROM receipts WHERE status='paid' GROUP BY account_id) b
      ON b.account_id=r.invited_account_id
    WHERE ($1='' OR strpos(lower(c.name),lower($1))>0 OR strpos(lower(inv.name),lower($1))>0
      OR c.id::text=lower($1) OR inv.id::text=lower($1)
      OR r.inviter_account_id::text=lower($1) OR r.invited_account_id::text=lower($1))
      AND ($2='' OR (r.qualified_at IS NOT NULL)=($2='qualified')) AND $3::text=''`;

export async function readReport(client,input) {
  const payments=input.report==='payments';
  const metrics=payments ? `
    count(*) FILTER(WHERE status='paid')::int AS paid,
    coalesce(sum(cents::numeric) FILTER(WHERE status='paid'),0)::text AS cents,
    count(DISTINCT account_id) FILTER(WHERE status='paid')::int AS buyers` : `
    count(*) FILTER(WHERE qualified IS NOT NULL)::int AS qualified,
    count(*) FILTER(WHERE orders>0)::int AS buyers`;
  const sql=`WITH receipts AS (${hubOrders}), entries AS (
      ${payments?hubPaymentRows:hubInviteRows}
    ), selection AS MATERIALIZED (
      SELECT * FROM entries WHERE
        ($4::date IS NULL OR moment >= $4::date::timestamp AT TIME ZONE 'America/Sao_Paulo')
        AND ($5::date IS NULL OR moment < ($5::date+1)::timestamp AT TIME ZONE 'America/Sao_Paulo')
    ), page AS (
      SELECT * FROM selection ORDER BY moment DESC,${payments?'"order",product':'sort_key'} LIMIT 20 OFFSET $6
    )
    SELECT count(*)::int AS total,${metrics},
      (SELECT coalesce(json_agg(to_jsonb(p)-'sort_key'-'account_id' ORDER BY moment DESC,${payments?'"order",product':'sort_key'}),'[]') FROM page p) AS rows
    FROM selection`;
  const {rows:[summary]}=await client.query(sql,[
    input.query??'',input.status??'',input.product??'',input.from??null,input.to??null,input.page*20
  ]);
  return {...summary,page:input.page};
}
