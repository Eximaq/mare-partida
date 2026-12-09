-- Promote only the audited simulation signature from main 4ee12b77.
-- Forge transfer and XP trading policy preserve every in-flight combat value.
-- Unknown signatures stay fenced; no timer, health, receipt or progression is reset.
UPDATE mare_game.character_battles
SET simulation=jsonb_set(simulation,'{rulesHash}',to_jsonb('b18149ae6ce1f96e23d80342e6d80cb995e0405bb03e154d2a644ef059c2279e'::text),false)
WHERE simulation->>'rulesHash'='93adc3f46d2b5e0909b78a3bddf082e22e5be537a98270e024721cff9d9eae4a';
UPDATE mare_game.party_instances
SET simulation=jsonb_set(simulation,'{rulesHash}',to_jsonb('b18149ae6ce1f96e23d80342e6d80cb995e0405bb03e154d2a644ef059c2279e'::text),false)
WHERE simulation->>'rulesHash'='93adc3f46d2b5e0909b78a3bddf082e22e5be537a98270e024721cff9d9eae4a';
UPDATE mare_game.weekly_boss_events
SET simulation=jsonb_set(simulation,'{rulesHash}',to_jsonb('b18149ae6ce1f96e23d80342e6d80cb995e0405bb03e154d2a644ef059c2279e'::text),false)
WHERE simulation->>'rulesHash'='93adc3f46d2b5e0909b78a3bddf082e22e5be537a98270e024721cff9d9eae4a';
