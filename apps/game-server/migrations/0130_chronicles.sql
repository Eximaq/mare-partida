-- Private, on-demand Chronicles. Existing Party, inventory, combat and mail remain canonical.
CREATE TABLE mare_game.chronicles_encounters (
 id uuid PRIMARY KEY,
 guardian_id text NOT NULL CHECK(guardian_id IN ('benn-beckman','bon-clay','enel','franky','brook','eustass-kid','marco')),
 party_id uuid REFERENCES mare_game.parties(id) ON DELETE RESTRICT,
 leader_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE RESTRICT,
 status text NOT NULL DEFAULT 'preparing' CHECK(status IN ('preparing','active','won','lost','abandoned')),
 nonce uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamptz NOT NULL,
 started_at timestamptz,
 ended_at timestamptz,
 tick_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 simulation jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(simulation)='object'),
 CHECK((status IN ('preparing','active'))=(ended_at IS NULL)),
 CHECK(status NOT IN ('active','won','lost') OR started_at IS NOT NULL)
);
CREATE UNIQUE INDEX chronicles_party_active ON mare_game.chronicles_encounters(party_id)
 WHERE status IN ('preparing','active');
CREATE INDEX chronicles_tick ON mare_game.chronicles_encounters(tick_at) WHERE status='active';
CREATE TABLE mare_game.chronicles_members (
 encounter_id uuid NOT NULL REFERENCES mare_game.chronicles_encounters(id) ON DELETE RESTRICT,
 character_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE RESTRICT,
 ready boolean NOT NULL DEFAULT false,
 last_seen timestamptz NOT NULL DEFAULT clock_timestamp(),
 control_epoch bigint NOT NULL CHECK(control_epoch>0),
 consumed_at timestamptz,
 consumed_item_id text,
 return_world jsonb,
 departed_at timestamptz,
 returned_at timestamptz,
 rewarded_at timestamptz,
 reward_request_id uuid,
 result jsonb CHECK(result IS NULL OR jsonb_typeof(result)='object'),
 PRIMARY KEY(encounter_id,character_id),
 UNIQUE(character_id,reward_request_id),
 CHECK((consumed_at IS NULL)=(consumed_item_id IS NULL)),
 CHECK(rewarded_at IS NULL OR consumed_at IS NOT NULL),
 CHECK((rewarded_at IS NULL)=(reward_request_id IS NULL)),
 FOREIGN KEY(character_id,reward_request_id) REFERENCES mare_game.character_commands(character_id,request_id)
 DEFERRABLE INITIALLY DEFERRED
);
CREATE UNIQUE INDEX chronicles_one_membership ON mare_game.chronicles_members(character_id) WHERE returned_at IS NULL;
CREATE INDEX chronicles_roster ON mare_game.chronicles_members(encounter_id,character_id);
REVOKE ALL ON mare_game.chronicles_encounters,mare_game.chronicles_members FROM PUBLIC;
-- The runtime role receives only ordinary encounter DML, matching the existing event stores.
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT SELECT,INSERT ON mare_game.chronicles_encounters,mare_game.chronicles_members TO mare_runtime;
  GRANT UPDATE(status,started_at,ended_at,tick_at,simulation) ON mare_game.chronicles_encounters TO mare_runtime;
  GRANT UPDATE(ready,last_seen,control_epoch,consumed_at,consumed_item_id,return_world,departed_at,returned_at,rewarded_at,reward_request_id,result)
   ON mare_game.chronicles_members TO mare_runtime;
 END IF;
END $$;

ALTER TABLE mare_game.game_inventory_events DROP CONSTRAINT IF EXISTS game_inventory_events_action_check;
ALTER TABLE mare_game.game_inventory_events ADD CONSTRAINT game_inventory_events_action_check CHECK(action IN
 ('chronicles.consume','chronicles.victory','items.buy-transfer-medal','items.store','items.withdraw','items.sell-batch','items.lock-batch','items.initialize','items.equip','items.unequip','items.lock','items.sell','items.open-box','items.use-xp-boost','items.use-drop-boost','potions.buy','potions.use','forge.execute','combat.claim','battle.reward','battle.first','prison.claim','prison.reward','dungeon.battle','dungeon.claim','dungeon.craft','haki.unlock','haki.invest','mail.claim','mail.claim-all','swords.activate','talents.reset','attributes.reset','dailyLogin.claim'));

-- Only the audited predecessor map signature advances; unknown snapshots stay fenced.
UPDATE mare_game.character_world SET rules_hash='0eba66c7c8fcdd663d8cdcfcc1155f76a6fc7430375192ffd1b3a0722a4d98c1'
 WHERE rules_hash='297a22af6b9ac7cb1295798d9f8a590a4c228f5016bf4cc35a1408010984022a';

-- Consumption and terminal reward receipts can be written once, never reset for replay.
CREATE FUNCTION mare_game.chronicles_members_receipt_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.encounter_id IS DISTINCT FROM NEW.encounter_id OR OLD.character_id IS DISTINCT FROM NEW.character_id
 OR (OLD.consumed_at IS NOT NULL AND (OLD.consumed_at IS DISTINCT FROM NEW.consumed_at OR OLD.consumed_item_id IS DISTINCT FROM NEW.consumed_item_id))
 OR (OLD.result IS NOT NULL AND OLD.result IS DISTINCT FROM NEW.result)
 OR (OLD.rewarded_at IS NOT NULL AND (OLD.rewarded_at IS DISTINCT FROM NEW.rewarded_at OR OLD.reward_request_id IS DISTINCT FROM NEW.reward_request_id))
 OR (OLD.returned_at IS NOT NULL AND OLD.returned_at IS DISTINCT FROM NEW.returned_at)
 THEN RAISE EXCEPTION 'Chronicles receipt is immutable' USING ERRCODE='check_violation'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER chronicles_members_receipt_guard BEFORE UPDATE ON mare_game.chronicles_members
 FOR EACH ROW EXECUTE FUNCTION mare_game.chronicles_members_receipt_guard();
REVOKE ALL ON FUNCTION mare_game.chronicles_members_receipt_guard() FROM PUBLIC;
