import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readdir, readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {pendingMigrations} from '../../apps/game-server/src/db/migrations.js';

const directory = new URL('../../apps/game-server/migrations/', import.meta.url);
const names = (await readdir(directory)).filter(name => name.endsWith('.sql')).sort();
const plan = await Promise.all(names.map(async name => {
  const sql = await readFile(new URL(name, directory), 'utf8');
  return {name, checksum: createHash('sha256').update(sql.replaceAll('\r\n', '\n')).digest('hex')};
}));
const petReceipt = {
  name: '0135_pets.sql',
  checksum: '28e28ee797de87ad919c182691d31b0cffa1d48e3b7097b45a54935a9ecb403b',
};
const shared = plan.filter(row => row.name < '0135' && row.name !== '0120_manual_duels.sql');

test('the beta pet receipt survives the independent rename, prison and awakening upgrades', () => {
  const beta = [...shared, petReceipt];
  const before = structuredClone(beta);
  const pending = pendingMigrations(plan, beta);
  assert.deepEqual(pending.map(row => row.name), [
    '0120_manual_duels.sql', ...names.filter(name => name >= '0135'),
  ]);
  assert.deepEqual(beta, before);
  const upgraded = [...beta, ...pending].sort((a, b) => a.name.localeCompare(b.name));
  assert.deepEqual(pendingMigrations(plan, upgraded), []);
  assert.deepEqual(pendingMigrations(plan, plan), []);
});

test('a pet receipt cannot hide altered SQL, missing prerequisites or duplicate history', () => {
  for (const history of [
    [...shared, {...petReceipt, checksum: 'f'.repeat(64)}],
    [...shared, petReceipt, petReceipt],
    [...shared.slice(0, -1), petReceipt],
    [...shared, {...petReceipt, name: '0135_other.sql'}],
    [...shared, petReceipt, ...plan.filter(row => row.name >= '0136')],
  ]) assert.throws(() => pendingMigrations(plan, history), /Migration history mismatch/);
});

test('the later pets build requires both rename and prison and rejects a second receipt', () => {
  const later = {name:'0137_pets.sql', checksum:'22361e0d26f37dd40c46b732a088ed7ef81901f0826094c39eed22f97c52071f'};
  const prefix = plan.filter(row => row.name < '0137');
  assert.deepEqual(pendingMigrations(plan, [...prefix, later]), plan.filter(row => row.name >= '0137'));
  for (const history of [
    [...prefix, petReceipt, later],
    [...prefix, {...later,checksum:petReceipt.checksum}],
    [...prefix.slice(0,-1), later],
  ]) assert.throws(() => pendingMigrations(plan, history), /Migration history mismatch/);
});
