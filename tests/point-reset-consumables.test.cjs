const {test}=require('node:test');
const assert=require('node:assert/strict');
const C=require('../character-system.js');
const T=require('../talent-system.js');
const B=require('../inventory-batch.js');
require('../prison-system.js');
require('../haki-system.js');
const D=require('../dev-tools.js');
const session=require('../apps/account-client/game-session.js');

const defs=[
  {id:'reset-talents',kind:'reset-talents',name:'Redefinição de Talentos',slot:'consumable',tradable:false,rarity:'epic'},
  {id:'reset-attributes',kind:'reset-attributes',name:'Redistribuição de Atributos',slot:'consumable',tradable:false,rarity:'epic'},
];
const make=()=>{
  const state=T.migrate(C.migrate({characterId:'captain',classId:'sword',level:20,attributeVersion:2,
    attributes:{strength:12,dexterity:8,vitality:15,intelligence:3,spirit:2},
    inventory:[{id:'talent-token',def:0,qty:2},{id:'attribute-token',def:1,qty:2}],
    equipment:{weapon:{id:'sword',def:8}},gold:500000,hp:100,energy:50}));
  state.talentBuilds.sword={nodes:{'sword-0-0':4},keystone:null,ultimate:null};
  state.talentBuilds.rogue={nodes:{'rogue-0-0':2},keystone:null,ultimate:null};
  state.attributeBuild={profile:'sword',automatic:true,credits:{strength:12,dexterity:-8,vitality:-4,intelligence:0,spirit:0}};
  state.talentCooldowns.energyShieldUntil=123456;
  return state;
};

test('resets require the exact inventory instance and disallow free or forged intents',()=>{
  for(const action of ['talents.reset','attributes.reset']){
    assert.equal(session.validIntent(action,{}),false);
    assert.equal(session.validIntent(action,{itemId:'token:123'}),true);
    for(const payload of [{itemId:''},{itemId:'token:123',points:500},{itemId:'token:123',quantity:2},{itemId:'token:123',free:true}])
      assert.equal(session.validIntent(action,payload),false);
  }
  for(const product of ['reset-talents','reset-attributes'])assert.equal(session.validIntent('kairoseki.buy',{product}),true);
});

test('reset items stack and cannot be sold to the NPC',()=>{
  for(let def=0;def<2;def++){
    const inventory=[{id:'a',def,qty:2},{id:'b',def,qty:3}];
    const compact=B.compact(inventory,defs);
    assert.equal(compact.length,1);assert.equal(compact[0].qty,5);
    assert.ok(B.reason(compact[0],defs));
    assert.equal(B.consume(compact,'a')[0].qty,4);
  }
});

test('old developer refund commands no longer reset points',()=>{
  const state=D.copy(make()),before=structuredClone(state);
  for(const type of ['attributes-reset','talents-reset'])assert.equal(D.execute(state,{type},{active:true,defs}).ok,false);
  assert.deepEqual(state,before);
});

test('attribute consumable returns every invested point and stops automatic redistribution',()=>{
  const R=require('../point-reset.js'),state=make(),before=structuredClone(state),writes=[];
  const plan=R.inspect(state,'attribute-token',defs,{inPort:true});
  assert.equal(plan.ok,true);assert.equal(plan.refund,40);
  const result=R.consume(state,'attribute-token',defs,{inPort:true,fingerprint:plan.fingerprint,persist:next=>{writes.push(next);return true;}});
  assert.equal(result.ok,true);assert.equal(result.refunded,40);assert.equal(writes.length,1);
  assert.equal(result.state.inventory.find(i=>i.id==='attribute-token').qty,1);
  assert.equal(result.state.attributePoints,95);assert.deepEqual(result.state.attributes,C.empty());
  assert.equal(result.state.attributeBuild.automatic,false);assert.deepEqual(result.state.attributeBuild.credits,C.empty());
  assert.deepEqual(result.state.talentBuilds,before.talentBuilds);assert.deepEqual(result.state.equipment,before.equipment);
  assert.equal(result.state.level,20);assert.equal(result.state.gold,450000);assert.deepEqual(state,before);
  assert.equal(R.consume(result.state,'attribute-token',defs,{inPort:true,persist:()=>true}).ok,false);
  assert.equal(result.state.inventory.find(i=>i.id==='attribute-token').qty,1);
  assert.equal(C.migrate(JSON.parse(JSON.stringify(result.state))).attributePoints,95);
});

test('talent consumable resets the current class once and preserves other trees and cooldowns',()=>{
  const R=require('../point-reset.js'),state=make(),before=structuredClone(state);
  const result=R.consume(state,'talent-token',defs,{inPort:true,persist:()=>true});
  assert.equal(result.ok,true);assert.equal(result.refunded,4);
  assert.equal(result.state.gold,400000);
  assert.equal(T.spent(T.buildFor(result.state)),0);assert.equal(T.available(result.state),20);
  assert.equal(result.state.talentSeq,state.talentSeq+1);
  assert.equal(result.state.inventory.find(i=>i.id==='talent-token').qty,1);
  assert.deepEqual(result.state.talentBuilds.rogue,state.talentBuilds.rogue);
  assert.deepEqual(result.state.talentCooldowns,state.talentCooldowns);
  assert.deepEqual(result.state.attributes,state.attributes);assert.deepEqual(state,before);
  assert.equal(R.consume(result.state,'talent-token',defs,{inPort:true,persist:()=>true}).ok,false);
});

test('legacy quantity stacks lose one token per reset and cannot provide extra uses',()=>{
  const R=require('../point-reset.js'),state=make();
  state.inventory[1]={id:'attribute-token',def:1,quantity:2};
  const result=R.consume(state,'attribute-token',defs,{inPort:true,persist:()=>true});
  assert.equal(result.ok,true);assert.equal(B.quantity(result.state.inventory.find(i=>i.id==='attribute-token')),1);
  assert.equal(C.commit(result.state,{strength:1,dexterity:0,vitality:0,intelligence:0,spirit:0}),true);
  const second=R.consume(result.state,'attribute-token',defs,{inPort:true,persist:()=>true});
  assert.equal(second.ok,true);assert.equal(second.state.inventory.some(i=>i.id==='attribute-token'),false);
  const compact=B.compact([{id:'a',def:1,quantity:2},{id:'b',def:1,qty:3}],defs);
  assert.equal(compact.length,1);assert.equal(B.quantity(compact[0]),5);
});

test('invalid, protected, unowned, empty or out-of-port items never change inventory or points',()=>{
  const R=require('../point-reset.js');
  for(const [patch,inPort] of [[{locked:true},true],[{reserved:true},true],[{boundToCharacter:'another'},true],[{qty:0},true],[{},false]]){
    const state=make();Object.assign(state.inventory[1],patch);const before=structuredClone(state);
    assert.equal(R.consume(state,'attribute-token',defs,{inPort,persist:()=>{throw Error('must not save');}}).ok,false);
    assert.deepEqual(state,before);
  }
  assert.equal(R.consume(make(),'missing',defs,{inPort:true,persist:()=>true}).ok,false);
});

test('stale confirmation and failed persistence preserve both token and allocation',()=>{
  const R=require('../point-reset.js'),state=make(),plan=R.inspect(state,'attribute-token',defs,{inPort:true});
  state.attributes.strength++;state.attributePoints--;
  const before=structuredClone(state);
  assert.equal(R.consume(state,'attribute-token',defs,{inPort:true,fingerprint:plan.fingerprint,persist:()=>{throw Error('must not save');}}).ok,false);
  for(const persist of [()=>false,()=>{throw Error('storage unavailable');}]){
    assert.equal(R.consume(state,'attribute-token',defs,{inPort:true,persist}).ok,false);
    assert.deepEqual(state,before);
  }
});
