-- Daily profession work is additional to weekly contracts. Existing XP and
-- weekly ledgers are preserved; neither reading nor migrating grants a reward.
CREATE TABLE mare_game.profession_daily_attempts (
 character_id uuid NOT NULL REFERENCES mare_game.character_professions(character_id) ON DELETE RESTRICT,
 day_key date NOT NULL,
 id uuid NOT NULL UNIQUE,
 profession text NOT NULL CHECK(profession IN ('doctor','command','cook','carpenter','navigator')),
 seed bigint NOT NULL CHECK(seed BETWEEN 0 AND 4294967295),
 version smallint NOT NULL CHECK(version=1),
 request_id uuid NOT NULL,
 started_at timestamptz NOT NULL,
 PRIMARY KEY(character_id,day_key),
 UNIQUE(character_id,request_id),
 UNIQUE(character_id,day_key,id,profession),
 CHECK(day_key=(started_at AT TIME ZONE 'UTC'-interval '3 hours')::date),
 FOREIGN KEY(character_id,request_id) REFERENCES mare_game.character_commands(character_id,request_id) DEFERRABLE INITIALLY DEFERRED
);
CREATE TABLE mare_game.profession_daily_claims (
 character_id uuid NOT NULL,
 day_key date NOT NULL,
 attempt_id uuid NOT NULL UNIQUE,
 profession text NOT NULL,
 request_id uuid NOT NULL,
 awarded_xp integer NOT NULL CHECK(awarded_xp BETWEEN 0 AND 50),
 score integer NOT NULL CHECK(score BETWEEN 0 AND 100),
 actions jsonb NOT NULL CHECK(jsonb_typeof(actions)='array' AND jsonb_array_length(actions) BETWEEN 1 AND 256 AND octet_length(actions::text)<=65536),
 claimed_at timestamptz NOT NULL,
 PRIMARY KEY(character_id,day_key),
 UNIQUE(character_id,request_id),
 CHECK(day_key=(claimed_at AT TIME ZONE 'UTC'-interval '3 hours')::date),
 FOREIGN KEY(character_id,day_key,attempt_id,profession) REFERENCES mare_game.profession_daily_attempts(character_id,day_key,id,profession) ON DELETE RESTRICT,
 FOREIGN KEY(character_id,request_id) REFERENCES mare_game.character_commands(character_id,request_id) DEFERRABLE INITIALLY DEFERRED
);
REVOKE ALL ON mare_game.profession_daily_attempts,mare_game.profession_daily_claims FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT SELECT ON mare_game.profession_daily_attempts,mare_game.profession_daily_claims TO mare_runtime;
  GRANT INSERT(character_id,day_key,id,profession,seed,version,request_id,started_at) ON mare_game.profession_daily_attempts TO mare_runtime;
  GRANT INSERT(character_id,day_key,attempt_id,profession,request_id,awarded_xp,score,actions,claimed_at) ON mare_game.profession_daily_claims TO mare_runtime;
 END IF;
END $$;
