ALTER TABLE mare_game.profile_events DROP CONSTRAINT profile_events_action_check;
ALTER TABLE mare_game.profile_events ADD CONSTRAINT profile_events_action_check
  CHECK (action IN ('profile.appearance','profile.preferences','profile.identity','profile.change-class','profile.change-faction'));
