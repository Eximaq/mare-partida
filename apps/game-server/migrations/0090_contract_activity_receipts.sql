CREATE TABLE mare_game.contract_activity_receipts (
 character_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK (kind IN ('impel','dungeon','upgrade','dismantle','pearls','repair','party','admiral','swords')),
 source_id uuid NOT NULL,
 PRIMARY KEY (character_id, kind, source_id)
);

DO $$
BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT SELECT, INSERT ON mare_game.contract_activity_receipts TO mare_runtime;
 END IF;
END $$;
