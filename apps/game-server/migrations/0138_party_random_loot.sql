-- Existing parties retain their chosen recipient or the default killer.
ALTER TABLE mare_game.parties
 ADD COLUMN IF NOT EXISTS random_loot boolean NOT NULL DEFAULT false
 CONSTRAINT party_loot_choice CHECK (NOT random_loot OR loot_member_id IS NULL);

DO $$
BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT SELECT(random_loot), UPDATE(random_loot) ON mare_game.parties TO mare_runtime;
 END IF;
END
$$;
