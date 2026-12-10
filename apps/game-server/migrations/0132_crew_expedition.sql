-- Permanent ship supplies are separate from temporary personal profession contracts.
-- Existing crews retain every level, member, identity, XP and Berry balance.
CREATE TABLE IF NOT EXISTS mare_game.crew_ship_materials (
  crew_id uuid NOT NULL REFERENCES mare_game.crews(id),
  profession text NOT NULL CHECK(profession IN ('doctor','command','cook','carpenter','navigator')),
  amount bigint NOT NULL DEFAULT 0 CHECK(amount BETWEEN 0 AND 9007199254740991),
  PRIMARY KEY(crew_id,profession)
);

CREATE TABLE IF NOT EXISTS mare_game.crew_expedition_runs (
  id uuid PRIMARY KEY,
  character_id uuid NOT NULL REFERENCES mare_game.characters(id),
  crew_id uuid NOT NULL REFERENCES mare_game.crews(id),
  day_key date NOT NULL,
  profession text NOT NULL CHECK(profession IN ('doctor','command','cook','carpenter','navigator')),
  started_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  advanced_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','completed','defeated','abandoned')),
  state jsonb NOT NULL CHECK(jsonb_typeof(state)='object'),
  return_context jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(return_context)='object'),
  damage bigint NOT NULL DEFAULT 0 CHECK(damage BETWEEN 0 AND 9007199254740991),
  coins integer NOT NULL DEFAULT 0 CHECK(coins BETWEEN 0 AND 8),
  crew_xp integer NOT NULL DEFAULT 0 CHECK(crew_xp IN (0,40)),
  material_amount integer NOT NULL DEFAULT 0 CHECK(material_amount BETWEEN 0 AND 10),
  completed_at timestamptz,
  settled_at timestamptz,
  UNIQUE(character_id,day_key),
  CHECK(ends_at=started_at+interval '90 seconds'),
  CHECK(advanced_at>=started_at AND advanced_at<=ends_at),
  CHECK((status='active')=(completed_at IS NULL)),
  CHECK(settled_at IS NULL OR status<>'active')
);
CREATE UNIQUE INDEX IF NOT EXISTS crew_expedition_one_active ON mare_game.crew_expedition_runs(character_id) WHERE status='active';
CREATE INDEX IF NOT EXISTS crew_expedition_daily_materials ON mare_game.crew_expedition_runs(crew_id,day_key,profession) WHERE settled_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS crew_expedition_personal_best ON mare_game.crew_expedition_runs(character_id,damage DESC) WHERE status IN ('completed','defeated');

-- One collective XP credit per profession/day, independently of member count.
CREATE TABLE IF NOT EXISTS mare_game.crew_expedition_xp_ledger (
  crew_id uuid NOT NULL REFERENCES mare_game.crews(id),
  character_id uuid NOT NULL REFERENCES mare_game.characters(id),
  source_id uuid NOT NULL UNIQUE REFERENCES mare_game.crew_expedition_runs(id),
  day_key date NOT NULL,
  profession text NOT NULL CHECK(profession IN ('doctor','command','cook','carpenter','navigator')),
  amount integer NOT NULL CHECK(amount=40),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(crew_id,day_key,profession)
);

CREATE TABLE IF NOT EXISTS mare_game.crew_ship_material_ledger (
  crew_id uuid NOT NULL REFERENCES mare_game.crews(id),
  character_id uuid NOT NULL REFERENCES mare_game.characters(id),
  source_id uuid NOT NULL,
  profession text NOT NULL CHECK(profession IN ('doctor','command','cook','carpenter','navigator')),
  kind text NOT NULL CHECK(kind IN ('expedition','upgrade')),
  amount integer NOT NULL CHECK((kind='expedition' AND amount BETWEEN 1 AND 10) OR (kind='upgrade' AND amount BETWEEN -240 AND -1)),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(crew_id,character_id,source_id,profession)
);

CREATE TABLE IF NOT EXISTS mare_game.crew_supply_purchases (
  character_id uuid NOT NULL REFERENCES mare_game.characters(id),
  request_id uuid NOT NULL,
  item_id text NOT NULL CHECK(item_id IN ('laugh-tale-star','kairoseki-anchor')),
  week_key date NOT NULL,
  cost integer NOT NULL CHECK(cost=50),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(character_id,request_id),
  UNIQUE(character_id,week_key,item_id),
  FOREIGN KEY(character_id,request_id) REFERENCES mare_game.character_commands(character_id,request_id) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX IF NOT EXISTS crew_supply_weekly_quota ON mare_game.crew_supply_purchases(character_id,week_key,item_id);

ALTER TABLE mare_game.crew_contribution_coins DROP CONSTRAINT IF EXISTS crew_contribution_coins_mission_kind_check;
ALTER TABLE mare_game.crew_contribution_coins ADD CONSTRAINT crew_contribution_coins_mission_kind_check
  CHECK(mission_kind IN ('kills','bosses','donations','kingdom-war','expedition'));

REVOKE ALL ON mare_game.crew_ship_materials,mare_game.crew_expedition_runs,mare_game.crew_expedition_xp_ledger,mare_game.crew_ship_material_ledger,mare_game.crew_supply_purchases FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='mare_runtime') THEN
    GRANT SELECT ON mare_game.crew_ship_materials,mare_game.crew_expedition_runs,mare_game.crew_expedition_xp_ledger,mare_game.crew_ship_material_ledger,mare_game.crew_supply_purchases TO mare_runtime;
    GRANT INSERT(crew_id,profession,amount),UPDATE(amount) ON mare_game.crew_ship_materials TO mare_runtime;
    GRANT INSERT(id,character_id,crew_id,day_key,profession,started_at,ends_at,advanced_at,state,return_context),
      UPDATE(advanced_at,status,state,damage,coins,crew_xp,material_amount,completed_at,settled_at) ON mare_game.crew_expedition_runs TO mare_runtime;
    GRANT INSERT(crew_id,character_id,source_id,day_key,profession,amount) ON mare_game.crew_expedition_xp_ledger TO mare_runtime;
    GRANT INSERT(crew_id,character_id,source_id,profession,kind,amount) ON mare_game.crew_ship_material_ledger TO mare_runtime;
    GRANT INSERT(character_id,request_id,item_id,week_key,cost) ON mare_game.crew_supply_purchases TO mare_runtime;
  END IF;
END $$;
