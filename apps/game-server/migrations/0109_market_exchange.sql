CREATE TABLE mare_game.market_exchange_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_character_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE RESTRICT,
  seller_account_id uuid NOT NULL REFERENCES mare_game.accounts(id) ON DELETE RESTRICT,
  offered text NOT NULL CHECK (offered IN ('berry','kairoseki')),
  berry_per_lot bigint NOT NULL CHECK (berry_per_lot BETWEEN 1 AND 1000000000000),
  kairoseki_per_lot bigint NOT NULL CHECK (kairoseki_per_lot BETWEEN 1 AND 1000000000000),
  lots_remaining bigint NOT NULL CHECK (lots_remaining BETWEEN 0 AND 1000000000000),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','sold','cancelled')),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  CHECK ((status='active') = (lots_remaining>0))
);
CREATE INDEX market_exchange_active ON mare_game.market_exchange_offers(offered,created_at,id) WHERE status='active';
CREATE INDEX market_exchange_character ON mare_game.market_exchange_offers(seller_character_id);
CREATE INDEX market_exchange_owner ON mare_game.market_exchange_offers(seller_account_id) WHERE status='active';
CREATE TABLE mare_game.market_exchange_fills (
  offer_id uuid NOT NULL REFERENCES mare_game.market_exchange_offers(id) ON DELETE RESTRICT,
  offer_version integer NOT NULL CHECK (offer_version>0),
  buyer_character_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE RESTRICT,
  lots bigint NOT NULL CHECK (lots>0),
  berry bigint NOT NULL CHECK (berry>0),
  kairoseki bigint NOT NULL CHECK (kairoseki>0),
  filled_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (offer_id,offer_version)
);
CREATE INDEX market_exchange_buyer ON mare_game.market_exchange_fills(buyer_character_id);
REVOKE ALL ON mare_game.market_exchange_offers,mare_game.market_exchange_fills FROM PUBLIC;

CREATE FUNCTION mare_game.exchange_berry_reserved(actor uuid) RETURNS numeric
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT coalesce(sum(berry_per_lot*lots_remaining),0) FROM mare_game.market_exchange_offers
 WHERE seller_character_id=actor AND offered='berry' AND status='active'
$$;

CREATE OR REPLACE FUNCTION mare_game.market_reward_wallet_offset(actor uuid) RETURNS numeric
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce((SELECT sum(p.amount) FROM mare_game.market_proposals p WHERE p.buyer_id=actor AND p.status='pending'),0)
  + coalesce((SELECT sum(l.gross) FROM mare_game.market_listings l WHERE l.buyer_id=actor AND l.status='sold'),0)
  - coalesce((SELECT sum(l.net) FROM mare_game.market_listings l WHERE l.seller_id=actor AND l.status='sold' AND l.collected_at IS NOT NULL),0)
  + mare_game.exchange_berry_reserved(actor)
  + coalesce((
    SELECT sum(
      CASE WHEN (o.seller_character_id=actor AND o.offered='berry')
              OR (f.buyer_character_id=actor AND o.offered='kairoseki') THEN f.berry ELSE -f.berry END)
    FROM mare_game.market_exchange_fills f JOIN mare_game.market_exchange_offers o ON o.id=f.offer_id
    WHERE actor IN (o.seller_character_id,f.buyer_character_id)
  ),0)
$$;

CREATE OR REPLACE FUNCTION mare_game.market_wallet_headroom() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE reserved numeric;
BEGIN
 SELECT coalesce(sum(amount),0) INTO reserved FROM mare_game.market_proposals
  WHERE buyer_id=NEW.character_id AND status='pending';
 reserved:=reserved+mare_game.exchange_berry_reserved(NEW.character_id);
 IF NEW.gold>9007199254740991-reserved THEN
  RAISE EXCEPTION 'market_wallet_limit' USING ERRCODE='23514',CONSTRAINT='market_wallet_limit';
 END IF;
 RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION mare_game.market_proposal_headroom() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE available bigint; other_reservations numeric;
BEGIN
 IF NEW.status<>'pending' THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN
  IF OLD.status='pending' AND NEW.amount<=OLD.amount THEN RETURN NEW; END IF;
 END IF;
 SELECT gold INTO available FROM mare_game.character_progression WHERE character_id=NEW.buyer_id FOR UPDATE;
 SELECT coalesce(sum(amount),0) INTO other_reservations FROM mare_game.market_proposals
  WHERE buyer_id=NEW.buyer_id AND status='pending' AND id<>NEW.id;
 IF available::numeric+other_reservations+mare_game.exchange_berry_reserved(NEW.buyer_id)+NEW.amount>9007199254740991 THEN
  RAISE EXCEPTION 'market_wallet_limit' USING ERRCODE='23514',CONSTRAINT='market_wallet_limit';
 END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION mare_game.exchange_kairoseki_headroom() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE reserved numeric;
BEGIN
 SELECT coalesce(sum(kairoseki_per_lot*lots_remaining),0) INTO reserved FROM mare_game.market_exchange_offers
  WHERE seller_account_id=NEW.account_id AND offered='kairoseki' AND status='active';
 IF NEW.balance>9007199254740991-reserved THEN
  RAISE EXCEPTION 'market_wallet_limit' USING ERRCODE='23514',CONSTRAINT='market_wallet_limit';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER exchange_kairoseki_headroom BEFORE UPDATE OF balance ON mare_game.account_kairoseki
 FOR EACH ROW WHEN (NEW.balance>OLD.balance) EXECUTE FUNCTION mare_game.exchange_kairoseki_headroom();

CREATE FUNCTION mare_game.exchange_wallet(target_character uuid,target_account uuid,currency text,delta bigint)
RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF currency='berry' THEN
  UPDATE mare_game.character_progression SET gold=gold+delta
   WHERE character_id=target_character AND gold::numeric+delta BETWEEN 0 AND 9007199254740991;
 ELSIF delta<0 THEN
  UPDATE mare_game.account_kairoseki SET balance=balance+delta WHERE account_id=target_account AND balance>=-delta;
 ELSE
  INSERT INTO mare_game.account_kairoseki(account_id,balance) VALUES(target_account,delta)
   ON CONFLICT(account_id) DO UPDATE SET balance=account_kairoseki.balance+delta
   WHERE account_kairoseki.balance::numeric+delta<=9007199254740991;
 END IF;
 IF NOT FOUND THEN
  IF delta>0 THEN RAISE EXCEPTION 'market_wallet_limit'; END IF;
  IF currency='berry' THEN RAISE EXCEPTION 'market_gold_insufficient'; END IF;
  RAISE EXCEPTION 'market_kairoseki_insufficient';
 END IF;
END $$;

CREATE FUNCTION mare_game.market_exchange(actor uuid,input jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
 account uuid;
 trade mare_game.market_exchange_offers%ROWTYPE;
 kind text:=input->>'kind';
 offered text:=input->>'offered';
 other_currency text;
 berry bigint;
 kairoseki bigint;
 lots bigint;
 remaining_lots bigint;
 terminal text;
BEGIN
 SELECT c.account_id INTO account FROM mare_game.characters c WHERE c.id=actor;
 IF account IS NULL THEN RAISE EXCEPTION 'market_character_missing'; END IF;
 PERFORM mare_game.market_lock_character(actor);
 IF kind='exchange_publish' THEN
  berry:=mare_game.market_positive(input->>'berry');
  kairoseki:=mare_game.market_positive(input->>'kairoseki');
  IF berry IS NULL OR kairoseki IS NULL OR offered IS NULL OR offered NOT IN ('berry','kairoseki') THEN RAISE EXCEPTION 'market_invalid_amount'; END IF;
  -- Existing character serialization also protects simultaneous publication by this owner.
  IF (SELECT count(*) FROM mare_game.market_exchange_offers WHERE seller_account_id=account AND status='active')>=100
   THEN RAISE EXCEPTION 'market_exchange_active_limit'; END IF;
  PERFORM mare_game.exchange_wallet(actor,account,offered,-CASE offered WHEN 'berry' THEN berry ELSE kairoseki END);
  lots:=gcd(berry,kairoseki);
  INSERT INTO mare_game.market_exchange_offers(seller_character_id,seller_account_id,offered,berry_per_lot,kairoseki_per_lot,lots_remaining)
   VALUES(actor,account,offered,berry/lots,kairoseki/lots,lots) RETURNING * INTO trade;
  RETURN jsonb_build_object('kind',kind,'listingId',trade.id,'version',trade.version,'status','active');
 END IF;
 SELECT * INTO trade FROM mare_game.market_exchange_offers WHERE id=(input->>'listingId')::uuid FOR UPDATE NOWAIT;
 IF NOT FOUND THEN RAISE EXCEPTION 'market_listing_missing'; END IF;
 IF trade.status<>'active' OR trade.version<>(input->>'version')::integer THEN RAISE EXCEPTION 'market_stale'; END IF;
 IF kind='exchange_cancel' THEN
  IF account<>trade.seller_account_id THEN RAISE EXCEPTION 'market_listing_missing'; END IF;
  PERFORM mare_game.market_lock_character(trade.seller_character_id);
  UPDATE mare_game.market_exchange_offers SET lots_remaining=0,status='cancelled',version=version+1 WHERE id=trade.id;
  PERFORM mare_game.exchange_wallet(trade.seller_character_id,account,trade.offered,trade.lots_remaining*
   CASE trade.offered WHEN 'berry' THEN trade.berry_per_lot ELSE trade.kairoseki_per_lot END);
  PERFORM mare_game.market_touch(actor,trade.seller_character_id);
  RETURN jsonb_build_object('kind',kind,'listingId',trade.id,'version',trade.version+1,'status','cancelled');
 END IF;
 IF kind IS DISTINCT FROM 'exchange_accept' THEN RAISE EXCEPTION 'market_invalid_amount'; END IF;
 IF account=trade.seller_account_id THEN RAISE EXCEPTION 'market_exchange_own_offer'; END IF;
 lots:=mare_game.market_positive(input->>'lots');
 IF lots IS NULL OR lots>trade.lots_remaining THEN RAISE EXCEPTION 'market_invalid_quantity'; END IF;
 PERFORM mare_game.market_lock_character(trade.seller_character_id);
 berry:=trade.berry_per_lot*lots;
 kairoseki:=trade.kairoseki_per_lot*lots;
 other_currency:=CASE trade.offered WHEN 'berry' THEN 'kairoseki' ELSE 'berry' END;
 PERFORM mare_game.exchange_wallet(actor,account,other_currency,-CASE other_currency WHEN 'berry' THEN berry ELSE kairoseki END);
 remaining_lots:=trade.lots_remaining-lots;
 terminal:=CASE WHEN remaining_lots>0 THEN 'active' ELSE 'sold' END;
 UPDATE mare_game.market_exchange_offers SET lots_remaining=remaining_lots,status=terminal,version=version+1 WHERE id=trade.id;
 PERFORM mare_game.exchange_wallet(actor,account,trade.offered,CASE trade.offered WHEN 'berry' THEN berry ELSE kairoseki END);
 PERFORM mare_game.exchange_wallet(trade.seller_character_id,trade.seller_account_id,other_currency,CASE other_currency WHEN 'berry' THEN berry ELSE kairoseki END);
 INSERT INTO mare_game.market_exchange_fills(offer_id,offer_version,buyer_character_id,lots,berry,kairoseki)
 VALUES(trade.id,trade.version,actor,lots,berry,kairoseki);
 PERFORM mare_game.market_touch(actor,trade.seller_character_id);
 RETURN jsonb_build_object('kind',kind,'listingId',trade.id,'version',trade.version+1,'status',terminal);
END $$;

REVOKE ALL ON FUNCTION mare_game.exchange_berry_reserved(uuid),mare_game.exchange_kairoseki_headroom(),
 mare_game.exchange_wallet(uuid,uuid,text,bigint),mare_game.market_exchange(uuid,jsonb) FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT SELECT ON mare_game.market_exchange_offers TO mare_runtime;
  GRANT EXECUTE ON FUNCTION mare_game.market_exchange(uuid,jsonb) TO mare_runtime;
 END IF;
END $$;
