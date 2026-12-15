-- New virtual stock and effects live outside the battle simulation.
ALTER TABLE mare_game.game_inventory ADD COLUMN IF NOT EXISTS services jsonb NOT NULL DEFAULT '{}'
 CHECK(jsonb_typeof(services)='object');
CREATE TABLE IF NOT EXISTS mare_game.crew_pharmacy(
 crew_id uuid REFERENCES mare_game.crews(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('health','mana')),
 tier int NOT NULL CHECK(tier IN (2,3)), quantity int NOT NULL CHECK(quantity BETWEEN 0 AND 1000000000),
 PRIMARY KEY(crew_id,kind,tier)
);
CREATE TABLE IF NOT EXISTS mare_game.crew_meals(
 crew_id uuid REFERENCES mare_game.crews(id) ON DELETE CASCADE,
 attribute text NOT NULL CHECK(attribute IN ('strength','dexterity','vitality','intelligence','spirit')),
 power int NOT NULL CHECK(power IN (3,5,8)), quantity int NOT NULL CHECK(quantity BETWEEN 0 AND 1000000000),
 PRIMARY KEY(crew_id,attribute,power)
);
CREATE TABLE IF NOT EXISTS mare_game.workshop_orders(
 id uuid PRIMARY KEY, crew_id uuid NOT NULL REFERENCES mare_game.crews(id) ON DELETE CASCADE,
 owner_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE CASCADE,
 carpenter_id uuid NOT NULL REFERENCES mare_game.characters(id) ON DELETE CASCADE,
 weapon text, label text, kind text CHECK(kind IN ('attack','slot')), power int,
 expires_at timestamptz NOT NULL, UNIQUE(owner_id,carpenter_id)
);
CREATE INDEX IF NOT EXISTS workshop_by_provider ON mare_game.workshop_orders(carpenter_id);
CREATE INDEX IF NOT EXISTS services_due ON mare_game.game_inventory (((services->>'due')::bigint)) WHERE services ? 'due';
CREATE TABLE IF NOT EXISTS mare_game.profession_receipts(
 character_id uuid REFERENCES mare_game.characters(id) ON DELETE CASCADE,
 request_id uuid NOT NULL, details jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(character_id,request_id)
);
-- Final guard also covers handoffs executed inside market/trade SQL.
CREATE OR REPLACE FUNCTION mare_game.keep_adjusted_weapon() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE wid text;
BEGIN
 FOR wid IN SELECT jsonb_object_keys(NEW.services->'adjustments') LOOP
  IF NOT (coalesce(NEW.equipment->'weapon'->>'id'=wid,false)
      OR NEW.inventory @> jsonb_build_array(jsonb_build_object('id',wid))
      OR coalesce(NEW.warehouse @> jsonb_build_array(jsonb_build_object('id',wid)),false)) THEN
   RAISE EXCEPTION 'service_close_first';
  END IF;
 END LOOP;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS keep_adjusted_weapon ON mare_game.game_inventory;
CREATE TRIGGER keep_adjusted_weapon BEFORE UPDATE OF equipment,inventory,warehouse ON mare_game.game_inventory
 FOR EACH ROW WHEN (OLD.services ? 'adjustments') EXECUTE FUNCTION mare_game.keep_adjusted_weapon();
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
  GRANT SELECT(services),UPDATE(services) ON mare_game.game_inventory TO mare_runtime;
  GRANT SELECT,INSERT,UPDATE,DELETE ON mare_game.crew_pharmacy,mare_game.crew_meals,mare_game.workshop_orders TO mare_runtime;
  GRANT SELECT,INSERT ON mare_game.profession_receipts TO mare_runtime;
 END IF;
END $$;
