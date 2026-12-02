CREATE TYPE mare_game.staff_rank AS ENUM ('MOD', 'ADM', 'DEV');

CREATE TABLE mare_game.account_staff_roles (
  account_id uuid PRIMARY KEY REFERENCES mare_game.accounts(id) ON DELETE CASCADE,
  rank mare_game.staff_rank NOT NULL
);
REVOKE ALL ON mare_game.account_staff_roles FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mare_runtime') THEN
    REVOKE ALL ON mare_game.account_staff_roles FROM mare_runtime;
    GRANT SELECT ON mare_game.account_staff_roles TO mare_runtime;
  END IF;
END $$;
