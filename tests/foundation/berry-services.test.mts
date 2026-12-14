import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {characterCommandSchema} from '@mare/shared';
import {crewProject} from '../../apps/game-server/src/characters/crew-config.js';
import {professionLevel} from '../../apps/game-server/src/characters/crew-profession-rules.js';

test('crew projects double the discounted legacy fee with a 50000 floor',()=>{
 assert.equal(crewProject('infirmary',1,0).cost,72000);
 assert.equal(crewProject('infirmary',1,.25).cost,54000);
 assert.equal(crewProject('hull',1,.25).cost,108000);
 assert.equal(crewProject('infirmary',4,.25).cost,382500);
 assert.equal(crewProject('hull',5,0).cost,null);
});

test('professional XP remains earned while the trained level controls benefits',()=>{
 assert.equal(professionLevel(10800,1),1);
 assert.equal(professionLevel(10800,2),2);
 assert.equal(professionLevel(400,10),2);
 assert.equal(professionLevel(10800,10),10);
});

test('profession promotion accepts only the expected level, never a supplied Berry price',()=>{
 const input={requestId:randomUUID(),expectedVersion:1,action:'crew.profession-promote',payload:{expectedLevel:1},control:{epoch:1,token:'a'.repeat(43)}};
 assert(characterCommandSchema.safeParse(input).success);
 for(const payload of [{expectedLevel:0},{expectedLevel:10},{expectedLevel:1,gold:0},{expectedLevel:1,cost:1},{expectedLevel:1,profession:'doctor'}])assert(!characterCommandSchema.safeParse({...input,payload}).success);
});
