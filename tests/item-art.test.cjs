const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const art=require('../item-art.js');const manifest=require('../assets/ui/items-hd/manifest.json');
test('HD art maps every catalog asset to native generated PNG with recorded provenance',()=>{assert.equal(art.keys.length,179);assert.equal(new Set(art.keys).size,179);for(const icon of manifest.icons){const f=path.join(__dirname,'../assets/ui/items-hd',icon.key+'.png');const b=fs.readFileSync(f);assert.equal(b.readUInt32BE(16),icon.width);assert.equal(b.readUInt32BE(20),icon.height);assert.equal(require('node:crypto').createHash('sha256').update(b).digest('hex'),icon.sha256);assert.equal(icon.padding,icon.key==='epic-weapon-fragment'?0:4);assert.deepEqual(icon.sourceCanvas,[128,128]);assert(icon.job&&icon.url.includes(icon.job));assert(art.path(icon.key));}assert.equal(art.path('unknown'),null);});
test('HD lookup preserves append-only indices and contextual identifiers',()=>{assert.match(art.path(0),/\/0\.png/);assert.match(art.path(60,{fruitId:'akuma_gura_gura'}),/akuma_gura_gura\.png/);assert.match(art.path(44,{kind:'haki-book'}),/book\.png/);assert.match(art.path(39,{kind:'pearl-box',boxLevel:2}),/pearl-box-2\.png/);assert.match(art.path(80,{icon_path:'assets/ui/items-pixellab/ame-no-habakiri.png?v=old'}),/ame-no-habakiri\.png/);assert.match(art.path(33,{pearlId:'pearl_for_1'}),/pearl_for_1\.png/);});

test('bound dungeon fragments use their existing native icon without changing legacy HD mappings',()=>{
 const fragments=require('../boss-dungeon-system.js').fragments;
 assert.equal(fragments.length,6);
 for(const fragment of fragments){const file=art.path(null,fragment);assert.equal(file,fragment.icon_path);const png=fs.readFileSync(path.join(__dirname,'..',file));assert.equal(png.subarray(1,4).toString(),'PNG');assert(png.readUInt32BE(16)>0&&png.readUInt32BE(20)>0);}
 assert.equal(art.path('unknown'),null);
});
test('all six fragment ranks resolve to the existing native asset without changing rarity or recipe',()=>{const d=require('../boss-dungeon-system.js');for(const f of d.fragments){assert.equal(art.path(f.id,f),f.icon_path);assert(fs.existsSync(path.join(__dirname,'..',art.path(f.id,f))));}assert.deepEqual(d.recipes.E,{rank:'E',quantity:10,resultRank:'E',random:true});assert.deepEqual(Object.keys(d.recipes),['E','D','C','B','A','S']);});

test('all twenty class weapon icons resolve through the shared inventory HD lookup',()=>{const weapons=require('../tools/paper-doll-96-v3/weapons.json').items.filter(w=>w.itemId>=109);assert.equal(weapons.length,20);for(const w of weapons){const file=art.path(w.itemId,{icon_path:w.reference});assert.equal(file.split('?')[0],w.reference.split('?')[0]);assert(fs.existsSync(path.join(__dirname,'..',file.split('?')[0])));}});

test('Epic reward chest and equipped Visual Completo reuse their native inventory icons',()=>{
 for(const def of [require('../boss-dungeon-system.js').epicBox,require('../visual-completo.js').definition]){
  assert.equal(art.path(def.id,def),def.icon_path);
  assert(fs.existsSync(path.join(__dirname,'..',def.icon_path)));
 }
});

test('all three prison pearl boxes use their own inventory WebP icons',()=>{
 const {boxes}=require('../prison-system.js');
 assert.equal(boxes.length,3);
 for(const box of boxes){
  const icon=art.path(null,box);
  assert.equal(icon,`assets/ui/items-hd/impel-pearl-box-${box.boxLevel}.webp`);
  assert.equal(fs.readFileSync(path.join(__dirname,'..',icon)).subarray(8,12).toString(),'WEBP');
 }
});
