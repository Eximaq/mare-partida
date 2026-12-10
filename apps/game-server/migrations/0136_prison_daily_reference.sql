-- Keep the highest cleared floor; each Brasília day has its own progress/receipts.
ALTER TABLE mare_game.prison_milestones DROP CONSTRAINT prison_milestones_character_id_floor_fkey;
ALTER TABLE mare_game.prison_floors DROP CONSTRAINT prison_floors_pkey;
ALTER TABLE mare_game.prison_milestones DROP CONSTRAINT prison_milestones_pkey;
ALTER TABLE mare_game.prison_floors ADD COLUMN cycle_day date;
ALTER TABLE mare_game.prison_milestones ADD COLUMN cycle_day date;
UPDATE mare_game.prison_floors SET cycle_day=(completed_at AT TIME ZONE 'America/Sao_Paulo')::date;
UPDATE mare_game.prison_milestones m SET cycle_day=f.cycle_day FROM mare_game.prison_floors f WHERE f.character_id=m.character_id AND f.floor=m.floor;
ALTER TABLE mare_game.prison_floors ALTER COLUMN cycle_day SET NOT NULL;
ALTER TABLE mare_game.prison_milestones ALTER COLUMN cycle_day SET NOT NULL;
ALTER TABLE mare_game.prison_floors ADD PRIMARY KEY(character_id,cycle_day,floor);
ALTER TABLE mare_game.prison_milestones ADD PRIMARY KEY(character_id,cycle_day,floor);
ALTER TABLE mare_game.prison_milestones ADD FOREIGN KEY(character_id,cycle_day,floor) REFERENCES mare_game.prison_floors(character_id,cycle_day,floor);
DO $$ DECLARE constraint_name text; BEGIN
 FOR constraint_name IN SELECT conname FROM pg_constraint WHERE conrelid='mare_game.prison_milestones'::regclass AND contype='c' AND pg_get_constraintdef(oid) LIKE '%item_id%' LOOP
  EXECUTE format('ALTER TABLE mare_game.prison_milestones DROP CONSTRAINT %I',constraint_name);
 END LOOP;
END $$;
ALTER TABLE mare_game.prison_milestones ADD CONSTRAINT prison_milestones_item_id_check CHECK(item_id='impel-milestone-'||floor OR item_id='impel-milestone-'||floor||'-'||cycle_day::text);
UPDATE mare_game.character_prison SET state=state||jsonb_build_object('day',(clock_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date::text,'dailyCleared',(state->>'cleared')::integer,'dailyStart',1) WHERE NOT state ? 'day';
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT INSERT(cycle_day) ON mare_game.prison_floors,mare_game.prison_milestones TO mare_runtime;
 END IF;
END $$;
