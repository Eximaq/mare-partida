import assert from 'node:assert/strict';
import {test} from 'node:test';
import {originalInventorySchema,type OriginalInventory} from '@mare/shared';
import {deriveOriginalFighter} from '../../apps/game-server/src/gameplay/character.js';
import {originalInventoryView} from '../../apps/game-server/src/gameplay/inventory.js';

const owner='11111111-1111-4111-8111-111111111111';
const state={characterId:owner,version:7,level:20,experience:'0',gold:'0'};
const emptyAttributes={strength:0,dexterity:0,vitality:0,intelligence:0,spirit:0};
const slots=['head','necklace','coat','legs','boots','weapon','cloak','gloves','ring','belt','charm','akuma_no_mi','visual_completo'];
function piece(def:number){
  // A valid persisted legacy instance with zero rolled core stats isolates the
  // set's percentages from the item-generation budget without replacing rules.
  return {id:'accessory-server-'+def,def,level:5,plus:0,locked:false,obtainedAt:1,
    rarity:def>=303?'supreme' as const:'rare' as const,
    baseAttributes:{...emptyAttributes},baseStats:{attack:0,defense:0,hp:0},extras:[],sockets:[]};
}
function inventory(ids:number[],stock:number[]=[]):OriginalInventory{
  const equipment:Record<string,ReturnType<typeof piece>|null>=Object.fromEntries(slots.map(slot=>[slot,null]));
  for(const def of ids)equipment[['necklace','ring','charm'][(def-276)%3]!]=piece(def);
  return originalInventorySchema.parse({catalogId:'original-game-v1',inventory:stock.map(piece),equipment,
    potions:0,manaPotions:0,materials:0,forgeVersion:5,forgeSeq:0,forgeHistory:[]});
}
function fighter(items:OriginalInventory,classId:string,allocated:typeof emptyAttributes){
  const result=deriveOriginalFighter(classId,'pirate',state,allocated,items);
  assert.equal(result.rulesetId,'original-character-v1');
  if(result.rulesetId!=='original-character-v1')throw new Error('Unexpected fighter rules');
  return result;
}
const near=(actual:number,expected:number)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);

test('authoritative accessory attributes activate once from equipped pieces and disappear after unequip/reload',()=>{
  const allocation={...emptyAttributes,dexterity:84}; // Rogue birth16 +84 =100 before the set.
  const one=inventory([276],[277,278]),two=inventory([276,277],[278]),three=inventory([276,277,278]);
  const saved=structuredClone(three),inactive=fighter(one,'rogue',allocation),partial=fighter(two,'rogue',allocation),active=fighter(three,'rogue',allocation);
  // The unchanged tier-1 hierarchy adds 1% after the set: 100*1.01 or 100*1.02*1.01.
  near(inactive.total.dexterity,101);
  near(partial.total.dexterity,103.02);
  near(active.total.dexterity,103.02);
  // The high-Dexterity fixture reaches the existing 2 attacks/s cap. Use the
  // same equipment with unallocated Dexterity to observe the third-piece bonus.
  const lowDexPartial=fighter(two,'rogue',emptyAttributes),lowDexActive=fighter(three,'rogue',emptyAttributes);
  assert.ok(lowDexPartial.stats.speed*1.03<2);
  near(lowDexActive.stats.speed,lowDexPartial.stats.speed*1.03);
  assert.deepEqual(three,saved,'deriving set effects never writes them into owned instances');
  assert.deepEqual(fighter(JSON.parse(JSON.stringify(one)),'rogue',allocation).stats,inactive.stats);
});

test('supreme accessories apply strength and maximum health without multiplying their attribute bonus twice',()=>{
  const allocation={...emptyAttributes,strength:86}; // Brawler birth14 +86 =100 before the set.
  const partial=fighter(inventory([303,304]),'brawler',allocation),complete=fighter(inventory([303,304,305]),'brawler',allocation);
  near(partial.total.strength,106.05);near(complete.total.strength,106.05); // 100*1.05*1.01.
  near(complete.maxHp,partial.maxHp*1.05);
  near(complete.stats.attack,partial.stats.attack);
});

test('server inventory reload keeps owned accessories and rejects slot forgery or duplicate instances',()=>{
  const saved=inventory([303,304,305],[276,277,278]);
  const row={inventory:saved.inventory,equipment:saved.equipment,materials:0,potions:0,mana_potions:0,
    forge_seq:0,forge_history:[]};
  assert.deepEqual(originalInventoryView(structuredClone(row),owner),saved);
  const swapped=structuredClone(row);
  swapped.equipment.necklace=swapped.equipment.ring;swapped.equipment.ring=null;
  assert.throws(()=>originalInventoryView(swapped,owner),/original_inventory_unavailable/);
  const duplicated=structuredClone(row);
  duplicated.inventory.push(duplicated.equipment.charm!);
  assert.throws(()=>originalInventoryView(duplicated,owner),/original_inventory_unavailable/);
});
