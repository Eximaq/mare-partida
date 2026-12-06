ALTER TABLE mare_game.accounts
  DROP CONSTRAINT accounts_referral_alias_check,
  ADD CONSTRAINT accounts_referral_alias_length_check
    CHECK (char_length(referral_alias) BETWEEN 1 AND 73);

CREATE FUNCTION mare_game.reserve_character_referral_alias(owner_id uuid, nickname text)
RETURNS void LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  preferred text := normalize(btrim(nickname));
  conflicting_index text;
BEGIN
  -- Keep 32 hexadecimal characters reserved for existing referral codes.
  IF preferred !~* '^[a-f0-9]{32}$' THEN
    BEGIN
      UPDATE mare_game.accounts SET referral_alias = preferred
      WHERE id = owner_id AND referral_alias IS NULL;
      RETURN;
    EXCEPTION WHEN unique_violation THEN
      GET STACKED DIAGNOSTICS conflicting_index = CONSTRAINT_NAME;
      IF conflicting_index <> 'account_referral_alias_unique' THEN
        RAISE;
      END IF;
    END;
  END IF;

  UPDATE mare_game.accounts
  SET referral_alias = preferred || '~' || replace(referral_code::text, '-', '')
  WHERE id = owner_id AND referral_alias IS NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION mare_game.reserve_character_referral_alias(uuid, text) FROM PUBLIC;

CREATE FUNCTION mare_game.reserve_referral_alias_on_character_creation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  PERFORM mare_game.reserve_character_referral_alias(NEW.account_id, NEW.name);
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION mare_game.reserve_referral_alias_on_character_creation() FROM PUBLIC;

CREATE TRIGGER reserve_referral_alias_on_character_creation
AFTER INSERT ON mare_game.characters
FOR EACH ROW EXECUTE FUNCTION mare_game.reserve_referral_alias_on_character_creation();

DO $$
DECLARE
  character_row record;
BEGIN
  FOR character_row IN
    SELECT c.account_id, c.name
    FROM mare_game.characters c
    JOIN mare_game.accounts a ON a.id = c.account_id
    WHERE a.referral_alias IS NULL
    ORDER BY c.created_at, c.id
  LOOP
    PERFORM mare_game.reserve_character_referral_alias(character_row.account_id, character_row.name);
  END LOOP;
END;
$$;
