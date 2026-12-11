-- Progress belongs to a character and fruit model, independently of owned copies.
-- Existing inventory, compendium, receipts and Tier 1 characters are untouched.
CREATE TABLE mare_game.fruit_awakenings (
 character_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE RESTRICT,
 fruit_id text NOT NULL CHECK(fruit_id ~ '^akuma_[a-z_]{1,50}$'),
 tier smallint NOT NULL CHECK(tier BETWEEN 2 AND 5),
 last_request_id uuid NOT NULL,
 last_version_before bigint NOT NULL CHECK(last_version_before BETWEEN 0 AND 9007199254740990),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(character_id,fruit_id),
 FOREIGN KEY(character_id,last_request_id) REFERENCES mare_game.character_commands(character_id,request_id) DEFERRABLE INITIALLY DEFERRED
);
REVOKE ALL ON mare_game.fruit_awakenings FROM PUBLIC;

-- Keep every historical action accepted by the immutable inventory ledger.
DO $awakening$
DECLARE current_rule text;
BEGIN
 SELECT pg_get_expr(conbin,conrelid) INTO STRICT current_rule
 FROM pg_constraint WHERE conrelid='mare_game.game_inventory_events'::regclass
 AND conname='game_inventory_events_action_check';
 IF position('fruit.awaken' in current_rule)>0 THEN RETURN; END IF;
 EXECUTE format('ALTER TABLE mare_game.game_inventory_events
  DROP CONSTRAINT game_inventory_events_action_check,
  ADD CONSTRAINT game_inventory_events_action_check CHECK ((%s) OR action=''fruit.awaken'') NOT VALID',current_rule);
END $awakening$;
ALTER TABLE mare_game.game_inventory_events VALIDATE CONSTRAINT game_inventory_events_action_check;

DO $grants$
BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT SELECT ON mare_game.fruit_awakenings TO mare_runtime;
  GRANT INSERT(character_id,fruit_id,tier,last_request_id,last_version_before),
   UPDATE(tier,last_request_id,last_version_before,updated_at) ON mare_game.fruit_awakenings TO mare_runtime;
 END IF;
END $grants$;
