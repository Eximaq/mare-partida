-- The pending instruction lives in game_inventory.services. Existing professions
-- and weekly ledgers are untouched until a purchased change reaches rollover.
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT UPDATE (profession,chosen_at) ON mare_game.character_professions TO mare_runtime;
 END IF;
END $$;
