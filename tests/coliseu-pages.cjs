'use strict';
// Publication gate: inspect actual outputs, after python tools/build_pages.py.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {publishedScripts,exportedModule,assertBefore}=require('./helpers/published-module-order.cjs');
const repo=path.resolve(__dirname,'..');
const dist=path.resolve(__dirname,'../dist');
const indexHtml=fs.readFileSync(path.join(dist,'index.html'),'utf8');
const resultAssetBase=indexHtml.match(/\bdata-pvp-result-assets="([^"]+)"/)?.[1]||null;
const compact=/\bdata-remote-game-assets\b/.test(indexHtml);
if(compact)assert.match(resultAssetBase||'',/^https:\/\/raw\.githubusercontent\.com\/Eximaq\/mare-partida\/[a-f0-9]{40}\/assets\/ui\/pvp-results\/$/,'compact result art uses an immutable source revision');
else assert.equal(resultAssetBase,null,'the default build keeps same-origin result art');
const resultRevision=resultAssetBase?.split('/')[5];
const resultNames=['defeat.gif','defeat.webp','victory.gif','victory.webp'];
const resultArt=new Map(resultNames.map(name=>[name,compact?
  execFileSync('git',['show',resultRevision+':assets/ui/pvp-results/'+name],{cwd:repo,maxBuffer:16*1024*1024}):
  fs.readFileSync(path.join(dist,'assets/ui/pvp-results',name))]));
const optimized=fs.existsSync(path.join(dist,'web-optimization.json'));
const symbols={'coliseu-rules.js':'MareColiseuRules','coliseu-arena.js':'MareColiseuArena',
  'coliseu-ui.js':'MareColiseuUI','dressrosa-colosseum.js':'MareDressrosaColosseum',
  'pvp-result.js':'MarePvpResult','pvp-result-events.js':'MarePvpResultEvents',
  'god-valley-war-ui.js':'MareGodValleyWarUI','kingdom-war-ui.js':'MareKingdomWarUI','game.js':'__mareDiagnostics'};
const digest=bytes=>createHash('sha256').update(bytes).digest('hex').slice(0,16);
for(const file of ['index.html','ui-preview.html']){
  const html=fs.readFileSync(path.join(dist,file),'utf8');
  assert.equal(html.match(/\bdata-pvp-result-assets="([^"]+)"/)?.[1]||null,resultAssetBase,`${file}: both public entries bind the same result art`);
  const scripts=publishedScripts(html,name=>fs.readFileSync(path.join(dist,name),'utf8'));
  const modules=Object.fromEntries(Object.entries(symbols).map(([name,symbol])=>[name,exportedModule(scripts,symbol)]));
  for(const script of ['coliseu-rules.js','coliseu-arena.js','coliseu-ui.js','dressrosa-colosseum.js','pvp-result.js','pvp-result-events.js']){
    const published=modules[script].script,{url,code}=published;
    assert.match(url.searchParams.get('v')||'',/^[a-f0-9]{16}$/,`${file}: ${script} is cache-versioned`);
    const bundle=published.name.match(/(?:^|\/)runtime-([a-f0-9]{16})\.js$/);
    if(bundle){
      assert.equal(bundle[1],digest(code),`${file}: the loaded bundle containing ${script} matches its content address`);
    }else if(script!=='dressrosa-colosseum.js'){
      assert.equal(published.name,script,`${script} retains its own URL when it is not bundled`);
      const sourceDigest=createHash('sha256').update(fs.readFileSync(path.join(repo,script)));
      if(script==='pvp-result.js')for(const name of resultNames){
        sourceDigest.update(name+'\0').update(resultArt.get(name));
      }
      const sourceVersion=sourceDigest.digest('hex').slice(0,16);
      // Optimized singletons bind both their transmitted bytes and the source
      // revision forwarded to dependent art. Readable builds retain that source hash.
      const expected=optimized?digest(code+'\0'+script+'?v='+sourceVersion):sourceVersion;
      assert.equal(url.searchParams.get('v'),expected,`${script} hash matches the published module and its result art`);
    }
  }
  for(const consumer of ['coliseu-arena.js','coliseu-ui.js']){
    assertBefore(modules['coliseu-rules.js'],modules[consumer],`${file}: Coliseu rules load before ${consumer}`);
  }
  assertBefore(modules['coliseu-arena.js'],modules['coliseu-ui.js'],`${file}: the replay renderer loads before the Coliseu HUD`);
  for(const consumer of ['coliseu-ui.js','god-valley-war-ui.js','kingdom-war-ui.js','game.js']){
    assertBefore(modules['pvp-result.js'],modules[consumer],`${file}: result input protection loads before ${consumer}`);
    assertBefore(modules['pvp-result-events.js'],modules[consumer],`${file}: result trackers load before ${consumer}`);
  }
  assert.match(html,/<link\b[^>]*href="pvp-result\.css\?v=[a-f0-9]{16}"/,`${file}: result styles are published with a version`);
  assert(!/<script\b[^>]*\bsrc="[^\"]*\.cjs(?:\?|\")/.test(html),`${file} cannot rely on a CommonJS extension with nosniff`);
}
for(const file of ['architecture.webp','materials.webp','props.webp']){
  assert(fs.statSync(path.join(dist,'assets/dressrosa-colosseum/living-arena',file)).size>100000,`published arena art: ${file}`);
  const master=file.replace(/\.webp$/,'.png');
  assert(fs.existsSync(path.join(repo,'assets/dressrosa-colosseum/living-arena',master)),`arena master retained: ${master}`);
  assert(!fs.existsSync(path.join(dist,'assets/dressrosa-colosseum/living-arena',master)),`arena master stays outside publication: ${master}`);
  assert.deepEqual(fs.readFileSync(path.join(dist,'assets/dressrosa-colosseum/living-arena',file)),
    fs.readFileSync(path.join(repo,'assets/dressrosa-colosseum/living-arena',file)),`published arena WebP: ${file}`);
}
for(const tier of ['bronze','prata','ouro','platina','diamante','mestre','lenda']){
  const relative='assets/ui/coliseu/frames/'+tier+'.webp';
  assert.deepEqual(fs.readFileSync(path.join(dist,relative)),fs.readFileSync(path.resolve(__dirname,'..',relative)),`published tier frame: ${tier}`);
}
assert(!fs.existsSync(path.join(dist,'assets/ui/coliseu/source')),'original frame generation files stay in development');
for(const name of resultNames){
  const relative='assets/ui/pvp-results/'+name;
  if(compact)assert(!fs.existsSync(path.join(dist,relative)),`compact result art is remote: ${name}`);
  assert.deepEqual(resultArt.get(name),fs.readFileSync(path.join(repo,relative)),`published result art: ${name}`);
}
assert(!fs.existsSync(path.join(dist,'assets/ui/pvp-results/source')),'result originals and renderer stay in development');
for(const name of ['defeat.png','victory.png']){
  assert(fs.existsSync(path.join(repo,'assets/ui/pvp-results',name)),`result master retained: ${name}`);
  assert(!fs.existsSync(path.join(dist,'assets/ui/pvp-results',name)),`result master stays outside publication: ${name}`);
}
const catalogs=fs.readdirSync(dist).filter(file=>/^game-content-[a-f0-9]+\.json$/.test(file));
assert.equal(catalogs.length,1,'one initial content manifest');
const catalog=JSON.parse(fs.readFileSync(path.join(dist,catalogs[0]),'utf8'));
assert(!Object.keys(catalog.files).some(file=>file.startsWith('assets/dressrosa-colosseum/')),'Dressrosa art stays on demand');
assert(!Object.keys(catalog.files).some(file=>file.startsWith('assets/ui/coliseu/')),'league frames stay on demand');
assert(!Object.keys(catalog.files).some(file=>file.startsWith('assets/ui/pvp-results/')),'result art stays on demand');
console.log('Coliseu Pages: versioned modules, ordered result hooks and intact arena/frame/result art; on-demand resources excluded from initial installation.');
