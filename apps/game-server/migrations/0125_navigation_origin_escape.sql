-- Navigation can now escape a walkable origin whose grid-cell center is blocked.
-- Promote only the deployed Good Valley navigation signature. Map geometry,
-- positions, paths, motion clocks and control leases remain unchanged.
UPDATE mare_game.character_world
SET rules_hash='297a22af6b9ac7cb1295798d9f8a590a4c228f5016bf4cc35a1408010984022a'
WHERE rules_hash='6101ad3f21b66e11a5240d321dbe23502fccf46375c0422d0e80c88477393958';

UPDATE mare_game.weekly_boss_members
SET return_world=jsonb_set(return_world,'{rulesHash}',to_jsonb('297a22af6b9ac7cb1295798d9f8a590a4c228f5016bf4cc35a1408010984022a'::text),false)
WHERE return_world->>'rulesHash'='6101ad3f21b66e11a5240d321dbe23502fccf46375c0422d0e80c88477393958';
