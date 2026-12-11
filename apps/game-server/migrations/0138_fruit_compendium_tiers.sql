-- Existing base registrations are immutable and remain Tier 1 by default.
-- Higher compendium milestones are permanent, independently of current copies.
CREATE TABLE mare_game.fruit_compendium_tiers (
 character_id uuid NOT NULL,
 fruit_id text NOT NULL CHECK(fruit_id ~ '^akuma_[a-z_]{1,50}$'),
 tier smallint NOT NULL CHECK(tier BETWEEN 2 AND 5),
 last_request_id uuid NOT NULL,
 last_version_before bigint NOT NULL CHECK(last_version_before BETWEEN 0 AND 9007199254740990),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(character_id,fruit_id),
 UNIQUE(character_id,last_request_id),
 UNIQUE(character_id,last_version_before),
 FOREIGN KEY(character_id,fruit_id) REFERENCES mare_game.fruit_registrations(character_id,fruit_id) ON DELETE RESTRICT,
 FOREIGN KEY(character_id,last_request_id) REFERENCES mare_game.character_commands(character_id,request_id) DEFERRABLE INITIALLY DEFERRED
);
REVOKE ALL ON mare_game.fruit_compendium_tiers FROM PUBLIC;

DO $grants$
BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT SELECT ON mare_game.fruit_compendium_tiers TO mare_runtime;
  GRANT INSERT(character_id,fruit_id,tier,last_request_id,last_version_before),
   UPDATE(tier,last_request_id,last_version_before,updated_at) ON mare_game.fruit_compendium_tiers TO mare_runtime;
 END IF;
END $grants$;
