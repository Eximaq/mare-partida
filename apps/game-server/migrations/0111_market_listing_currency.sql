-- Backfill old sales and escrow through the default Berry denomination.
ALTER TABLE mare_game.market_listings ADD COLUMN currency text NOT NULL DEFAULT 'berry' CHECK (currency IN ('berry','kairoseki'));
ALTER TABLE mare_game.market_commissions ADD COLUMN currency text NOT NULL DEFAULT 'berry' CHECK (currency IN ('berry','kairoseki'));
CREATE INDEX market_currency_active ON mare_game.market_listings(currency,created_at,id) WHERE status='active';
CREATE OR REPLACE FUNCTION mare_game.market_balance(actor uuid)
RETURNS TABLE(available bigint,reserved bigint,receivable bigint)
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT gold,
  coalesce((SELECT sum(p.amount)::bigint FROM mare_game.market_proposals p JOIN mare_game.market_listings l ON l.id=p.listing_id
    WHERE p.buyer_id=actor AND p.status='pending' AND l.currency='berry'),0),
  coalesce((SELECT sum(l.net)::bigint FROM mare_game.market_listings l
    WHERE l.seller_id=actor AND l.status='sold' AND l.collected_at IS NULL AND l.currency='berry'),0)
 FROM mare_game.character_progression WHERE character_id=actor
$$;
CREATE FUNCTION mare_game.market_currency_wallet(actor uuid, denomination text)
RETURNS TABLE(available bigint,reserved numeric,receivable numeric)
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT CASE denomination WHEN 'berry' THEN p.gold ELSE coalesce(k.balance,0) END,
  coalesce((SELECT sum(m.amount) FROM mare_game.market_proposals m JOIN mare_game.market_listings l ON l.id=m.listing_id
    WHERE (m.buyer_id=actor OR (denomination='kairoseki' AND m.buyer_id IN (SELECT id FROM mare_game.characters WHERE account_id=c.account_id)))
      AND m.status='pending' AND l.currency=denomination),0)
  + CASE WHEN denomination='berry'
    THEN mare_game.exchange_berry_reserved(actor)
    ELSE coalesce((SELECT sum(kairoseki_per_lot*lots_remaining) FROM mare_game.market_exchange_offers
        WHERE seller_account_id=c.account_id AND offered='kairoseki' AND status='active'),0)
     +coalesce((SELECT sum(amount) FROM mare_game.savings_withdrawals WHERE account_id=c.account_id AND completed_at IS NULL),0)
    END,
  coalesce((SELECT sum(l.net) FROM mare_game.market_listings l WHERE l.seller_id=actor AND l.status='sold'
    AND l.collected_at IS NULL AND l.currency=denomination),0)
 FROM mare_game.characters c JOIN mare_game.character_progression p ON p.character_id=c.id
 LEFT JOIN mare_game.account_kairoseki k USING(account_id) WHERE c.id=actor
$$;

CREATE FUNCTION mare_game.market_move_listing_currency(actor uuid,denomination text,delta bigint)
RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE owner_id uuid;
BEGIN
 IF delta=0 THEN RETURN; END IF;
 SELECT account_id INTO owner_id FROM mare_game.characters WHERE id=actor;
 IF owner_id IS NULL THEN RAISE EXCEPTION 'market_character_missing'; END IF;
 PERFORM mare_game.exchange_wallet(actor,owner_id,denomination,delta);
END $$;

CREATE OR REPLACE FUNCTION mare_game.market_wallet_headroom() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE reserved numeric;
BEGIN
 SELECT w.reserved INTO reserved FROM mare_game.market_currency_wallet(NEW.character_id,'berry') w;
 IF NEW.gold>9007199254740991-coalesce(reserved,0) THEN
  RAISE EXCEPTION 'market_wallet_limit' USING ERRCODE='23514',CONSTRAINT='market_wallet_limit';
 END IF;
 RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION mare_game.market_proposal_headroom() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE denomination text; available bigint; held numeric;
BEGIN
 IF NEW.status<>'pending' THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN
  IF OLD.status='pending' AND NEW.amount<=OLD.amount THEN RETURN NEW; END IF;
 END IF;
 SELECT currency INTO denomination FROM mare_game.market_listings WHERE id=NEW.listing_id;
 SELECT w.available,w.reserved INTO available,held FROM mare_game.market_currency_wallet(NEW.buyer_id,denomination) w;
 IF TG_OP='UPDATE' THEN
  IF OLD.status='pending' THEN held:=held-OLD.amount; END IF;
 END IF;
 IF available::numeric+held+NEW.amount>9007199254740991 THEN
  RAISE EXCEPTION 'market_wallet_limit' USING ERRCODE='23514',CONSTRAINT='market_wallet_limit';
 END IF;
 RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION mare_game.exchange_kairoseki_headroom() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE reserved numeric;
BEGIN
 SELECT w.reserved INTO reserved FROM mare_game.characters c
 CROSS JOIN LATERAL mare_game.market_currency_wallet(c.id,'kairoseki') w WHERE c.account_id=NEW.account_id LIMIT 1;
 IF NEW.balance>9007199254740991-coalesce(reserved,0) THEN
  RAISE EXCEPTION 'market_wallet_limit' USING ERRCODE='23514',CONSTRAINT='market_wallet_limit';
 END IF;
 RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION mare_game.market_reward_wallet_offset(actor uuid) RETURNS numeric
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce((SELECT sum(p.amount) FROM mare_game.market_proposals p JOIN mare_game.market_listings l ON l.id=p.listing_id WHERE l.currency='berry' AND p.buyer_id=actor AND p.status='pending'),0)
  + coalesce((SELECT sum(l.gross) FROM mare_game.market_listings l WHERE l.currency='berry' AND l.buyer_id=actor AND l.status='sold'),0)
  - coalesce((SELECT sum(l.net) FROM mare_game.market_listings l WHERE l.currency='berry' AND l.seller_id=actor AND l.status='sold' AND l.collected_at IS NOT NULL),0)
  + mare_game.exchange_berry_reserved(actor)
  + coalesce((
    SELECT sum(
      CASE WHEN (o.seller_character_id=actor AND o.offered='berry')
              OR (f.buyer_character_id=actor AND o.offered='kairoseki') THEN f.berry ELSE -f.berry END)
    FROM mare_game.market_exchange_fills f JOIN mare_game.market_exchange_offers o ON o.id=f.offer_id
    WHERE actor IN (o.seller_character_id,f.buyer_character_id)
  ),0)
$$;


CREATE OR REPLACE FUNCTION mare_game.market_finish(
  listing mare_game.market_listings, actor uuid, terminal text, purchaser uuid, amount bigint, winner uuid
) RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE
  offer_row mare_game.market_proposals;
  peer_id uuid;
  mail_id uuid;
  fee_value bigint;
  net_value bigint;
  hold bigint := 0;
  proposal_state text;
BEGIN
  -- The outer gameplay transaction may already own a participant's character
  -- lock. Never wait here with the listing locked; abort and allow retry.
  FOR peer_id IN SELECT id FROM mare_game.characters WHERE id=purchaser
    OR (terminal<>'sold' AND id=listing.seller_id)
    OR id IN (SELECT p.buyer_id FROM mare_game.market_proposals p WHERE p.listing_id=listing.id AND p.status='pending')
    ORDER BY id
  LOOP
    PERFORM mare_game.market_lock_character(peer_id);
  END LOOP;

  IF terminal='sold' AND winner IS NULL THEN
    SELECT coalesce(sum(p.amount),0)::bigint INTO hold FROM mare_game.market_proposals p
      WHERE p.listing_id=listing.id AND p.buyer_id=purchaser AND p.status='pending';
    IF NOT EXISTS(SELECT 1 FROM mare_game.market_currency_wallet(purchaser,listing.currency) w WHERE w.available+hold>=amount) THEN
      RAISE EXCEPTION '%' , CASE listing.currency WHEN 'berry' THEN 'market_gold_insufficient' ELSE 'market_kairoseki_insufficient' END;
    END IF;
  END IF;

  FOR offer_row IN SELECT * FROM mare_game.market_proposals
    WHERE listing_id=listing.id AND status='pending' ORDER BY buyer_id,id FOR UPDATE
  LOOP
    proposal_state := CASE WHEN offer_row.id=winner THEN 'accepted' WHEN terminal='expired' THEN 'expired' ELSE 'closed' END;
    UPDATE mare_game.market_proposals SET status=proposal_state,version=version+1,updated_at=clock_timestamp() WHERE id=offer_row.id;
    IF offer_row.id IS DISTINCT FROM winner THEN
      PERFORM mare_game.market_move_listing_currency(offer_row.buyer_id,listing.currency,offer_row.amount);
    END IF;
    PERFORM mare_game.market_touch(actor,offer_row.buyer_id);
    PERFORM mare_game.market_notice(offer_row.buyer_id,listing.id,'proposal_'||proposal_state,offer_row.id);
  END LOOP;

  UPDATE mare_game.market_notifications SET read_at=clock_timestamp()
    WHERE listing_id=listing.id AND kind='proposal_received' AND read_at IS NULL;

  IF terminal='sold' THEN
    IF winner IS NULL THEN
      PERFORM mare_game.market_move_listing_currency(purchaser,listing.currency,-amount);
    END IF;
    -- Integer division deliberately rounds the commission down to whole Berry.
    fee_value := amount * listing.fee_bps / 10000;
    net_value := amount - fee_value;
    INSERT INTO mare_game.market_commissions(listing_id,gross,fee,fee_bps,currency) VALUES(listing.id,amount,fee_value,listing.fee_bps,listing.currency);
    mail_id := mare_game.market_mail(purchaser,listing.id,listing.item,true);
  ELSE
    mail_id := mare_game.market_mail(listing.seller_id,listing.id,listing.item,false);
    PERFORM mare_game.market_touch(actor,listing.seller_id);
  END IF;

  UPDATE mare_game.market_listings SET status=terminal,buyer_id=purchaser,version=version+1,ended_at=clock_timestamp(),
    gross=amount,fee=fee_value,net=net_value,delivery_mail_id=mail_id WHERE id=listing.id;

  IF terminal='sold' THEN
    PERFORM mare_game.market_notice(purchaser,listing.id,'purchase',listing.id);
    PERFORM mare_game.market_notice(listing.seller_id,listing.id,'sale',listing.id);
  ELSE
    PERFORM mare_game.market_notice(listing.seller_id,listing.id,'listing_'||terminal,listing.id);
  END IF;

  RETURN jsonb_strip_nulls(jsonb_build_object('listingId',listing.id,'proposalId',winner,'version',listing.version+1,
    'status',terminal,'currency',listing.currency,'mailId',mail_id,'gross',amount,'fee',fee_value,'net',net_value));
END $$;


CREATE OR REPLACE FUNCTION mare_game.market_command(
  actor uuid, input jsonb, fee_bps integer, listing_limit integer, publish_interval_seconds integer
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  operation text := input->>'kind';
  listing mare_game.market_listings;
  proposal mare_game.market_proposals;
  current_item jsonb;
  custody_item jsonb;
  stock jsonb;
  equipped jsonb;
  item_quantity integer;
  quantity integer;
  hours integer;
  mode text;
  price bigint;
  minimum bigint;
  immediate bigint;
  offer_amount bigint;
  wallet numeric;
  denomination text;
  difference bigint;
  target_id uuid;
  collected bigint:=0;
  collected_kairoseki bigint:=0;
  reply jsonb;
  now_at timestamptz := clock_timestamp();
BEGIN
  PERFORM mare_game.market_lock_character(actor);

  IF operation='market_publish' THEN
    IF fee_bps IS NULL OR fee_bps NOT IN (1000,1500)
      OR listing_limit IS NULL OR listing_limit NOT BETWEEN 1 AND 200
      OR publish_interval_seconds IS NULL OR publish_interval_seconds NOT BETWEEN 0 AND 86400 THEN
      RAISE EXCEPTION 'market_configuration';
    END IF;
    IF (SELECT count(*) FROM mare_game.market_listings WHERE seller_id=actor AND status='active' AND expires_at>now_at)>=listing_limit THEN
      RAISE EXCEPTION 'market_listing_limit';
    END IF;
    IF EXISTS(SELECT 1 FROM mare_game.market_listings WHERE seller_id=actor
      AND created_at>now_at-make_interval(secs=>publish_interval_seconds)) THEN
      RAISE EXCEPTION 'market_publish_rate';
    END IF;
    denomination := coalesce(input->>'currency','berry');
    IF denomination NOT IN ('berry','kairoseki') THEN RAISE EXCEPTION 'market_invalid_amount'; END IF;
    mode := input->>'mode';
    hours := (input->>'hours')::integer;
    quantity := (input->>'quantity')::integer;
    IF mode IS NULL OR mode NOT IN ('direct','auction') OR hours IS NULL OR hours NOT IN (24,48,72)
      OR quantity IS NULL OR quantity NOT BETWEEN 1 AND 99999 OR jsonb_typeof(input->'details') IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'market_invalid_listing';
    END IF;
    IF mode='direct' THEN
      price := mare_game.market_positive(input->>'price');
      IF price IS NULL THEN RAISE EXCEPTION 'market_invalid_amount'; END IF;
    ELSE
      minimum := mare_game.market_positive(input->>'minOffer');
      immediate := mare_game.market_positive(input->>'buyNow');
      IF minimum IS NULL OR immediate<minimum THEN RAISE EXCEPTION 'market_invalid_amount'; END IF;
    END IF;
    SELECT inventory,equipment INTO stock,equipped FROM mare_game.game_inventory WHERE character_id=actor FOR UPDATE NOWAIT;
    IF NOT FOUND THEN RAISE EXCEPTION 'market_inventory_missing'; END IF;
    SELECT val INTO current_item FROM jsonb_array_elements(stock) AS entry(val) WHERE val->>'id'=input->>'itemId';
    IF current_item IS NULL THEN
      IF EXISTS (SELECT 1 FROM jsonb_each(equipped) AS gear(k,val) WHERE val->>'id'=input->>'itemId') THEN
        RAISE EXCEPTION 'market_item_equipped';
      END IF;
      RAISE EXCEPTION 'market_item_unavailable';
    END IF;
    IF current_item IS DISTINCT FROM input->'item' THEN RAISE EXCEPTION 'market_item_changed'; END IF;
    IF current_item->>'locked'='true' THEN RAISE EXCEPTION 'market_item_locked'; END IF;
    IF current_item->>'binding' IS NOT NULL OR current_item->>'boundToCharacter' IS NOT NULL THEN
      RAISE EXCEPTION 'market_item_untradable';
    END IF;
    IF EXISTS (SELECT 1 FROM mare_game.social_trade_reservations r JOIN mare_game.social_trades t ON t.id=r.trade_id
      WHERE r.character_id=actor AND r.item_id=input->>'itemId' AND t.status='active' AND t.expires_at>clock_timestamp()) THEN
      RAISE EXCEPTION 'market_item_reserved';
    END IF;

    item_quantity := coalesce((current_item->>'qty')::integer,1);
    IF quantity>item_quantity THEN RAISE EXCEPTION 'market_invalid_quantity'; END IF;
    custody_item := current_item;
    IF quantity<item_quantity THEN
      custody_item := current_item || jsonb_build_object('id',gen_random_uuid(),'qty',quantity);
    END IF;
    UPDATE mare_game.game_inventory SET inventory=coalesce((
      SELECT jsonb_agg(CASE WHEN val->>'id'=input->>'itemId'
        THEN val || jsonb_build_object('qty',item_quantity-quantity) ELSE val END ORDER BY position)
      FROM jsonb_array_elements(stock) WITH ORDINALITY AS entry(val,position)
      WHERE val->>'id'<>input->>'itemId' OR quantity<item_quantity
    ),'[]'::jsonb) WHERE character_id=actor;

    INSERT INTO mare_game.market_listings(seller_id,mode,item,details,quantity,price,min_offer,buy_now,fee_bps,created_at,expires_at,currency)
    VALUES(actor,mode,custody_item,input->'details'||jsonb_build_object('instanceId',custody_item->>'id','quantity',quantity),
      quantity,price,minimum,immediate,fee_bps,now_at,now_at+make_interval(hours=>hours),denomination)
    RETURNING * INTO listing;
    RETURN jsonb_build_object('kind',operation,'listingId',listing.id,'version',listing.version,'status',listing.status);
  END IF;

  IF operation='market_read_notices' THEN
    IF jsonb_typeof(input->'noticeIds') IS DISTINCT FROM 'array' OR jsonb_array_length(input->'noticeIds')>50 THEN
      RAISE EXCEPTION 'market_invalid_action';
    END IF;
    UPDATE mare_game.market_notifications SET read_at=clock_timestamp() WHERE character_id=actor AND read_at IS NULL
      AND id IN (SELECT val::uuid FROM jsonb_array_elements_text(input->'noticeIds') AS ids(val));
    RETURN jsonb_build_object('kind',operation);
  END IF;

  IF operation IN ('market_collect','market_collect_all') THEN
    IF operation='market_collect' THEN
      target_id := coalesce(input->>'saleId',input->>'listingId')::uuid;
      IF target_id IS NULL OR NOT EXISTS (SELECT 1 FROM mare_game.market_listings WHERE id=target_id AND seller_id=actor AND status='sold') THEN
        RAISE EXCEPTION 'market_sale_missing';
      END IF;
    END IF;
    FOR listing IN SELECT * FROM mare_game.market_listings
      WHERE seller_id=actor AND status='sold' AND collected_at IS NULL AND (target_id IS NULL OR id=target_id)
      ORDER BY ended_at,id FOR UPDATE NOWAIT
    LOOP
      SELECT w.available+w.reserved INTO wallet FROM mare_game.market_currency_wallet(actor,listing.currency) w;
      IF wallet IS NULL THEN RAISE EXCEPTION 'market_character_missing'; END IF;
      IF listing.net>9007199254740991-wallet THEN
        IF operation='market_collect' THEN RAISE EXCEPTION 'market_wallet_limit'; END IF;
        CONTINUE;
      END IF;
      PERFORM mare_game.market_move_listing_currency(actor,listing.currency,listing.net);
      UPDATE mare_game.market_listings SET collected_at=clock_timestamp() WHERE id=listing.id;
      IF listing.currency='berry' THEN collected:=collected+listing.net;
      ELSE collected_kairoseki:=collected_kairoseki+listing.net;
      END IF;
    END LOOP;
    RETURN jsonb_strip_nulls(jsonb_build_object('kind',operation,'listingId',target_id,'collected',collected,
      'collectedKairoseki',CASE WHEN collected_kairoseki>0 THEN collected_kairoseki ELSE NULL END));
  END IF;

  IF operation IS NULL OR operation NOT IN ('market_buy','market_offer','market_withdraw','market_reject','market_accept','market_cancel') THEN
    RAISE EXCEPTION 'market_invalid_action';
  END IF;
  SELECT * INTO listing FROM mare_game.market_listings WHERE id=(input->>'listingId')::uuid FOR UPDATE NOWAIT;
  IF NOT FOUND THEN RAISE EXCEPTION 'market_listing_missing'; END IF;
  IF listing.status<>'active' OR listing.expires_at<=clock_timestamp() THEN
    RAISE EXCEPTION 'market_listing_closed';
  END IF;
  IF listing.version IS DISTINCT FROM (input->>'version')::integer THEN RAISE EXCEPTION 'market_stale'; END IF;

  IF operation IN ('market_buy','market_offer') THEN
    IF EXISTS (SELECT 1 FROM mare_game.characters seller JOIN mare_game.characters buyer ON buyer.account_id=seller.account_id
      WHERE seller.id=listing.seller_id AND buyer.id=actor) THEN
      RAISE EXCEPTION 'market_own_listing';
    END IF;
    offer_amount := mare_game.market_positive(input->>'amount');
    IF offer_amount IS NULL THEN RAISE EXCEPTION 'market_invalid_amount'; END IF;
    IF operation='market_buy' THEN
      price := coalesce(listing.price,listing.buy_now);
      IF price IS NULL THEN RAISE EXCEPTION 'market_buy_unavailable'; END IF;
      IF offer_amount<>price THEN RAISE EXCEPTION 'market_stale'; END IF;
      reply := mare_game.market_finish(listing,actor,'sold',actor,price,NULL);
      RETURN reply||jsonb_build_object('kind',operation);
    END IF;

    IF listing.mode<>'auction' OR offer_amount<listing.min_offer THEN RAISE EXCEPTION 'market_offer_below_minimum'; END IF;
    IF listing.buy_now IS NOT NULL AND offer_amount>=listing.buy_now THEN RAISE EXCEPTION 'market_confirm_buy_now'; END IF;
    SELECT * INTO proposal FROM mare_game.market_proposals
      WHERE listing_id=listing.id AND buyer_id=actor AND status='pending' FOR UPDATE;
    IF (proposal.version IS DISTINCT FROM (input->>'proposalVersion')::integer)
      OR (input ? 'proposalId' AND proposal.id IS DISTINCT FROM (input->>'proposalId')::uuid) THEN
      RAISE EXCEPTION 'market_stale';
    END IF;
    IF proposal.id IS NULL AND (SELECT count(*) FROM mare_game.market_proposals WHERE listing_id=listing.id AND status='pending')>=50 THEN
      RAISE EXCEPTION 'market_proposal_limit';
    END IF;
    difference := offer_amount-coalesce(proposal.amount,0);
    IF difference=0 THEN
      RETURN jsonb_build_object('kind',operation,'listingId',listing.id,'proposalId',proposal.id,'version',listing.version,'proposalVersion',proposal.version,'status','pending');
    END IF;

    -- Set a smaller hold before refunding the difference, or debit before
    -- increasing the hold, so the invariant also holds at the wallet ceiling.
    IF difference>0 THEN
      PERFORM mare_game.market_move_listing_currency(actor,listing.currency,-difference);
    END IF;
    IF proposal.id IS NULL THEN
      INSERT INTO mare_game.market_proposals(listing_id,buyer_id,amount) VALUES(listing.id,actor,offer_amount) RETURNING * INTO proposal;
    ELSE
      UPDATE mare_game.market_proposals SET amount=offer_amount,version=version+1,updated_at=clock_timestamp()
      WHERE id=proposal.id RETURNING * INTO proposal;
    END IF;
    IF difference<0 THEN
      PERFORM mare_game.market_move_listing_currency(actor,listing.currency,-difference);
    END IF;
    PERFORM mare_game.market_notice(listing.seller_id,listing.id,'proposal_received',proposal.id);
    RETURN jsonb_build_object('kind',operation,'listingId',listing.id,'proposalId',proposal.id,'version',listing.version,'proposalVersion',proposal.version,'status','pending');
  END IF;

  IF operation<>'market_withdraw' AND listing.seller_id<>actor THEN RAISE EXCEPTION 'market_not_seller'; END IF;
  IF operation='market_cancel' THEN
    reply := mare_game.market_finish(listing,actor,'cancelled',NULL,NULL,NULL);
    RETURN reply||jsonb_build_object('kind',operation);
  END IF;

  SELECT * INTO proposal FROM mare_game.market_proposals WHERE id=(input->>'proposalId')::uuid AND listing_id=listing.id FOR UPDATE;
  IF NOT FOUND OR (operation='market_withdraw' AND proposal.buyer_id<>actor) THEN RAISE EXCEPTION 'market_proposal_missing'; END IF;
  IF proposal.status<>'pending' OR proposal.version IS DISTINCT FROM (input->>'proposalVersion')::integer THEN
    RAISE EXCEPTION 'market_stale';
  END IF;
  IF operation='market_accept' THEN
    IF input ? 'amount' AND proposal.amount IS DISTINCT FROM mare_game.market_positive(input->>'amount') THEN
      RAISE EXCEPTION 'market_stale';
    END IF;
    reply := mare_game.market_finish(listing,actor,'sold',proposal.buyer_id,proposal.amount,proposal.id);
    RETURN reply||jsonb_build_object('kind',operation);
  END IF;

  PERFORM mare_game.market_lock_character(proposal.buyer_id);
  UPDATE mare_game.market_proposals SET status=CASE WHEN operation='market_withdraw' THEN 'withdrawn' ELSE 'rejected' END,
    version=version+1,updated_at=clock_timestamp() WHERE id=proposal.id RETURNING * INTO proposal;
  PERFORM mare_game.market_move_listing_currency(proposal.buyer_id,listing.currency,proposal.amount);
  PERFORM mare_game.market_touch(actor,proposal.buyer_id);
  UPDATE mare_game.market_notifications SET read_at=clock_timestamp()
    WHERE listing_id=listing.id AND subject_id=proposal.id AND kind='proposal_received' AND read_at IS NULL;
  IF operation='market_withdraw' THEN
    PERFORM mare_game.market_notice(listing.seller_id,listing.id,'proposal_withdrawn',proposal.id);
  ELSE
    PERFORM mare_game.market_notice(proposal.buyer_id,listing.id,'proposal_rejected',proposal.id);
  END IF;
  RETURN jsonb_build_object('kind',operation,'listingId',listing.id,'proposalId',proposal.id,'version',listing.version,'proposalVersion',proposal.version,'status',proposal.status);
EXCEPTION WHEN lock_not_available THEN
  RAISE EXCEPTION 'market_busy';
END $$;

REVOKE ALL ON mare_game.market_listings,mare_game.market_proposals,mare_game.market_commissions,mare_game.market_notifications FROM PUBLIC;

REVOKE ALL ON FUNCTION mare_game.market_currency_wallet(uuid,text),mare_game.market_move_listing_currency(uuid,text,bigint) FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT EXECUTE ON FUNCTION mare_game.market_currency_wallet(uuid,text),mare_game.exchange_berry_reserved(uuid) TO mare_runtime;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION mare_game.market_savings(actor uuid,input jsonb) RETURNS jsonb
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
 IF units+coalesce((SELECT w.available+w.reserved FROM mare_game.market_currency_wallet(actor,'kairoseki') w),0)>9007199254740991 THEN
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

