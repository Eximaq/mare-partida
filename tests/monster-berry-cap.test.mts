import test from 'node:test';
import assert from 'node:assert/strict';
import {crewMonsterBerry} from '../apps/game-server/src/characters/crew-config.ts';

test('world monster Berry caps the base drop without reducing smaller rewards',()=>{
 assert.equal(crewMonsterBerry(156,1),156);
 assert.equal(crewMonsterBerry(999,1),999);
 assert.equal(crewMonsterBerry(1000,1),1000);
 assert.equal(crewMonsterBerry(1001,1),1000);
 assert.equal(crewMonsterBerry(330359,1),1000);
});

test('faction and Navigator bonuses apply after the base cap',()=>{
 assert.equal(crewMonsterBerry(156,1.08,.05),177);
 assert.equal(crewMonsterBerry(1000,1.08),1080);
 assert.equal(crewMonsterBerry(330359,1,.05),1050);
 assert.equal(crewMonsterBerry(330359,1.08,.05),1134);
});
