ALTER TABLE mare_game.crew_missions DROP CONSTRAINT IF EXISTS crew_missions_kind_check;
ALTER TABLE mare_game.crew_missions ADD CONSTRAINT crew_missions_kind_check
  CHECK(kind IN ('kills','bosses','donations','sea-war','kingdom-war'));
ALTER TABLE mare_game.crew_activity_events DROP CONSTRAINT IF EXISTS crew_activity_events_kind_check;
ALTER TABLE mare_game.crew_activity_events ADD CONSTRAINT crew_activity_events_kind_check
  CHECK(kind IN ('kills','bosses','donations','kingdom-war'));
ALTER TABLE mare_game.crew_contribution_coins DROP CONSTRAINT IF EXISTS crew_contribution_coins_mission_kind_check;
ALTER TABLE mare_game.crew_contribution_coins ADD CONSTRAINT crew_contribution_coins_mission_kind_check
  CHECK(mission_kind IN ('kills','bosses','donations','kingdom-war'));
ALTER TABLE mare_game.profession_events DROP CONSTRAINT IF EXISTS profession_events_kind_check;
ALTER TABLE mare_game.profession_events ADD CONSTRAINT profession_events_kind_check
  CHECK(kind IN ('kill','donation','prison','weekly-boss','kingdom-war'));
ALTER TABLE mare_game.profession_xp DROP CONSTRAINT IF EXISTS profession_xp_objective_check;
ALTER TABLE mare_game.profession_xp ADD CONSTRAINT profession_xp_objective_check
  CHECK(objective IN ('donation','hunt','collection','prison','boss','war'));

-- Existing completed editions keep their original rewards, without retroactive
-- mission XP or coins. Future editions settle these missions atomically with mail.
UPDATE mare_game.kingdom_war_editions SET state=state||jsonb_build_object('crewMissionSettled',true)
  WHERE state->>'phase'='finished' AND NOT (state ? 'crewMissionSettled');

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
    GRANT UPDATE(spec) ON mare_game.profession_weeks TO mare_runtime;
  END IF;
END $$;
