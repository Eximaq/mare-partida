const {test}=require('node:test');
const assert=require('node:assert/strict');
const T=require('../talent-system.js');
const C=require('../character-system.js');
const UI=require('../talent-ui.js');
const Studio=require('../character-studio.js');
const fs=require('node:fs'),vm=require('node:vm'),R=require('../attribute-rules.js'),Costs=require('../berry-costs.js');
const gameSource=fs.readFileSync(require.resolve('../game.js'),'utf8');
function extract(name){
  const match=new RegExp('^  (?:async )?function '+name+'\\(', 'm').exec(gameSource);
  assert.ok(match,name+' exists');
  const next=gameSource.slice(match.index+match[0].length).search(/\n  (?:async )?function /);
  return gameSource.slice(match.index,match.index+match[0].length+next);
}
const fmt=n=>Number(n).toLocaleString('pt-BR');
function captain(gold){return T.migrate(C.migrate({characterId:'quote-owner',name:'Capitão',classId:'sword',factionId:'pirate',factionName:'Pirata',level:20,talentVersion:3,talentLegacyBudget:54,attributeVersion:2,attributes:C.empty(),gold}));}

test('talent preview shows its Berry total and prevents an unaffordable confirmation',()=>{
  const game=captain(1149),draft={nodes:{'sword-0-0':2},keystone:null,ultimate:null};
  const html=UI.render({game,draft,selected:'sword-0-0',message:'',escapeHTML:String});
  assert.match(html,/data-talent-berry-cost[^>]*>1\.150 Berry/);
  assert.match(html,/<button[^>]*data-talent-confirm[^>]*disabled/);
  game.gold=1150;
  const affordable=UI.render({game,draft,selected:'sword-0-0',message:'',escapeHTML:String});
  assert.doesNotMatch(affordable,/<button[^>]*data-talent-confirm[^>]*disabled/);
  assert.equal(game.gold,1150,'preview must never debit the player');
});

test('attribute preview quotes every point across a price band before enabling confirmation',()=>{
  const game=captain(623);game.attributes.strength=49;
  const d={power:10,preAttributes:C.birth.sword,pearlPercent:C.empty(),attributes:C.birth.sword};
  for(const key of ['maxHP','defense','damageCooldownReduction','physical','elemental','speed','accuracy','crit','evasion','maxEnergy','energyRegen','healthRegen'])d[key]=0;
  const options={game,c:{name:'Espadachim',skills:[]},r:C.roles.sword,d,next:d,remaining:43,pending:3,draft:{...C.empty(),vitality:3},quantity:1,message:'',confirmed:false,attributes:C.attributes,birth:C.birth.sword,keys:C.keys,value:(_k,v)=>String(v),fmt,skillCost:()=>0};
  const html=Studio.status(options);
  assert.match(html,/data-attribute-berry-cost[^>]*>624 Berry/);
  assert.match(html,/data-attribute-affordable[^>]*>[^<]*2 ponto[^<]*215 Berry/);
  assert.match(html,/<button[^>]*id="confirmAttributes"[^>]*disabled/);
  game.gold=624;
  assert.doesNotMatch(Studio.status(options),/<button[^>]*id="confirmAttributes"[^>]*disabled/);
  assert.equal(game.gold,624);
});

test('automatic allocation spends only its explicit budget across a multi-level reward',()=>{
  const game=C.migrate({classId:'sword',level:1,gold:10000,xp:0,stats:{xpEarned:0},attributeBuild:{profile:'sword',automatic:true,goldBudget:120,credits:R.empty()}});
  const box={game,ONLINE_GAME:null,MareCharacters:C,MareAttributeRules:R,MareBerryCosts:Costs,session:{xp:0},xpNeeded:()=>100,getDerived:()=>({maxHP:100,maxEnergy:50}),world:{hero:{x:0,y:0}},spawnVisual(){},toast(){},currentPanel:null,renderPanel(){},syncHierarchy(){},log(){},MareArchipelago:{byArea:()=>({minLevel:20})},renderPortrait(){}};
  vm.runInNewContext(extract('gainXP')+';gainXP(200);',box);
  assert.equal(game.level,3);assert.equal(game.gold,9890);assert.equal(C.spent(game.attributes),3);assert.equal(game.attributePoints,7);
  assert.deepEqual(game.attributeBuild.credits,R.distribute(3,'sword').credits);
});

test('legacy automatic builds without an explicit Berry budget preserve all new points',()=>{
  const game=C.migrate({classId:'sword',level:1,gold:10000,xp:0,stats:{xpEarned:0},attributeBuild:{profile:'sword',automatic:true,credits:R.empty()}});
  const box={game,ONLINE_GAME:null,MareCharacters:C,MareAttributeRules:R,MareBerryCosts:Costs,session:{xp:0},xpNeeded:()=>100,getDerived:()=>({maxHP:100,maxEnergy:50}),world:{hero:{x:0,y:0}},spawnVisual(){},toast(){},currentPanel:null,renderPanel(){},syncHierarchy(){},log(){},MareArchipelago:{byArea:()=>({minLevel:20})},renderPortrait(){}};
  vm.runInNewContext(extract('gainXP')+';gainXP(100);',box);
  assert.equal(game.gold,10000);assert.equal(C.spent(game.attributes),0);assert.equal(game.attributePoints,5);
});

test('reset confirmation presents both the item and non-refundable Berry fee',()=>{
  const box={game:{gold:175000},MareItemArt:require('../item-art.js'),pointResetStatus:()=>({ok:true,talents:true,definition:{name:'Redefinição de Talentos'},quantity:2,goldCost:520,refund:4,available:50,total:54})};
  vm.runInNewContext(extract('pointResetSummary')+';globalThis.quote=pointResetSummary("token");',box);
  const fee=box.quote.costs.find(cost=>cost.name==='Berry');
  assert.equal(fee.needed,520);assert.equal(fee.available,175000);assert.equal(fee.remaining,174480);
  assert.match(box.quote.notice,/Berry.*não.*devolvid/i);
});

test('reset availability refreshes when leaving the port without rebuilding on ordinary movement',()=>{
  const data={online:{state:{version:7},world:{mapId:'lobby',area:null,position:{x:10,y:20}}}};
  const box={game:{inventory:[],equipment:{},gold:100000},currentPanel:'inventory',selectedItem:'reset-token',scene:'lobby',
    inventoryProjection:null,inventoryViewKey:null,ONLINE_GAME:{data,controlled:true,available:true,busy:false,pending:null},MareInventoryControls:require('../inventory-controls.js')};
  vm.runInNewContext(extract('currentInventoryStamp')+';globalThis.stamp=currentInventoryStamp;',box);
  const lobby=box.stamp();
  box.ONLINE_GAME.data={online:{...data.online,world:{mapId:'dawn',area:'beach',position:{x:10,y:20}}}};box.scene='hunt';
  const hunt=box.stamp();assert.notEqual(hunt,lobby,'a reset button must reflect the current port restriction');
  box.ONLINE_GAME.data={online:{...box.ONLINE_GAME.data.online,world:{mapId:'dawn',area:'beach',position:{x:50,y:60}}}};
  assert.equal(box.stamp(),hunt,'position updates cannot repeatedly rebuild the inventory');
});
