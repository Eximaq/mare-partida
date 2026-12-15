GRANT SELECT,INSERT,UPDATE ON mare_game.parties,mare_game.party_members,mare_game.party_invites,mare_game.party_instances TO mare_runtime;
GRANT DELETE ON mare_game.party_members TO mare_runtime;
GRANT SELECT,INSERT ON mare_game.party_deaths,mare_game.party_experience TO mare_runtime;
-- Run as migration owner, only on the isolated Phase 2 game database.
GRANT USAGE ON SCHEMA mare_game TO mare_runtime;
GRANT SELECT, INSERT ON mare_game.accounts TO mare_runtime;
GRANT UPDATE (auth_epoch) ON mare_game.accounts TO mare_runtime;
GRANT SELECT, INSERT ON mare_game.characters TO mare_runtime;
-- Commands may advance the concurrency version, never rewrite identity or progression.
GRANT UPDATE (state_version) ON mare_game.characters TO mare_runtime;
GRANT SELECT ON mare_game.character_journey_ledger TO mare_runtime;
GRANT INSERT (character_id, request_id, version_before) ON mare_game.character_journey_ledger TO mare_runtime;
-- Reward transactions may update XP/gold/level; catalog and level history stay immutable.
GRANT SELECT ON mare_game.character_progression TO mare_runtime;
GRANT INSERT (character_id) ON mare_game.character_progression TO mare_runtime;
GRANT UPDATE (experience, gold, level, level_start_experience, xp_boost_until) ON mare_game.character_progression TO mare_runtime;
GRANT SELECT ON mare_game.character_hunts, mare_game.character_hunt_rewards TO mare_runtime;
GRANT INSERT (character_id, request_id, version_before) ON mare_game.character_hunts TO mare_runtime;
GRANT INSERT (character_id, request_id, version_before, experience_before, gold_before) ON mare_game.character_hunt_rewards TO mare_runtime;
-- Historical 3F storage is frozen after the 0008 copy. Reapplying removes old grants.
REVOKE ALL ON mare_game.character_combats, mare_game.character_combat_rounds, mare_game.character_combat_rewards FROM mare_runtime;
GRANT SELECT ON mare_game.combat_encounters, mare_game.combat_rounds, mare_game.combat_rewards TO mare_runtime;
GRANT INSERT (character_id, begin_request_id, last_request_id, ordinal, fighter, player_hp, next_attack_at) ON mare_game.combat_encounters TO mare_runtime;
GRANT UPDATE (player_hp, enemy_hp, phase, turn, next_attack_at, last_request_id, closed_at) ON mare_game.combat_encounters TO mare_runtime;
GRANT INSERT (character_id, encounter_id, request_id, turn, version_before, player_before, enemy_before, player_damage, enemy_damage) ON mare_game.combat_rounds TO mare_runtime;
GRANT INSERT (character_id, encounter_id, request_id, version_before, experience_before, gold_before) ON mare_game.combat_rewards TO mare_runtime;
-- Immutable receipts; runtime cannot rewrite or purge replay protection.
GRANT SELECT ON mare_game.character_commands TO mare_runtime;
GRANT INSERT (character_id, request_id, request_hash, result) ON mare_game.character_commands TO mare_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON mare_game.app_sessions, mare_game.auth_flows,
    mare_game.character_control, mare_game.auth_rate_limits, mare_game.provider_revocations TO mare_runtime;

GRANT SELECT ON mare_game.progression_levels,mare_game.character_level_ledger TO mare_runtime;
GRANT INSERT (character_id,level,request_id,experience_total,version_before) ON mare_game.character_level_ledger TO mare_runtime;

GRANT SELECT ON mare_game.character_attribute_ledger TO mare_runtime;
GRANT INSERT (character_id,request_id,version_before,strength,dexterity,vitality,intelligence,spirit) ON mare_game.character_attribute_ledger TO mare_runtime;
GRANT SELECT ON mare_game.character_attribute_resets TO mare_runtime;
GRANT INSERT (character_id,request_id,version_before,item_id,allocated_before,refunded) ON mare_game.character_attribute_resets TO mare_runtime;

GRANT SELECT ON mare_game.item_catalog,mare_game.character_inventory,mare_game.character_equipment,mare_game.inventory_ledger TO mare_runtime;
GRANT INSERT (character_id,item_id,quantity) ON mare_game.character_inventory TO mare_runtime;
GRANT UPDATE (quantity) ON mare_game.character_inventory TO mare_runtime;
GRANT INSERT (character_id,slot,item_id),DELETE ON mare_game.character_equipment TO mare_runtime;
GRANT UPDATE (item_id) ON mare_game.character_equipment TO mare_runtime;
GRANT INSERT (character_id,request_id,event,item_id,version_before,quantity_before,quantity_delta,gold_before,gold_delta,encounter_id,previous_item_id) ON mare_game.inventory_ledger TO mare_runtime;

GRANT SELECT ON mare_game.game_inventory,mare_game.game_inventory_events TO mare_runtime;
GRANT INSERT (character_id,inventory,equipment,materials,potions,forge_seq,forge_history,alpha_snapshot,initialized_request_id) ON mare_game.game_inventory TO mare_runtime;
GRANT UPDATE (inventory,equipment,materials,potions,forge_seq,forge_history) ON mare_game.game_inventory TO mare_runtime;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='mare_game' AND table_name='game_inventory' AND column_name='mana_potions') THEN
    GRANT UPDATE (mana_potions) ON mare_game.game_inventory TO mare_runtime;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='mare_game' AND table_name='game_inventory' AND column_name='warehouse') THEN
    GRANT UPDATE (warehouse) ON mare_game.game_inventory TO mare_runtime;
  END IF;
END $$;
GRANT INSERT (character_id,request_id,version_before,action,rules_hash,before_hash,after_hash,gold_before,gold_delta,outcome) ON mare_game.game_inventory_events TO mare_runtime;

GRANT SELECT,INSERT ON mare_game.character_world TO mare_runtime;
GRANT UPDATE (rules_hash,map_id,area,x,y,path,speed,direction,started_at,motion_until) ON mare_game.character_world TO mare_runtime;

GRANT INSERT(world_map_id,enemy_x,enemy_y) ON mare_game.combat_encounters TO mare_runtime;
GRANT SELECT ON mare_game.character_battles TO mare_runtime;
GRANT INSERT (character_id,simulation,control_epoch) ON mare_game.character_battles TO mare_runtime;
GRANT UPDATE (simulation,control_epoch,tick_at) ON mare_game.character_battles TO mare_runtime;
GRANT SELECT ON mare_game.world_battle_rewards TO mare_runtime;
GRANT INSERT (character_id,spawn_id,request_id,area,monster,experience_delta,gold_delta,rules_hash) ON mare_game.world_battle_rewards TO mare_runtime;

GRANT SELECT ON mare_game.contract_progress,mare_game.contract_claims,mare_game.contract_daily_cycles TO mare_runtime;
GRANT INSERT (character_id,cycle,state), UPDATE (state) ON mare_game.contract_daily_cycles TO mare_runtime;
GRANT SELECT ON mare_game.contract_activity_receipts TO mare_runtime;
GRANT INSERT (character_id,kind,source_id) ON mare_game.contract_activity_receipts TO mare_runtime;
GRANT SELECT ON mare_game.contract_weekly_cycles TO mare_runtime;
GRANT INSERT (character_id,cycle,state), UPDATE (state) ON mare_game.contract_weekly_cycles TO mare_runtime;
GRANT INSERT (character_id,contract_id,progress) ON mare_game.contract_progress TO mare_runtime;
GRANT UPDATE (progress) ON mare_game.contract_progress TO mare_runtime;
GRANT INSERT (character_id,contract_id,request_id,version_before,experience_before,gold_before,experience_delta,gold_delta,rules_hash) ON mare_game.contract_claims TO mare_runtime;

GRANT SELECT ON mare_game.character_talents,mare_game.character_talent_events TO mare_runtime;
GRANT INSERT(character_id,build,revision) ON mare_game.character_talents TO mare_runtime;
GRANT UPDATE(build,revision) ON mare_game.character_talents TO mare_runtime;
GRANT INSERT(character_id,request_id,action,revision_before,build_before,build_after,earned,rules_hash) ON mare_game.character_talent_events TO mare_runtime;

GRANT SELECT ON mare_game.battle_talent_steals TO mare_runtime;
GRANT INSERT(character_id,spawn_id,total) ON mare_game.battle_talent_steals TO mare_runtime;
GRANT UPDATE(total) ON mare_game.battle_talent_steals TO mare_runtime;

GRANT SELECT ON mare_game.achievement_progress,mare_game.achievement_visits,mare_game.achievement_claims TO mare_runtime;
GRANT INSERT(character_id,kills,coins,peak_power) ON mare_game.achievement_progress TO mare_runtime;
GRANT UPDATE(kills,coins,peak_power) ON mare_game.achievement_progress TO mare_runtime;
GRANT INSERT(character_id,island_id) ON mare_game.achievement_visits TO mare_runtime;
GRANT INSERT(character_id,achievement_id,request_id,points,progress,version_before,rules_hash) ON mare_game.achievement_claims TO mare_runtime;

GRANT SELECT ON mare_game.character_prison,mare_game.prison_floors,mare_game.prison_milestones TO mare_runtime;
GRANT INSERT(character_id,state),UPDATE(state) ON mare_game.character_prison TO mare_runtime;
GRANT INSERT(character_id,floor,spawn_id,request_id,monster,rules_hash,cycle_day) ON mare_game.prison_floors TO mare_runtime;
GRANT INSERT(character_id,floor,request_id,item_id,cycle_day) ON mare_game.prison_milestones TO mare_runtime;

GRANT SELECT ON mare_game.character_dungeons,mare_game.dungeon_victories,mare_game.dungeon_claims TO mare_runtime;
GRANT INSERT(character_id,state),UPDATE(state) ON mare_game.character_dungeons TO mare_runtime;
GRANT INSERT(character_id,dungeon_id,run_id,spawn_id,request_id,reward,rules_hash) ON mare_game.dungeon_victories TO mare_runtime;
GRANT INSERT(character_id,dungeon_id,request_id,experience_delta,gold_delta) ON mare_game.dungeon_claims TO mare_runtime;

GRANT SELECT ON mare_game.character_hierarchy,mare_game.hierarchy_promotions TO mare_runtime;
GRANT INSERT(character_id,tier,power),UPDATE(tier,power) ON mare_game.character_hierarchy TO mare_runtime;
GRANT INSERT(character_id,request_id,tier_before,tier_after,level,version_before) ON mare_game.hierarchy_promotions TO mare_runtime;

GRANT SELECT ON mare_game.fruit_registrations TO mare_runtime;
GRANT INSERT(character_id,fruit_id,item_id,request_id,version_before) ON mare_game.fruit_registrations TO mare_runtime;

GRANT SELECT ON mare_game.character_profile,mare_game.profile_events TO mare_runtime;
GRANT INSERT(character_id,appearance,preferences,class_builds,starter_classes),UPDATE(appearance,preferences,class_builds,starter_classes) ON mare_game.character_profile TO mare_runtime;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid='mare_game.character_profile'::regclass AND attname='cosmetics' AND NOT attisdropped) THEN
  GRANT UPDATE(cosmetics) ON mare_game.character_profile TO mare_runtime;
 END IF;
END $$;
GRANT INSERT(character_id,request_id,action,version_before,before_state,after_state) ON mare_game.profile_events TO mare_runtime;
GRANT UPDATE(name,class_id,faction_id) ON mare_game.characters TO mare_runtime;

-- Immutable migration allowance: gameplay may read, never grant or modify it.
GRANT SELECT ON mare_game.talent_legacy_allowances TO mare_runtime;

-- Crew membership and finances are separate from temporary party state.
GRANT SELECT ON mare_game.crews,mare_game.crew_members,mare_game.crew_entry_blocks,mare_game.crew_requests,
  mare_game.crew_ledger,mare_game.crew_missions,mare_game.crew_activity_events TO mare_runtime;
GRANT INSERT(id,name,name_key,tag,flag,captain_id,policy,min_level),UPDATE(captain_id,policy,min_level,xp,treasury,facilities,dissolved_at,ship_appearance) ON mare_game.crews TO mare_runtime;
GRANT INSERT(character_id,crew_id,role,joined_at),UPDATE(role),DELETE ON mare_game.crew_members TO mare_runtime;
GRANT INSERT(character_id,until_at),UPDATE(until_at) ON mare_game.crew_entry_blocks TO mare_runtime;
GRANT INSERT(id,crew_id,character_id,sender_id,kind,expires_at),UPDATE(status) ON mare_game.crew_requests TO mare_runtime;
GRANT INSERT(crew_id,character_id,request_id,kind,amount,facility,created_at) ON mare_game.crew_ledger TO mare_runtime;
GRANT INSERT(id,crew_id,cycle,kind,capacity,target,reward_xp),UPDATE(progress,completed_at) ON mare_game.crew_missions TO mare_runtime;
GRANT INSERT(crew_id,character_id,kind,event_id,mission_id) ON mare_game.crew_activity_events TO mare_runtime;
GRANT SELECT, INSERT ON mare_game.crew_elo_totals TO mare_runtime;
GRANT UPDATE(points,updated_at) ON mare_game.crew_elo_totals TO mare_runtime;
GRANT SELECT, INSERT ON mare_game.crew_elo_ledger TO mare_runtime;

-- Also provision runtimes created after the territorial-war migration.
GRANT SELECT, INSERT ON mare_game.kingdom_war_editions,mare_game.kingdom_war_attendance,
  mare_game.kingdom_war_departures,mare_game.kingdom_war_grants TO mare_runtime;
GRANT UPDATE(state,updated_at) ON mare_game.kingdom_war_editions TO mare_runtime;
GRANT UPDATE(seen_at,control_epoch) ON mare_game.kingdom_war_attendance TO mare_runtime;
GRANT UPDATE(revoked_at,credited_hours) ON mare_game.kingdom_war_grants TO mare_runtime;

-- Existing and new runtime roles need the same access after migrations 0139-0141.
DO $$ BEGIN
 IF to_regclass('mare_game.crew_meals') IS NOT NULL THEN
  GRANT UPDATE(services) ON mare_game.game_inventory TO mare_runtime;
  GRANT SELECT,INSERT,UPDATE,DELETE ON mare_game.crew_pharmacy,mare_game.crew_meals,mare_game.workshop_orders TO mare_runtime;
  GRANT SELECT,INSERT ON mare_game.profession_receipts TO mare_runtime;
  GRANT UPDATE(profession,chosen_at) ON mare_game.character_professions TO mare_runtime;
 END IF;
 IF to_regclass('mare_game.profession_commissions') IS NOT NULL THEN
  GRANT SELECT,INSERT ON mare_game.profession_lots,mare_game.profession_commissions TO mare_runtime;
  GRANT UPDATE(remaining) ON mare_game.profession_lots TO mare_runtime;
 END IF;
END $$;
-- Weekly XP records stay immutable.
GRANT SELECT ON mare_game.character_professions,mare_game.profession_weeks,mare_game.profession_events,mare_game.profession_xp TO mare_runtime;
GRANT INSERT (character_id,profession) ON mare_game.character_professions TO mare_runtime;
GRANT UPDATE (experience) ON mare_game.character_professions TO mare_runtime;
GRANT INSERT (character_id,week_start,issued_at,spec), UPDATE (progress,material_count,spec) ON mare_game.profession_weeks TO mare_runtime;
GRANT INSERT (character_id,week_start,kind,event_id) ON mare_game.profession_events TO mare_runtime;
GRANT INSERT (character_id,week_start,objective,amount) ON mare_game.profession_xp TO mare_runtime;

-- Official letters retain immutable reward identity and attachment contents.
GRANT SELECT ON mare_game.social_mail TO mare_runtime;
GRANT INSERT (character_id,source,source_id,reward_id,title,message,attachments), UPDATE (read_at,claimed_at,claimed_request_id,archived_at) ON mare_game.social_mail TO mare_runtime;
DO $$ BEGIN
 IF to_regclass('mare_game.staff_broadcasts') IS NOT NULL THEN
  GRANT EXECUTE ON FUNCTION mare_game.publish_staff_broadcast(uuid,uuid,text,text) TO mare_runtime;
  GRANT SELECT ON mare_game.staff_broadcasts,mare_game.staff_patch_reads TO mare_runtime;
  GRANT INSERT(character_id,broadcast_id) ON mare_game.staff_patch_reads TO mare_runtime;
 END IF;
 IF to_regclass('mare_game.journal_updates') IS NOT NULL THEN
  GRANT SELECT ON mare_game.journal_updates TO mare_runtime;
 END IF;
END $$;

-- Social projections read public character data and persist actions through the authenticated server.
GRANT SELECT ON mare_game.social_friend_requests,mare_game.social_contact_blocks,mare_game.social_presence,
  mare_game.social_conversations,mare_game.social_private_messages TO mare_runtime;
GRANT INSERT(id,sender_id,target_id),UPDATE(status) ON mare_game.social_friend_requests TO mare_runtime;
GRANT INSERT(blocker_id,target_id),DELETE ON mare_game.social_contact_blocks TO mare_runtime;
GRANT INSERT(character_id,control_epoch,last_seen),UPDATE(control_epoch,last_seen) ON mare_game.social_presence TO mare_runtime;
GRANT INSERT(character_low,character_high),UPDATE(low_read_through,high_read_through) ON mare_game.social_conversations TO mare_runtime;
GRANT INSERT(character_low,character_high,sender_id,request_id,body) ON mare_game.social_private_messages TO mare_runtime;

-- Trade keeps live reservations separate from inventory and stores participant receipts.
GRANT SELECT ON mare_game.social_trades,mare_game.social_trade_members,mare_game.social_trade_reservations TO mare_runtime;
GRANT INSERT(id,initiator_id,target_id,expires_at),UPDATE(status,offer_version,initiator_locked,target_locked,initiator_confirmed,target_confirmed,expires_at,ended_at,receipt) ON mare_game.social_trades TO mare_runtime;
GRANT INSERT(character_id,trade_id),DELETE ON mare_game.social_trade_members TO mare_runtime;
GRANT INSERT(character_id,item_id,trade_id,quantity,item),UPDATE(quantity),DELETE ON mare_game.social_trade_reservations TO mare_runtime;

-- Markets apply after Social. Provision these permissions for freshly created
-- runtime roles as well as databases upgraded with the role already present.
DO $$
BEGIN
  IF to_regclass('mare_game.bounty_victories') IS NOT NULL THEN
    GRANT SELECT ON mare_game.bounty_victories TO mare_runtime;
  END IF;
  IF to_regclass('mare_game.sword_collections') IS NOT NULL THEN
    GRANT SELECT ON mare_game.sword_collections TO mare_runtime;
  END IF;
  IF to_regclass('mare_game.account_kairoseki') IS NOT NULL THEN
    GRANT SELECT ON mare_game.account_kairoseki TO mare_runtime;
  END IF;
  IF to_regprocedure('mare_game.spend_kairoseki(uuid,integer,integer,boolean)') IS NOT NULL THEN
    GRANT EXECUTE ON FUNCTION mare_game.spend_kairoseki(uuid, integer, integer, boolean) TO mare_runtime;
    GRANT UPDATE (drop_boost_until, xp_boost_percent) ON mare_game.character_progression TO mare_runtime;
  END IF;
  IF to_regclass('mare_game.market_listings') IS NOT NULL THEN
    GRANT SELECT ON mare_game.market_listings,mare_game.market_proposals,mare_game.market_notifications TO mare_runtime;
    GRANT EXECUTE ON FUNCTION mare_game.market_balance(uuid),mare_game.market_reward_wallet_offset(uuid),
      mare_game.market_expire(integer),mare_game.market_command(uuid,jsonb,integer,integer,integer) TO mare_runtime;
  END IF;
  -- Mirror the read-only wallet grants from 0109/0111 when the runtime role is
  -- created after migrations. Automatic sales must respect reserved Berry.
  IF to_regprocedure('mare_game.market_currency_wallet(uuid,text)') IS NOT NULL THEN
    GRANT SELECT ON mare_game.market_exchange_offers TO mare_runtime;
    GRANT EXECUTE ON FUNCTION mare_game.market_currency_wallet(uuid,text),mare_game.exchange_berry_reserved(uuid) TO mare_runtime;
  END IF;
  -- Mirror migration 0110 for runtime roles created after the migration ran.
  -- Confirmed payment credit and internal savings helpers remain owner-only.
  IF to_regprocedure('mare_game.savings_sweep(integer)') IS NOT NULL THEN
    GRANT SELECT ON mare_game.savings_lots,mare_game.savings_withdrawals,mare_game.kairoseki_bank,mare_game.kairoseki_bank_movements TO mare_runtime;
    GRANT EXECUTE ON FUNCTION mare_game.market_savings(uuid,jsonb),mare_game.savings_sweep(integer) TO mare_runtime;
  END IF;
END
$$;

-- Inventory initialization consumes the one-time referral welcome receipt.
-- Match the narrow 0107 read/delivery grants for roles created after migration;
-- qualification, attribution and reward history remain owner/function-only.
DO $$ BEGIN
  IF to_regclass('mare_game.account_referrals') IS NOT NULL THEN
    GRANT SELECT ON mare_game.account_referrals,mare_game.referral_claims TO mare_runtime;
    GRANT UPDATE(welcome_delivered_at) ON mare_game.account_referrals TO mare_runtime;
  END IF;
END $$;

GRANT SELECT, INSERT ON mare_game.crew_contribution_coins TO mare_runtime;
GRANT SELECT, INSERT ON mare_game.weekly_boss_loot TO mare_runtime;
-- Event operators are provisioned by the migration owner only, never by the client/runtime.
DO $$ BEGIN
 IF to_regclass('mare_game.weekly_boss_settings') IS NOT NULL THEN
  GRANT SELECT ON mare_game.weekly_boss_operators,mare_game.weekly_boss_settings,mare_game.weekly_boss_events,
   mare_game.weekly_boss_members,mare_game.weekly_boss_victories,mare_game.weekly_boss_entitlements,mare_game.weekly_boss_audit TO mare_runtime;
  GRANT UPDATE(revision,config) ON mare_game.weekly_boss_settings TO mare_runtime;
  GRANT INSERT(id,boss_id,mode,status,map_id,cycle_key,config,simulation,created_by,opened_at,closes_at,tick_at),UPDATE(status,simulation,tick_at,ended_at,version) ON mare_game.weekly_boss_events TO mare_runtime;
  IF EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid='mare_game.weekly_boss_events'::regclass AND attname='occurrence_key' AND NOT attisdropped) THEN
   GRANT INSERT(occurrence_key) ON mare_game.weekly_boss_events TO mare_runtime;
  END IF;
  GRANT INSERT(character_id,event_id,last_seen,control_epoch,return_world,return_battle),UPDATE(last_seen,control_epoch),DELETE ON mare_game.weekly_boss_members TO mare_runtime;
  GRANT INSERT(event_id,character_id,damage,healing,combat_ms) ON mare_game.weekly_boss_victories TO mare_runtime;
  GRANT INSERT(character_id,cycle_key,event_id) ON mare_game.weekly_boss_entitlements TO mare_runtime;
  GRANT INSERT(action,account_id,event_id,detail) ON mare_game.weekly_boss_audit TO mare_runtime;
  GRANT USAGE ON SEQUENCE mare_game.weekly_boss_audit_id_seq TO mare_runtime;
 END IF;
END $$;

GRANT SELECT, INSERT, UPDATE ON mare_game.character_attribute_builds TO mare_runtime;

-- God Valley is also provisioned when the runtime role is created after its migration.
DO $$ BEGIN
 IF to_regclass('mare_game.extra_event_windows') IS NOT NULL THEN
  GRANT SELECT, INSERT ON mare_game.extra_event_windows TO mare_runtime;
 END IF;
 IF to_regclass('mare_game.god_valley_events') IS NOT NULL THEN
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

DO $$ BEGIN
  IF to_regclass('mare_game.port_chat_messages') IS NOT NULL THEN
    GRANT SELECT,INSERT(sender_id,request_id,body) ON mare_game.port_chat_messages TO mare_runtime;
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE ON mare_game.character_display_titles TO mare_runtime;
GRANT SELECT ON mare_game.character_special_titles TO mare_runtime;
-- Coliseu also works when the runtime role is provisioned after migration 0114.
DO $$ BEGIN
 IF to_regclass('mare_game.coliseu_matches') IS NOT NULL THEN
  GRANT SELECT ON mare_game.coliseu_settings,mare_game.coliseu_seasons,mare_game.coliseu_entries,
   mare_game.coliseu_daily,mare_game.coliseu_matches,mare_game.coliseu_reward_claims TO mare_runtime;
  GRANT INSERT ON mare_game.coliseu_seasons,mare_game.coliseu_entries,mare_game.coliseu_daily,
   mare_game.coliseu_matches,mare_game.coliseu_reward_claims TO mare_runtime;
  GRANT UPDATE(points,wins,losses,draws,public_profile,updated_at) ON mare_game.coliseu_entries TO mare_runtime;
  GRANT UPDATE(used) ON mare_game.coliseu_daily TO mare_runtime;
  GRANT INSERT ON mare_game.character_special_titles TO mare_runtime;
 END IF;
 IF to_regclass('mare_game.coliseu_opponent_halls') IS NOT NULL THEN
  GRANT SELECT,INSERT ON mare_game.coliseu_opponent_halls TO mare_runtime;
  GRANT UPDATE(id,season_id,day,attempt,opponent_ids,created_at) ON mare_game.coliseu_opponent_halls TO mare_runtime;
 END IF;
 IF to_regclass('mare_game.duel_matches') IS NOT NULL THEN
  GRANT SELECT,INSERT ON mare_game.duel_matches,mare_game.duel_invites,mare_game.duel_members,mare_game.duel_consumptions TO mare_runtime;
  GRANT UPDATE(state,tick_at,updated_at,ended_at) ON mare_game.duel_matches TO mare_runtime;
  GRANT UPDATE(status,match_id) ON mare_game.duel_invites TO mare_runtime;
  GRANT UPDATE(last_seen),DELETE ON mare_game.duel_members TO mare_runtime;
 END IF;
END $$;
GRANT SELECT, INSERT, UPDATE, DELETE ON mare_game.lobby_channel_members TO mare_runtime;
GRANT SELECT, INSERT ON mare_game.crew_chat_messages TO mare_runtime;
GRANT USAGE, SELECT ON SEQUENCE mare_game.crew_chat_messages_id_seq TO mare_runtime;

DO $$ BEGIN
  IF to_regclass('mare_game.kingdom_war_editions') IS NOT NULL THEN
    GRANT SELECT, INSERT ON mare_game.kingdom_war_editions,mare_game.kingdom_war_attendance,
      mare_game.kingdom_war_departures,mare_game.kingdom_war_grants TO mare_runtime;
    GRANT UPDATE(state,updated_at) ON mare_game.kingdom_war_editions TO mare_runtime;
    GRANT UPDATE(seen_at,control_epoch) ON mare_game.kingdom_war_attendance TO mare_runtime;
    GRANT UPDATE(revoked_at,credited_hours) ON mare_game.kingdom_war_grants TO mare_runtime;
  END IF;
END $$;

-- Daily profession receipts and seeds stay immutable to the runtime role.
DO $$ BEGIN
 IF to_regclass('mare_game.profession_daily_attempts') IS NOT NULL THEN
  GRANT SELECT ON mare_game.profession_daily_attempts,mare_game.profession_daily_claims TO mare_runtime;
  GRANT INSERT(character_id,day_key,id,profession,seed,version,request_id,started_at) ON mare_game.profession_daily_attempts TO mare_runtime;
  GRANT INSERT(character_id,day_key,attempt_id,profession,request_id,awarded_xp,score,actions,claimed_at) ON mare_game.profession_daily_claims TO mare_runtime;
  IF to_regclass('mare_game.profession_daily_decisions') IS NOT NULL THEN
   GRANT SELECT ON mare_game.profession_daily_decisions TO mare_runtime;
   GRANT INSERT(character_id,day_key,attempt_id,profession,sequence,action,request_id,created_at) ON mare_game.profession_daily_decisions TO mare_runtime;
   GRANT INSERT(outcome) ON mare_game.profession_daily_claims TO mare_runtime;
  END IF;
 END IF;
END $$;

-- Daily login also works when runtime is provisioned after migration 0115.
DO $$ BEGIN
 IF to_regclass('mare_game.daily_login_days') IS NOT NULL THEN
  GRANT SELECT ON mare_game.daily_login_presence,mare_game.daily_login_days,mare_game.daily_login_claims TO mare_runtime;
  GRANT INSERT(character_id,control_epoch,seen_at),UPDATE(control_epoch,seen_at) ON mare_game.daily_login_presence TO mare_runtime;
  GRANT INSERT(character_id,day_key,played_ms),UPDATE(played_ms) ON mare_game.daily_login_days TO mare_runtime;
  GRANT INSERT(character_id,day_key,week_key,day_number,request_id,item_id,reward) ON mare_game.daily_login_claims TO mare_runtime;
 END IF;
END $$;

-- Private Chronicles use the same runtime and immutable inventory/command journals.
DO $$ BEGIN
 IF to_regclass('mare_game.chronicles_encounters') IS NOT NULL THEN
  GRANT SELECT,INSERT ON mare_game.chronicles_encounters,mare_game.chronicles_members TO mare_runtime;
  GRANT UPDATE(status,started_at,ended_at,tick_at,simulation) ON mare_game.chronicles_encounters TO mare_runtime;
  GRANT UPDATE(ready,last_seen,control_epoch,consumed_at,consumed_item_id,return_world,departed_at,returned_at,rewarded_at,reward_request_id,result)
   ON mare_game.chronicles_members TO mare_runtime;
 END IF;
END $$;
