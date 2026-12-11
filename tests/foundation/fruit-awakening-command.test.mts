import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {characterCommandSchema,characterCommandResultSchema} from '@mare/shared';
import {originalCharacterStatsSchema} from '../../packages/shared/src/schemas/fighter.js';

const envelope=()=>({requestId:randomUUID(),expectedVersion:4,control:{epoch:1,token:'a'.repeat(43)}});
test('awakening accepts only a fruit identity and its expected current tier, never a client price or result',()=>{
 const command={...envelope(),action:'fruit.awaken',payload:{fruitId:'akuma_supa_supa',expectedTier:1}};
 assert.equal(characterCommandSchema.safeParse(command).success,true);
 for(const override of [{tier:5},{cost:0},{berry:0},{damage:999},{ownerId:randomUUID()},{copies:[]},{essence:0}])
  assert.equal(characterCommandSchema.safeParse({...command,payload:{...command.payload,...override}}).success,false);
 for(const expectedTier of [0,5,6,1.5])
  assert.equal(characterCommandSchema.safeParse({...command,payload:{...command.payload,expectedTier}}).success,false);
 assert.equal(characterCommandSchema.safeParse({...command,payload:{fruitId:'unknown',expectedTier:1}}).success,false);
});

test('awakening receipts preserve the command identity for idempotent reconciliation',()=>{
 const request=envelope();
 const receipt={requestId:request.requestId,action:'fruit.awaken',state:{characterId:randomUUID(),version:5,level:1,experience:'0',gold:'75000'}};
 assert.equal(characterCommandResultSchema.safeParse(receipt).success,true);
});

const attributes={strength:10,dexterity:10,vitality:10,intelligence:10,spirit:10};
const stats={attributes,preAttributes:attributes,pearlPercent:{},physical:10,elemental:10,attack:10,defense:10,maxHP:100,
 maxEnergy:100,speed:1,crit:0,evasion:0,range:80,accuracy:1,healing:0,healingReceivedPercent:0,impactResistancePercent:0,
 energyRegen:0,healthRegen:0,protection:0,mitigation:0,regenBuff:0,moveSpeed:100,huntSpeed:1,power:100};
test('combat snapshots retain fruit tier metadata and still read legacy stats without it',()=>{
 assert.deepEqual(originalCharacterStatsSchema.parse(stats),stats);
 assert.equal(originalCharacterStatsSchema.safeParse({...stats,fruitTier:5}).success,true);
 assert.equal(originalCharacterStatsSchema.parse({...stats,fruitTier:5}).fruitTier,5);
 for(const fruitTier of [0,6,1.5])assert.equal(originalCharacterStatsSchema.safeParse({...stats,fruitTier}).success,false);
});
