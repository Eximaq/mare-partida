ALTER TABLE mare_game.crews ADD COLUMN IF NOT EXISTS ship_appearance text NOT NULL DEFAULT 'classic'
  CHECK (ship_appearance IN ('classic','corsair','naval'));

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
    GRANT UPDATE(ship_appearance) ON mare_game.crews TO mare_runtime;
  END IF;
END $$;
