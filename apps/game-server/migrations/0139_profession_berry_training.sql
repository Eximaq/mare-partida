-- Preserve every earned professional level once. Subsequent XP accrues without
-- granting a new benefit until the character explicitly pays for training.
DO $$
BEGIN
 IF NOT EXISTS (
  SELECT 1 FROM information_schema.columns
  WHERE table_schema='mare_game' AND table_name='character_professions' AND column_name='trained_level'
 ) THEN
  ALTER TABLE mare_game.character_professions
   ADD COLUMN trained_level smallint NOT NULL DEFAULT 1 CHECK(trained_level BETWEEN 1 AND 10);
  UPDATE mare_game.character_professions SET trained_level=CASE
   WHEN experience>=10800 THEN 10 WHEN experience>=8800 THEN 9
   WHEN experience>=7000 THEN 8 WHEN experience>=5400 THEN 7
   WHEN experience>=4000 THEN 6 WHEN experience>=2800 THEN 5
   WHEN experience>=1800 THEN 4 WHEN experience>=1000 THEN 3
   WHEN experience>=400 THEN 2 ELSE 1 END;
 END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT UPDATE(trained_level) ON mare_game.character_professions TO mare_runtime;
 END IF;
END $$;
