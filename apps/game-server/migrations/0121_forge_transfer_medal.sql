-- Medal purchases share inventory versioning, the immutable journal and command
-- receipts. The catalog entry is appended; existing equipment/save IDs stay put.
ALTER TABLE mare_game.game_inventory_events DROP CONSTRAINT IF EXISTS game_inventory_events_action_check;
ALTER TABLE mare_game.game_inventory_events ADD CONSTRAINT game_inventory_events_action_check CHECK(action IN
 ('items.buy-transfer-medal','items.store','items.withdraw','items.sell-batch','items.lock-batch','items.initialize','items.equip','items.unequip','items.lock','items.sell','items.open-box','items.use-xp-boost','items.use-drop-boost','potions.buy','potions.use','forge.execute','combat.claim','battle.reward','battle.first','prison.claim','prison.reward','dungeon.battle','dungeon.claim','dungeon.craft','haki.unlock','haki.invest','mail.claim','mail.claim-all','swords.activate','talents.reset','attributes.reset','dailyLogin.claim'));
