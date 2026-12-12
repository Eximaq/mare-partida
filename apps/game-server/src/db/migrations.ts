import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Pool, PoolClient } from 'pg';

const defaultDirectory = fileURLToPath(new URL('../../migrations/', import.meta.url));
type Migration = { name: string; sql: string; checksum: string };
type Applied = { name: string; checksum: string };

// Published branches share 0067-0069 and 0120. Only these exact files may share
// a sequence; their original names and SQL remain immutable migration identity.
const parallelReleaseChecksums: Record<string, string> = {
  '0067_loguetown_hd_map.sql': '91971b44ba0ee7da3b598b297a167ac74ef73d9ff56739ad9a2f813127f1863a',
  '0067_world_progression.sql': '3d8e96dc76085862ac072904e341ba4e5bdf8f6516be1ab9125bc6358ae0fcfd',
  '0068_arlong_park_hd_map.sql': '614b517e346d2d8e2013ed89b21a85d55138a5b8c1674fa1d7ad441236f5c137',
  '0068_dungeon_reward_catalog.sql': 'c8bf4d804ee955aa66050c36da4ee6e9f5807513eb846a2d2893e83e96174ea8',
  '0069_baratie_hd_map.sql': '8086d924451f19121519255136a97db9f0de82e4c90bf22032ee9028060939f6',
  '0069_timed_progression.sql': '2f2f039f7305466a3688a28f70d451a230ff62db0e8a5f2e64965dd68b209f7a',
  '0120_manual_duels.sql': 'abfbb7727e54332dd8616319e3463c8e40ac989e401b2fb34d904d8e74925103',
  '0120_xp_boost_nontrade.sql': '4dc94fba307d94bc7db035f232361064fc7a82db6b4dd9eee7043e895f4ad251',
};
const parallelProgression = new Set(['0067_world_progression.sql', '0068_dungeon_reward_catalog.sql', '0069_timed_progression.sql']);
const parallelDuel = '0120_manual_duels.sql';
const mismatch = () => new Error('Migration history mismatch; restore matching files or add a new migration');

function validateSequenceNumbers(migrations: Applied[]): boolean {
  const sequences = new Map<string, Applied[]>();
  for (const row of migrations) {
    const checksum = parallelReleaseChecksums[row.name];
    if (checksum && checksum !== row.checksum) throw mismatch();
    const sequence = row.name.slice(0, 4);
    sequences.set(sequence, [...(sequences.get(sequence) ?? []), row]);
  }
  let parallel = false;
  for (const rows of sequences.values()) {
    if (rows.length === 1) continue;
    if (rows.length !== 2 || new Set(rows.map(row => row.name)).size !== 2 ||
        rows.some(row => !parallelReleaseChecksums[row.name])) throw new Error('Invalid migration filenames');
    parallel = true;
  }
  return parallel;
}

function verifyPrefix(plan: Applied[], history: Applied[]): void {
  for (const [index, row] of history.entries()) {
    const expected = plan[index];
    if (!expected || expected.name !== row.name || expected.checksum !== row.checksum) throw mismatch();
  }
}

async function loadMigrations(directory: string): Promise<Migration[]> {
  const names = (await readdir(directory)).filter((name) => name.endsWith('.sql')).sort();
  if (!names.length || names.some((name) => !/^\d{4}_[a-z0-9_]+\.sql$/.test(name))) {
    throw new Error('Invalid migration filenames');
  }
  const migrations = await Promise.all(names.map(async (name) => {
    // Git checkout line endings must not change migration identity across Windows/Linux.
    const sql = (await readFile(join(directory, name), 'utf8')).replaceAll('\r\n', '\n');
    return { name, sql, checksum: createHash('sha256').update(sql).digest('hex') };
  }));
  validateSequenceNumbers(migrations);
  return migrations;
}

export function pendingMigrations<T extends Applied>(migrations: T[], applied: Applied[]): T[] {
  const parallel = validateSequenceNumbers(migrations);
  const oldAkainu = '0050_akainu_weekly_boss.sql';
  const currentAkainu = '0054_akainu_weekly_boss.sql';
  const historic = applied.find(row => row.name === oldAkainu);
  let plan = migrations;
  let history = applied;
  if (historic) {
    const canonical = migrations.find(row => row.name === currentAkainu);
    if (!canonical || canonical.checksum !== historic.checksum ||
        applied.some(row => row.name === currentAkainu) ||
        applied.filter(row => row.name < oldAkainu).length !== migrations.filter(row => row.name < oldAkainu).length) {
      throw mismatch();
    }
    // The deployed Akainu branch and main both used sequence 0050.
    // Keep the recorded name and checksum intact and skip only the identical SQL.
    plan = migrations.filter(row => row.name !== currentAkainu);
    history = applied.filter(row => row.name !== oldAkainu);
  }
  // The referral branch used sequence 0096 before Kingdom War shipped to main.
  // Treat the old receipt as the same migration only when the complete SQL matches.
  const historicReferrals='0096_friend_referrals.sql', normalReferrals='0107_friend_referrals.sql';
  const referralReceipt=history.find(row=>row.name===historicReferrals);
  if(referralReceipt){
    const current=plan.find(row=>row.name===normalReferrals);
    if(!current||current.checksum!==referralReceipt.checksum||history.some(row=>row.name===normalReferrals))throw mismatch();
    if(plan.some(row=>row.name<'0096'&&!history.some(appliedRow=>appliedRow.name===row.name)))throw mismatch();
    plan=plan.filter(row=>row.name!==normalReferrals);
    history=history.filter(row=>row.name!==historicReferrals);
  }
  // Both revisions of the independent pet branch kept the same schema.
  // Their SQL differs only in the audit source string. Keep the actual receipt
  // in PostgreSQL, never replay entitlement backfills or renumber a live row.
  const petBranches = [
    {name:'0135_pets.sql', checksum:'28e28ee797de87ad919c182691d31b0cffa1d48e3b7097b45a54935a9ecb403b',
     previous:'0134_pearl_level4_trade.sql', next:'0135_character_rename.sql'},
    {name:'0137_pets.sql', checksum:'22361e0d26f37dd40c46b732a088ed7ef81901f0826094c39eed22f97c52071f',
     previous:'0136_prison_daily_reference.sql', next:'0137_fruit_awakening.sql'},
  ];
  const petReceipts = history.filter(row => petBranches.some(branch => branch.name === row.name));
  if (petReceipts.length > 1) throw mismatch();
  const pet = petReceipts[0];
  if (pet && !plan.some(row => row.name === pet.name)) {
    const branch = petBranches.find(item => item.name === pet.name)!;
    const recorded = new Set(history.map(row => row.name));
    const prior = plan.filter(row => row.name <= branch.previous && row.name !== parallelDuel);
    if (pet.checksum !== branch.checksum || !plan.some(row => row.name === branch.next) ||
        !recorded.has(branch.previous) || prior.some(row => !recorded.has(row.name))) throw mismatch();
    history = history.filter(row => row.name !== pet.name);
  }
  if (parallel) {
    // Each branch must still be a prefix of its own history. Missing map SQL
    // cannot hide behind an applied progression migration, or vice versa.
    const mapPlan = plan.filter(row => !parallelProgression.has(row.name) && row.name !== parallelDuel);
    const mapHistory = history.filter(row => !parallelProgression.has(row.name) && row.name !== parallelDuel);
    const progressionPlan = plan.filter(row => parallelProgression.has(row.name));
    const progressionHistory = history.filter(row => parallelProgression.has(row.name));
    const duelPlan = plan.filter(row => row.name === parallelDuel);
    const duelHistory = history.filter(row => row.name === parallelDuel);
    verifyPrefix(mapPlan, mapHistory);
    verifyPrefix(progressionPlan, progressionHistory);
    verifyPrefix(duelPlan, duelHistory);
    // The live duel branch and main share every migration before 0120. A main
    // database may add duels later, while a duel database retains its old receipt.
    // Neither direction may conceal a missing shared prerequisite.
    if (duelHistory.length && plan.some(row => row.name < '0120' &&
        !history.some(appliedRow => appliedRow.name === row.name))) throw mismatch();
    const commonCount = mapPlan.filter(row => row.name < '0067').length;
    if ((progressionHistory.length && mapHistory.length < commonCount) ||
        (mapHistory.some(row => row.name > '0078_marineford_hd_map.sql') && progressionHistory.length !== progressionPlan.length)) throw mismatch();
    const recordedNames = new Set(history.map(row => row.name));
    const recorded = plan.filter(row => recordedNames.has(row.name));
    if (recorded.length !== history.length) throw mismatch();
    verifyPrefix(recorded, history);
    return plan.filter(row => !recordedNames.has(row.name));
  }
  verifyPrefix(plan, history);
  return plan.slice(history.length);
}

async function verifyPetTables(db: Pool | PoolClient, history: Applied[]) {
  // An operator-maintained beta can have a different sequence number (0162).
  // Only inspect the schema after the full receipt prefix has been verified.
  if (!history.some(row => /^\d{4}_pets\.sql$/.test(row.name))) return;
  const tables = [
    'character_pets', 'character_pet_state', 'character_pet_equipment_events',
    'account_pet_entitlement_sources', 'account_pet_entitlement_revocations', 'character_pet_rewards',
  ];
  const result = await db.query(`SELECT relname FROM pg_catalog.pg_class
    WHERE relnamespace = 'mare_game'::regnamespace AND relkind IN ('r','p')
    AND relname = ANY($1::text[])`, [tables]);
  if (result.rowCount !== tables.length) throw new Error('Incomplete pet schema');
}

// Inspect an existing database without running SQL from a release or creating
// the ledger. The migration itself validates again under its own advisory lock.
export async function inspectMigrationPlan(pool: Pool) {
  const migrations = await loadMigrations(defaultDirectory);
  const client = await pool.connect();
  try {
    await client.query('BEGIN READ ONLY');
    const { rows: applied } = await client.query<Applied>(
      'SELECT name, checksum FROM mare_meta.schema_migrations ORDER BY name'
    );
    const pending = pendingMigrations(migrations, applied).map(({ name, checksum }) => ({ name, checksum }));
    await verifyPetTables(client, applied);
    return { applied, pending };
  } finally {
    try { await client.query('ROLLBACK'); }
    finally { client.release(); }
  }
}

export async function applyMigrations(pool: Pool, directory = defaultDirectory): Promise<string[]> {
  const migrations = await loadMigrations(directory);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SET LOCAL lock_timeout = '10s'");
    // Serializes migration runners in this database, including the first schema creation.
    await client.query('SELECT pg_advisory_xact_lock(1296126533)');
    await client.query(`CREATE SCHEMA IF NOT EXISTS mare_meta;
      REVOKE ALL ON SCHEMA mare_meta FROM PUBLIC;
      CREATE TABLE IF NOT EXISTS mare_meta.schema_migrations (
        name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now()
      )`);
    const applied = await client.query<Applied>('SELECT name, checksum FROM mare_meta.schema_migrations ORDER BY name');
    const pending = pendingMigrations(migrations, applied.rows);
    await verifyPetTables(client, applied.rows);
    for (const migration of pending) {
      await client.query(migration.sql);
      await client.query('INSERT INTO mare_meta.schema_migrations(name,checksum) VALUES($1,$2)', [migration.name, migration.checksum]);
    }
    await client.query('COMMIT');
    return pending.map((migration) => migration.name);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

export async function isDatabaseReady(pool: Pool): Promise<boolean> {
  try {
    const migrations = await loadMigrations(defaultDirectory);
    const applied = await pool.query<Applied>('SELECT name, checksum FROM mare_meta.schema_migrations ORDER BY name');
    if (pendingMigrations(migrations, applied.rows).length !== 0) return false;
    await verifyPetTables(pool, applied.rows);
    return true;
  } catch { return false; }
}
