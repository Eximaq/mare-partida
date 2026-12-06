'use strict';
// Publication gate: inspect actual outputs, after python tools/build_pages.py.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const dist=path.resolve(__dirname,'../dist');
for(const file of ['index.html','ui-preview.html']){
  const html=fs.readFileSync(path.join(dist,file),'utf8');
  for(const script of ['coliseu-rules.js','coliseu-arena.js','coliseu-ui.js','dressrosa-colosseum.js']){
    const tag=[...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].find(match=>match[1].split('?')[0]===script);
    assert(tag,`${file} loads ${script}`);
    const url=new URL(tag[1],'https://published.example/');
    assert.match(url.searchParams.get('v')||'',/^[a-f0-9]{16}$/,`${file}: ${script} is cache-versioned`);
    const bytes=fs.readFileSync(path.join(dist,script));
    if(script!=='dressrosa-colosseum.js')assert.equal(url.searchParams.get('v'),createHash('sha256').update(bytes).digest('hex').slice(0,16),`${script} hash matches the published file`);
  }
  assert(!/<script\b[^>]*\bsrc="[^\"]*\.cjs(?:\?|\")/.test(html),`${file} cannot rely on a CommonJS extension with nosniff`);
}
for(const file of ['architecture.png','materials.png','props.png']){
  assert(fs.statSync(path.join(dist,'assets/dressrosa-colosseum/living-arena',file)).size>100000,`published arena art: ${file}`);
}
const catalogs=fs.readdirSync(dist).filter(file=>/^game-content-[a-f0-9]+\.json$/.test(file));
assert.equal(catalogs.length,1,'one initial content manifest');
const catalog=JSON.parse(fs.readFileSync(path.join(dist,catalogs[0]),'utf8'));
assert(!Object.keys(catalog.files).some(file=>file.startsWith('assets/dressrosa-colosseum/')),'Dressrosa art stays on demand');
console.log('Coliseu Pages: published scripts are versioned JavaScript; arena art present and excluded from initial installation.');
