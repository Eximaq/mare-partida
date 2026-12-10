-- One stable selection per character and daily attempt. Refreshing the hall
-- cannot reroll opponents, and a challenge must reference an issued hall.
CREATE TABLE mare_game.coliseu_opponent_halls (
 character_id uuid PRIMARY KEY REFERENCES mare_game.characters(id) ON DELETE RESTRICT,
 id uuid NOT NULL UNIQUE,
 season_id text NOT NULL REFERENCES mare_game.coliseu_seasons(id) ON DELETE RESTRICT,
 day date NOT NULL,
 attempt integer NOT NULL CHECK(attempt BETWEEN 0 AND 10),
 opponent_ids uuid[] NOT NULL CHECK(cardinality(opponent_ids)<=5 AND array_position(opponent_ids,NULL) IS NULL),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 CHECK(character_id<>ALL(opponent_ids))
);
REVOKE ALL ON mare_game.coliseu_opponent_halls FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT SELECT,INSERT ON mare_game.coliseu_opponent_halls TO mare_runtime;
  GRANT UPDATE(id,season_id,day,attempt,opponent_ids,created_at) ON mare_game.coliseu_opponent_halls TO mare_runtime;
 END IF;
END $$;
