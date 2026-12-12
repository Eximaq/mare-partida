const {test}=require('node:test');
const assert=require('node:assert/strict');
const T=require('../talent-system.js');
const C=require('../character-system.js');
const R=require('../point-reset.js');
const empty=()=>({strength:0,dexterity:0,vitality:0,intelligence:0,spirit:0});
const build=(nodes={})=>({nodes,keystone:null,ultimate:null});
function captain(extra={}){
  return T.migrate(C.migrate({characterId:'berry-captain',classId:'sword',level:20,
    talentVersion:3,talentLegacyBudget:54,attributeVersion:2,attributes:empty(),
    gold:50000,inventory:[],...extra}));
}

test('confirming talent ranks debits the sum once and preserves an untouched preview',()=>{
  const state=captain(),before=structuredClone(state),next=build({'sword-0-0':2});
  const result=T.commit(state,{classId:'sword',expectedSeq:0,build:next});
  assert.equal(result.ok,true);
  assert.equal(result.state.gold,28500,'10,000 + 11,500 must be paid');
  assert.equal(T.spent(T.buildFor(result.state)),2);
  assert.deepEqual(state,before);
  const replay=T.commit(result.state,{classId:'sword',expectedSeq:0,build:next});
  assert.equal(replay.ok,false);assert.equal(result.state.gold,28500);
});

test('unaffordable talent confirmation leaves Berry and points intact',()=>{
  const state=captain({gold:9999}),before=structuredClone(state);
  const result=T.commit(state,{classId:'sword',expectedSeq:0,build:build({'sword-0-0':1})});
  assert.equal(result.ok,false);assert.deepEqual(state,before);
});

test('a legacy talent build pays only for the newly confirmed rank',()=>{
  const state=captain({talentBuilds:{sword:build({'sword-0-0':2})}});
  assert.equal(state.gold,50000);
  const result=T.commit(state,{classId:'sword',expectedSeq:0,build:build({'sword-0-0':3})});
  assert.equal(result.ok,true);assert.equal(result.state.gold,36700);
});

test('attribute pricing crosses the fifty-point boundary across different attributes',()=>{
  const state=captain({gold:4000,attributes:{...empty(),strength:49}});
  assert.equal(C.commit(state,{...empty(),dexterity:1,vitality:2}),true);
  assert.equal(state.gold,700,'point 50 costs 1,000 and points 51/52 cost 1,150 each');
  assert.equal(C.spent(state.attributes),52);
  assert.equal(state.attributePoints,43);
});

test('unaffordable attribute batches are atomic and keep every point available',()=>{
  const state=captain({gold:3299,attributes:{...empty(),strength:49}}),before=structuredClone(state);
  assert.equal(C.commit(state,{...empty(),dexterity:3}),false);
  assert.deepEqual(state,before);
});

const resetDefs=[{id:'reset-talents',kind:'reset-talents'},{id:'reset-attributes',kind:'reset-attributes'}];
test('paid attribute reset consumes one token and preserves Berry when persistence fails',()=>{
  const state=captain({gold:70000,attributes:{...empty(),strength:4},inventory:[{id:'reset',def:1,qty:1}]}),before=structuredClone(state);
  const failed=R.consume(state,'reset',resetDefs,{inPort:true,persist:()=>false});
  assert.equal(failed.ok,false);assert.deepEqual(state,before);
  const result=R.consume(state,'reset',resetDefs,{inPort:true,persist:()=>true});
  assert.equal(result.ok,true);assert.equal(result.state.gold,20000);
  assert.equal(C.spent(result.state.attributes),0);assert.equal(result.state.attributePoints,95);
  assert.equal(result.state.inventory.length,0);
});

test('talent reset requires 100,000 Berry in addition to its existing token',()=>{
  const state=captain({gold:99999,talentBuilds:{sword:build({'sword-0-0':1})},inventory:[{id:'reset',def:0,qty:1}]}),before=structuredClone(state);
  assert.equal(R.consume(state,'reset',resetDefs,{inPort:true,persist:()=>{throw Error('must not persist');}}).ok,false);
  assert.deepEqual(state,before);
  state.gold=100000;
  const result=R.consume(state,'reset',resetDefs,{inPort:true,persist:()=>true});
  assert.equal(result.ok,true);assert.equal(result.state.gold,0);assert.equal(T.spent(T.buildFor(result.state)),0);
});
