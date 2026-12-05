CREATE TABLE mare_game.savings_lots (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES mare_game.accounts(id) ON DELETE RESTRICT,
  active numeric NOT NULL CHECK (active>0),
  next_interest_at timestamptz NOT NULL
);
CREATE INDEX savings_lots_fifo ON mare_game.savings_lots(account_id,id);
CREATE INDEX savings_interest_due ON mare_game.savings_lots(next_interest_at,account_id);
CREATE TABLE mare_game.savings_withdrawals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES mare_game.accounts(id) ON DELETE RESTRICT,
  amount bigint NOT NULL CHECK (amount>0),
  reserved bigint NOT NULL CHECK (reserved BETWEEN 0 AND amount),
  requested_at timestamptz NOT NULL,
  due_at timestamptz NOT NULL,
  completed_at timestamptz,
  reserve_used bigint,
  issued bigint,
  CHECK ((completed_at IS NULL AND reserve_used IS NULL AND issued IS NULL)
    OR (completed_at IS NOT NULL AND reserve_used IS NOT NULL AND issued IS NOT NULL AND reserve_used>=0
        AND issued>=0 AND reserve_used+issued=amount))
);
CREATE INDEX savings_withdrawals_owner ON mare_game.savings_withdrawals(account_id,requested_at DESC);
CREATE INDEX savings_withdrawals_due ON mare_game.savings_withdrawals(due_at,account_id) WHERE completed_at IS NULL;
CREATE TABLE mare_game.kairoseki_bank (
  singleton boolean PRIMARY KEY CHECK (singleton),
  reserve bigint NOT NULL DEFAULT 0 CHECK (reserve>=0),
  committed bigint NOT NULL DEFAULT 0 CHECK (committed BETWEEN 0 AND reserve)
);
INSERT INTO mare_game.kairoseki_bank(singleton) VALUES(true);
CREATE TABLE mare_game.kairoseki_bank_movements (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES mare_game.accounts(id) ON DELETE RESTRICT,
  kind text NOT NULL CHECK (kind IN ('deposit','interest','withdraw_request','withdrawal','recharge')),
  amount numeric NOT NULL CHECK (amount>0),
  reserve_delta bigint NOT NULL DEFAULT 0,
  issued bigint NOT NULL DEFAULT 0 CHECK (issued>=0),
  withdrawal_id uuid REFERENCES mare_game.savings_withdrawals(id) ON DELETE RESTRICT,
  payment_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  CHECK ((kind='recharge')=(payment_id IS NOT NULL))
);
CREATE INDEX kairoseki_bank_history_kind ON mare_game.kairoseki_bank_movements(kind);
REVOKE ALL ON mare_game.savings_lots,mare_game.savings_withdrawals,mare_game.kairoseki_bank,mare_game.kairoseki_bank_movements FROM PUBLIC;

CREATE FUNCTION mare_game.savings_lock(owner_id uuid) RETURNS void
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtextextended(owner_id::text,207729113)) THEN RAISE lock_not_available; END IF;
END $$;

-- Each lot owns its own next due time. Exact multiplication keeps fractional units.
CREATE FUNCTION mare_game.savings_accrue(owner_id uuid,at_time timestamptz) RETURNS void
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE lot mare_game.savings_lots%ROWTYPE; interest numeric; earned numeric;
BEGIN
 FOR lot IN SELECT * FROM mare_game.savings_lots WHERE account_id=owner_id AND next_interest_at<=at_time ORDER BY id FOR UPDATE
 LOOP
  earned:=0;
  WHILE lot.next_interest_at<=at_time LOOP
   interest:=lot.active*0.04;
   lot.active:=lot.active+interest;
   earned:=earned+interest;
   lot.next_interest_at:=lot.next_interest_at+interval '168 hours';
  END LOOP;
  UPDATE mare_game.savings_lots SET active=lot.active,next_interest_at=lot.next_interest_at WHERE id=lot.id;
  INSERT INTO mare_game.kairoseki_bank_movements(account_id,kind,amount) VALUES(owner_id,'interest',earned);
 END LOOP;
END $$;

CREATE OR REPLACE FUNCTION mare_game.exchange_kairoseki_headroom() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE reserved numeric;
BEGIN
 SELECT coalesce(sum(kairoseki_per_lot*lots_remaining),0) INTO reserved FROM mare_game.market_exchange_offers
  WHERE seller_account_id=NEW.account_id AND offered='kairoseki' AND status='active';
 reserved:=reserved+(SELECT coalesce(sum(amount),0) FROM mare_game.savings_withdrawals
   WHERE account_id=NEW.account_id AND completed_at IS NULL);
 IF NEW.balance>9007199254740991-reserved THEN
  RAISE EXCEPTION 'market_wallet_limit' USING ERRCODE='23514',CONSTRAINT='market_wallet_limit';
 END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION mare_game.market_savings(actor uuid,input jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
 owner_id uuid; kind text:=input->>'kind'; units bigint:=mare_game.market_positive(input->>'amount');
 at_time timestamptz; remaining numeric;
 held bigint; bank mare_game.kairoseki_bank%ROWTYPE;
 lot mare_game.savings_lots%ROWTYPE; request_id uuid;
BEGIN
 IF units IS NULL OR kind IS NULL OR kind NOT IN ('savings_deposit','savings_withdraw') THEN RAISE EXCEPTION 'market_invalid_amount'; END IF;
 SELECT account_id INTO owner_id FROM mare_game.characters WHERE id=actor;
 IF owner_id IS NULL THEN RAISE EXCEPTION 'market_character_missing'; END IF;
 PERFORM mare_game.market_lock_character(actor);
 PERFORM mare_game.savings_lock(owner_id);
 at_time:=clock_timestamp();
 PERFORM mare_game.savings_accrue(owner_id,at_time);
 IF kind='savings_deposit' THEN
  PERFORM mare_game.exchange_wallet(actor,owner_id,'kairoseki',-units);
  UPDATE mare_game.kairoseki_bank SET reserve=reserve+units WHERE singleton;
  INSERT INTO mare_game.savings_lots(account_id,active,next_interest_at) VALUES(owner_id,units,at_time+interval '168 hours');
  INSERT INTO mare_game.kairoseki_bank_movements(account_id,kind,amount,reserve_delta) VALUES(owner_id,'deposit',units,units);
  RETURN jsonb_build_object('kind',kind);
 END IF;
 IF (SELECT coalesce(sum(active),0) FROM mare_game.savings_lots WHERE account_id=owner_id)<units THEN
  RAISE EXCEPTION 'market_savings_insufficient';
 END IF;
 IF units+(SELECT coalesce(sum(amount),0) FROM mare_game.savings_withdrawals WHERE account_id=owner_id AND completed_at IS NULL)+
  (SELECT coalesce(sum(kairoseki_per_lot*lots_remaining),0) FROM mare_game.market_exchange_offers WHERE seller_account_id=owner_id AND offered='kairoseki' AND status='active')+
  coalesce((SELECT balance::numeric FROM mare_game.account_kairoseki WHERE account_id=owner_id),0)>9007199254740991 THEN
  RAISE EXCEPTION 'market_wallet_limit';
 END IF;
 remaining:=units;
 FOR lot IN SELECT * FROM mare_game.savings_lots WHERE account_id=owner_id ORDER BY id FOR UPDATE
 LOOP
  EXIT WHEN remaining=0;
  IF lot.active<=remaining THEN
   remaining:=remaining-lot.active;
   DELETE FROM mare_game.savings_lots WHERE id=lot.id;
  ELSE
   UPDATE mare_game.savings_lots SET active=lot.active-remaining WHERE id=lot.id;
   remaining:=0;
  END IF;
 END LOOP;
 SELECT * INTO bank FROM mare_game.kairoseki_bank WHERE singleton FOR UPDATE;
 held:=least(units,bank.reserve-bank.committed);
 UPDATE mare_game.kairoseki_bank SET committed=committed+held WHERE singleton;
 INSERT INTO mare_game.savings_withdrawals(account_id,amount,reserved,requested_at,due_at)
  VALUES(owner_id,units,held,at_time,at_time+interval '72 hours') RETURNING id INTO request_id;
 INSERT INTO mare_game.kairoseki_bank_movements(account_id,kind,amount,withdrawal_id) VALUES(owner_id,'withdraw_request',units,request_id);
 RETURN jsonb_build_object('kind',kind);
END $$;

CREATE FUNCTION mare_game.savings_apply_due(actor uuid,owner_id uuid,at_time timestamptz) RETURNS void
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE request mare_game.savings_withdrawals%ROWTYPE; bank mare_game.kairoseki_bank%ROWTYPE; used bigint;
BEGIN
 PERFORM mare_game.market_lock_character(actor);
 PERFORM mare_game.savings_lock(owner_id);
 PERFORM mare_game.savings_accrue(owner_id,at_time);
 FOR request IN SELECT * FROM mare_game.savings_withdrawals
  WHERE account_id=owner_id AND completed_at IS NULL AND due_at<=at_time ORDER BY due_at,id FOR UPDATE
 LOOP
  SELECT * INTO bank FROM mare_game.kairoseki_bank WHERE singleton FOR UPDATE;
  used:=least(request.amount,bank.reserve-bank.committed+request.reserved);
  UPDATE mare_game.kairoseki_bank SET reserve=reserve-used,committed=committed-request.reserved WHERE singleton;
  UPDATE mare_game.savings_withdrawals SET completed_at=at_time,reserve_used=used,issued=request.amount-used WHERE id=request.id;
  PERFORM mare_game.exchange_wallet(actor,owner_id,'kairoseki',request.amount);
  UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=actor;
  INSERT INTO mare_game.kairoseki_bank_movements(account_id,kind,amount,reserve_delta,issued,withdrawal_id)
   VALUES(owner_id,'withdrawal',request.amount,-used,request.amount-used,request.id);
 END LOOP;
END $$;

CREATE FUNCTION mare_game.savings_sweep(batch_size integer) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE peer record; at_time timestamptz:=clock_timestamp(); done integer:=0;
BEGIN
 FOR peer IN WITH due AS (
  SELECT account_id,next_interest_at AS due_at FROM mare_game.savings_lots WHERE next_interest_at<=at_time
  UNION ALL
  SELECT account_id,due_at FROM mare_game.savings_withdrawals WHERE completed_at IS NULL AND due_at<=at_time
 ) SELECT c.id,due.account_id,min(due.due_at) next_due FROM due
  JOIN mare_game.characters c USING(account_id)
  GROUP BY c.id,due.account_id ORDER BY next_due,c.id LIMIT greatest(1,least(batch_size,20))
 LOOP
  BEGIN
   PERFORM mare_game.savings_apply_due(peer.id,peer.account_id,at_time);
   done:=done+1;
  EXCEPTION WHEN lock_not_available THEN
   CONTINUE;
  END;
 END LOOP;
 RETURN done;
END $$;

-- Restricted to an explicitly granted financial runtime. Call after provider
-- confirmation in place of the existing Kairoseki credit, not in addition to it.
CREATE FUNCTION mare_game.credit_confirmed_kairoseki(payment text,owner_id uuid,units bigint)
RETURNS TABLE(reserve_used bigint,issued bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
 actor uuid; prior mare_game.kairoseki_bank_movements%ROWTYPE;
 bank mare_game.kairoseki_bank%ROWTYPE; used bigint;
BEGIN
 IF payment IS NULL OR length(payment) NOT BETWEEN 1 AND 240 OR units IS NULL OR units NOT BETWEEN 1 AND 1000000000000 THEN
  RAISE EXCEPTION 'invalid_confirmed_topup';
 END IF;
 SELECT id INTO actor FROM mare_game.characters WHERE account_id=owner_id;
 IF actor IS NULL THEN RAISE EXCEPTION 'invalid_confirmed_topup'; END IF;
 PERFORM mare_game.market_lock_character(actor);
 PERFORM mare_game.savings_lock(owner_id);
 SELECT * INTO bank FROM mare_game.kairoseki_bank WHERE singleton FOR UPDATE;
 SELECT * INTO prior FROM mare_game.kairoseki_bank_movements WHERE payment_id=payment;
 IF FOUND THEN
  IF prior.account_id<>owner_id OR prior.amount<>units THEN RAISE EXCEPTION 'confirmed_topup_conflict'; END IF;
  RETURN QUERY SELECT -prior.reserve_delta,prior.issued;
  RETURN;
 END IF;
 used:=least(units,bank.reserve-bank.committed);
 UPDATE mare_game.kairoseki_bank SET reserve=reserve-used WHERE singleton;
 PERFORM mare_game.exchange_wallet(actor,owner_id,'kairoseki',units);
 UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=actor;
 INSERT INTO mare_game.kairoseki_bank_movements(account_id,kind,amount,reserve_delta,issued,payment_id)
  VALUES(owner_id,'recharge',units,-used,units-used,payment);
 RETURN QUERY SELECT used,units-used;
END $$;

REVOKE ALL ON FUNCTION mare_game.savings_lock(uuid),mare_game.savings_accrue(uuid,timestamptz),
 mare_game.savings_apply_due(uuid,uuid,timestamptz),mare_game.market_savings(uuid,jsonb),mare_game.savings_sweep(integer),
 mare_game.credit_confirmed_kairoseki(text,uuid,bigint) FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT SELECT ON mare_game.savings_lots,mare_game.savings_withdrawals,mare_game.kairoseki_bank,mare_game.kairoseki_bank_movements TO mare_runtime;
  GRANT EXECUTE ON FUNCTION mare_game.market_savings(uuid,jsonb),mare_game.savings_sweep(integer) TO mare_runtime;
 END IF;
END $$;
