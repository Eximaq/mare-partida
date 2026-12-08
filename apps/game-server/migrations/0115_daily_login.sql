-- Attendance is counted by authenticated server heartbeats, never client durations.
-- Existing characters receive neither retroactive hours nor automatic rewards.
CREATE TABLE mare_game.daily_login_presence (
 character_id uuid PRIMARY KEY REFERENCES mare_game.characters(id) ON DELETE RESTRICT,
 control_epoch bigint NOT NULL CHECK(control_epoch BETWEEN 1 AND 9007199254740991),
 seen_at timestamptz NOT NULL
);
CREATE TABLE mare_game.daily_login_days (
 character_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE RESTRICT,
 day_key date NOT NULL,
 played_ms integer NOT NULL CHECK(played_ms BETWEEN 0 AND 10800000),
 PRIMARY KEY(character_id,day_key)
);
CREATE TABLE mare_game.daily_login_claims (
 character_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE RESTRICT,
 day_key date NOT NULL,
 week_key date NOT NULL,
 day_number integer NOT NULL CHECK(day_number BETWEEN 1 AND 7),
 request_id uuid NOT NULL,
 item_id text NOT NULL CHECK(length(item_id) BETWEEN 1 AND 80),
 reward jsonb NOT NULL CHECK(jsonb_typeof(reward)='object' AND octet_length(reward::text)<=2048),
 claimed_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 PRIMARY KEY(character_id,day_key),
 UNIQUE(character_id,request_id),
 CHECK(EXTRACT(ISODOW FROM day_key)=day_number),
 CHECK(week_key=day_key-(day_number-1)),
 FOREIGN KEY(character_id,request_id) REFERENCES mare_game.character_commands(character_id,request_id) DEFERRABLE INITIALLY DEFERRED
);
REVOKE ALL ON mare_game.daily_login_presence,mare_game.daily_login_days,mare_game.daily_login_claims FROM PUBLIC;

ALTER TABLE mare_game.game_inventory_events DROP CONSTRAINT game_inventory_events_action_check;
ALTER TABLE mare_game.game_inventory_events ADD CONSTRAINT game_inventory_events_action_check CHECK(action IN
 ('items.sell-batch','items.lock-batch','items.initialize','items.equip','items.unequip','items.lock','items.sell','items.open-box','items.use-xp-boost','items.use-drop-boost','potions.buy','potions.use','forge.execute','combat.claim','battle.reward','battle.first','prison.claim','prison.reward','dungeon.battle','dungeon.claim','dungeon.craft','haki.unlock','haki.invest','mail.claim','mail.claim-all','swords.activate','talents.reset','attributes.reset','dailyLogin.claim'));

DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT SELECT ON mare_game.daily_login_presence,mare_game.daily_login_days,mare_game.daily_login_claims TO mare_runtime;
  GRANT INSERT(character_id,control_epoch,seen_at),UPDATE(control_epoch,seen_at) ON mare_game.daily_login_presence TO mare_runtime;
  GRANT INSERT(character_id,day_key,played_ms),UPDATE(played_ms) ON mare_game.daily_login_days TO mare_runtime;
  GRANT INSERT(character_id,day_key,week_key,day_number,request_id,item_id,reward) ON mare_game.daily_login_claims TO mare_runtime;
 END IF;
END $$;
