BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL search_path=mare_game,pg_catalog;
SET LOCAL jit=off;
WITH peak AS (SELECT character_id,max(level) lv FROM character_level_ledger GROUP BY 1),
coby AS (SELECT DISTINCT character_id FROM character_commands WHERE result->>'action'='items.buy-coby'),
people AS (
 SELECT a.id account,c.id hero,greatest(p.level,h.lv,0) peak,
 EXISTS(SELECT 1 FROM daily_login_days z JOIN characters alt ON alt.id=z.character_id WHERE alt.account_id=a.id AND z.day_key<'2026-12-25' AND z.played_ms>0) OR (SELECT true FROM character_commands x WHERE x.character_id=c.id AND x.created_at<'2026-12-25 00:00-03' AND x.result->>'action' IN ('world.move','world.travel') ORDER BY x.created_at LIMIT 1) beta,
 EXISTS(SELECT 1 FROM character_special_titles WHERE character_id=c.id AND title_id='beta-seculo-perdido') OR
 EXISTS(SELECT 1 FROM social_mail WHERE character_id=c.id AND reward_id='beta-seculo-perdido') lost,
 EXISTS(SELECT 1 FROM character_special_titles WHERE character_id=c.id AND title_id='beta-golden-age') OR
 EXISTS(SELECT 1 FROM social_mail WHERE character_id=c.id AND claimed_at IS NOT NULL AND reward_id='beta-donation') gold,
 cb.character_id IS NOT NULL OR EXISTS(SELECT FROM game_inventory i CROSS JOIN LATERAL jsonb_array_elements(i.inventory||i.warehouse||coalesce((select jsonb_agg(value) from jsonb_each(i.equipment)),'[]'::jsonb)) x WHERE i.character_id=c.id AND x->>'def'='251') OR EXISTS(SELECT FROM social_mail m CROSS JOIN LATERAL jsonb_array_elements(m.attachments)x WHERE m.character_id=c.id AND x->>'def'='251') coby,
 (cp.cosmetics->'owned')?'straw-hat-v3' OR EXISTS(SELECT FROM social_mail m CROSS JOIN LATERAL jsonb_array_elements(m.attachments)x WHERE m.character_id=c.id AND x->>'cosmeticId'='straw-hat-v3') hat,
 d.earned,d.purchases bits,(SELECT json_agg((r.payload->>'offer')::int) FROM drum_receipts r WHERE r.owner_id=a.id AND r.action='obtain') receipts
 FROM accounts a LEFT JOIN characters c ON c.account_id=a.id LEFT JOIN peak h ON h.character_id=c.id LEFT JOIN character_progression p ON p.character_id=c.id LEFT JOIN character_profile cp ON cp.character_id=c.id LEFT JOIN drum_players d ON d.owner_id=a.id LEFT JOIN coby cb ON cb.character_id=c.id),
payments AS (SELECT t.account_id account,t.id receipt,t.units amount,t.credited_at IS NOT NULL paid,t.provider_id proof,
 EXISTS(SELECT FROM referral_payment_orders r WHERE r.buyer_account_id=t.account_id AND r.refunded_minor>0) disputed FROM kairoseki_topups t WHERE t.credited_at IS NOT NULL),
orders AS (SELECT o.account_id account,o.id receipt,o.status='delivered' delivered,o.kairoseki_units units,
 o.paid_at IS NOT NULL AND o.delivery_id IS NOT NULL AND o.skin_def=246 AND
 ((o.amount_cents>0 AND o.provider_id IS NOT NULL AND o.kairoseki_units IS NULL) OR (o.amount_cents=0 AND o.kairoseki_units>0 AND o.kairoseki_request_id IS NOT NULL)) confirmed,
 (SELECT coalesce(sum(t.units),0) FROM kairoseki_topups t WHERE t.account_id=o.account_id AND t.credited_at<=o.paid_at) prior,
 (SELECT count(*)FILTER(WHERE kind='skin')=1 AND count(*)FILTER(WHERE kind='xp')=10 AND count(*)FILTER(WHERE kind='drop')=10 FROM supporter_pack_items WHERE order_id=o.id) complete
 FROM supporter_orders o WHERE status='delivered')
SELECT json_build_object('at',statement_timestamp(),'readonly',current_setting('transaction_read_only'),
'people',(SELECT json_agg(p) FROM people p),'payments',coalesce((SELECT json_agg(t) FROM payments t),'[]'),
'orders',coalesce((SELECT json_agg(o) FROM orders o),'[]'),'crews',(SELECT count(*) FROM crews WHERE dissolved_at IS NULL),
'blockers',json_build_object('pacotes',(SELECT count(*) FROM supporter_orders WHERE status IN ('creating','pending','review')),
'rmt',(SELECT count(*) FROM rmt_orders WHERE status NOT IN ('sold','cancelled','expired')),
'estornos',(SELECT count(*) FROM referral_payment_orders WHERE refunded_minor>0)));
ROLLBACK;
