import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readdir,readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {pendingMigrations} from '../../apps/game-server/src/db/migrations.js';

const source=new URL('../../apps/game-server/migrations/',import.meta.url);
const names=(await readdir(source)).filter(name=>name.endsWith('.sql')).sort();
const migrations=await Promise.all(names.map(async name=>({name,checksum:createHash('sha256')
 .update((await readFile(new URL(name,source),'utf8')).replaceAll('\r\n','\n')).digest('hex')})));
const duel='0120_manual_duels.sql',xp='0120_xp_boost_nontrade.sql';

test('a deployed main history adds only the original duel migration and preserves every receipt',()=>{
 const history=migrations.filter(row=>row.name!==duel),before=structuredClone(history);
 const pending=pendingMigrations(migrations,history);
 assert.deepEqual(pending.map(row=>row.name),[duel]);assert.deepEqual(history,before);
 assert.deepEqual(pendingMigrations(migrations,[...history,...pending].sort((a,b)=>a.name.localeCompare(b.name))),[]);
});

test('a deployed duel history accepts main without replaying the duel SQL',()=>{
 const history=migrations.filter(row=>row.name<'0120'||row.name===duel),before=structuredClone(history);
 const pending=pendingMigrations(migrations,history);
 assert.equal(pending[0]?.name,xp);assert.equal(pending.some(row=>row.name===duel),false);
 assert.equal(pending.length,migrations.length-history.length);assert.deepEqual(history,before);
 assert.deepEqual(pendingMigrations(migrations,[...history,...pending].sort((a,b)=>a.name.localeCompare(b.name))),[]);
});

test('fresh and already combined databases keep deterministic one-time migration plans',()=>{
 assert.deepEqual(pendingMigrations(migrations,[]).map(row=>row.name),names);
 assert.deepEqual(pendingMigrations(migrations,migrations),[]);
});

test('the parallel duel release cannot conceal a missing shared prerequisite',()=>{
 const beforeDuel=migrations.filter(row=>row.name<'0120'||row.name===duel);
 const missing=beforeDuel.filter(row=>!row.name.startsWith('0119_'));
 assert.notEqual(missing.length,beforeDuel.length,'the test removes an actual predecessor');
 assert.throws(()=>pendingMigrations(migrations,missing),/Migration history mismatch/);
});

test('only the two exact published 0120 files may share their sequence',()=>{
 const unknown=[...migrations,{name:'0120_unreviewed.sql',checksum:'f'.repeat(64)}].sort((a,b)=>a.name.localeCompare(b.name));
 assert.throws(()=>pendingMigrations(unknown,[]),/Invalid migration filenames/);
 for(const name of [duel,xp]){
  const changed=migrations.map(row=>row.name===name?{...row,checksum:'f'.repeat(64)}:row);
  assert.throws(()=>pendingMigrations(changed,[]),/Migration history mismatch/);
  assert.throws(()=>pendingMigrations(migrations,changed),/Migration history mismatch/);
 }
});

test('parallel duels do not admit duplicate or unknown history receipts',()=>{
 const receipt=migrations.find(row=>row.name===duel)!;
 assert.throws(()=>pendingMigrations(migrations,[...migrations,receipt].sort((a,b)=>a.name.localeCompare(b.name))),/Migration history mismatch/);
 assert.throws(()=>pendingMigrations(migrations,[...migrations,{name:'0127_unknown.sql',checksum:'f'.repeat(64)}].sort((a,b)=>a.name.localeCompare(b.name))),/Migration history mismatch/);
});
