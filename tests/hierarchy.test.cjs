const test=require('node:test');
const assert=require('node:assert/strict');
const H=require('../hierarchy-system.js');

test('títulos e requisitos das quatro facções',()=>{
  for(const faction of Object.keys(H.titles)){
    assert.equal(H.titles[faction].length,8);
    assert.equal(H.next(1,19).state,'level');
    assert.equal(H.next(1,20).state,'ready');
    assert.equal(H.next(4,100).state,'ready');
    assert.equal(H.next(5,200).state,'items');
    assert.equal(H.next(7,200).state,'locked');
    assert.equal(H.next(7,200).message,H.lockedMessage);
  }
});

test('migração preserva cargo e reinicia ao mudar facção',()=>{
  const game={factionId:'pirate',hierarchyFaction:'pirate',hierarchyTier:4};
  H.migrate(game);assert.equal(game.hierarchyTier,4);
  game.factionId='marine';H.migrate(game);assert.equal(game.hierarchyTier,1);
});

test('ranking global desempata por patente, poder, nível e ID',()=>{
  const players=[
    {player_id:'a',faction:'pirate',tier:2,level:20,power:100},
    {player_id:'b',faction:'pirate',tier:1,level:200,power:999},
    {player_id:'c',faction:'pirate',tier:2,level:20,power:110},
    {player_id:'d',faction:'pirate',tier:2,level:21,power:1},
    {player_id:'z',faction:'marine',tier:2,level:22,power:100},
    {player_id:'e',faction:'marine',tier:2,level:20,power:100},
    {player_id:'x',faction:'marine',tier:8,level:200,power:999}
  ];
  assert.deepEqual(H.ranking(players).map(p=>p.player_id),['x','c','z','a','e','d','b']);
});

test('as promoções cobram 15 e 30 moedas e mantêm os requisitos de nível',()=>{
  assert.equal(H.next(5,134,15).state,'level');
  assert.equal(H.next(6,169,30).state,'level');
  assert.deepEqual([H.next(5,135,14).state,H.next(5,135,15).state],['items','ready']);
  assert.deepEqual([H.next(6,170,29).state,H.next(6,170,30).state],['items','ready']);
  assert.equal(H.next(7,200,99).state,'locked');
  const existing=H.migrate({factionId:'pirate',hierarchyTier:8});
  assert.equal(existing.hierarchyTier,8);
  assert.equal(H.bonus(8),30);
  for(const tier of [6,7])assert.equal(H.migrate({factionId:'marine',hierarchyTier:tier}).hierarchyTier,tier);
});

test('aplica uma única escala final a atributos e conserva os tetos',()=>{
  const R=require('../attribute-rules.js');
  const baseline={attributes:{strength:1000},physical:1000,elemental:1000,attack:1000,maxHP:1000,maxEnergy:1000,defense:1000,crit:.1,evasion:.2,accuracy:.95,speed:1.9,vitalityRegenRate:.01,healthRegen:2,energyRegen:10,healing:10,protection:.7,cooldownReduction:.1};
  assert.deepEqual(Array.from({length:8},(_,i)=>H.bonus(i+1)),[1,2,4,8,10,15,20,30]);
  const seven=R.finalize(baseline,7),eight=R.finalize(baseline,8);
  for(const field of ['physical','attack','defense','maxHP','maxEnergy']){assert.equal(seven[field],1200);assert.equal(eight[field],1300);}
  assert.equal(seven.attributes.strength,1200);assert.equal(baseline.attributes.strength,1000);
  assert.equal(eight.crit,.13);assert.equal(eight.speed,2);assert.equal(eight.protection,.8);
  assert.equal(eight.healthRegen,15.6);assert.equal(eight.energyRegen,13);
  assert.deepEqual(R.finalize(baseline,8),eight);
});
