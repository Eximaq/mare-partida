-- Scheduled occurrences have system authorship and a durable identity. Existing
-- operator events, reward receipts, profiles and approval flags remain intact.
ALTER TABLE mare_game.weekly_boss_events
 ADD COLUMN IF NOT EXISTS occurrence_key text;
ALTER TABLE mare_game.weekly_boss_events ALTER COLUMN created_by DROP NOT NULL;
ALTER TABLE mare_game.weekly_boss_events
 DROP CONSTRAINT IF EXISTS weekly_boss_event_authorship;
ALTER TABLE mare_game.weekly_boss_events
 ADD CONSTRAINT weekly_boss_event_authorship CHECK (
  created_by IS NOT NULL OR (mode='official' AND occurrence_key IS NOT NULL)
 );
CREATE UNIQUE INDEX IF NOT EXISTS weekly_boss_scheduled_occurrence
 ON mare_game.weekly_boss_events(occurrence_key) WHERE occurrence_key IS NOT NULL;
ALTER TABLE mare_game.weekly_boss_audit
 DROP CONSTRAINT IF EXISTS weekly_boss_audit_action_check;
ALTER TABLE mare_game.weekly_boss_audit
 ADD CONSTRAINT weekly_boss_audit_action_check CHECK (
  action IN ('configure','activate','test','cancel','won','expired','scheduled','schedule_blocked')
 );
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT INSERT(occurrence_key) ON mare_game.weekly_boss_events TO mare_runtime;
 END IF;
END $$;
