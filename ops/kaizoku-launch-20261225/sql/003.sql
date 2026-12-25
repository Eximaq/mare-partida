BEGIN;
SET LOCAL lock_timeout='1s';
CREATE TABLE IF NOT EXISTS mare_game.launch_contract_xp(
 character_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE CASCADE,
 period text NOT NULL CHECK(period IN ('daily','weekly')), cycle integer NOT NULL,
 objective text NOT NULL, level integer NOT NULL CHECK(level>0), monster text NOT NULL,
 area text NOT NULL, base integer NOT NULL CHECK(base>0), version integer NOT NULL DEFAULT 1,
 xp integer NOT NULL CHECK(xp=base*(case when period='daily' then 7 else 49 end)),
 PRIMARY KEY(character_id,period,cycle,objective)
);
COMMIT;
