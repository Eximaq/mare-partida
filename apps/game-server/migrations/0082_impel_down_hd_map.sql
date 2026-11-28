-- Impel Down keeps its world dimensions and the player/enemy spawn anchors.
-- The new floor includes every previously walkable point, so saved positions,
-- paths and active attacks remain valid. Only the known world signature changes;
-- battle state, prison progression, rewards and historical receipts stay intact.
-- Recognize both the Marineford migration endpoint and the subsequent HUD release.
UPDATE mare_game.character_world
SET rules_hash='3669f4a8f31fda7cbc22d3e9d16a69b216739ffd57ab7e76b73b153f6dcc0b7f'
WHERE rules_hash IN ('a24fd0cc9dd735b8be11a4103dc358877599de95a45c8c0036b841c254e5f6c8','649378e42f14cb79e393981ccfa5f675128ebbdacf059d5c01e5b8782726d629');

-- Rehearsal exits can restore a previously saved world snapshot. Promote the
-- same known predecessors there without changing position, path or timing.
UPDATE mare_game.weekly_boss_members
SET return_world=jsonb_set(return_world,'{rulesHash}',to_jsonb('3669f4a8f31fda7cbc22d3e9d16a69b216739ffd57ab7e76b73b153f6dcc0b7f'::text),false)
WHERE return_world->>'rulesHash' IN ('a24fd0cc9dd735b8be11a4103dc358877599de95a45c8c0036b841c254e5f6c8','649378e42f14cb79e393981ccfa5f675128ebbdacf059d5c01e5b8782726d629');
