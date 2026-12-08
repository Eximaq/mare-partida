CREATE TABLE mare_game.extra_event_windows (
  kind text NOT NULL CHECK (kind IN ('god-valley','kingdom-war')),
  edition_day date NOT NULL,
  request_id uuid NOT NULL UNIQUE,
  opens_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL CHECK (ends_at > opens_at),
  timing jsonb NOT NULL CHECK (jsonb_typeof(timing)='object'),
  PRIMARY KEY (kind, edition_day)
);
CREATE INDEX extra_event_windows_active ON mare_game.extra_event_windows(kind, ends_at, opens_at);
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
    GRANT SELECT, INSERT ON mare_game.extra_event_windows TO mare_runtime;
  END IF;
END $$;
