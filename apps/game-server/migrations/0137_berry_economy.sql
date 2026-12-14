-- Berry policy applies only to newly created money. Existing wallets and transfers
-- retain their values. The reference population is policy, never online headcount.
CREATE TABLE IF NOT EXISTS mare_game.berry_economy_policy (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 reference_players integer NOT NULL DEFAULT 2000 CHECK(reference_players BETWEEN 1 AND 10000000),
 reference_per_player bigint NOT NULL DEFAULT 250000 CHECK(reference_per_player BETWEEN 1 AND 9007199254740991),
 policy_version text NOT NULL DEFAULT 'berry-scarcity-v1' CHECK(length(policy_version) BETWEEN 1 AND 80)
);
INSERT INTO mare_game.berry_economy_policy(singleton) VALUES(true) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS mare_game.berry_economy_snapshots (
 bucket timestamptz PRIMARY KEY,
 captured_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 wallets numeric NOT NULL CHECK(wallets>=0),
 reserved numeric NOT NULL CHECK(reserved>=0),
 receivable numeric NOT NULL CHECK(receivable>=0),
 treasuries numeric NOT NULL CHECK(treasuries>=0),
 stock numeric NOT NULL CHECK(stock=wallets+reserved+receivable+treasuries),
 smoothed_stock numeric NOT NULL CHECK(smoothed_stock>=0),
 reference_players integer NOT NULL CHECK(reference_players>0),
 reference_per_player bigint NOT NULL CHECK(reference_per_player>0),
 factor numeric NOT NULL CHECK(factor BETWEEN 0.1 AND 1),
 policy_version text NOT NULL
);

CREATE TABLE IF NOT EXISTS mare_game.berry_economy_balances (
 character_id uuid PRIMARY KEY REFERENCES mare_game.characters(id) ON DELETE RESTRICT,
 remainder numeric NOT NULL DEFAULT 0 CHECK(remainder>=0 AND remainder<1)
);

CREATE TABLE IF NOT EXISTS mare_game.berry_economy_events (
 character_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE RESTRICT,
 request_id uuid NOT NULL,
 source text NOT NULL CHECK(length(source) BETWEEN 1 AND 80),
 event_key text NOT NULL DEFAULT '' CHECK(length(event_key)<=160),
 kind text NOT NULL CHECK(kind IN ('mint','burn')),
 raw numeric NOT NULL CHECK(raw>=0 AND raw=trunc(raw)),
 eligible numeric NOT NULL CHECK(eligible>=0 AND eligible<=raw AND eligible=trunc(eligible)),
 amount bigint NOT NULL CHECK(amount>=0),
 factor numeric NOT NULL CHECK(factor BETWEEN 0.1 AND 1),
 remainder_before numeric NOT NULL CHECK(remainder_before>=0 AND remainder_before<1),
 remainder_after numeric NOT NULL CHECK(remainder_after>=0 AND remainder_after<1),
 cap_key text CHECK(length(cap_key) BETWEEN 1 AND 160),
 snapshot_bucket timestamptz,
 policy_version text NOT NULL,
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(character_id,request_id,source,event_key),
 FOREIGN KEY(character_id,request_id) REFERENCES mare_game.character_commands(character_id,request_id) DEFERRABLE INITIALLY DEFERRED,
 CHECK(kind<>'burn' OR (raw=amount AND eligible=amount AND factor=1 AND remainder_before=remainder_after))
);
CREATE INDEX IF NOT EXISTS berry_economy_events_cap ON mare_game.berry_economy_events(cap_key) WHERE cap_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS berry_economy_events_time ON mare_game.berry_economy_events(occurred_at,kind,source);
CREATE UNIQUE INDEX IF NOT EXISTS berry_economy_kill_once ON mare_game.berry_economy_events(cap_key) WHERE source='world.kill';

-- One MVCC statement reads every component. Pending offers and uncollected net
-- proceeds have already left wallets; only those outstanding claims are counted.
-- Sampling is hourly, on demand. Smoothing averages available samples in the last
-- 24 hours, including the new sample; startup never invents historical stock.
CREATE OR REPLACE FUNCTION mare_game.capture_berry_economy_snapshot()
RETURNS SETOF mare_game.berry_economy_snapshots
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE hour_bucket timestamptz:=date_trunc('hour',clock_timestamp(),'UTC');
BEGIN
 IF EXISTS(SELECT 1 FROM mare_game.berry_economy_snapshots WHERE bucket=hour_bucket) THEN
  RETURN QUERY SELECT * FROM mare_game.berry_economy_snapshots WHERE bucket=hour_bucket;
  RETURN;
 END IF;
 PERFORM pg_advisory_xact_lock(1296126533,137);
 IF NOT EXISTS(SELECT 1 FROM mare_game.berry_economy_snapshots WHERE bucket=hour_bucket) THEN
  INSERT INTO mare_game.berry_economy_snapshots(bucket,wallets,reserved,receivable,treasuries,stock,smoothed_stock,reference_players,reference_per_player,factor,policy_version)
  WITH components AS (
   SELECT
    coalesce((SELECT sum(gold) FROM mare_game.character_progression),0) AS wallets,
    coalesce((SELECT sum(p.amount) FROM mare_game.market_proposals p JOIN mare_game.market_listings l ON l.id=p.listing_id
      WHERE p.status='pending' AND l.currency='berry'),0)
    +coalesce((SELECT sum(berry_per_lot::numeric*lots_remaining) FROM mare_game.market_exchange_offers
      WHERE offered='berry' AND status='active'),0) AS reserved,
    coalesce((SELECT sum(net) FROM mare_game.market_listings WHERE currency='berry' AND status='sold' AND collected_at IS NULL),0) AS receivable,
    coalesce((SELECT sum(treasury) FROM mare_game.crews WHERE dissolved_at IS NULL),0) AS treasuries
  ), total AS (SELECT *,wallets+reserved+receivable+treasuries AS stock FROM components),
  smoothed AS (SELECT t.*,(t.stock+coalesce((SELECT sum(s.stock) FROM mare_game.berry_economy_snapshots s
    WHERE s.bucket>hour_bucket-interval '24 hours' AND s.bucket<hour_bucket),0)) /
    (1+(SELECT count(*) FROM mare_game.berry_economy_snapshots s WHERE s.bucket>hour_bucket-interval '24 hours' AND s.bucket<hour_bucket)) AS smoothed_stock FROM total t)
  SELECT hour_bucket,wallets,reserved,receivable,treasuries,stock,smoothed_stock,p.reference_players,p.reference_per_player,
   0.1+0.9/(1+1.25*power(smoothed_stock/(p.reference_players::numeric*p.reference_per_player),2)),p.policy_version
   FROM smoothed CROSS JOIN mare_game.berry_economy_policy p WHERE p.singleton;
 END IF;
 RETURN QUERY SELECT * FROM mare_game.berry_economy_snapshots WHERE bucket=hour_bucket;
END $$;

-- Legacy receipts must describe actual newly awarded gold. The original default
-- preserves all historical receipts when the expression is rebuilt, including on
-- PostgreSQL 16 (which has no ALTER COLUMN SET EXPRESSION).
ALTER TABLE mare_game.character_hunt_rewards ADD COLUMN IF NOT EXISTS berry_awarded bigint NOT NULL DEFAULT 8 CHECK(berry_awarded BETWEEN 0 AND 8);
ALTER TABLE mare_game.combat_rewards ADD COLUMN IF NOT EXISTS berry_awarded bigint NOT NULL DEFAULT 12 CHECK(berry_awarded BETWEEN 0 AND 12);
DO $$ DECLARE target text; expression text;
BEGIN
 FOREACH target IN ARRAY ARRAY['character_hunt_rewards','combat_rewards'] LOOP
  SELECT pg_get_expr(d.adbin,d.adrelid) INTO expression FROM pg_attrdef d JOIN pg_attribute a ON a.attrelid=d.adrelid AND a.attnum=d.adnum
   WHERE d.adrelid=format('mare_game.%I',target)::regclass AND a.attname='gold_after';
  IF expression IS NULL OR position('berry_awarded' IN expression)=0 THEN
   EXECUTE format('ALTER TABLE mare_game.%I DROP COLUMN IF EXISTS gold_after',target);
   EXECUTE format('ALTER TABLE mare_game.%I ADD COLUMN gold_after bigint GENERATED ALWAYS AS (gold_before+berry_awarded) STORED',target);
  END IF;
 END LOOP;
END $$;

-- A legal sale can pay zero now while its fractional entitlement persists.
DO $$ DECLARE constraint_name text;
BEGIN
 FOR constraint_name IN SELECT conname FROM pg_constraint WHERE conrelid='mare_game.inventory_ledger'::regclass
  AND contype='c' AND pg_get_constraintdef(oid) LIKE '%gold_delta > 0%' LOOP
  EXECUTE format('ALTER TABLE mare_game.inventory_ledger DROP CONSTRAINT %I',constraint_name);
 END LOOP;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='mare_game.inventory_ledger'::regclass AND conname='inventory_ledger_berry_direction') THEN
  ALTER TABLE mare_game.inventory_ledger ADD CONSTRAINT inventory_ledger_berry_direction CHECK(
   (event='buy' AND quantity_delta>0 AND gold_delta<0) OR (event='sell' AND quantity_delta<0 AND gold_delta>=0)
   OR (event='drop' AND quantity_delta=1 AND gold_delta=0) OR (event IN ('equip','unequip') AND quantity_delta=0 AND gold_delta=0));
 END IF;
END $$;

REVOKE ALL ON mare_game.berry_economy_policy,mare_game.berry_economy_snapshots,mare_game.berry_economy_balances,mare_game.berry_economy_events FROM PUBLIC;
REVOKE ALL ON FUNCTION mare_game.capture_berry_economy_snapshot() FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT SELECT ON mare_game.berry_economy_policy,mare_game.berry_economy_snapshots,mare_game.berry_economy_balances,mare_game.berry_economy_events TO mare_runtime;
  GRANT INSERT ON mare_game.berry_economy_events TO mare_runtime;
  GRANT INSERT(character_id),UPDATE(remainder) ON mare_game.berry_economy_balances TO mare_runtime;
  GRANT INSERT(berry_awarded) ON mare_game.character_hunt_rewards,mare_game.combat_rewards TO mare_runtime;
  GRANT EXECUTE ON FUNCTION mare_game.capture_berry_economy_snapshot() TO mare_runtime;
 END IF;
END $$;
