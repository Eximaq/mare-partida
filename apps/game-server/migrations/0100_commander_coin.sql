ALTER TABLE mare_game.character_hierarchy
  DROP CONSTRAINT character_hierarchy_tier_check,
  ADD CHECK (tier BETWEEN 1 AND 8);

ALTER TABLE mare_game.hierarchy_promotions
  DROP CONSTRAINT hierarchy_promotions_tier_before_check,
  DROP CONSTRAINT hierarchy_promotions_check1,
  ADD CHECK (tier_before BETWEEN 1 AND 6),
  ADD CONSTRAINT hierarchy_promotions_required_level CHECK (level >= CASE tier_after
    WHEN 2 THEN 20 WHEN 3 THEN 50 WHEN 4 THEN 75 WHEN 5 THEN 100
    WHEN 6 THEN 135 WHEN 7 THEN 170 ELSE 2147483647 END);
