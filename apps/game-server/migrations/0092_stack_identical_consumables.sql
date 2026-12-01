-- Append-only catalog IDs: Haki book, XP +100%, XP +50%, Drop, class and faction.
WITH candidates AS (
 SELECT i.character_id, slot.item, slot.position,
   (slot.item - ARRAY['id','origin','obtainedAt','qty','rarity']) ||
     jsonb_build_object('rarity',COALESCE(slot.item->>'rarity',
       'epic')) AS traits
 FROM mare_game.game_inventory i CROSS JOIN LATERAL jsonb_array_elements(i.inventory) WITH ORDINALITY AS slot(item,position)
 WHERE slot.item->>'def' IN ('61','186','247','248','249','250')
   AND NOT EXISTS (
     SELECT 1 FROM mare_game.social_trade_reservations r
      WHERE r.character_id=i.character_id AND r.item_id=slot.item->>'id'
   )
), groups AS (
 SELECT character_id, traits, min(position) AS first_slot,
        sum(COALESCE((item->>'qty')::integer,1)) AS quantity,
        CASE WHEN count(DISTINCT COALESCE(item->>'origin',''))<2 THEN min(item->>'origin') ELSE 'Origens variadas' END AS origin
 FROM candidates GROUP BY character_id,traits
 HAVING count(*)>1 AND sum(COALESCE((item->>'qty')::integer,1))<=99999
), changed AS (
 SELECT i.character_id, jsonb_agg(
   CASE WHEN g.first_slot=p.position THEN p.item || jsonb_strip_nulls(jsonb_build_object('qty',g.quantity,'origin',g.origin))
        ELSE p.item END ORDER BY p.position
 ) FILTER (WHERE g.first_slot IS NULL OR g.first_slot=p.position) AS inventory
 FROM mare_game.game_inventory i CROSS JOIN LATERAL jsonb_array_elements(i.inventory) WITH ORDINALITY AS p(item,position)
 LEFT JOIN candidates c ON c.character_id=i.character_id AND c.position=p.position
 LEFT JOIN groups g ON g.character_id=i.character_id AND g.traits=c.traits
 WHERE i.character_id IN (SELECT character_id FROM groups)
 GROUP BY i.character_id
)
UPDATE mare_game.game_inventory i SET inventory=changed.inventory FROM changed WHERE i.character_id=changed.character_id;
