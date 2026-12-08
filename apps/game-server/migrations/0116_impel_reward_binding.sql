-- Preserve existing item identities and quantities while binding Impel supply.
-- Equipment retains its own negotiability after its bound pearls are removed.
CREATE OR REPLACE FUNCTION pg_temp.bind_impel_item(value jsonb, owner uuid)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
DECLARE result jsonb := value;
BEGIN
 IF value IS NULL OR jsonb_typeof(value)<>'object' THEN RETURN value; END IF;
 IF value->>'boundToCharacter' IS NULL AND (
   value->>'def' IN ('58','59','60') OR
   ((value ? 'pearlId' OR (value->>'def')::integer BETWEEN 33 AND 57)
    AND (COALESCE(value->>'origin','') ~* 'impel[[:space:]]*down'
      OR COALESCE(value->>'id','') LIKE 'pearl-from-impel-%'))
 ) THEN
  result := result || jsonb_build_object('binding','character','boundToCharacter',owner);
 END IF;
 IF jsonb_typeof(value->'sockets')='array' AND NOT (value ? 'socketBindings')
    AND EXISTS(SELECT 1 FROM jsonb_array_elements(value->'sockets') pearl WHERE pearl<>'null'::jsonb) THEN
  result := result || jsonb_build_object('socketBindings',(
   SELECT jsonb_agg(CASE WHEN pearl='null'::jsonb THEN 'null'::jsonb ELSE to_jsonb(owner) END ORDER BY position)
   FROM jsonb_array_elements(value->'sockets') WITH ORDINALITY socket(pearl,position)
  ));
 END IF;
 RETURN result;
END $$;

-- Release only live trades whose offered item now has an owner restriction.
-- No completed trade or immutable receipt is rewritten.
WITH cancelled AS (
 UPDATE mare_game.social_trades t SET status='cancelled',ended_at=clock_timestamp(),
   offer_version=offer_version+1,initiator_locked=false,target_locked=false,
   initiator_confirmed=false,target_confirmed=false
 WHERE t.status IN ('pending','active') AND EXISTS(
  SELECT 1 FROM mare_game.social_trade_reservations r WHERE r.trade_id=t.id
   AND pg_temp.bind_impel_item(r.item,r.character_id) IS DISTINCT FROM r.item
 ) RETURNING t.id
)
DELETE FROM mare_game.social_trade_members m USING cancelled c WHERE m.trade_id=c.id;

WITH changed AS (
 SELECT i.character_id,
  COALESCE((SELECT jsonb_agg(pg_temp.bind_impel_item(item,i.character_id) ORDER BY position)
   FROM jsonb_array_elements(i.inventory) WITH ORDINALITY slots(item,position)),'[]'::jsonb) inventory,
  COALESCE((SELECT jsonb_object_agg(slot,pg_temp.bind_impel_item(item,i.character_id))
   FROM jsonb_each(i.equipment) slots(slot,item)),'{}'::jsonb) equipment
 FROM mare_game.game_inventory i
)
UPDATE mare_game.game_inventory i SET inventory=c.inventory,equipment=c.equipment
FROM changed c WHERE i.character_id=c.character_id
 AND (i.inventory IS DISTINCT FROM c.inventory OR i.equipment IS DISTINCT FROM c.equipment);

-- Use the existing escrow cancellation path: return the item through official
-- mail, release every outstanding offer in its original currency, retain history.
DO $$
DECLARE listing mare_game.market_listings;
BEGIN
 FOR listing IN SELECT * FROM mare_game.market_listings
  WHERE status='active' AND pg_temp.bind_impel_item(item,seller_id) IS DISTINCT FROM item
  ORDER BY id FOR UPDATE
 LOOP
  listing.item := pg_temp.bind_impel_item(listing.item,listing.seller_id);
  PERFORM mare_game.market_finish(listing,NULL,'cancelled',NULL,NULL,NULL);
 END LOOP;
END $$;

WITH changed AS (
 SELECT m.id,jsonb_agg(pg_temp.bind_impel_item(item,m.character_id) ORDER BY position) attachments
 FROM mare_game.social_mail m CROSS JOIN LATERAL jsonb_array_elements(m.attachments) WITH ORDINALITY a(item,position)
 WHERE m.claimed_at IS NULL GROUP BY m.id
)
UPDATE mare_game.social_mail m SET attachments=c.attachments FROM changed c
WHERE m.id=c.id AND m.attachments IS DISTINCT FROM c.attachments;

DROP FUNCTION pg_temp.bind_impel_item(jsonb,uuid);

-- Only the audited main #477 simulation signature advances. No fight state,
-- timing, monster identity or historical inventory/loot receipt is rewritten.
UPDATE mare_game.character_battles
SET simulation=jsonb_set(simulation,'{rulesHash}',to_jsonb('528ad64b7ed71f975ecd4805ccece680f1b828dbe3eedaf5e37045ba397ef95e'::text),false)
WHERE simulation->>'rulesHash'='e381bc33173cd106bc6543b1d0ef6ae68043d30ba5cd84c7896c7ccd88ab2b94';
UPDATE mare_game.party_instances
SET simulation=jsonb_set(simulation,'{rulesHash}',to_jsonb('528ad64b7ed71f975ecd4805ccece680f1b828dbe3eedaf5e37045ba397ef95e'::text),false)
WHERE simulation->>'rulesHash'='e381bc33173cd106bc6543b1d0ef6ae68043d30ba5cd84c7896c7ccd88ab2b94';
UPDATE mare_game.weekly_boss_events
SET simulation=jsonb_set(simulation,'{rulesHash}',to_jsonb('528ad64b7ed71f975ecd4805ccece680f1b828dbe3eedaf5e37045ba397ef95e'::text),false)
WHERE simulation->>'rulesHash'='e381bc33173cd106bc6543b1d0ef6ae68043d30ba5cd84c7896c7ccd88ab2b94';
