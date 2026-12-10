import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import {characterCommandSchema,preferencesSchema} from '@mare/shared';
const require=createRequire(import.meta.url),{validIntent}=require('../../apps/account-client/game-session.js');
const envelope={requestId:randomUUID(),expectedVersion:0,control:{epoch:1,token:'x'.repeat(43)}};
const preference=(huntLoot:unknown)=>({action:'profile.preferences',payload:{huntLoot}});

test('client and server accept bounded loot filters while preserving old character preferences',()=>{
 assert(preferencesSchema.safeParse({hideItems:false,hideHeadgear:false,healThreshold:.7}).success);
 for(const action of ['off','sell','dismantle'])for(const minPotential of [0,80,100]){
  const p=preference({action,minPotential,rarities:['common','uncommon','rare','epic','legendary','supreme']});
  assert(characterCommandSchema.safeParse({...envelope,...p}).success,action+' '+minPotential);
  assert(validIntent(p.action,p.payload));
 }
 assert(validIntent('profile.preferences',{huntLoot:{action:'off',minPotential:80,rarities:[]}}));
});

test('loot preference payload cannot supply rewards, ownership or malformed filter values',()=>{
 const base={action:'dismantle',minPotential:80,rarities:['common']};
 const invalid=[null,[],{}, {...base,action:'delete'},...[-1,101,NaN,Infinity,1.1,'80'].map(minPotential=>({...base,minPotential})),
  {...base,rarities:['common','common']},{...base,rarities:['mythic']},{...base,rarities:'common'},
  ...['gold','materials','itemIds','characterId'].map(key=>({...base,[key]:99}))];
 for(const huntLoot of invalid){
  const p=preference(huntLoot);
  assert.equal(characterCommandSchema.safeParse({...envelope,...p}).success,false,JSON.stringify(huntLoot));
  assert.equal(validIntent(p.action,p.payload),false,JSON.stringify(huntLoot));
 }
});
