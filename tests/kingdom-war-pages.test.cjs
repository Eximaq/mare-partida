'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const {createHash, webcrypto} = require('node:crypto');
const {execFileSync} = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const scripts = ['kingdom-war.js', 'kingdom-war-map-data.js', 'kingdom-war-art-data.js',
  'kingdom-war-terrain.js', 'kingdom-war-arena.js', 'kingdom-war-presentation.js', 'kingdom-war-voyages.js', 'kingdom-war-ui.js'];
const runtime = [...scripts, 'kingdom-war-ui.css', 'kingdom-war-voyages.css'];
const pages = ['index.html', 'ui-preview.html'];
const art = require('../kingdom-war-art-data.js');
const sheets = Object.values(art.sheets).map(name => art.assetPath + name);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

test('normal Pages packaging preserves the bastion modules, five PNGs and versioned HTML dependencies', () => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'kingdom-war-pages-'));
  const source = path.join(temporary, 'source'), out = path.join(temporary, 'dist');
  try {
    assert.equal(sheets.length, 5);
    for (const relative of [...runtime, ...pages, ...sheets, 'assets/ui/items-approved/manifest.json']) {
      const target = path.join(source, relative);
      fs.mkdirSync(path.dirname(target), {recursive: true});
      fs.copyFileSync(path.join(ROOT, relative), target);
    }
    // A known generation input proves that this exercises the normal exclusion
    // policy, rather than the optional review export which copies everything.
    const excluded = 'assets/ui/contracts-hd/family-source.png';
    fs.mkdirSync(path.dirname(path.join(source, excluded)), {recursive: true});
    fs.writeFileSync(path.join(source, excluded), 'development input');
    fs.mkdirSync(path.join(source, 'icones_menu_pirata'));
    fs.mkdirSync(out);

    // Run the production AST for declarations, filters, copy loops and URL
    // hashing against a small real-file fixture. This is a focused package
    // regression; it does not claim to execute the complete character export.
    const python = `import ast,hashlib,json,re,shutil,sys
from pathlib import Path
from types import SimpleNamespace
sys.path.insert(0,${JSON.stringify(path.join(ROOT, 'tools'))})
from player_v6_release import MODULES as PLAYER_V6_MODULES
tree=ast.parse(Path(${JSON.stringify(path.join(ROOT, 'tools/build_pages.py'))}).read_text())
scope={'ROOT':Path(${JSON.stringify(source)}),'OUT':Path(${JSON.stringify(out)}),
       'Path':Path,'shutil':shutil,'hashlib':hashlib,'re':re,'json':json,'PLAYER_V6_MODULES':PLAYER_V6_MODULES,
       'retired_ui_icon_inputs':set(),'retired_runtime_inputs':set(),'include_reviews':False,'args':SimpleNamespace(static_demo=False)}
def assigned(node,names):
    targets=node.targets if isinstance(node,ast.Assign) else [node.target] if isinstance(node,ast.AugAssign) else []
    return any(isinstance(target,ast.Name) and target.id in names for target in targets)
def extending(node):
    return isinstance(node,ast.Expr) and isinstance(node.value,ast.Call) and isinstance(node.value.func,ast.Attribute) and isinstance(node.value.func.value,ast.Name) and node.value.func.value.id=='web_files'
def run(nodes):
    exec(compile(ast.Module(body=nodes,type_ignores=[]),'production-pages-fragment','exec'),scope)
declarations=[node for node in tree.body if assigned(node,{'web_files','review_scripts','living_world_modules'}) or extending(node) or
              isinstance(node,ast.If) and any(assigned(child,{'web_files'}) for child in ast.walk(node))]
run(declarations)
selected=set(${JSON.stringify([...runtime, ...pages])})
scope['web_files']=[name for name in scope['web_files'] if name in selected]
copy=[node for node in tree.body if isinstance(node,ast.For) and isinstance(node.iter,ast.Name) and node.iter.id=='web_files']
assert len(copy)==1,'Production module copy loop changed'
run(copy)
run([node for node in tree.body if assigned(node,{'asset_versions'}) or isinstance(node,ast.FunctionDef) and node.name=='version_asset'])
def loop(target,member):
    found=[node for node in tree.body if isinstance(node,ast.For) and isinstance(node.target,ast.Name) and node.target.id==target and
           isinstance(node.iter,ast.List) and member in ast.literal_eval(node.iter)]
    assert len(found)==1,'Production '+target+' loop changed'
    return found
run(loop('page','index.html'))
run([node for node in tree.body if assigned(node,{'approved_item_manifest','retired_item_inputs'})])
run(loop('folder','assets'))
sys.path.insert(0,${JSON.stringify(path.join(ROOT, 'tools'))})
from game_loading_catalog import write_catalog
write_catalog(scope['OUT'],set(),[])
print(json.dumps(sorted(p.relative_to(scope['OUT']).as_posix() for p in scope['OUT'].rglob('*') if p.is_file())))`;
    const copied = JSON.parse(execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['-c', python],
      {cwd: ROOT, encoding: 'utf8'}));
    for (const relative of [...runtime, ...sheets]) {
      assert.ok(copied.includes(relative), `${relative} must be published by the normal build`);
      assert.equal(digest(fs.readFileSync(path.join(out, relative))),
        digest(fs.readFileSync(path.join(ROOT, relative))), `${relative} bytes must be preserved`);
    }
    assert.equal(fs.existsSync(path.join(out, excluded)), false);
    const catalogFile = copied.find(name => /^game-content-[a-f0-9]{24}\.json$/.test(name));
    assert.ok(catalogFile, 'the normal installation catalog must include the arena');
    const catalogBytes = fs.readFileSync(path.join(out, catalogFile));
    assert.equal(catalogFile, `game-content-${digest(catalogBytes).slice(0, 24)}.json`);
    const catalog = JSON.parse(catalogBytes);
    for (const relative of sheets) {
      const [unit, offset, size, mime] = catalog.files[relative];
      const [resource, unitSize, hash] = catalog.units[unit];
      const published = fs.readFileSync(path.join(out, resource));
      assert.equal(mime, (relative.endsWith('.webp')?'image/webp':'image/png'));
      assert.equal(published.length, unitSize);
      assert.equal(digest(published), hash, `${relative} installation hash`);
      assert.deepEqual(published.subarray(offset, offset + size), fs.readFileSync(path.join(ROOT, relative)),
        `${relative} must resolve to its original pixels in the installation catalog`);
    }
    for (const page of ['index.html', 'ui-preview.html']) {
      const html = fs.readFileSync(path.join(out, page), 'utf8');
      assert.ok(html.includes(`data-game-content="${catalogFile}"`), `${page} must bind the generated catalog`);
      const urls = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(match => match[1]);
      for (const relative of runtime) {
        const hash = digest(fs.readFileSync(path.join(ROOT, relative))).slice(0, 16);
        assert.ok(urls.includes(`${relative}?v=${hash}`), `${page} must version ${relative} from its published bytes`);
      }
      const order = [...html.matchAll(/<script defer src="([^"?]+)/g)].map(match => match[1]);
      for (let index = 1; index < scripts.length; index++) {
        assert.ok(order.indexOf(scripts[index - 1]) < order.indexOf(scripts[index]),
          `${page} must load ${scripts[index - 1]} before ${scripts[index]}`);
      }
    }
  } finally {
    fs.rmSync(temporary, {recursive: true, force: true});
  }
});

test('compact Pages keeps the five bastion PNGs at immutable URLs and the worker serves their verified bytes', async () => {
  // Keep the real Git policy and approved PNG bytes, while making the fixture
  // independent of whether this checkout was fully cloned or materialized.
  const repository = fs.mkdtempSync(path.join(os.tmpdir(), 'kingdom-pages-git-'));
  const out = path.join(repository, 'dist');
  try {
    fs.mkdirSync(out);
    for (const relative of sheets) {
      const target = path.join(repository, relative);
      fs.mkdirSync(path.dirname(target), {recursive: true});
      fs.copyFileSync(path.join(ROOT, relative), target);
    }
    execFileSync('git', ['init', '--quiet'], {cwd: repository});
    execFileSync('git', ['add', '--', ...sheets], {cwd: repository});
    execFileSync('git', ['-c', 'user.name=Asset fixture', '-c', 'user.email=asset-fixture@example.test',
      'commit', '--quiet', '-m', 'Pin approved bastion fixture'], {cwd: repository});
    const revision = execFileSync('git', ['rev-parse', 'HEAD'], {cwd: repository, encoding: 'utf8'}).trim();
    const metadata = art.assetPath + 'atlas.json';
    for (const relative of [...runtime, ...pages, ...sheets, metadata]) {
      const target = path.join(out, relative);
      fs.mkdirSync(path.dirname(target), {recursive: true});
      fs.copyFileSync(path.join(ROOT, relative), target);
    }
    const python = `import sys
from pathlib import Path
sys.path.insert(0,${JSON.stringify(path.join(ROOT, 'tools'))})
from game_loading_catalog import write_catalog
write_catalog(Path(${JSON.stringify(out)}),set(),[],pages_asset_ref=${JSON.stringify(revision)})`;
    execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['-c', python], {cwd: ROOT, encoding: 'utf8'});
    const catalogFile = fs.readdirSync(out).find(name => /^game-content-[a-f0-9]{24}\.json$/.test(name));
    assert.ok(catalogFile);
    const raw = fs.readFileSync(path.join(out, catalogFile)), catalog = JSON.parse(raw);
    assert.equal(catalogFile, `game-content-${digest(raw).slice(0, 24)}.json`);
    assert.equal(catalog.assetBase, `https://raw.githubusercontent.com/Eximaq/mare-partida/${revision}/`);
    assert.deepEqual(catalog.units.filter(unit => unit[3]).map(unit => unit[0]).sort(), [...sheets].sort());
    for (const relative of sheets) {
      const bytes = fs.readFileSync(path.join(ROOT, relative));
      const [unit, offset, size, mime] = catalog.files[relative];
      assert.deepEqual(catalog.units[unit], [relative, bytes.length, digest(bytes), true]);
      assert.deepEqual([offset, size, mime], [0, bytes.length, (relative.endsWith('.webp')?'image/webp':'image/png')]);
      assert.equal(fs.existsSync(path.join(out, relative)), false, `${relative} must leave the compact local payload`);
    }
    for (const relative of [...runtime, metadata]) {
      assert.equal(digest(fs.readFileSync(path.join(out, relative))), digest(fs.readFileSync(path.join(ROOT, relative))),
        `${relative} remains local and unchanged`);
    }
    for (const page of pages) {
      const html = fs.readFileSync(path.join(out, page), 'utf8');
      assert.ok(html.includes('data-remote-game-assets'));
      assert.ok(html.includes(`data-game-content="${catalogFile}"`));
    }

    // Exercise the shipped worker's bind acknowledgment and Image-request path.
    // Only HTTP and CacheStorage are supplied; URL selection, hash validation,
    // retries and the response body all run in the production consumer.
    const scope = 'https://eximaq.github.io/mare-partida/', handlers = {}, stores = new Map();
    const requests = [], confirmations = [];
    const context = vm.createContext({URL, Request, Response, Blob, TextDecoder, AbortSignal, crypto: webcrypto,
      self: {registration: {scope}, location: {href: scope + 'game-content-worker.js?on-demand=1&release=' + catalogFile},
        addEventListener(type, handler) { handlers[type] = handler; },
        clients: {async matchAll() { return [{id: 'war-tab'}]; }}},
      caches: {async open(name) {
        if (!stores.has(name)) stores.set(name, new Map());
        const data = stores.get(name), key = value => typeof value === 'string' ? value : value.url;
        return {async match(value) { return data.get(key(value))?.clone(); },
          async put(value, response) { data.set(key(value), response.clone()); },
          async delete(value) { return data.delete(key(value)); },
          async keys() { return [...data.keys()].map(url => new Request(url)); }};
      }},
      async fetch(value, options) {
        const url = String(value);
        if (url === scope + catalogFile) return new Response(raw, {headers: {'Content-Type': 'application/json'}});
        assert.ok(url.startsWith(catalog.assetBase), 'remote images use the revision from the bound catalog');
        const relative = url.slice(catalog.assetBase.length);
        assert.ok(sheets.includes(relative), 'only the original five atlas paths are requested');
        assert.equal(options.credentials, 'omit');
        assert.equal(options.referrerPolicy, 'no-referrer');
        requests.push({url, cache: options.cache});
        // A bad first response must never reach the image consumer or its cache.
        return new Response(requests.length === 1 ? Buffer.from('corrupt transport') : fs.readFileSync(path.join(ROOT, relative)));
      }});
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'game-content-worker.js'), 'utf8'), context);
    let binding;
    handlers.message({data: {type: 'bind', catalog: catalogFile, onDemand: true}, source: {id: 'war-tab'},
      ports: [{postMessage(value) { confirmations.push(value); }}], waitUntil(value) { binding = value; }});
    await binding;
    assert.deepEqual(confirmations, [true], 'the catalog is acknowledged before image preparation');
    assert.equal(requests.length, 0, 'binding does not eagerly download the atlases');
    async function imageResponse(relative) {
      let pending;
      handlers.fetch({request: new Request(scope + relative), clientId: 'war-tab', respondWith(value) { pending = value; }});
      assert.ok(pending, 'the original same-origin Image URL is handled by the bound worker');
      const response = await pending;
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('Content-Type'), (relative.endsWith('.webp')?'image/webp':'image/png'));
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), fs.readFileSync(path.join(ROOT, relative)));
    }
    for (const relative of sheets) await imageResponse(relative);
    assert.equal(requests.length, 6, 'five images plus one integrity retry');
    assert.equal(requests[0].url, catalog.assetBase + sheets[0]);
    assert.deepEqual(requests.slice(0, 2).map(request => request.cache), ['force-cache', 'reload']);
    await imageResponse(sheets[0]);
    assert.equal(requests.length, 6, 'verified pixels are subsequently served from their content hash cache');
  } finally {
    fs.rmSync(repository, {recursive: true, force: true});
  }
});
