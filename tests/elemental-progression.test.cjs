'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const R=require('../attribute-rules.js');
const C=require('../character-system.js');
const catalog=require('../character-catalog.js').create({characters:C});
const near=(actual,expected)=>assert(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);
const derive=(classId,level,attributes,gear={attack:0,defense:0,hp:0})=>{
  assert(C.spent(attributes)<=C.earned(level),'fixture allocation exceeds the earned point budget');
  return C.derive({classId,level,attributes},catalog.classes[classId],catalog.factions.pirate,gear);
};

test('INT and ESP retain positive offensive gains with diminishing returns for every class',()=>{
  // Catches a return to linear growth, a hard cap, or an omitted attribute branch.
  for(const classId of Object.keys(catalog.classes))for(const key of ['intelligence','spirit']){
    const bonus=points=>R.bonuses({[key]:points},classId).elemental;
    const earlyGain=bonus(200)-bonus(100),lateGain=bonus(600)-bonus(500);
    assert(earlyGain>lateGain*1.2,`${classId}/${key}: late investment must have a smaller marginal gain`);
    assert(lateGain>0,`${classId}/${key}: investment must remain useful`);
    assert(bonus(2000000)>bonus(1000000),`${classId}/${key}: no hard cap`);
    near(bonus(0),0);
  }
});

test('equivalent INT and ESP investment has the same offensive value when split',()=>{
  // Catches applying separate concave curves, which rewards splitting a fixed budget.
  for(const [classId,spiritEquivalent] of [['strategist',400],['healer',400],['sword',340]]){
    const allInt=R.bonuses({intelligence:200},classId).elemental;
    near(R.bonuses({spirit:spiritEquivalent},classId).elemental,allInt);
    near(R.bonuses({intelligence:100,spirit:spiritEquivalent/2},classId).elemental,allInt);
  }
});

// Offensive projection of the legal level-matched benchmark gear: potential50,
// +0, ten rare items and the native uncommon necklace. Nonoffensive gear fields
// are omitted because they do not enter either attack calculation.
const levelGear=[
  {level:20,swordAttack:98.7,swordStrength:72.1,mageAttack:95.55,mageInt:65.8,mageSpirit:71.4},
  {level:40,swordAttack:162.4,swordStrength:118.3,mageAttack:157.5,mageInt:107.8,mageSpirit:117.95},
  {level:80,swordAttack:291.2,swordStrength:213.85,mageAttack:282.1,mageInt:191.45,mageSpirit:208.6},
  {level:120,swordAttack:419.3,swordStrength:309.4,mageAttack:406.35,mageInt:274.75,mageSpirit:303.1},
];
function offensiveReference(row,classId){
  const allocation=R.distribute(C.earned(row.level),classId).allocation;
  const gear=classId==='sword'
    ?{attack:row.swordAttack,attributes:{strength:row.swordStrength}}
    :{attack:row.mageAttack,attributes:{intelligence:row.mageInt,spirit:row.mageSpirit}};
  assert.equal(C.spent(allocation),C.earned(row.level));
  return R.finalize(derive(classId,row.level,allocation,{defense:0,hp:0,...gear}),1);
}

test('the global calibration preserves the level40 Mage reference attack',()=>{
  // Literal reference measured before the change; not derived from the new curve.
  const reference=offensiveReference(levelGear[1],'strategist');
  near(reference.elemental,603.64476282);
  const improved=offensiveReference({...levelGear[1],mageInt:207.8},'strategist');
  assert(improved.elemental>reference.elemental,'calibration must not normalize each player to the reference attack');
});

test('level-matched offense keeps progressing without late-level elemental divergence',()=>{
  // Catches an uncapped linear elemental curve while retaining stronger gear/levels.
  const rows=levelGear.map(row=>({level:row.level,sword:offensiveReference(row,'sword').physical,mage:offensiveReference(row,'strategist').elemental}));
  for(const [i,row] of rows.entries()){
    const ratio=row.mage/row.sword;
    assert(ratio>1.10&&ratio<1.30,`level${row.level}: Mage/Sword attack ratio ${ratio} exceeds the calibrated progression band`);
    if(i){assert(row.mage>rows[i-1].mage);assert(row.sword>rows[i-1].sword);}
  }
  const ratios=rows.map(row=>row.mage/row.sword);
  assert(Math.max(...ratios)-Math.min(...ratios)<.13);
});

test('the offensive curve does not compress energy, healing or regeneration',()=>{
  // These values are hand-derived from the existing nonoffensive level40 rules.
  const allocation={intelligence:88,spirit:35}; // Birth adds INT12 and ESP15.
  const base=derive('healer',40,allocation);
  near(base.maxEnergy,644.8);near(base.healing,51.84);near(base.energyRegen,2.475);
  near(base.regenBuff,1.8);near(base.healthRegen,1.016184);near(base.protection,.425);
  assert.deepEqual(base.attributes,{strength:5,dexterity:8,vitality:10,intelligence:100,spirit:50});
  const moreInt=derive('healer',40,{...allocation,intelligence:138});
  near(moreInt.maxEnergy,715.325);near(moreInt.healing,51.84);near(moreInt.energyRegen,2.475);
  near(moreInt.healthRegen,base.healthRegen);
  const moreSpirit=derive('healer',40,{...allocation,spirit:85});
  near(moreSpirit.maxEnergy,745.55);near(moreSpirit.healing,60.48);near(moreSpirit.energyRegen,2.75);
  near(moreSpirit.regenBuff,2.1);near(moreSpirit.healthRegen,base.healthRegen);
  assert(moreInt.elemental>base.elemental);assert(moreSpirit.elemental>base.elemental);
  assert.deepEqual(allocation,{intelligence:88,spirit:35});
});
