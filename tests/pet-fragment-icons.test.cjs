'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const art=require('../item-art.js'),pets=require('../pet-rules.js'),forge=require('../forge-system.js');
const defs=require('../item-catalog.js').create({forge,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')}).items;
test('each fragment resolves to the approved species icon in the registry and the actual inventory cell',()=>{
 const code=fs.readFileSync(require.resolve('../game.js'),'utf8'),start=code.indexOf('  function itemIcon('),end=code.indexOf('\n  function ',start+3);
 const context={window:{MareItemArt:art},MarePetRules:pets,itemDefs:defs,potions:{health:{id:'health'},mana:{id:'mana'}},escapeHTML:s=>s};
 vm.runInNewContext(code.slice(start,end),context);
 for(let index=276;index<282;index++){
  const def=defs[index],pet=pets.byId(def.petSpecies);
  assert.equal(art.path(index,def),pet.icon);
  assert.equal(art.path(def.id),pet.icon);
  const html=context.itemIcon(index);assert.ok(html.includes('<img '));assert.ok(html.includes('src="'+pet.icon+'"'));
  assert.ok(fs.existsSync(require('node:path').resolve(__dirname,'..',pet.icon)));
 }
 assert.equal(art.path('pet_fragment_chouchou'),null,'VIP exclusivity has no fragment icon alias');
});
