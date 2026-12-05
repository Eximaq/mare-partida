-- Apply the new threshold to future qualifications. Existing qualification
-- timestamps, claim receipts and delivered rewards remain earned history.
CREATE OR REPLACE FUNCTION mare_game.qualify_referral() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  IF NEW.level >= 50 THEN
    UPDATE mare_game.account_referrals r SET qualified_at=statement_timestamp()
    FROM mare_game.characters c
    WHERE c.id=NEW.character_id AND r.invited_account_id=c.account_id AND r.qualified_at IS NULL;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS qualify_account_referral ON mare_game.character_progression;
CREATE TRIGGER qualify_account_referral
AFTER INSERT OR UPDATE OF level ON mare_game.character_progression
FOR EACH ROW WHEN (NEW.level >= 50) EXECUTE FUNCTION mare_game.qualify_referral();
REVOKE ALL ON FUNCTION mare_game.qualify_referral() FROM PUBLIC;
