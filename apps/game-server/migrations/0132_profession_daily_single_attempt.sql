-- Keep existing seeds and awarded XP. New attempts use version 2; each accepted
-- decision is appended once, so reopening a client cannot rewind the attempt.
ALTER TABLE mare_game.profession_daily_attempts DROP CONSTRAINT IF EXISTS profession_daily_attempts_version_check;
ALTER TABLE mare_game.profession_daily_attempts ADD CONSTRAINT profession_daily_attempts_version_check CHECK(version IN (1,2));

ALTER TABLE mare_game.profession_daily_claims ADD COLUMN IF NOT EXISTS outcome text NOT NULL DEFAULT 'complete';
ALTER TABLE mare_game.profession_daily_claims DROP CONSTRAINT IF EXISTS profession_daily_claims_outcome_check;
ALTER TABLE mare_game.profession_daily_claims ADD CONSTRAINT profession_daily_claims_outcome_check CHECK(outcome IN ('complete','failed','abandoned','expired'));
ALTER TABLE mare_game.profession_daily_claims DROP CONSTRAINT IF EXISTS profession_daily_claims_actions_check;
ALTER TABLE mare_game.profession_daily_claims ADD CONSTRAINT profession_daily_claims_actions_check CHECK(jsonb_typeof(actions)='array' AND jsonb_array_length(actions) BETWEEN 0 AND 256 AND octet_length(actions::text)<=65536);
-- A later authenticated command may settle unfinished work from its original day.
-- The character/day and attempt unique keys still prevent a second reward.
ALTER TABLE mare_game.profession_daily_claims DROP CONSTRAINT IF EXISTS profession_daily_claims_check;
ALTER TABLE mare_game.profession_daily_claims DROP CONSTRAINT IF EXISTS profession_daily_claims_claim_day_check;
ALTER TABLE mare_game.profession_daily_claims ADD CONSTRAINT profession_daily_claims_claim_day_check CHECK(day_key <= (claimed_at AT TIME ZONE 'UTC'-interval '3 hours')::date);
ALTER TABLE mare_game.profession_daily_claims DROP CONSTRAINT IF EXISTS profession_daily_claims_character_id_request_id_key;

CREATE TABLE IF NOT EXISTS mare_game.profession_daily_decisions (
 character_id uuid NOT NULL,
 day_key date NOT NULL,
 attempt_id uuid NOT NULL,
 profession text NOT NULL,
 sequence smallint NOT NULL CHECK(sequence BETWEEN 0 AND 255),
 action jsonb NOT NULL CHECK(jsonb_typeof(action)='object' AND octet_length(action::text)<=1024),
 request_id uuid NOT NULL,
 created_at timestamptz NOT NULL,
 PRIMARY KEY(attempt_id,sequence),
 UNIQUE(character_id,request_id),
 FOREIGN KEY(character_id,day_key,attempt_id,profession) REFERENCES mare_game.profession_daily_attempts(character_id,day_key,id,profession) ON DELETE RESTRICT ON UPDATE CASCADE,
 FOREIGN KEY(character_id,request_id) REFERENCES mare_game.character_commands(character_id,request_id) DEFERRABLE INITIALLY DEFERRED
);
REVOKE ALL ON mare_game.profession_daily_decisions FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT SELECT ON mare_game.profession_daily_decisions TO mare_runtime;
  GRANT INSERT(character_id,day_key,attempt_id,profession,sequence,action,request_id,created_at) ON mare_game.profession_daily_decisions TO mare_runtime;
  GRANT INSERT(outcome) ON mare_game.profession_daily_claims TO mare_runtime;
 END IF;
END $$;
