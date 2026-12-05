import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {test} from 'node:test';
import {createRequire} from 'node:module';
import {characterCommandSchema,originalItemSchema} from '@mare/shared';
import {getGameCatalog} from '../../apps/game-server/src/gameplay/catalog.js';

const envelope={requestId:randomUUID(),expectedVersion:0,control:{epoch:1,token:'x'.repeat(43)}};

test('point reset intents require an owned item instance and reject free-reset or forged-budget payloads',()=>{
  for(const action of ['talents.reset','attributes.reset']){
    assert.equal(characterCommandSchema.safeParse({...envelope,action,payload:{}}).success,false);
    assert.equal(characterCommandSchema.safeParse({...envelope,action,payload:{itemId:'reset-token'}}).success,true);
    for(const payload of [{itemId:'reset-token',points:500},{itemId:'reset-token',free:true},{itemId:'reset-token',quantity:2}])
      assert.equal(characterCommandSchema.safeParse({...envelope,action,payload}).success,false);
  }
});

test('the reset catalog update preserves a live predecessor battle without changing resources, encounters or timers',()=>{
  const engine=createRequire(import.meta.url)('../../world-battle.cjs');
  const battle={rulesHash:'f152466e34364c8d16398e22fe56c45d2afd2109313ccda7eb404d436da97bbb',
    area:null,hp:7,energy:3,auto:false,attackClock:2,cooldowns:[14,20],talentCooldowns:{immortalUntil:9999999999999},
    mobs:[],hunts:{},pending:null,seq:10};
  const before=structuredClone(battle);engine.upgradeBalance(battle);
  assert.deepEqual(battle,{...before,rulesHash:engine.rulesHash});
  const unknown={...before,rulesHash:'unrecognized'};engine.upgradeBalance(unknown);
  assert.equal(unknown.rulesHash,'unrecognized');
});

test('both appended reset consumables survive inventory validation and expose distinct item identities',()=>{
  const catalog=getGameCatalog();
  for(const [index,id] of [[253,'reset-talents'],[254,'reset-attributes']] as const){
    const definition=catalog.items[index];
    assert.equal(definition?.id,id);
    const instance={id:'reset-token',def:index,level:1,plus:0,locked:false,obtainedAt:1};
    assert.equal(originalItemSchema.safeParse(instance).success,true);
    assert.equal(characterCommandSchema.safeParse({...envelope,action:'kairoseki.buy',payload:{product:id}}).success,true);
    assert.equal(characterCommandSchema.safeParse({...envelope,action:'kairoseki.buy',payload:{product:id,price:0}}).success,false);
  }
});
