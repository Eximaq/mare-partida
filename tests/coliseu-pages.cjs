'use strict';
// Publication gate: inspect actual outputs, after python tools/build_pages.py.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const dist=path.resolve(__dirname,'../dist');
for(const file of ['index.html','ui-preview.html']){
  const html=fs.readFileSync(path.join(dist,file),'utf8');
  for(const script of ['coliseu-rules.js','coliseu-arena.js','coliseu-ui.js','dressrosa-colosseum.js','pvp-result.js','pvp-result-events.js']){
    const tag=[...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].find(match=>match[1].split('?')[0]===script);
    assert(tag,`${file} loads ${script}`);
    const url=new URL(tag[1],'https://published.example/');
    assert.match(url.searchParams.get('v')||'',/^[a-f0-9]{16}$/,`${file}: ${script} is cache-versioned`);
    const bytes=fs.readFileSync(path.join(dist,script));
    if(script!=='dressrosa-colosseum.js'){
      const digest=createHash('sha256').update(bytes);
      if(script==='pvp-result.js')for(const name of ['defeat.gif','defeat.png','victory.gif','victory.png']){
        digest.update(name+'\0').update(fs.readFileSync(path.join(dist,'assets/ui/pvp-results',name)));
      }
      assert.equal(url.searchParams.get('v'),digest.digest('hex').slice(0,16),`${script} hash matches the published module and its result art`);
    }
  }
  const scripts=[...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map(match=>match[1].split('?')[0]);
  for(const consumer of ['coliseu-ui.js','god-valley-war-ui.js','kingdom-war-ui.js','game.js']){
    assert(scripts.indexOf('pvp-result.js')<scripts.indexOf(consumer),`${file}: result input protection loads before ${consumer}`);
    assert(scripts.indexOf('pvp-result-events.js')<scripts.indexOf(consumer),`${file}: result trackers load before ${consumer}`);
  }
  assert.match(html,/<link\b[^>]*href="pvp-result\.css\?v=[a-f0-9]{16}"/,`${file}: result styles are published with a version`);
  assert(!/<script\b[^>]*\bsrc="[^\"]*\.cjs(?:\?|\")/.test(html),`${file} cannot rely on a CommonJS extension with nosniff`);
}
for(const file of ['architecture.png','materials.png','props.png']){
  assert(fs.statSync(path.join(dist,'assets/dressrosa-colosseum/living-arena',file)).size>100000,`published arena art: ${file}`);
}
for(const tier of ['bronze','prata','ouro','platina','diamante','mestre','lenda']){
  const relative='assets/ui/coliseu/frames/'+tier+'.webp';
  assert.deepEqual(fs.readFileSync(path.join(dist,relative)),fs.readFileSync(path.resolve(__dirname,'..',relative)),`published tier frame: ${tier}`);
}
assert(!fs.existsSync(path.join(dist,'assets/ui/coliseu/source')),'original frame generation files stay in development');
for(const name of ['defeat.gif','defeat.png','victory.gif','victory.png']){
  const relative='assets/ui/pvp-results/'+name;
  assert.deepEqual(fs.readFileSync(path.join(dist,relative)),fs.readFileSync(path.resolve(__dirname,'..',relative)),`published result art: ${name}`);
}
assert(!fs.existsSync(path.join(dist,'assets/ui/pvp-results/source')),'result originals and renderer stay in development');
const catalogs=fs.readdirSync(dist).filter(file=>/^game-content-[a-f0-9]+\.json$/.test(file));
assert.equal(catalogs.length,1,'one initial content manifest');
const catalog=JSON.parse(fs.readFileSync(path.join(dist,catalogs[0]),'utf8'));
assert(!Object.keys(catalog.files).some(file=>file.startsWith('assets/dressrosa-colosseum/')),'Dressrosa art stays on demand');
assert(!Object.keys(catalog.files).some(file=>file.startsWith('assets/ui/coliseu/')),'league frames stay on demand');
assert(!Object.keys(catalog.files).some(file=>file.startsWith('assets/ui/pvp-results/')),'result art stays on demand');
console.log('Coliseu Pages: versioned modules, ordered result hooks and intact arena/frame/result art; on-demand resources excluded from initial installation.');
