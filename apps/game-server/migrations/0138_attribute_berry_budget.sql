-- Existing builds keep every free point until their owner chooses a Berry budget.
ALTER TABLE mare_game.character_attribute_builds
 ADD COLUMN IF NOT EXISTS gold_budget bigint NOT NULL DEFAULT 0
 CHECK(gold_budget BETWEEN 0 AND 9007199254740991);
