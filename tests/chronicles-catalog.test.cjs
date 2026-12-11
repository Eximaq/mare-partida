'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const forge=require('../forge-system.js');
const batch=require('../inventory-batch.js');
const automation=require('../loot-automation.js');
const art=require('../item-art.js');
const oldArt=require('../assets/ui/items-approved/manifest.json');
const relicArt=require('../assets/ui/regional-relics/manifest.json');
const defs=require('../item-catalog.js').create({forge,prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')}).items;
const guardians=['benn-beckman','bon-clay','enel','franky','brook','eustass-kid','marco'];
const regions=['east-blue','alabasta','skypiea','enies-lobby','thriller-bark','sabaody','marineford'];
const ids=['poneglyph-aurora','poneglyph-pluton','poneglyph-poseidon','poneglyph-justica-silenciada','poneglyph-almas-perdidas','poneglyph-correntes-partidas','poneglyph-vontade-herdada','material-capsula-haki-ruivo','material-insignia-okama-kenpo','material-fragmento-tambor-divino','material-nucleo-energia-ciborgue','material-essencia-alma-errante','material-nucleo-magnetico','material-pena-fenix'];
const instance=def=>({id:'relic-'+def,def,level:1,plus:0,rarity:'legendary',locked:false,obtainedAt:1,qty:1});

test('the fourteen regional identities append after 261 without rewriting any earlier definition',()=>{
  const converted={62:'assets/akuma/kuku-icon',63:'assets/akuma/beri-icon',187:'assets/skins/visual-completo/zoro/icon-96',246:'assets/skins/visual-completo/luffy/icon',251:'assets/skins/visual-completo/coby/icon'};
  const historical=defs.slice(0,262).map((item,index)=>{
    if(!converted[index])return item;
    assert.equal(item.icon_path,converted[index]+'.webp');
    return {...item,icon_path:converted[index]+'.png'};
  });
  assert.equal(createHash('sha256').update(JSON.stringify(historical)).digest('hex'),'8de5a78addcc681fce1ae99b18061b0a1ca73eb1a9dc7c86b21c78017c4c4266');
  assert.equal(defs.length,283);
  assert.deepEqual(defs.slice(262,276).map(def=>def.id),ids);
  assert.equal(defs[282].id,'awakening-essence');
  assert.equal(defs[229].id,'legendary_weapon_fragment','the existing legendary weapon fragment is reused');
});

test('each event item is a negotiable legendary stack with its region and guardian metadata',()=>{
  for(const [i,id] of ids.entries()){
    const def=defs[262+i];
    assert.ok(def,id);
    assert.equal(def.catalogId,262+i);
    assert.equal(def.kind,i<7?'poneglyph':'guardian-material');
    assert.equal(def.slot,i<7?'consumable':'material');
    assert.equal(def.guardianId,guardians[i%7]);
    assert.equal(def.regionId,regions[i%7]);
    assert.equal(def.rarity,'legendary');assert.equal(def.fixedRarity,true);
    assert.equal(def.tradable,true);assert.equal(def.marketable,true);
    assert.equal(def.dismantlable,false);
    assert.equal(batch.isStackable(def),true);
    assert.equal(batch.stackLimitFor(def),9999);
    assert.deepEqual([def.attack,def.defense,def.hp],[0,0,0]);
    assert.equal(forge.isGear(instance(262+i),defs),false);
    assert.equal(Boolean(def.craftingMaterial),i>=7);
    assert.equal(def.recipe,undefined,'future crafting does not invent a recipe');
  }
});

test('load migration preserves event stacks without equipment extras or sockets',()=>{
  assert.equal(defs.length,283);
  for(let index=262;index<276;index++){
    const item=instance(index);
    assert.deepEqual(forge.normalizeItem(item,defs),item);
    assert.deepEqual(forge.migrate({inventory:[item],equipment:{}},defs).inventory,[item]);
  }
});

test('even enabled legendary loot automation retains every regional item',()=>{
  assert.equal(defs.length,283);
  for(let index=262;index<276;index++){
    const item={...instance(index),generation:{version:1,source:'map:beach'},potential:0};
    for(const action of ['sell','dismantle'])assert.deepEqual(automation.decision(item,{action,minPotential:100,rarities:['legendary']},{gold:1000,materials:0,equipment:{}},defs),{action:'keep',gold:0,materials:0});
    assert.notEqual(batch.reason(item,defs,{}),'');
  }
});

test('all fourteen numeric and named identities resolve to their approved transparent icons',()=>{
  assert.equal(relicArt.approved,true);assert.equal(relicArt.productionEnabled,true);
  assert.equal(relicArt.integration.catalogIdsAssigned,true);assert.equal(relicArt.integration.runtimeRegistered,true);
  for(const [i,id] of ids.entries()){
    const expected='assets/ui/regional-relics/'+id+'.webp';
    const entry=relicArt.items.find(entry=>entry.id===id);
    assert.equal(entry.catalogId,262+i);assert.equal(entry.approved,true);assert.equal(entry.productionEnabled,true);
    for(const key of [262+i,'item-'+(262+i),id,{def:262+i},defs[262+i]])assert.equal(art.path(key),expected,id);
    assert.equal(art.pathForLegacy(expected+'?v=old'),expected);
    assert.equal(art.pathForLegacy(entry.icon.path+'?v=old'),expected);
    const bytes=readFileSync(path.join(__dirname,'..',expected));
    assert.equal(bytes.subarray(0,4).toString(),'RIFF');assert.equal(bytes.subarray(8,12).toString(),'WEBP');
    assert.equal(createHash('sha256').update(bytes).digest('hex'),entry.losslessAlternative.sha256);
    assert.equal(bytes.length,entry.losslessAlternative.bytes);
    const png=readFileSync(path.join(__dirname,'..',entry.icon.path));
    assert.equal(png.subarray(1,4).toString(),'PNG');assert.equal(png[25],6);
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[128,128]);
    assert.equal(createHash('sha256').update(png).digest('hex'),entry.icon.sha256);
  }
});

test('the 286 previous approved identities and legacy fallbacks keep their original paths',()=>{
  assert.deepEqual(art.keys.slice(0,286),oldArt.entries.map(entry=>entry.key));
  assert.equal(art.keys.length,307);
  assert.equal(art.path(282),'assets/ui/awakening/essence.webp');
  const runtime=new Map(require('../assets/ui/icon-formats/manifest.json').entries.map(e=>[e.source,e.runtime]));
  for(const entry of oldArt.entries)assert.equal(art.path(entry.key),runtime.get('assets/ui/items-approved/'+entry.file));
  const legacy=new Map();
  for(const entry of oldArt.entries)for(const retired of entry.legacyPaths)if(!legacy.has(retired))legacy.set(retired,'assets/ui/items-approved/'+entry.file);
  assert.equal(legacy.size,376);
  for(const [retired,current] of legacy)assert.equal(art.pathForLegacy(retired),runtime.get(current));
  assert.equal(art.path({id:'visual_completo_zoro',kind:'visual-completo',icon_path:'character.png'}),'character.png');
});
