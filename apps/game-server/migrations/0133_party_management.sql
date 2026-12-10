-- Party membership survives travel. Consent belongs to each member; the captain
-- controls combat assignments and the recipient of ordinary hunting drops.
ALTER TABLE mare_game.parties
 ADD COLUMN IF NOT EXISTS target_policy text NOT NULL DEFAULT 'varied' CHECK(target_policy IN ('varied','same','lowest_hp')),
 ADD COLUMN IF NOT EXISTS loot_member_id uuid REFERENCES mare_game.characters(id);
ALTER TABLE mare_game.party_members
 ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'dps' CHECK(role IN ('tank','mage','support','dps')),
 ADD COLUMN IF NOT EXISTS auto_follow boolean NOT NULL DEFAULT false;

DO $$
BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT SELECT(target_policy,loot_member_id),UPDATE(target_policy,loot_member_id) ON mare_game.parties TO mare_runtime;
  GRANT SELECT(role,auto_follow),UPDATE(role,auto_follow) ON mare_game.party_members TO mare_runtime;
 END IF;
END
$$;

-- The audited predecessor is main 7740624. Roles, targeting and the level-4+
-- pearl policy change the source signature, not saved HP, clocks or receipts.
-- Unknown signatures remain fenced instead of being silently accepted.
UPDATE mare_game.character_battles
SET simulation=jsonb_set(simulation,'{rulesHash}',to_jsonb('53803e0fdfffe17cc64522ff6765fb8ceac5593dc341bc91e3f4e56d6a6511f4'::text),false)
WHERE simulation->>'rulesHash'='f714d6ebd9c37b9767839c0c98268559a611824e888501282342bd7ca9ac3518';
UPDATE mare_game.party_instances
SET simulation=jsonb_set(simulation,'{rulesHash}',to_jsonb('53803e0fdfffe17cc64522ff6765fb8ceac5593dc341bc91e3f4e56d6a6511f4'::text),false)
WHERE simulation->>'rulesHash'='f714d6ebd9c37b9767839c0c98268559a611824e888501282342bd7ca9ac3518';
UPDATE mare_game.weekly_boss_events
SET simulation=jsonb_set(simulation,'{rulesHash}',to_jsonb('53803e0fdfffe17cc64522ff6765fb8ceac5593dc341bc91e3f4e56d6a6511f4'::text),false)
WHERE simulation->>'rulesHash'='f714d6ebd9c37b9767839c0c98268559a611824e888501282342bd7ca9ac3518';
UPDATE mare_game.chronicles_encounters
SET simulation=jsonb_set(simulation,'{rulesHash}',to_jsonb('53803e0fdfffe17cc64522ff6765fb8ceac5593dc341bc91e3f4e56d6a6511f4'::text),false)
WHERE simulation->>'rulesHash'='f714d6ebd9c37b9767839c0c98268559a611824e888501282342bd7ca9ac3518';
