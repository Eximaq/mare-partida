-- 0130 promoted the live world catalog when Chronicles was released. Saved
-- weekly rehearsal returns need that same audited promotion before restoration.
-- Preserve routes, clocks, battle snapshots and every unknown signature.
UPDATE mare_game.weekly_boss_members
SET return_world=jsonb_set(return_world,'{rulesHash}',to_jsonb('0eba66c7c8fcdd663d8cdcfcc1155f76a6fc7430375192ffd1b3a0722a4d98c1'::text),false)
WHERE return_world->>'rulesHash'='297a22af6b9ac7cb1295798d9f8a590a4c228f5016bf4cc35a1408010984022a';
