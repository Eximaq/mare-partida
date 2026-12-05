-- Reset markers retain the immutable allocation ledger and all historical receipts.
-- Empty history leaves every existing allocation unchanged; no free item is granted.
CREATE TABLE mare_game.character_attribute_resets (
 character_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE RESTRICT,
 request_id uuid NOT NULL,
 version_before bigint NOT NULL CHECK(version_before BETWEEN 0 AND 9007199254740990),
 item_id text NOT NULL CHECK(length(item_id) BETWEEN 1 AND 80),
 allocated_before jsonb NOT NULL CHECK(jsonb_typeof(allocated_before)='object' AND octet_length(allocated_before::text)<=512),
 refunded integer NOT NULL CHECK(refunded BETWEEN 1 AND 2147483647),
 occurred_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 PRIMARY KEY(character_id,request_id),
 UNIQUE(character_id,version_before),
 FOREIGN KEY(character_id,request_id) REFERENCES mare_game.character_commands(character_id,request_id) DEFERRABLE INITIALLY DEFERRED
);
REVOKE ALL ON mare_game.character_attribute_resets FROM PUBLIC;

ALTER TABLE mare_game.game_inventory_events DROP CONSTRAINT game_inventory_events_action_check;
ALTER TABLE mare_game.game_inventory_events ADD CONSTRAINT game_inventory_events_action_check CHECK(action IN
 ('items.sell-batch','items.lock-batch','items.initialize','items.equip','items.unequip','items.lock','items.sell','items.open-box','items.use-xp-boost','items.use-drop-boost','potions.buy','potions.use','forge.execute','combat.claim','battle.reward','battle.first','prison.claim','prison.reward','dungeon.battle','dungeon.claim','dungeon.craft','haki.unlock','haki.invest','mail.claim','mail.claim-all','swords.activate','talents.reset','attributes.reset'));

DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT SELECT ON mare_game.character_attribute_resets TO mare_runtime;
  GRANT INSERT(character_id,request_id,version_before,item_id,allocated_before,refunded) ON mare_game.character_attribute_resets TO mare_runtime;
 END IF;
END $$;
