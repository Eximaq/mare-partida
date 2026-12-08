-- Personal storage shares the existing character transaction and item journal.
-- Existing item arrays, instances, wallets and immutable receipts remain intact.
ALTER TABLE mare_game.game_inventory ADD COLUMN IF NOT EXISTS warehouse jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE mare_game.game_inventory DROP CONSTRAINT IF EXISTS game_inventory_inventory_check;
ALTER TABLE mare_game.game_inventory ADD CONSTRAINT game_inventory_inventory_check
 CHECK(jsonb_typeof(inventory)='array' AND jsonb_array_length(inventory)<=250);
ALTER TABLE mare_game.game_inventory DROP CONSTRAINT IF EXISTS game_inventory_warehouse_check;
ALTER TABLE mare_game.game_inventory ADD CONSTRAINT game_inventory_warehouse_check
 CHECK(jsonb_typeof(warehouse)='array' AND jsonb_array_length(warehouse)<=300);

ALTER TABLE mare_game.game_inventory_events DROP CONSTRAINT IF EXISTS game_inventory_events_action_check;
ALTER TABLE mare_game.game_inventory_events ADD CONSTRAINT game_inventory_events_action_check CHECK(action IN
 ('items.store','items.withdraw','items.sell-batch','items.lock-batch','items.initialize','items.equip','items.unequip','items.lock','items.sell','items.open-box','items.use-xp-boost','items.use-drop-boost','potions.buy','potions.use','forge.execute','combat.claim','battle.reward','battle.first','prison.claim','prison.reward','dungeon.battle','dungeon.claim','dungeon.craft','haki.unlock','haki.invest','mail.claim','mail.claim-all','swords.activate','talents.reset','attributes.reset','dailyLogin.claim'));

DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT UPDATE(warehouse) ON mare_game.game_inventory TO mare_runtime;
 END IF;
END $$;
