-- Keep historical lots and pay from the confirmed gross amount of each purchase.
CREATE TABLE IF NOT EXISTS mare_game.profession_lots (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 crew_id uuid NOT NULL REFERENCES mare_game.crews(id) ON DELETE CASCADE,
 product text NOT NULL,
 producer uuid REFERENCES mare_game.characters(id),
 request_id uuid,
 quantity integer NOT NULL CHECK(quantity>0),
 remaining integer NOT NULL CHECK(remaining>=0 AND remaining<=quantity),
 UNIQUE(producer,request_id)
);
CREATE INDEX IF NOT EXISTS profession_fifo ON mare_game.profession_lots(crew_id,product,id) WHERE remaining>0;
CREATE TABLE IF NOT EXISTS mare_game.profession_commissions (
 buyer uuid NOT NULL REFERENCES mare_game.characters(id),
 request_id uuid NOT NULL,
 producer uuid NOT NULL REFERENCES mare_game.characters(id),
 product text NOT NULL,
 amount bigint NOT NULL CHECK(amount>0),
 paid_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(buyer,request_id,producer),
 CHECK(producer<>buyer)
);
CREATE INDEX IF NOT EXISTS profession_payouts ON mare_game.profession_commissions(producer,paid_at DESC);

-- Balances without authors in an older installation never create a guessed beneficiary.
INSERT INTO mare_game.profession_lots(crew_id,product,quantity,remaining)
 SELECT crew_id,product,quantity,quantity FROM (
  SELECT crew_id,'meal:'||attribute||':'||power AS product,quantity FROM mare_game.crew_meals
  UNION ALL SELECT crew_id,'potion:'||kind||':'||tier,quantity FROM mare_game.crew_pharmacy
 ) legacy WHERE quantity>0 AND NOT EXISTS(
  SELECT FROM mare_game.profession_lots l WHERE l.crew_id=legacy.crew_id AND l.product=legacy.product);
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT SELECT,INSERT ON mare_game.profession_lots,mare_game.profession_commissions TO mare_runtime;
  GRANT UPDATE(remaining) ON mare_game.profession_lots TO mare_runtime;
 END IF;
END $$;
