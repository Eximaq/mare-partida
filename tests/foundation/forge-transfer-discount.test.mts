import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRequire} from 'node:module';
import {forgeOperationSchema,originalInventorySchema} from '@mare/shared';
import {getGameCatalog} from '../../apps/game-server/src/gameplay/catalog.js';

const forge=createRequire(import.meta.url)('../../forge-system.js');
const catalog=getGameCatalog(),defs=catalog.items;
const command={type:'transfer',itemId:'discount-source',targetItemId:'discount-target',medalItemId:'discount-medal',expectedSeq:0};

test('server transfer input never accepts a client price or fabricated destination credit',()=>{
 assert.deepEqual(forgeOperationSchema.parse(command),command);
 for(const extra of [{cost:{gold:1}},{discount:{gold:192500}},{targetPlus:9},{sourcePlus:1}]){
  assert.equal(forgeOperationSchema.safeParse({...command,...extra}).success,false);
 }
});

test('the authoritative forge charges only +6 to +10 and its inventory survives DTO reload',()=>{
 const piece=(def:number,id:string,plus:number,level:number)=>forge.normalizeItem({def,id,plus,level,rarity:defs[def]!.rarity,locked:false,obtainedAt:1},defs,()=>.5);
 const slots=['head','necklace','coat','legs','boots','weapon','cloak','gloves','ring','belt','charm','akuma_no_mi','visual_completo'];
 const medalDef=defs.findIndex((def:any)=>def.id==='transfer-medal');
 const state={characterId:'discount-owner',classId:'sword',level:30,gold:147000,materials:11,forgeSeq:0,
  equipment:{...Object.fromEntries(slots.map(slot=>[slot,null])),weapon:piece(0,command.itemId,10,1)},
  inventory:[piece(1,command.targetItemId,6,30),{id:command.medalItemId,def:medalDef,qty:1,level:1,plus:0,locked:false,obtainedAt:1}]};
 const result=forge.execute(state,forgeOperationSchema.parse(command),defs,()=>{throw Error('Transfer cannot roll RNG');},1000);
 assert.equal(result.ok,true);assert.equal(result.state.gold,0);assert.equal(result.result.cost.gold,147000);
 assert.equal(result.state.equipment.weapon.plus,0);
 const target=result.state.inventory.find((item:any)=>item.id===command.targetItemId);
 assert.equal(target.plus,10);assert.equal(target.level,30);assert.equal(result.state.inventory.length,1);
 const dto={catalogId:'original-game-v1',inventory:result.state.inventory,equipment:result.state.equipment,
  potions:0,materials:result.state.materials,forgeVersion:result.state.forgeVersion,
  forgeSeq:result.state.forgeSeq,forgeHistory:result.state.forgeHistory};
 assert.deepEqual(originalInventorySchema.parse(JSON.parse(JSON.stringify(dto))),dto);
 assert.equal(result.state.forgeHistory.at(-1).cost.gold,147000);
});
