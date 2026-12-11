'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Appearance=require('./character-appearance.js');
const Headgear=require('./headgear-visibility.js');

test('every hairstyle offered by the editor has art in this release',()=>{
  const manifest=require('./assets/player-v6/manifest.json');
  const available=manifest.slots.find(slot=>slot.id==='hair').options;
  for(const gender of ['feminino','masculino']){
    for(const id of Object.keys(Appearance.choicesFor('hairStyle',{gender})))
      assert.ok(id==='none'||Object.hasOwn(available,id),`Unrenderable hairstyle offered: ${id}`);
  }
});

test('new female hairstyles survive normalization and an appearance save without changing equipment',()=>{
  for(const hairStyle of ['female-bob','female-ponytail','female-wavy','female-braid']){
    const player={id:'saved-player',equipment:{head:{def:19},weapon:{def:0}},appearance96:{gender:'feminino',hairStyle,skinColor:'brown',hairColor:'blue'}};
    const before=JSON.stringify(player),next=Appearance.apply(player,Appearance.read(player));
    assert.equal(next.appearance96.hairStyle,hairStyle);
    assert.equal(next.appearance96.skinColor,'brown');
    assert.equal(next.appearance96.hairColor,'blue');
    assert.deepEqual(next.equipment,{head:{def:19},weapon:{def:0}});
    assert.equal(JSON.stringify(player),before);
  }
});

test('hair selectors offer the female set and retain the hair selected in older saves',()=>{
  const female=Appearance.choicesFor?.('hairStyle',{gender:'feminino',hairStyle:'female-wavy'});
  assert.equal(female?.['female-wavy'],'Ondulado feminino');
  assert.equal(female?.['female-braid'],'Trança feminina');
  assert.equal(female?.['female-ponytail'],'Rabo de cavalo feminino');
  assert.equal(Appearance.choicesFor('hairStyle',{gender:'masculino'})['female-wavy'],undefined);
  for(const hairStyle of ['hair-bob','hair-wavy','hair-braided','hair-ponytail','hair-curly','hair-long','none']){
    assert.equal(Appearance.read({appearance96:{gender:'feminino',hairStyle}}).hairStyle,hairStyle);
    assert.ok(Object.hasOwn(Appearance.choicesFor('hairStyle',{gender:'feminino',hairStyle}),hairStyle));
  }
  assert.match(Appearance.fields({gender:'feminino',hairStyle:'female-wavy'}),/value="female-wavy" selected/);
});

test('approved Corsair and bandana headgear use the player visibility preference on both bodies',()=>{
  for(const gender of ['masculino','feminino'])for(const def of [18,19,129]){
    const player={appearance96:{gender},equipment:{head:{def}},preferences:{hideHeadgear:false}};
    assert.equal(Headgear.hidden(player),false);
    assert.doesNotMatch(Headgear.button(player),/disabled/);
    assert.match(Headgear.button(player),/aria-pressed="true"/);
    const hidden=Headgear.withPreference(player,true);
    assert.equal(Headgear.hidden(hidden),true);
    assert.match(Headgear.button(hidden),/aria-pressed="false"/);
    assert.equal(player.preferences.hideHeadgear,false);
  }
});
