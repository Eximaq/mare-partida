CREATE TABLE mare_game.economy_developers (
  account_id uuid PRIMARY KEY REFERENCES mare_game.accounts(id) ON DELETE RESTRICT
);
CREATE TABLE mare_game.referral_creators (
  account_id uuid PRIMARY KEY REFERENCES mare_game.accounts(id) ON DELETE RESTRICT,
  changed_by uuid NOT NULL REFERENCES mare_game.accounts(id) ON DELETE RESTRICT,
  changed_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE TABLE mare_game.referral_commissions (
  invited_account_id uuid PRIMARY KEY REFERENCES mare_game.account_referrals(invited_account_id) ON DELETE RESTRICT,
  inviter_account_id uuid NOT NULL REFERENCES mare_game.accounts(id) ON DELETE RESTRICT,
  order_id text NOT NULL UNIQUE,
  confirmed_at timestamptz NOT NULL,
  paid_minor bigint NOT NULL CHECK (paid_minor > 0),
  rate_percent smallint NOT NULL CHECK (rate_percent IN (10,30)),
  refunded_minor bigint NOT NULL CHECK (refunded_minor BETWEEN 0 AND paid_minor),
  commission_minor bigint NOT NULL CHECK (commission_minor >= 0),
  checked_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  settled_minor bigint CHECK (settled_minor > 0),
  settled_by uuid REFERENCES mare_game.accounts(id) ON DELETE RESTRICT,
  settled_at timestamptz,
  CHECK ((settled_at IS NULL) = (settled_minor IS NULL) AND (settled_at IS NULL) = (settled_by IS NULL))
);
CREATE INDEX referral_commissions_by_inviter ON mare_game.referral_commissions(inviter_account_id);
REVOKE ALL ON mare_game.economy_developers,mare_game.referral_creators,mare_game.referral_commissions FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
    GRANT SELECT ON mare_game.economy_developers,mare_game.referral_creators,mare_game.referral_commissions TO mare_runtime;
    GRANT INSERT,DELETE ON mare_game.referral_creators TO mare_runtime;
    GRANT INSERT ON mare_game.referral_commissions TO mare_runtime;
    GRANT UPDATE (refunded_minor,commission_minor,checked_at,settled_minor,settled_by,settled_at)
      ON mare_game.referral_commissions TO mare_runtime;
  END IF;
END $$;
