CREATE TABLE mare_game.account_preferences (
  account_id uuid PRIMARY KEY REFERENCES mare_game.accounts(id) ON DELETE CASCADE,
  preferences jsonb NOT NULL CHECK (jsonb_typeof(preferences) = 'object')
);

REVOKE ALL ON mare_game.account_preferences FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mare_runtime') THEN
    GRANT SELECT, INSERT, UPDATE ON mare_game.account_preferences TO mare_runtime;
  END IF;
END $$;
