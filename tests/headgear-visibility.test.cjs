'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const H=require('../headgear-visibility.js');
assert.equal(H.resolve(19).hideHair,true);assert.equal(H.resolve(18).hideHair,false);assert.equal(H.resolve(18).hairHideMode,'partial');
for(const item of [null,undefined,'original','none'])assert.equal(H.resolve(item).visible,false);
assert.equal(H.resolve(19,{hidden:true}).hideHair,false);
assert.equal(H.resolve(999,{model:{hideHair:true}}).hideHair,true);
assert.equal(H.resolve(999,{model:{hairOcclusion:'all'}}).hideHair,true);
assert.equal(H.resolve(19,{model:{hairOcclusion:'none'}}).hideHair,false);
assert.equal(H.resolve(999,{model:{hairOcclusion:'crown'}}).hairOcclusion,'crown');
for(const id of [164,178])assert.equal(H.resolve(id).hairHideMode,'none');
assert.equal(H.resolve(157).hairHideMode,'full','the diadem already contains its own white hairstyle');
assert.equal(H.resolve(136).hairHideMode,'full');assert.equal(H.resolve(999).hairHideMode,'full','unknown existing pieces preserve the previous conservative policy');
const player={equipment:{head:{id:'kept',def:136,plus:7,rarity:'epic'}},inventory:[{id:'bag'}],preferences:{hideItems:true},hp:41};
const before=JSON.stringify(player),next=H.withPreference(player,true);
assert.equal(JSON.stringify(player),before);assert.equal(next.equipment,player.equipment);assert.equal(next.inventory,player.inventory);assert.equal(next.hp,player.hp);
assert.deepEqual(next.preferences,{hideItems:true,hideHeadgear:true});assert(H.hidden(next));assert(!H.hidden({preferences:{hideHeadgear:'true'}}));
assert.equal(H.withPreference(player,'true'),null);
for(const [p,label,pressed]of [[player,'Ocultar capacete','true'],[next,'Mostrar capacete','false']]){const html=H.button(p);assert(html.includes('aria-label="'+label+'"'));assert(html.includes('aria-pressed="'+pressed+'"'));assert(!html.includes('disabled'));}
assert(H.button({}).includes('disabled'));
for(const def of [18,19])for(const gender of ['masculino','feminino']){
 const worn={...player,appearance96:{gender},equipment:{head:{...player.equipment.head,def}},preferences:{hideHeadgear:false}};
 assert(!H.hidden(worn));assert(!H.button(worn).includes('disabled'));assert.equal(worn.equipment.head.plus,7);
 assert.equal(worn.preferences.hideHeadgear,false);assert(H.hidden(H.withPreference(worn,true)));
}
console.log('Headgear: coverage, immutable preference and accessible toggles preserved for both approved bodies.');
