-- Additive pet collection. Inventory indexes and all historical save data remain intact.
CREATE TABLE IF NOT EXISTS mare_game.character_pets (
 character_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE RESTRICT,
 pet_id text NOT NULL CHECK(pet_id IN ('den_den_mushi','gonbe','hattori','suu','karoo','kung_fu_dugong','salome','komachiyo','onimaru')),
 source text NOT NULL CHECK(source IN ('objectives','fragments','admin')),
 request_id uuid,
 version_before bigint CHECK(version_before BETWEEN 0 AND 9007199254740990),
 evidence jsonb NOT NULL CHECK(jsonb_typeof(evidence)='object' AND octet_length(evidence::text)<=16384),
 unlocked_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 PRIMARY KEY(character_id,pet_id),
 UNIQUE(character_id,request_id),
 CHECK(source='admin' OR (request_id IS NOT NULL AND version_before IS NOT NULL)),
 CHECK(source<>'objectives' OR pet_id IN ('den_den_mushi','hattori','suu')),
 CHECK(source<>'fragments' OR pet_id IN ('gonbe','karoo','kung_fu_dugong','salome','komachiyo','onimaru')),
 CHECK(source<>'admin' OR COALESCE(length(evidence->>'operator'),0)>0),
 FOREIGN KEY(character_id,request_id) REFERENCES mare_game.character_commands(character_id,request_id) DEFERRABLE INITIALLY DEFERRED
);
CREATE TABLE IF NOT EXISTS mare_game.character_pet_state (
 character_id uuid PRIMARY KEY REFERENCES mare_game.characters(id) ON DELETE RESTRICT,
 equipped_pet_id text CHECK(equipped_pet_id IN ('den_den_mushi','chouchou','gonbe','hattori','suu','karoo','kung_fu_dugong','salome','komachiyo','onimaru')),
 updated_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE TABLE IF NOT EXISTS mare_game.character_pet_equipment_events (
 character_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE RESTRICT,
 request_id uuid NOT NULL,
 version_before bigint NOT NULL CHECK(version_before BETWEEN 0 AND 9007199254740990),
 previous_pet_id text,
 equipped_pet_id text,
 occurred_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 PRIMARY KEY(character_id,request_id),
 CHECK(previous_pet_id IS DISTINCT FROM equipped_pet_id),
 FOREIGN KEY(character_id,request_id) REFERENCES mare_game.character_commands(character_id,request_id) DEFERRABLE INITIALLY DEFERRED
);
-- Each confirmed VIP purchase is an independent, permanent source on the account.
-- Expiry of VIP is deliberately absent. Legacy receipts require exact product/hash verification below.
CREATE TABLE IF NOT EXISTS mare_game.account_pet_entitlement_sources (
 account_id uuid NOT NULL REFERENCES mare_game.accounts(id) ON DELETE RESTRICT,
 source_key text NOT NULL CHECK(length(source_key) BETWEEN 1 AND 200),
 pet_id text NOT NULL DEFAULT 'chouchou' CHECK(pet_id='chouchou'),
 product_id text NOT NULL CHECK(product_id IN ('vip-7d','vip-30d')),
 origin text NOT NULL CHECK(origin IN ('vip_purchase','verified_history')),
 character_id uuid REFERENCES mare_game.characters(id) ON DELETE RESTRICT,
 request_id uuid,
 evidence text NOT NULL CHECK(length(evidence) BETWEEN 1 AND 2000),
 created_by text NOT NULL CHECK(length(created_by) BETWEEN 1 AND 120),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 PRIMARY KEY(account_id,source_key),
 UNIQUE(source_key),
 UNIQUE(character_id,request_id),
 CHECK((origin='vip_purchase' AND character_id IS NOT NULL AND request_id IS NOT NULL)
  OR (origin='verified_history' AND character_id IS NULL AND request_id IS NULL)),
 FOREIGN KEY(character_id,request_id) REFERENCES mare_game.character_commands(character_id,request_id) DEFERRABLE INITIALLY DEFERRED
);
-- Revocations are append-only and affect exactly one proven purchase source.
CREATE TABLE IF NOT EXISTS mare_game.account_pet_entitlement_revocations (
 account_id uuid NOT NULL,
 source_key text NOT NULL,
 reason text NOT NULL CHECK(length(reason) BETWEEN 1 AND 2000),
 created_by text NOT NULL CHECK(length(created_by) BETWEEN 1 AND 120),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 PRIMARY KEY(account_id,source_key),
 FOREIGN KEY(account_id,source_key) REFERENCES mare_game.account_pet_entitlement_sources(account_id,source_key) ON DELETE RESTRICT
);
CREATE TABLE IF NOT EXISTS mare_game.character_pet_rewards (
 character_id uuid PRIMARY KEY REFERENCES mare_game.characters(id) ON DELETE RESTRICT,
 xp_remainder numeric(18,9) NOT NULL DEFAULT 0 CHECK(xp_remainder>=0 AND xp_remainder<1),
 berry_remainder numeric(18,9) NOT NULL DEFAULT 0 CHECK(berry_remainder>=0 AND berry_remainder<1)
);
REVOKE ALL ON mare_game.character_pets,mare_game.character_pet_state,mare_game.character_pet_equipment_events,
 mare_game.account_pet_entitlement_sources,mare_game.account_pet_entitlement_revocations,mare_game.character_pet_rewards FROM PUBLIC;

-- Runtime can record the exact product purchase, but cannot fabricate an
-- administrative source, choose another account or rewrite its evidence.
CREATE OR REPLACE FUNCTION mare_game.record_pet_vip_purchase(actor_id uuid,purchase_request uuid,product text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE owner_id uuid;
BEGIN
 IF actor_id IS NULL OR purchase_request IS NULL OR product IS NULL OR product NOT IN ('vip-7d','vip-30d') THEN
  RAISE EXCEPTION 'invalid_pet_vip_purchase';
 END IF;
 SELECT account_id INTO owner_id FROM mare_game.characters WHERE id=actor_id;
 IF owner_id IS NULL THEN RAISE EXCEPTION 'invalid_pet_vip_purchase'; END IF;
 INSERT INTO mare_game.account_pet_entitlement_sources(account_id,source_key,product_id,origin,character_id,request_id,evidence,created_by)
 VALUES(owner_id,'kairoseki:'||actor_id::text||':'||purchase_request::text,product,'vip_purchase',actor_id,purchase_request,
  'Confirmed Kairoseki VIP product purchase: '||product,'game-server')
 ON CONFLICT(account_id,source_key) DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION mare_game.record_pet_vip_purchase(uuid,uuid,text) FROM PUBLIC;

-- Recover only receipts whose persisted SHA-256 proves the exact VIP product.
-- The audited pre-pet command format was JSON.stringify([action,expectedVersion,
-- {product}]); a successful shop purchase advances the returned version once.
-- This one-time migration does no command-history work during frames or polls.
WITH receipts AS MATERIALIZED (
 SELECT c.character_id,c.request_id,c.request_hash,c.created_at,ch.account_id,
  CASE WHEN jsonb_typeof(c.result->'state'->'version')='number'
   AND c.result->'state'->>'version' ~ '^[1-9][0-9]{0,15}$'
   THEN (c.result->'state'->>'version')::bigint END version_after
 FROM mare_game.character_commands c JOIN mare_game.characters ch ON ch.id=c.character_id
 WHERE c.result->>'action'='kairoseki.buy'
  AND c.result->>'requestId'=c.request_id::text
  AND c.result->'state'->>'characterId'=c.character_id::text
  AND NOT EXISTS(SELECT 1 FROM mare_game.account_pet_entitlement_sources e
   WHERE e.character_id=c.character_id AND e.request_id=c.request_id)
), verified AS (
 SELECT r.*,p.product FROM receipts r CROSS JOIN (VALUES ('vip-7d'),('vip-30d')) p(product)
 WHERE r.version_after BETWEEN 1 AND 9007199254740991
  AND r.request_hash=encode(sha256(convert_to(
   format('["kairoseki.buy",%s,{"product":"%s"}]',r.version_after-1,p.product),'UTF8')),'hex')
), granted AS (
 INSERT INTO mare_game.account_pet_entitlement_sources(account_id,source_key,product_id,origin,character_id,request_id,evidence,created_by,created_at)
 SELECT account_id,'kairoseki:'||character_id::text||':'||request_id::text,product,'vip_purchase',character_id,request_id,
  'Verified legacy command SHA-256: '||request_hash||'; expectedVersion='||(version_after-1)::text,
  'migration:0135_pets',created_at FROM verified
 ON CONFLICT(account_id,source_key) DO NOTHING RETURNING account_id
)
UPDATE mare_game.characters SET state_version=state_version+1
 WHERE account_id IN(SELECT account_id FROM granted) AND state_version<9007199254740991;

-- Preserve all prior event actions installed in this environment.
DO $pets$
DECLARE current_rule text;
BEGIN
 SELECT pg_get_expr(conbin,conrelid) INTO STRICT current_rule FROM pg_constraint
 WHERE conrelid='mare_game.game_inventory_events'::regclass AND conname='game_inventory_events_action_check';
 IF position('pet.unlock' in current_rule)=0 THEN
  EXECUTE format('ALTER TABLE mare_game.game_inventory_events DROP CONSTRAINT game_inventory_events_action_check,
   ADD CONSTRAINT game_inventory_events_action_check CHECK ((%s) OR action=''pet.unlock'') NOT VALID',current_rule);
 END IF;
END $pets$;
ALTER TABLE mare_game.game_inventory_events VALIDATE CONSTRAINT game_inventory_events_action_check;

DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT SELECT ON mare_game.character_pets,mare_game.character_pet_state,mare_game.character_pet_equipment_events,
   mare_game.account_pet_entitlement_sources,mare_game.account_pet_entitlement_revocations,mare_game.character_pet_rewards TO mare_runtime;
  GRANT INSERT(character_id,pet_id,source,request_id,version_before,evidence) ON mare_game.character_pets TO mare_runtime;
  GRANT INSERT(character_id,equipped_pet_id),UPDATE(equipped_pet_id,updated_at) ON mare_game.character_pet_state TO mare_runtime;
  GRANT INSERT(character_id,request_id,version_before,previous_pet_id,equipped_pet_id) ON mare_game.character_pet_equipment_events TO mare_runtime;
  GRANT EXECUTE ON FUNCTION mare_game.record_pet_vip_purchase(uuid,uuid,text) TO mare_runtime;
  GRANT INSERT(character_id,xp_remainder,berry_remainder),UPDATE(xp_remainder,berry_remainder) ON mare_game.character_pet_rewards TO mare_runtime;
  -- Runtime cannot revoke purchases or rewrite grant/audit history.
 END IF;
END $$;
