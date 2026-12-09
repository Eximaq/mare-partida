-- Captain-authorized name/flag edits share the existing command transaction
-- and Kairoseki debit. Keep the crew ID, tag and all progression intact.
CREATE OR REPLACE FUNCTION mare_game.keep_crew_identity() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.tag IS DISTINCT FROM NEW.tag THEN
    RAISE EXCEPTION 'crew_identity_immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
    GRANT UPDATE(name,name_key,flag) ON mare_game.crews TO mare_runtime;
  END IF;
END
$$;
