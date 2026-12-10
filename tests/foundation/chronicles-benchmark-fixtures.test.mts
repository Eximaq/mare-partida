import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {originalItemSchema,originalInventorySchema} from '@mare/shared';
import {deriveOriginalFighter} from '../../apps/game-server/src/gameplay/character.js';
const require=createRequire(import.meta.url);
const fixtures=require('../../tools/chronicles/fixtures.cjs');
const Haki=require('../../haki-system.js');

test('benchmark builds reproduce authoritative server stats and preserve valid inventory instances',()=>{
  const cases=fixtures.classIds.flatMap((classId:string)=>[40,80,180].flatMap(level=>['equipped','strong'].map(profile=>({classId,level,profile,fruitId:undefined as string|undefined}))));
  cases.push(...[40,50,60,80].map(level=>({classId:'brawler',level,profile:'strong',fruitId:'akuma_gura_gura'})));
  for(const {classId,level,profile,fruitId} of cases){
    const fighter=fixtures.fighter(classId,classId,{level,profile,fruitId});
    for(const item of Object.values(fighter.equipment).filter(Boolean))assert.equal(originalItemSchema.safeParse(item).success,true,JSON.stringify({classId,level,item}));
    // Only derivation inputs are needed: no DB, grants, combat gate or mutation.
    const state={level,version:1} as Parameters<typeof deriveOriginalFighter>[2];
    const inventory:Parameters<typeof deriveOriginalFighter>[4]={catalogId:'original-game-v1',equipment:fighter.equipment,inventory:[],
      potions:0,materials:0,forgeVersion:5,forgeSeq:0,forgeHistory:[]};
    assert.equal(originalInventorySchema.safeParse(inventory).success,true);
    const derived=deriveOriginalFighter(classId,'pirate',state,fighter.allocated,inventory,fighter.build,undefined,
      {state:fighter.haki,runtime:Haki.start()},{registered:[fighter.fruitId]});
    assert.equal(derived.rulesetId,'original-character-v1');
    if(derived.rulesetId!=='original-character-v1')assert.fail('Expected the authoritative original character ruleset');
    assert.deepEqual(derived.stats,fighter.stats,`${classId} level ${level}, ${profile}, ${fruitId??'default fruit'}`);
    assert.deepEqual(derived.baseStats,fighter.baseStats);
    assert.equal(derived.fruitId,fighter.fruitId);
  }
});
