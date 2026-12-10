-- Preserve all actions installed in this environment, including older receipts.
DO $stacks$
DECLARE current_rule text;
BEGIN
 SELECT pg_get_expr(conbin,conrelid) INTO STRICT current_rule
 FROM pg_constraint WHERE conrelid='mare_game.game_inventory_events'::regclass
 AND conname='game_inventory_events_action_check';
 IF position('items.split' in current_rule)>0 AND position('items.merge' in current_rule)>0 THEN RETURN; END IF;
 EXECUTE format('ALTER TABLE mare_game.game_inventory_events
  DROP CONSTRAINT game_inventory_events_action_check,
  ADD CONSTRAINT game_inventory_events_action_check CHECK ((%s) OR action IN (''items.split'',''items.merge'')) NOT VALID',current_rule);
END $stacks$;
ALTER TABLE mare_game.game_inventory_events VALIDATE CONSTRAINT game_inventory_events_action_check;
