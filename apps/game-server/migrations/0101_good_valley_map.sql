-- Good Valley adds a new battlefield without changing existing map geometry.
-- Promote only the deployed East Blue signature; preserve every saved map,
-- position, path and motion timestamp, including rehearsal return snapshots.
-- Append after the existing Commander Coin migration (0100).
UPDATE mare_game.character_world
SET rules_hash='6101ad3f21b66e11a5240d321dbe23502fccf46375c0422d0e80c88477393958'
WHERE rules_hash='98ff72670e18197a4cf309336da876b204b0c166bb59af56e1ba51e12a77f15e';

UPDATE mare_game.weekly_boss_members
SET return_world=jsonb_set(return_world,'{rulesHash}',to_jsonb('6101ad3f21b66e11a5240d321dbe23502fccf46375c0422d0e80c88477393958'::text),false)
WHERE return_world->>'rulesHash'='98ff72670e18197a4cf309336da876b204b0c166bb59af56e1ba51e12a77f15e';
