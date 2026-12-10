-- Pearl catalog IDs are append-only. Levels 4 and 5 of all five attributes
-- become negotiable without recreating items or changing their provenance.
CREATE OR REPLACE FUNCTION pg_temp.release_high_pearl(value jsonb, owner uuid)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
DECLARE result jsonb := value;
BEGIN
 IF value IS NULL OR jsonb_typeof(value)<>'object' THEN RETURN value; END IF;
 IF value->>'def' IN ('36','37','41','42','46','47','51','52','56','57') THEN
  result := result - 'binding' - 'boundToCharacter';
 END IF;
 IF jsonb_typeof(value->'sockets')='array' AND EXISTS(
  SELECT 1 FROM jsonb_array_elements_text(value->'sockets') p(id)
  WHERE p.id ~ '^pearl_(for|des|vit|int|esp)_[45]$'
 ) THEN
  result := jsonb_set(result,'{socketBindings}',(
   SELECT jsonb_agg(CASE
    WHEN pearl='null'::jsonb OR pearl#>>'{}' ~ '^pearl_(for|des|vit|int|esp)_[45]$' THEN 'null'::jsonb
    WHEN jsonb_typeof(value->'socketBindings')='array' THEN COALESCE(value->'socketBindings'->(position::integer-1),'null'::jsonb)
    ELSE to_jsonb(owner)
   END ORDER BY position)
   FROM jsonb_array_elements(value->'sockets') WITH ORDINALITY s(pearl,position)
  ),true);
 END IF;
 RETURN result;
END $$;

WITH changed AS (
 SELECT i.character_id,
  COALESCE((SELECT jsonb_agg(pg_temp.release_high_pearl(item,i.character_id) ORDER BY position)
    FROM jsonb_array_elements(i.inventory) WITH ORDINALITY a(item,position)),'[]'::jsonb) inventory,
  COALESCE((SELECT jsonb_agg(pg_temp.release_high_pearl(item,i.character_id) ORDER BY position)
    FROM jsonb_array_elements(i.warehouse) WITH ORDINALITY a(item,position)),'[]'::jsonb) warehouse,
  COALESCE((SELECT jsonb_object_agg(slot,pg_temp.release_high_pearl(item,i.character_id))
    FROM jsonb_each(i.equipment) a(slot,item)),'{}'::jsonb) equipment
 FROM mare_game.game_inventory i
)
UPDATE mare_game.game_inventory i SET inventory=c.inventory,warehouse=c.warehouse,equipment=c.equipment
FROM changed c WHERE i.character_id=c.character_id
 AND (i.inventory IS DISTINCT FROM c.inventory OR i.warehouse IS DISTINCT FROM c.warehouse OR i.equipment IS DISTINCT FROM c.equipment);

-- Only undelivered mail changes. Claimed mail and completed trade/market
-- receipts remain historical; quantities and once-only delivery keys stay intact.
WITH changed AS (
 SELECT m.id,jsonb_agg(pg_temp.release_high_pearl(item,m.character_id) ORDER BY position) attachments
 FROM mare_game.social_mail m CROSS JOIN LATERAL jsonb_array_elements(m.attachments) WITH ORDINALITY a(item,position)
 WHERE m.claimed_at IS NULL GROUP BY m.id
)
UPDATE mare_game.social_mail m SET attachments=c.attachments FROM changed c
WHERE m.id=c.id AND m.attachments IS DISTINCT FROM c.attachments;

DROP FUNCTION pg_temp.release_high_pearl(jsonb,uuid);
