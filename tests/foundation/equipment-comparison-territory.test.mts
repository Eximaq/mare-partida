import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import {characterCommandSchema,fighterSchema,originalInventorySchema,type OriginalInventory,type TalentBuild} from '@mare/shared';
import {getGameCatalog} from '../../apps/game-server/src/gameplay/catalog.js';
import {deriveOriginalFighter} from '../../apps/game-server/src/gameplay/character.js';
import type {TerritoryBenefits} from '../../apps/game-server/src/characters/kingdom-war-benefits.js';

const require=createRequire(import.meta.url),forge=require('../../forge-system.js'),characters=require('../../character-system.js');
const comparison=require('../../equipment-comparison.js'),catalog=require('../../character-catalog.js').create({characters}),defs=getGameCatalog().items;
const state={characterId:'11111111-1111-4111-8111-111111111111',version:1,level:40,experience:'0',gold:'0'};
const allocated={strength:100,dexterity:30,vitality:30,intelligence:100,spirit:20};
const item=(def:number,id:string,potential=50,plus=3)=>forge.generateItem({def,id,level:40,rarity:defs[def]!.rarity,plus,locked:false,obtainedAt:1},defs,()=>.5,{potential});
function inventory(necklace:any):OriginalInventory {
 const equipment=Object.fromEntries(getGameCatalog().slots.map(slot=>[slot,null]));
 Object.assign(equipment,{coat:item(6,'coat'),necklace});
 return originalInventorySchema.parse({catalogId:'original-game-v1',equipment,inventory:[],potions:0,materials:0,forgeVersion:5,forgeSeq:0,forgeHistory:[]});
}
function server(stock:OriginalInventory,territory:TerritoryBenefits={},classId='sword',build?:TalentBuild,crewVitality=0,hierarchyTier=1){
 const result=deriveOriginalFighter(classId,'pirate',state,allocated,stock,build,undefined,undefined,undefined,undefined,false,crewVitality,territory,hierarchyTier);
 if(result.rulesetId!=='original-character-v1')throw Error('Unexpected fighter');
 return result;
}

test('combat preview exposes only the four territory combat percentages actually applied by the server',()=>{
 const benefits={attack:.1,defense:.2,hp:.3,energy:.4,drop:.5,xp:900,skillDamage:.1};
 const fighter=server(inventory(item(20,'old')),benefits);
 assert.deepEqual(fighter.territory,{attack:.1,defense:.2,hp:.3,energy:.4});
 assert.deepEqual(fighterSchema.parse(JSON.parse(JSON.stringify(fighter))),fighter);
 assert.equal(fighterSchema.safeParse({...fighter,territory:{...fighter.territory,drop:.5}}).success,false);
 assert.equal(fighterSchema.safeParse({...fighter,territory:{attack:-.1}}).success,false);
 assert.equal(fighterSchema.safeParse({...fighter,territory:{attack:Infinity}}).success,false);
});

test('snapshots without territory remain valid and player commands cannot supply those bonuses',()=>{
 const fighter=server(inventory(item(20,'old')));
 assert.equal(Object.hasOwn(fighter,'territory'),false);
 assert.deepEqual(fighterSchema.parse(JSON.parse(JSON.stringify(fighter))),fighter);
 const command={requestId:'22222222-2222-4222-8222-222222222222',expectedVersion:1,control:{epoch:1,token:'x'.repeat(43)},
  action:'forge.execute',payload:{operation:{type:'upgrade',itemId:'old',expectedSeq:0}}};
 assert.equal(characterCommandSchema.safeParse(command).success,true);
 const territory={attack:.5};
 for(const injected of [{...command,territory},{...command,payload:{...command.payload,territory}},
  {...command,payload:{operation:{...command.payload.operation,territory}}}])assert.equal(characterCommandSchema.safeParse(injected).success,false);
});

test('both comparison sides apply explicit territory before talents and match permanent authoritative stats',()=>{
 const source=readFileSync(new URL('../../game.js',import.meta.url),'utf8');
 const from=source.indexOf('  function getDerived('),to=source.indexOf('\n  function xpNeeded(',from);
 const territory={attack:.1,defense:.2,hp:.15,energy:.1},crewVitality=.04,hierarchyTier=3;
 const builds:Record<string,TalentBuild>={brawler:{nodes:{'brawler-0-0':3,'brawler-1-0':2},keystone:null,ultimate:null},
  strategist:{nodes:{'strategist-0-0':3,'strategist-2-0':2},keystone:null,ultimate:null}};
 for(const [classId,build]of Object.entries(builds)){
  const old=item(20,'old'),candidate=item(285,'candidate',70,5),stock=inventory(old);
  const before=server(stock,territory,classId,build,crewVitality,hierarchyTier);
  const after=server({...stock,equipment:{...stock.equipment,necklace:candidate}},territory,classId,build,crewVitality,hierarchyTier);
  const game={classId,factionId:'pirate',level:state.level,hierarchyTier,attributes:allocated,equipment:stock.equipment,talentBuilds:{[classId]:build}};
  const context=vm.createContext({game,session:null,ONLINE_GAME:{data:{online:{combatPreview:before}}},itemDefs:defs,classes:catalog.classes,factions:catalog.factions,
   MareForge:forge,MareCharacters:characters,MareAttributeRules:require('../../attribute-rules.js'),
   MareAkuma:require('../../akuma-system.js'),MareAkumaPassives:require('../../akuma-passives.js'),
   MareTalents:require('../../talent-system.js'),MareHaki:require('../../haki-system.js'),
   MareRankB:require('../../rank-b-system.js'),MareRankCExpansion:require('../../rank-c-expansion.js'),
   MareCombatBalance:require('../../combat-balance.js'),
   MareOnlineGameUI:{derived(){throw Error('A projection cannot substitute the current authoritative snapshot');}}});
  vm.runInContext(source.slice(from,to),context);
  const result=comparison.analyze({state:game,item:candidate,defs,derive:(g:any,options:any)=>context.getDerived(g,null,options)});
  assert.ok(result,classId);
  for(const key of ['attack','physical','elemental','defense','maxHP','maxEnergy','power']){
   assert.equal(result.before[key],(before.stats as any)[key],classId+' current '+key);
   assert.equal(result.after[key],(after.stats as any)[key],classId+' selected '+key);
  }
  assert.equal(result.delta,after.stats.power-before.stats.power);
  assert.equal(result.stages.reduce((sum:number,row:any)=>sum+row.delta,0),result.delta);
 }
});
