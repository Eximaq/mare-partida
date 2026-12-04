-- Collective prestige is independent of ship XP and individual progression.
CREATE TABLE IF NOT EXISTS mare_game.crew_elo_totals (
  crew_id uuid PRIMARY KEY REFERENCES mare_game.crews(id),
  points bigint NOT NULL DEFAULT 0 CHECK (points BETWEEN 0 AND 9007199254740991),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE IF NOT EXISTS mare_game.crew_elo_ledger (
  crew_id uuid NOT NULL REFERENCES mare_game.crew_elo_totals(crew_id),
  kind text NOT NULL CHECK (kind IN ('participation','victory','conquest','final_control','mission')),
  scope_id text NOT NULL CHECK (char_length(scope_id)<=200),
  source_id text NOT NULL CHECK (char_length(source_id) BETWEEN 1 AND 200),
  edition_id text,
  opponent_id uuid,
  week_start date NOT NULL,
  points integer NOT NULL CHECK (points BETWEEN 0 AND 150),
  occurred_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (crew_id,kind,scope_id,source_id),
  CHECK ((kind='mission' AND scope_id='' AND edition_id IS NULL) OR
    (kind<>'mission' AND edition_id IS NOT NULL AND scope_id=edition_id AND char_length(edition_id) BETWEEN 1 AND 200)),
  CHECK ((kind='victory')=(opponent_id IS NOT NULL)),
  CHECK (opponent_id IS NULL OR opponent_id<>crew_id)
);
CREATE INDEX IF NOT EXISTS crew_elo_mission_quota ON mare_game.crew_elo_ledger(crew_id,week_start) WHERE kind='mission';
CREATE INDEX IF NOT EXISTS crew_elo_war_quota ON mare_game.crew_elo_ledger(crew_id,edition_id,kind,opponent_id) WHERE points>0;
CREATE INDEX IF NOT EXISTS crew_elo_ranking ON mare_game.crew_elo_totals(points DESC,crew_id);

-- Precreate totals so battle credits never need to lock crews for a new FK.
-- Membership mutations can already hold crew -> war locks; war -> crew would deadlock.
INSERT INTO mare_game.crew_elo_totals(crew_id) SELECT id FROM mare_game.crews ON CONFLICT DO NOTHING;
CREATE OR REPLACE FUNCTION mare_game.initialize_crew_elo() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO mare_game.crew_elo_totals(crew_id) VALUES(NEW.id) ON CONFLICT DO NOTHING;
  RETURN NEW;
END
$$;
DROP TRIGGER IF EXISTS initialize_crew_elo ON mare_game.crews;
CREATE TRIGGER initialize_crew_elo AFTER INSERT ON mare_game.crews
FOR EACH ROW EXECUTE FUNCTION mare_game.initialize_crew_elo();

REVOKE ALL ON mare_game.crew_elo_totals,mare_game.crew_elo_ledger FROM PUBLIC;
REVOKE ALL ON FUNCTION mare_game.initialize_crew_elo() FROM PUBLIC;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT SELECT,INSERT ON mare_game.crew_elo_totals TO mare_runtime;
  GRANT UPDATE(points,updated_at) ON mare_game.crew_elo_totals TO mare_runtime;
  GRANT SELECT,INSERT ON mare_game.crew_elo_ledger TO mare_runtime;
END IF; END $$;
