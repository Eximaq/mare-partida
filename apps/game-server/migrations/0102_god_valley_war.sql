-- Daily faction war. All writes are server-authoritative and share the ordinary
-- command transaction; one account may occupy only one slot in an edition.
CREATE TABLE mare_game.god_valley_events (
 id text PRIMARY KEY,
 edition_id text NOT NULL,
 room_index integer NOT NULL CHECK(room_index>0),
 state jsonb NOT NULL,
 tick_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK (jsonb_typeof(state)='object'),
 UNIQUE(edition_id,room_index),
 UNIQUE(id,edition_id)
);
CREATE INDEX god_valley_events_pending ON mare_game.god_valley_events(tick_at,id)
 WHERE state->>'phase' IN ('registration','active');
CREATE TABLE mare_game.god_valley_members (
 event_id text NOT NULL,
 edition_id text NOT NULL,
 character_id uuid NOT NULL REFERENCES mare_game.characters(id),
 account_id uuid NOT NULL REFERENCES mare_game.accounts(id),
 faction_id text NOT NULL CHECK (faction_id IN ('pirate','marine','revolutionary','government')),
 registered_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 last_seen timestamptz NOT NULL DEFAULT clock_timestamp(),
 left_at timestamptz,
 PRIMARY KEY(event_id,character_id),
 UNIQUE(edition_id,account_id),
 FOREIGN KEY(event_id,edition_id) REFERENCES mare_game.god_valley_events(id,edition_id)
);
CREATE INDEX god_valley_members_character ON mare_game.god_valley_members(character_id,event_id);
CREATE TABLE mare_game.god_valley_wallets (
 character_id uuid PRIMARY KEY REFERENCES mare_game.characters(id),
 balance integer NOT NULL DEFAULT 0 CHECK(balance>=0),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE mare_game.god_valley_rewards (
 event_id text NOT NULL,
 edition_id text NOT NULL,
 account_id uuid NOT NULL REFERENCES mare_game.accounts(id),
 character_id uuid NOT NULL REFERENCES mare_game.characters(id),
 coins integer NOT NULL CHECK(coins BETWEEN 0 AND 10),
 detail jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(event_id,character_id),
 UNIQUE(edition_id,account_id),
 FOREIGN KEY(event_id,edition_id) REFERENCES mare_game.god_valley_events(id,edition_id)
);
CREATE TABLE mare_game.god_valley_purchases (
 character_id uuid NOT NULL REFERENCES mare_game.characters(id),
 request_id uuid NOT NULL,
 branch text NOT NULL CHECK(branch IN ('armament','observation')),
 cost integer NOT NULL CHECK(cost=30),
 mail_id uuid NOT NULL REFERENCES mare_game.social_mail(id),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(character_id,request_id)
);
CREATE TABLE mare_game.god_valley_consumptions (
 event_id text NOT NULL REFERENCES mare_game.god_valley_events(id),
 character_id uuid NOT NULL REFERENCES mare_game.characters(id),
 step bigint NOT NULL,
 health integer NOT NULL CHECK(health>=0),
 energy integer NOT NULL CHECK(energy>=0),
 CHECK(health+energy>0),
 PRIMARY KEY(event_id,character_id,step)
);
REVOKE ALL ON mare_game.god_valley_events,mare_game.god_valley_members,
 mare_game.god_valley_wallets,mare_game.god_valley_rewards,mare_game.god_valley_purchases,
 mare_game.god_valley_consumptions FROM PUBLIC;
