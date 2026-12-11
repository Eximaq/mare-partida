import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {deriveOriginalFighter} from '../../apps/game-server/src/gameplay/character.js';
import {getGameCatalog} from '../../apps/game-server/src/gameplay/catalog.js';
const require=createRequire(import.meta.url),C=require('../../character-system.js');
function derive(id:string,tiers:Record<string,number>={}){
 const defs=getGameCatalog().items,inventory={catalogId:'original-game-v1',inventory:[],equipment:{akuma_no_mi:{id:'fruit',type:'akuma_no_mi',fruitId:id,def:defs.findIndex((d:any)=>d.fruitId===id),level:1,plus:0,rarity:'common'}},potions:0,materials:0,forgeSeq:0,forgeVersion:4,forgeHistory:[]};
 return deriveOriginalFighter('sword','pirate',{characterId:'11111111-1111-4111-8111-111111111111',version:0,level:30,experience:'0',gold:'0'},C.empty(),inventory as any,undefined,undefined,undefined,{registered:[],awakening:{version:1,tiers,available:true}} as any) as any;
}
test('authoritative fighter carries only the equipped Tier into instance snapshots',()=>{
 const first=derive('akuma_supa_supa'),awakened=derive('akuma_supa_supa',{akuma_supa_supa:5,akuma_jiki_jiki:5});
 assert.equal(awakened.baseStats.fruitTier,5);assert.equal(first.baseStats.fruitTier??1,1);
 assert.ok(Math.abs(awakened.stats.physical-first.stats.physical-2.02)<1e-8);
 assert.ok(Math.abs(awakened.stats.maxHP-first.stats.maxHP-16.16)<1e-8);
 const E=require('../../world-battle.cjs'),copy=JSON.parse(JSON.stringify(awakened)),b=E.create('beach',copy.stats,Date.now(),()=>.5);
 const replay=E.combatStats(b,{...copy,now:Date.now()});
 assert.equal(replay.physical,copy.stats.physical,'derived passives enter one time after reloading the snapshot');
 assert.equal(b.fruit.tier,5);
 const other=derive('akuma_mera_mera',{akuma_supa_supa:5,akuma_mera_mera:5});assert.equal(other.baseStats.fruitTier??1,1);
});
test('rank E passive Tier reaches the authoritative fighter before character derivation',()=>{
 const f=derive('akuma_beri_beri',{akuma_beri_beri:5});assert.equal(f.baseStats.impactResistancePercent,.18);
});
