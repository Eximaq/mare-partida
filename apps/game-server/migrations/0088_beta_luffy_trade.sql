-- Only the original Luffy catalog item and explicit donor provenance qualify.
CREATE OR REPLACE FUNCTION mare_game.beta_donor_luffy(item jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE RETURNS NULL ON NULL INPUT AS $$
 SELECT item->>'def'='246' AND coalesce(item->>'origin','') ~* '^(Doação (ao |do )?BETA|Apoio (ao |do )?BETA|Apoiador do BETA|Benefício (da doação )?BETA)$'
$$;
REVOKE ALL ON FUNCTION mare_game.beta_donor_luffy(jsonb) FROM PUBLIC;

WITH donor_items AS (
 SELECT character_id,attachment->>'id' AS item_id
 FROM mare_game.social_mail CROSS JOIN LATERAL jsonb_array_elements(attachments) attachment
 WHERE reward_id='beta-donation' AND attachment->>'def'='246'
), updated AS (
 SELECT i.character_id,
   (SELECT coalesce(jsonb_agg(CASE WHEN mare_game.beta_donor_luffy(item)
       OR EXISTS(SELECT 1 FROM donor_items d WHERE d.character_id=i.character_id AND d.item_id=item->>'id')
     THEN item-'binding'-'boundToCharacter' ELSE item END ORDER BY n),'[]'::jsonb)
     FROM jsonb_array_elements(i.inventory) WITH ORDINALITY AS items(item,n)) AS inventory,
   CASE WHEN mare_game.beta_donor_luffy(i.equipment->'visual_completo') OR EXISTS(
       SELECT 1 FROM donor_items d WHERE d.character_id=i.character_id AND d.item_id=i.equipment->'visual_completo'->>'id')
     THEN jsonb_set(i.equipment,'{visual_completo}',(i.equipment->'visual_completo')-'binding'-'boundToCharacter')
     ELSE i.equipment END AS equipment
 FROM mare_game.game_inventory i
 WHERE EXISTS(SELECT 1 FROM donor_items d WHERE d.character_id=i.character_id)
   OR mare_game.beta_donor_luffy(i.equipment->'visual_completo')
   OR EXISTS(SELECT 1 FROM jsonb_array_elements(i.inventory) item WHERE mare_game.beta_donor_luffy(item))
)
UPDATE mare_game.game_inventory i SET inventory=u.inventory,equipment=u.equipment FROM updated u
 WHERE i.character_id=u.character_id AND (i.inventory IS DISTINCT FROM u.inventory OR i.equipment IS DISTINCT FROM u.equipment);

UPDATE mare_game.social_mail m SET attachments=(
 SELECT jsonb_agg(CASE WHEN item->>'def'='246' THEN item-'binding'-'boundToCharacter' ELSE item END ORDER BY n)
 FROM jsonb_array_elements(m.attachments) WITH ORDINALITY AS items(item,n)
)
WHERE m.reward_id='beta-donation' AND m.claimed_at IS NULL
 AND EXISTS(SELECT 1 FROM jsonb_array_elements(m.attachments) item WHERE item->>'def'='246');

DROP FUNCTION mare_game.beta_donor_luffy(jsonb);
