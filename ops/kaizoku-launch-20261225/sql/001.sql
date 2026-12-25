BEGIN;
SET LOCAL lock_timeout='1s';
CREATE TABLE IF NOT EXISTS mare_game.launch_xp(
 character_id uuid PRIMARY KEY REFERENCES mare_game.characters(id) ON DELETE CASCADE,
 rest integer NOT NULL CHECK(rest BETWEEN 0 AND 999999)
);
CREATE TABLE IF NOT EXISTS mare_game.league_search(
 character_id uuid PRIMARY KEY REFERENCES mare_game.characters(id) ON DELETE CASCADE,
 power integer CHECK(power>0), refreshed timestamptz NOT NULL DEFAULT '-infinity'
);
CREATE INDEX IF NOT EXISTS league_search_pc ON mare_game.league_search(power,character_id);
CREATE INDEX IF NOT EXISTS league_search_age ON mare_game.league_search(refreshed,character_id);
CREATE OR REPLACE FUNCTION mare_game.launch_level() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.level>=50 THEN
 INSERT INTO mare_game.league_search(character_id) VALUES(NEW.character_id) ON CONFLICT DO NOTHING;
 ELSE
 DELETE FROM mare_game.league_search WHERE character_id=NEW.character_id;
 END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER launch_level AFTER INSERT OR UPDATE OF level ON mare_game.character_progression
 FOR EACH ROW EXECUTE FUNCTION mare_game.launch_level();
INSERT INTO mare_game.league_search(character_id) SELECT character_id FROM mare_game.character_progression WHERE level>=50 ON CONFLICT DO NOTHING;
ALTER TABLE mare_game.coliseu_opponent_halls ADD COLUMN IF NOT EXISTS build_keys jsonb NOT NULL DEFAULT '{}';
CREATE INDEX IF NOT EXISTS launch_season_pc ON mare_game.coliseu_matches(challenger_id,season_id,points_after DESC);
CREATE TABLE IF NOT EXISTS mare_game.launch_rights(
 account_id uuid NOT NULL REFERENCES mare_game.accounts(id),
 code text NOT NULL CHECK(length(code) between 1 and 96),
 kind text NOT NULL CHECK(kind IN ('cosmetic','badge','banner','frame','title','skin','credit','vip','emote')),
 label text NOT NULL CHECK(length(label) BETWEEN 1 AND 96),
 qty integer NOT NULL DEFAULT 1 CHECK(qty>0 AND (kind IN ('credit','vip') OR qty=1)),
 evidence text NOT NULL CHECK(length(evidence)>0), mail_id uuid UNIQUE REFERENCES mare_game.social_mail(id) ON DELETE SET NULL,
 claimed_at timestamptz, PRIMARY KEY(account_id,code)
);
REVOKE ALL ON mare_game.launch_rights FROM PUBLIC;
COMMIT;
