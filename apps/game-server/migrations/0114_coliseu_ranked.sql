-- Independent automatic PvP snapshots; no changes to exploration saves or item IDs.
CREATE TABLE mare_game.coliseu_settings (
 id boolean PRIMARY KEY DEFAULT true CHECK(id),
 season_anchor timestamptz NOT NULL DEFAULT '2026-12-06T03:00:00Z',
 season_days integer NOT NULL DEFAULT 56 CHECK(season_days BETWEEN 1 AND 365)
);
INSERT INTO mare_game.coliseu_settings(id) VALUES(true);
CREATE TABLE mare_game.coliseu_seasons (
 id text PRIMARY KEY CHECK(id ~ '^coliseu-[1-9][0-9]{0,6}$'),
 number integer UNIQUE NOT NULL CHECK(number>0),
 starts_at timestamptz NOT NULL,
 ends_at timestamptz NOT NULL CHECK(ends_at>starts_at)
);
CREATE TABLE mare_game.coliseu_entries (
 season_id text NOT NULL REFERENCES mare_game.coliseu_seasons(id) ON DELETE RESTRICT,
 character_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE RESTRICT,
 points bigint NOT NULL DEFAULT 0 CHECK(points BETWEEN 0 AND 9007199254740991),
 wins integer NOT NULL DEFAULT 0 CHECK(wins>=0),
 losses integer NOT NULL DEFAULT 0 CHECK(losses>=0),
 draws integer NOT NULL DEFAULT 0 CHECK(draws>=0),
 public_profile jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(public_profile)='object' AND octet_length(public_profile::text)<=131072),
 updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 PRIMARY KEY(season_id,character_id)
);
CREATE INDEX coliseu_ranking ON mare_game.coliseu_entries(season_id,points DESC,wins DESC,updated_at,character_id);
CREATE TABLE mare_game.coliseu_daily (
 character_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE RESTRICT,
 day date NOT NULL,
 used integer NOT NULL DEFAULT 0 CHECK(used BETWEEN 0 AND 10),
 PRIMARY KEY(character_id,day)
);
CREATE TABLE mare_game.coliseu_matches (
 id uuid PRIMARY KEY,
 season_id text NOT NULL REFERENCES mare_game.coliseu_seasons(id) ON DELETE RESTRICT,
 challenger_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE RESTRICT,
 defender_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE RESTRICT,
 request_id uuid NOT NULL,
 day date NOT NULL,
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 active_until timestamptz NOT NULL,
 duration_ms integer NOT NULL CHECK(duration_ms BETWEEN 0 AND 90000),
 result text NOT NULL CHECK(result IN ('win','loss','draw')),
 points_before bigint NOT NULL CHECK(points_before BETWEEN 0 AND 9007199254740991),
 points_after bigint NOT NULL CHECK(points_after BETWEEN 0 AND 9007199254740991),
 point_delta integer NOT NULL CHECK(point_delta BETWEEN -10 AND 10 AND points_after=points_before+point_delta),
 opponent jsonb NOT NULL CHECK(jsonb_typeof(opponent)='object' AND octet_length(opponent::text)<=131072),
 replay jsonb NOT NULL CHECK(jsonb_typeof(replay)='object' AND octet_length(replay::text)<=8388608),
 CHECK(challenger_id<>defender_id),
 UNIQUE(challenger_id,request_id),
 FOREIGN KEY(challenger_id,request_id) REFERENCES mare_game.character_commands(character_id,request_id) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX coliseu_match_history ON mare_game.coliseu_matches(challenger_id,created_at DESC,id DESC);
CREATE INDEX coliseu_active_matches ON mare_game.coliseu_matches(challenger_id,active_until DESC);
CREATE TABLE mare_game.coliseu_reward_claims (
 season_id text NOT NULL,
 character_id uuid NOT NULL,
 request_id uuid NOT NULL,
 final_points bigint NOT NULL CHECK(final_points BETWEEN 0 AND 9007199254740991),
 elo_id text NOT NULL CHECK(elo_id IN ('bronze','prata','ouro','platina','diamante','mestre','lenda')),
 berry integer NOT NULL CHECK(berry>0),
 gold_before bigint NOT NULL CHECK(gold_before>=0),
 gold_after bigint NOT NULL CHECK(gold_after=gold_before+berry),
 title_id text,
 -- Entitlement is retained while the owner leaves the three skins pending.
 skin_pending boolean NOT NULL DEFAULT false,
 claimed_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 PRIMARY KEY(season_id,character_id),
 UNIQUE(character_id,request_id),
 FOREIGN KEY(season_id,character_id) REFERENCES mare_game.coliseu_entries(season_id,character_id) ON DELETE RESTRICT,
 FOREIGN KEY(character_id,request_id) REFERENCES mare_game.character_commands(character_id,request_id) DEFERRABLE INITIALLY DEFERRED
);
REVOKE ALL ON mare_game.coliseu_settings,mare_game.coliseu_seasons,mare_game.coliseu_entries,mare_game.coliseu_daily,mare_game.coliseu_matches,mare_game.coliseu_reward_claims FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT SELECT ON mare_game.coliseu_settings,mare_game.coliseu_seasons,mare_game.coliseu_entries,mare_game.coliseu_daily,mare_game.coliseu_matches,mare_game.coliseu_reward_claims TO mare_runtime;
  GRANT INSERT ON mare_game.coliseu_seasons,mare_game.coliseu_entries,mare_game.coliseu_daily,mare_game.coliseu_matches,mare_game.coliseu_reward_claims TO mare_runtime;
  GRANT UPDATE(points,wins,losses,draws,public_profile,updated_at) ON mare_game.coliseu_entries TO mare_runtime;
  GRANT UPDATE(used) ON mare_game.coliseu_daily TO mare_runtime;
  GRANT SELECT,INSERT ON mare_game.character_special_titles TO mare_runtime;
 END IF;
END $$;
