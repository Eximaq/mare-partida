-- Existing runtime roles must be able to read public availability and run the
-- daily war. Receipt history remains immutable; operators are not granted here.
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT SELECT ON mare_game.god_valley_events,mare_game.god_valley_members,mare_game.god_valley_wallets,
   mare_game.god_valley_rewards,mare_game.god_valley_purchases,mare_game.god_valley_consumptions TO mare_runtime;
  GRANT INSERT(id,edition_id,room_index,state),UPDATE(state,tick_at,updated_at) ON mare_game.god_valley_events TO mare_runtime;
  GRANT INSERT(event_id,edition_id,character_id,account_id,faction_id),UPDATE(last_seen,left_at),DELETE ON mare_game.god_valley_members TO mare_runtime;
  GRANT INSERT(character_id,balance),UPDATE(balance,updated_at) ON mare_game.god_valley_wallets TO mare_runtime;
  GRANT INSERT(event_id,edition_id,account_id,character_id,coins,detail) ON mare_game.god_valley_rewards TO mare_runtime;
  GRANT INSERT(character_id,request_id,branch,cost,mail_id) ON mare_game.god_valley_purchases TO mare_runtime;
  GRANT INSERT(event_id,character_id,step,health,energy) ON mare_game.god_valley_consumptions TO mare_runtime;
 END IF;
END $$;
