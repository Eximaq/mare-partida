ALTER TABLE mare_game.accounts
  ADD COLUMN referral_code uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE;

CREATE TABLE mare_game.account_referrals (
  invited_account_id uuid PRIMARY KEY REFERENCES mare_game.accounts(id) ON DELETE RESTRICT,
  inviter_account_id uuid NOT NULL REFERENCES mare_game.accounts(id) ON DELETE RESTRICT,
  registered_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  qualified_at timestamptz,
  welcome_delivered_at timestamptz,
  CHECK (invited_account_id <> inviter_account_id)
);
CREATE INDEX account_referrals_inviter_idx ON mare_game.account_referrals(inviter_account_id);

CREATE TABLE mare_game.referral_claims (
  account_id uuid NOT NULL REFERENCES mare_game.accounts(id) ON DELETE RESTRICT,
  milestone smallint NOT NULL CHECK (milestone IN (5,10,20)),
  claimed_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (account_id,milestone)
);
REVOKE ALL ON mare_game.account_referrals,mare_game.referral_claims FROM PUBLIC;

-- The committed character level is the qualification source for every reward path.
CREATE FUNCTION mare_game.qualify_referral() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  IF NEW.level >= 20 THEN
    UPDATE mare_game.account_referrals r SET qualified_at=statement_timestamp()
    FROM mare_game.characters c
    WHERE c.id=NEW.character_id AND r.invited_account_id=c.account_id AND r.qualified_at IS NULL;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER qualify_account_referral
AFTER INSERT OR UPDATE OF level ON mare_game.character_progression
FOR EACH ROW WHEN (NEW.level >= 20) EXECUTE FUNCTION mare_game.qualify_referral();
REVOKE ALL ON FUNCTION mare_game.qualify_referral() FROM PUBLIC;

-- The runtime can grant these seven days only through the qualifying account's receipt.
CREATE FUNCTION mare_game.claim_referral_vip(owner_id uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  IF (SELECT count(*) FROM mare_game.account_referrals
      WHERE inviter_account_id=owner_id AND qualified_at IS NOT NULL) < 5 THEN
    RETURN 'referral_not_qualified';
  END IF;
  INSERT INTO mare_game.referral_claims(account_id,milestone) VALUES(owner_id,5)
  ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN 'referral_already_claimed'; END IF;
  INSERT INTO mare_game.account_kairoseki(account_id,balance,vip_until)
  VALUES(owner_id,0,statement_timestamp()+interval '168 hours')
  ON CONFLICT(account_id) DO UPDATE
  SET vip_until=greatest(account_kairoseki.vip_until,statement_timestamp())+interval '168 hours';
  RETURN 'ok';
END $$;
REVOKE ALL ON FUNCTION mare_game.claim_referral_vip(uuid) FROM PUBLIC;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
    GRANT SELECT ON mare_game.account_referrals,mare_game.referral_claims TO mare_runtime;
    GRANT INSERT (invited_account_id,inviter_account_id) ON mare_game.account_referrals TO mare_runtime;
    GRANT UPDATE (welcome_delivered_at) ON mare_game.account_referrals TO mare_runtime;
    GRANT INSERT (account_id,milestone) ON mare_game.referral_claims TO mare_runtime;
    GRANT EXECUTE ON FUNCTION mare_game.claim_referral_vip(uuid) TO mare_runtime;
  END IF;
END $$;
