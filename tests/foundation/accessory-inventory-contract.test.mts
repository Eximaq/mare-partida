import assert from 'node:assert/strict';
import {test} from 'node:test';
import {originalInventorySchema,originalItemSchema} from '@mare/shared';

const piece=(def:number)=>({id:'accessory-contract-'+def,def,level:40,plus:0,locked:false,
  rarity:def>=303?'supreme' as const:def>=294?'legendary' as const:def>=285?'epic' as const:'rare' as const,
  obtainedAt:1});
const slots=['head','necklace','coat','legs','boots','weapon','cloak','gloves','ring','belt','charm','akuma_no_mi','visual_completo'];

test('new accessory identities survive inventory, warehouse and equipped snapshot reloads',()=>{
  const equipment=Object.fromEntries(slots.map(slot=>[slot,null]));
  const snapshot={catalogId:'original-game-v1',inventory:Array.from({length:27},(_,i)=>piece(276+i)),
    warehouse:[{...piece(303),id:'stored-accessory-303'}],
    equipment:{...equipment,necklace:piece(303),ring:piece(304),charm:piece(305)},
    potions:3,manaPotions:2,materials:50,forgeVersion:5,forgeSeq:11,forgeHistory:[]};
  const parsed=originalInventorySchema.safeParse(snapshot);
  assert.equal(parsed.success,true,'valid accessory identities must not reject an entire owned inventory');
  if(!parsed.success)return;
  assert.deepEqual(parsed.data,snapshot);
  assert.deepEqual(originalInventorySchema.parse(JSON.parse(JSON.stringify(parsed.data))),snapshot,
    'reloading does not duplicate, remove or rewrite owned equipment');
});

test('catalog expansion still rejects identities beyond the final accessory and malformed instances',()=>{
  for(const def of [-1,306,1000,276.5])assert.equal(originalItemSchema.safeParse(piece(def)).success,false,String(def));
  assert.equal(originalItemSchema.safeParse({...piece(276),setId:'forged-set'}).success,false,
    'client metadata cannot claim set membership');
  assert.equal(originalItemSchema.safeParse({...piece(276),plus:21}).success,false);
});
