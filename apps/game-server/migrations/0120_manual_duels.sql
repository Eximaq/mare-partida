-- Consensual manual PvP uses private rooms. It does not award currency or elo.
CREATE TABLE mare_game.duel_matches (
 id uuid PRIMARY KEY,
 challenger_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE RESTRICT,
 opponent_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE RESTRICT,
 state jsonb NOT NULL CHECK(jsonb_typeof(state)='object' AND octet_length(state::text)<=8388608),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 tick_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 ended_at timestamptz,
 CHECK(challenger_id<>opponent_id)
);
CREATE INDEX duel_pending_ticks ON mare_game.duel_matches(tick_at,id) WHERE ended_at IS NULL;
CREATE INDEX duel_challenger_history ON mare_game.duel_matches(challenger_id,created_at DESC);
CREATE INDEX duel_opponent_history ON mare_game.duel_matches(opponent_id,created_at DESC);
CREATE TABLE mare_game.duel_invites (
 id uuid PRIMARY KEY,
 sender_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE RESTRICT,
 target_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE RESTRICT,
 request_id uuid NOT NULL,
 rules jsonb NOT NULL CHECK(jsonb_typeof(rules)='object' AND rules ?& ARRAY['allowPotions','allowAkuma']
  AND rules-ARRAY['allowPotions','allowAkuma']='{}'::jsonb
  AND jsonb_typeof(rules->'allowPotions')='boolean' AND jsonb_typeof(rules->'allowAkuma')='boolean'),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined','cancelled','expired')),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 expires_at timestamptz NOT NULL,
 match_id uuid REFERENCES mare_game.duel_matches(id) ON DELETE RESTRICT,
 CHECK(sender_id<>target_id AND expires_at>created_at),
 UNIQUE(sender_id,request_id),
 FOREIGN KEY(sender_id,request_id) REFERENCES mare_game.character_commands(character_id,request_id) DEFERRABLE INITIALLY DEFERRED
);
CREATE UNIQUE INDEX duel_pending_pair ON mare_game.duel_invites(sender_id,target_id) WHERE status='pending';
CREATE INDEX duel_invite_inbox ON mare_game.duel_invites(target_id,expires_at) WHERE status='pending';
CREATE INDEX duel_invite_rate ON mare_game.duel_invites(sender_id,created_at DESC);
-- The primary key reserves each participant before either transfer happens.
CREATE TABLE mare_game.duel_members (
 character_id uuid PRIMARY KEY REFERENCES mare_game.characters(id) ON DELETE RESTRICT,
 match_id uuid NOT NULL REFERENCES mare_game.duel_matches(id) ON DELETE RESTRICT,
 last_seen timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE INDEX duel_member_room ON mare_game.duel_members(match_id);
CREATE TABLE mare_game.duel_consumptions (
 match_id uuid NOT NULL REFERENCES mare_game.duel_matches(id) ON DELETE RESTRICT,
 character_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE RESTRICT,
 seq bigint NOT NULL CHECK(seq>0),
 health integer NOT NULL CHECK(health>=0),
 energy integer NOT NULL CHECK(energy>=0),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 CHECK(health+energy>0),
 PRIMARY KEY(match_id,character_id,seq)
);
REVOKE ALL ON mare_game.duel_matches,mare_game.duel_invites,mare_game.duel_members,mare_game.duel_consumptions FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT SELECT,INSERT ON mare_game.duel_matches,mare_game.duel_invites,mare_game.duel_members,mare_game.duel_consumptions TO mare_runtime;
  GRANT UPDATE(state,tick_at,updated_at,ended_at) ON mare_game.duel_matches TO mare_runtime;
  GRANT UPDATE(status,match_id) ON mare_game.duel_invites TO mare_runtime;
  GRANT UPDATE(last_seen),DELETE ON mare_game.duel_members TO mare_runtime;
 END IF;
END $$;
