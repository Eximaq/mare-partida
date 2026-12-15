const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const art=require('../item-art.js');
const manifest=require('../assets/ui/items-approved/manifest.json');
const currentPath=entry=>entry.catalogId>=33&&entry.catalogId<=37?`assets/ui/strength-pearls/pearl-for-${entry.catalogId-32}.webp`:`assets/ui/items-approved/${entry.file}`;

test('all 286 approved icons are complete RGBA PNGs with recorded source and output integrity',()=>{
 assert.equal(manifest.entries.length,286);
 assert.equal(new Set(manifest.entries.map(entry=>entry.key)).size,286);
 assert.equal(new Set(manifest.entries.map(entry=>entry.source.new_atlas)).size,19);
 assert.deepEqual(art.keys.slice(0,286),manifest.entries.map(entry=>entry.key));
 for(const entry of manifest.entries){
  const file=path.join(__dirname,'../assets/ui/items-approved',entry.file);
  const bytes=fs.readFileSync(file);
  assert.equal(bytes.subarray(1,4).toString(),'PNG',entry.key);
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[128,128],entry.key);
  assert.equal(bytes[25],6,`${entry.key}: transparent RGBA`);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),entry.sha256,entry.key);
  assert.equal(bytes.length,entry.bytes,entry.key);
  assert.equal(art.path(entry.key),currentPath(entry));
  assert.match(entry.source.new_atlas,/^artes\/[^/]+\.png$/);
  assert.match(entry.sourceSha256,/^[a-f0-9]{64}$/);
  assert.ok(entry.source.pdf_page>=5&&entry.source.pdf_page<=49,entry.key);
 }
});

test('retired icon URLs always resolve to included approved files and never affect full-character cosmetics',()=>{
 const keys=new Set(manifest.entries.map(entry=>entry.key));
 assert.deepEqual(manifest.excludedVisuals.map(visual=>visual.catalogId),[187,246,251]);
 for(const id of [187,246,251])assert.ok(!keys.has(`item-${id}`));
 const paths=new Set(manifest.entries.flatMap(entry=>entry.legacyPaths));
 assert.equal(paths.size,376);
 for(const legacy of paths){
  const current=art.pathForLegacy(legacy+'?v=obsolete');
  assert.ok(current?.startsWith('assets/ui/items-approved/')||current?.startsWith('assets/ui/strength-pearls/'),legacy);
  assert.ok(fs.existsSync(path.join(__dirname,'..',current)),legacy);
 }
});
