'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const {createHash} = require('node:crypto');
const {execFileSync} = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const prefix = 'prototypes/maps/';
const runtimeModules = {
  dawn: ['map-data', 'terrain', 'wind', 'shore-motion', 'world'],
  conchas: ['map-data', 'terrain', 'wind', 'shore-motion', 'ambient', 'world'],
  orange: ['map-data', 'terrain', 'wind', 'shore-motion', 'ambient', 'world'],
  rare: ['map-data', 'terrain', 'world'],
};
const sheets = {
  dawn: ['dawn-materials-v3', 'dawn-ground-details-v3', 'dawn-plants-v4',
    'dawn-buildings-v2', 'dawn-nature-v2', 'dawn-objects', 'dawn-props-v2'],
  conchas: ['conchas-architecture', 'conchas-objects'],
  orange: ['orange-architecture', 'orange-landmarks', 'orange-props'],
  rare: ['rare-materials', 'rare-flora', 'rare-landmarks', 'rare-fauna-v1'],
};
const adapters = ['east-blue-modular-map-data.js', 'east-blue-modular-world.js'];
const requiredFiles = [
  ...Object.entries(runtimeModules).flatMap(([map, files]) => files.map(file => `${prefix}${map}/${file}.js`)),
  ...adapters,
  ...Object.entries(sheets).flatMap(([map, files]) => files.map(file => `${prefix}${map}/assets/${file}.png`)),
];

test('Pages exports the four modular environments with original bytes and no preview artwork', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'east-blue-pages-'));
  try {
    // Exercise the production copy loops, as the existing Alabasta package test does.
    // The character export is independent of this map regression.
    const script = `import ast,json,pathlib,shutil,sys
ROOT=pathlib.Path(${JSON.stringify(ROOT)})
OUT=pathlib.Path(${JSON.stringify(out)})
sys.path.insert(0,str(ROOT/'tools'))
from player_v6_release import MODULES as PLAYER_V6_MODULES
tree=ast.parse((ROOT/'tools/build_pages.py').read_text())
names={'web_files','art_paths','living_world_modules'}
scope={'ROOT':ROOT,'OUT':OUT,'shutil':shutil,'PLAYER_V6_MODULES':PLAYER_V6_MODULES}
assigns=[n for n in tree.body if isinstance(n,(ast.Assign,ast.AugAssign)) and any(isinstance(t,ast.Name) and t.id in names for t in (n.targets if isinstance(n,ast.Assign) else [n.target]))]
exec(compile(ast.Module(body=assigns,type_ignores=[]),'pages-lists','exec'),scope)
prefixes=tuple('prototypes/maps/'+name+'/' for name in ('dawn','conchas','orange','rare'))
adapters=${JSON.stringify(adapters)}
for name in ('web_files','art_paths'): scope[name]=[p for p in scope[name] if p in adapters or p.startswith(prefixes)]
loops=[n for n in tree.body if isinstance(n,ast.For) and isinstance(n.iter,ast.Name) and n.iter.id in names]
exec(compile(ast.Module(body=loops,type_ignores=[]),'pages-copy','exec'),scope)
print(json.dumps(sorted(p.relative_to(OUT).as_posix() for p in OUT.rglob('*') if p.is_file())))`;
    const copied = JSON.parse(execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['-c', script], {cwd: ROOT, encoding: 'utf8'}));
    for (const file of requiredFiles) {
      assert(copied.includes(file), `${file} must be available to the published game`);
      assert.deepEqual(fs.readFileSync(path.join(out, file)), fs.readFileSync(path.join(ROOT, file)), file);
    }
    assert(copied.every(file => !/(?:\/luffy\/|\/(?:demo|camera-profile)\.js$|\/(?:index\.html|preview\.)|\/verification\/|\.(?:mp4|md|json)$)/.test(file)),
      'the production maps must not ship the demonstration character, pages, metadata or videos');
    assert(copied.every(file => !/\/(?:conchas|orange)\/assets\/dawn-/.test(file)),
      'Conchas and Orange must reuse the Dawn sheets at their shared production path');
  } finally {
    fs.rmSync(out, {recursive: true, force: true});
  }
});

function cachedWorker(resource) {
  const scope = 'https://example.test/mare-partida/';
  const bytes = Buffer.from('approved environment bytes for ' + resource);
  const digest = createHash('sha256').update(bytes).digest('hex');
  const manifest = JSON.stringify({files: {[resource]: [0, 0, bytes.length, 'image/png']},
    units: [[resource, bytes.length, digest]]});
  const catalog = 'game-content-' + createHash('sha256').update(manifest).digest('hex').slice(0, 24) + '.json';
  const stores = new Map([
    ['kaizoku-content-index:' + scope, new Map([
      [scope + 'loading-session/map-tab', new Response(catalog, {headers: {'X-Kaizoku-Cache': 'on-demand'}})],
      [scope + catalog, new Response(manifest)],
    ])],
    ['kaizoku-content-bytes:' + scope, new Map([[scope + 'loading-data/' + digest, new Response(bytes)]])],
  ]);
  const handlers = {};
  const context = vm.createContext({URL, Response, Request, AbortSignal, TextDecoder,
    self: {registration: {scope}, location: {href: scope + 'game-content-worker.js?on-demand=1'},
      addEventListener(type, handler) { handlers[type] = handler; }},
    caches: {async open(name) {
      const data = stores.get(name) || new Map();
      stores.set(name, data);
      return {async match(key) { return data.get(key)?.clone(); },
        async put(key, response) { data.set(key, response.clone()); },
        async delete(key) { return data.delete(key); },
        async keys() { return [...data.keys()].map(key => new Request(key)); }};
    }},
    fetch() { throw new Error('The bound map PNG must come from its release cache, not the network'); },
  });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'game-content-worker.js'), 'utf8'), context);
  return {bytes, request(relative) {
    let response;
    handlers.fetch({request: new Request(scope + relative), clientId: 'map-tab',
      respondWith(value) { response = value; }});
    return response;
  }};
}

test('the content worker serves approved map PNGs from the tab release cache', async () => {
  for (const resource of [
    'prototypes/maps/dawn/assets/dawn-materials-v3.png',
    'prototypes/maps/conchas/assets/conchas-architecture.png',
    'prototypes/maps/orange/assets/orange-landmarks.png',
    'prototypes/maps/rare/assets/rare-flora.png',
    'assets/lobby-harbor-hd/lobby-buildings-v1.png',
  ]) {
    const worker = cachedWorker(resource);
    const pending = worker.request(resource);
    assert(pending, `${resource} must use the release content cache`);
    const response = await pending;
    assert.equal(response.status, 200, resource);
    assert.equal(response.headers.get('Content-Type'), 'image/png');
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), worker.bytes, resource);
  }
});

test('the content worker leaves prototype pages, scripts and demonstration sprites on the network', () => {
  for (const resource of [
    'prototypes/maps/dawn/index.html',
    'prototypes/maps/conchas/world.js',
    'prototypes/maps/orange/assets/luffy/luffy-idle-south.png',
    'prototypes/maps/rare/assets/original-atlas.json',
    'prototypes/maps/unreleased/assets/art.png',
    'prototypes/maps/dawn/assets/dawn-materials-v3.png?install=1234',
  ]) {
    assert.equal(cachedWorker(resource).request(resource), undefined, resource);
  }
});
