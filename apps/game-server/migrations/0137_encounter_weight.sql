-- Immutable per-fight receipt. The latest row is also the pity checkpoint.
CREATE TABLE IF NOT EXISTS mare_game.encounter_weight (
 character_id uuid NOT NULL REFERENCES mare_game.characters(id),
 family text NOT NULL CHECK(family IN ('weekly','swords','chronicles')),
 encounter_id uuid NOT NULL,
 points integer NOT NULL CHECK(points>=0),
 rare text,
 remaining integer NOT NULL CHECK(remaining BETWEEN 0 AND points),
 pity smallint NOT NULL CHECK(pity BETWEEN 0 AND 20),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(character_id,family,encounter_id)
);
CREATE INDEX IF NOT EXISTS encounter_weight_latest ON mare_game.encounter_weight(character_id,family,created_at DESC);
REVOKE ALL ON mare_game.encounter_weight FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT SELECT,INSERT ON mare_game.encounter_weight TO mare_runtime;
 END IF;
END $$;
