CREATE TABLE mare_game.kingdom_war_editions (
    id date PRIMARY KEY,
    state jsonb NOT NULL CHECK (jsonb_typeof(state) = 'object'),
    updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE mare_game.kingdom_war_attendance (
    edition_id date NOT NULL,
    character_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE CASCADE,
    control_epoch bigint NOT NULL,
    seen_at timestamptz NOT NULL,
    PRIMARY KEY (edition_id, character_id)
);
CREATE TABLE mare_game.kingdom_war_departures (
    character_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE CASCADE,
    crew_id uuid NOT NULL,
    joined_at timestamptz NOT NULL,
    departed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (character_id, crew_id, joined_at)
);

CREATE TABLE mare_game.kingdom_war_grants (
    edition_id date NOT NULL REFERENCES mare_game.kingdom_war_editions(id),
    character_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE CASCADE,
    crew_id uuid NOT NULL,
    joined_at timestamptz NOT NULL,
    starts_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL CHECK (expires_at > starts_at),
    revoked_at timestamptz,
    benefits jsonb NOT NULL CHECK (jsonb_typeof(benefits) = 'object'),
    credited_hours integer NOT NULL DEFAULT 0 CHECK (credited_hours >= 0),
    PRIMARY KEY (edition_id, character_id)
);
CREATE INDEX kingdom_war_grants_character ON mare_game.kingdom_war_grants(character_id, starts_at DESC);

-- A departure is irreversible for that edition, including a later rejoin.
CREATE FUNCTION mare_game.revoke_kingdom_war_grants() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS(SELECT 1 FROM mare_game.characters WHERE id=OLD.character_id) THEN
      INSERT INTO mare_game.kingdom_war_departures(character_id,crew_id,joined_at)
        VALUES(OLD.character_id,OLD.crew_id,OLD.joined_at) ON CONFLICT DO NOTHING;
    END IF;
    UPDATE mare_game.kingdom_war_grants SET revoked_at=clock_timestamp()
      WHERE character_id=OLD.character_id AND crew_id=OLD.crew_id AND joined_at=OLD.joined_at
        AND revoked_at IS NULL AND expires_at>clock_timestamp();
    RETURN OLD;
END $$;
CREATE TRIGGER kingdom_war_membership_departure AFTER DELETE ON mare_game.crew_members
    FOR EACH ROW EXECUTE FUNCTION mare_game.revoke_kingdom_war_grants();

REVOKE ALL ON mare_game.kingdom_war_editions,mare_game.kingdom_war_attendance,
    mare_game.kingdom_war_departures,mare_game.kingdom_war_grants FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
    GRANT SELECT, INSERT ON mare_game.kingdom_war_editions,mare_game.kingdom_war_attendance,
      mare_game.kingdom_war_departures,mare_game.kingdom_war_grants TO mare_runtime;
    GRANT UPDATE(state,updated_at) ON mare_game.kingdom_war_editions TO mare_runtime;
    GRANT UPDATE(seen_at,control_epoch) ON mare_game.kingdom_war_attendance TO mare_runtime;
    GRANT UPDATE(revoked_at,credited_hours) ON mare_game.kingdom_war_grants TO mare_runtime;
  END IF;
END $$;
