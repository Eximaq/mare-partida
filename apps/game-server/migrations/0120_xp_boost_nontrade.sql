-- Persisted catalog identities: 186 = contract XP boost, 247 = Kairoseki XP boost.
-- The runtime additionally rejects every definition whose kind is xp-boost.
CREATE OR REPLACE FUNCTION mare_game.is_xp_boost_item(value jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE STRICT SET search_path=pg_catalog AS $$
 SELECT value->>'def' IN ('186','247')
$$;

-- Release pending exchanges without rewriting completed receipts or moving any
-- inventory item. Deleting memberships cascades their escrow reservations.
WITH cancelled AS (
 UPDATE mare_game.social_trades t SET status='cancelled',ended_at=clock_timestamp(),
   offer_version=offer_version+1,initiator_locked=false,target_locked=false,
   initiator_confirmed=false,target_confirmed=false
 WHERE t.status IN ('pending','active') AND EXISTS(
  SELECT 1 FROM mare_game.social_trade_reservations r
  WHERE r.trade_id=t.id AND mare_game.is_xp_boost_item(r.item)
 ) RETURNING t.id
)
DELETE FROM mare_game.social_trade_members m USING cancelled c WHERE m.trade_id=c.id;

-- Existing market escrow owns the item until the normal cancellation path
-- returns it through mail and refunds each proposal in its original currency.
-- The active predicate makes repeated application harmless; completed sales,
-- their proceeds and existing official reward mail remain unchanged.
DO $$
DECLARE listing mare_game.market_listings;
BEGIN
 FOR listing IN SELECT * FROM mare_game.market_listings
  WHERE status='active' AND mare_game.is_xp_boost_item(item)
  ORDER BY id FOR UPDATE
 LOOP
  PERFORM mare_game.market_finish(listing,NULL,'cancelled',NULL,NULL,NULL);
 END LOOP;
END $$;

-- Fence SQL writers as well as the current API. A rejected market command
-- rolls back its inventory/currency changes in the same transaction.
CREATE OR REPLACE FUNCTION mare_game.guard_xp_boost_listing() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NEW.status IN ('active','sold') AND mare_game.is_xp_boost_item(NEW.item) THEN
  RAISE EXCEPTION 'market_item_untradable';
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_xp_boost_listing ON mare_game.market_listings;
CREATE TRIGGER guard_xp_boost_listing BEFORE INSERT OR UPDATE OF item,status
ON mare_game.market_listings FOR EACH ROW EXECUTE FUNCTION mare_game.guard_xp_boost_listing();

CREATE OR REPLACE FUNCTION mare_game.guard_xp_boost_proposal() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NEW.status IN ('pending','accepted') AND EXISTS(
  SELECT 1 FROM mare_game.market_listings l
  WHERE l.id=NEW.listing_id AND mare_game.is_xp_boost_item(l.item)
 ) THEN
  RAISE EXCEPTION 'market_item_untradable';
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_xp_boost_proposal ON mare_game.market_proposals;
CREATE TRIGGER guard_xp_boost_proposal BEFORE INSERT OR UPDATE OF listing_id,status,amount
ON mare_game.market_proposals FOR EACH ROW EXECUTE FUNCTION mare_game.guard_xp_boost_proposal();

CREATE OR REPLACE FUNCTION mare_game.guard_xp_boost_trade() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF mare_game.is_xp_boost_item(NEW.item) THEN RAISE EXCEPTION 'trade_item_ineligible'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_xp_boost_trade ON mare_game.social_trade_reservations;
CREATE TRIGGER guard_xp_boost_trade BEFORE INSERT OR UPDATE OF item,quantity
ON mare_game.social_trade_reservations FOR EACH ROW EXECUTE FUNCTION mare_game.guard_xp_boost_trade();

REVOKE ALL ON FUNCTION mare_game.is_xp_boost_item(jsonb),mare_game.guard_xp_boost_listing(),
 mare_game.guard_xp_boost_proposal(),mare_game.guard_xp_boost_trade() FROM PUBLIC;
