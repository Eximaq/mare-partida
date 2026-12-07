ALTER TABLE mare_game.accounts
  ADD COLUMN referral_alias text
  CHECK (referral_alias ~ '^[A-Za-z0-9][A-Za-z0-9_-]{2,23}$');

CREATE UNIQUE INDEX account_referral_alias_unique
  ON mare_game.accounts (lower(referral_alias))
  WHERE referral_alias IS NOT NULL;
