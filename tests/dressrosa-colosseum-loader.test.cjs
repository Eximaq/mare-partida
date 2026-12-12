const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');

const loaderPath = path.join(__dirname, '..', 'dressrosa-colosseum.js');

const modules = {
  'world-ambient-motion.js': 'globalThis.MareAmbientMotion = { source: "ambient" };',
  'dressrosa-colosseum-map-data.js': 'globalThis.MareDressrosaColosseumLayout = { id: "dressrosa-colosseum" };',
  'dressrosa-colosseum-data.js': 'globalThis.MareDressrosaColosseumData = { art: "living-arena" };',
  'dressrosa-colosseum-terrain.js': 'globalThis.MareDressrosaColosseumTerrain = { source: "terrain" };',
  'dressrosa-colosseum-world.js': `globalThis.MareDressrosaColosseumWorld = {
    createRenderer(options) { return { options, prepare() { throw new Error("prepare belongs to the consumer"); } }; }
  };`,
};

function fixture({ scriptURL, pageURL, preloaded = [], failOnce = {} } = {}) {
  const requests = [];
  const removed = [];
  const failures = { ...failOnce };
  const root = {
    URL,
    Image: class { constructor() { throw new Error('Images must wait for renderer.prepare()'); } },
    document: {
      baseURI: pageURL || 'https://game.example/play/index.html',
      currentScript: scriptURL === null ? null : { src: scriptURL || 'https://game.example/play/dressrosa-colosseum.js?v=release-1' },
      createElement(tag) { return { tag, remove() { removed.push(this.src); } }; },
      head: { appendChild(script) {
        requests.push(script.src);
        queueMicrotask(() => {
          const filename = new URL(script.src).pathname.split('/').pop();
          const failure = failures[filename];
          delete failures[filename];
          if (failure === 'network') return script.onerror(new Error('Network failure'));
          if (failure === 'invalid-export') root.MareDressrosaColosseumWorld = {};
          else if (failure !== 'missing-export') vm.runInContext(modules[filename], root, { filename });
          script.onload();
        });
      } },
    },
  };
  vm.createContext(root);
  for (const filename of preloaded) vm.runInContext(modules[filename], root, { filename });
  function evaluate() {
    if (fs.existsSync(loaderPath)) vm.runInContext(fs.readFileSync(loaderPath, 'utf8'), root, { filename: loaderPath });
  }
  evaluate();
  return { root, requests, removed, evaluate };
}

// A startup preload here would add downloads to every game session before this map is used.
test('registers a dormant entry point without requesting modules or art', () => {
  const f = fixture();
  assert.equal(typeof f.root.MareDressrosaColosseum?.load, 'function');
  assert.equal(f.requests.length, 0);
  assert.equal(f.root.MareDressrosaColosseumWorld, undefined);
});

// Missing or reordered dependencies would expose a factory before its layout/terrain exists.
test('loads the map modules in dependency order and exposes the renderer factory', async () => {
  const f = fixture();
  const api = await f.root.MareDressrosaColosseum.load();
  assert.equal(typeof api?.createRenderer, 'function');
  assert.equal(api.layout.id, 'dressrosa-colosseum');
  assert.equal(api.data.art, 'living-arena');
  assert.deepEqual(f.requests, [
    'https://game.example/play/world-ambient-motion.js?v=release-1',
    'https://game.example/play/dressrosa-colosseum-map-data.js?v=release-1',
    'https://game.example/play/dressrosa-colosseum-data.js?v=release-1',
    'https://game.example/play/dressrosa-colosseum-terrain.js?v=release-1',
    'https://game.example/play/dressrosa-colosseum-world.js?v=release-1',
  ]);
  const renderer = api.createRenderer({ quality: 'test' });
  assert.equal(renderer.options.quality, 'test');
  assert.equal(renderer.options.baseUrl, 'https://game.example/play/');
  assert.equal(renderer.options.assetVersion, 'release-1');
});

// Resetting the active promise on re-evaluation would start duplicate network/decode work.
test('shares one load across concurrent callers and repeated loader evaluation', async () => {
  const f = fixture();
  const first = f.root.MareDressrosaColosseum.load();
  f.evaluate();
  const second = f.root.MareDressrosaColosseum.load();
  assert.equal(first, second);
  const api = await first;
  assert.equal(await f.root.MareDressrosaColosseum.load(), api);
  assert.equal(f.requests.length, 5);
});

// Loading a second ambient module would replace the shared game clock implementation.
test('reuses modules already loaded by the host page', async () => {
  const f = fixture({ preloaded: ['world-ambient-motion.js', 'dressrosa-colosseum-map-data.js'] });
  const ambient = f.root.MareAmbientMotion;
  const layout = f.root.MareDressrosaColosseumLayout;
  const api = await f.root.MareDressrosaColosseum.load();
  assert.equal(typeof api?.createRenderer, 'function');
  assert.equal(f.root.MareAmbientMotion, ambient);
  assert.equal(api.layout, layout);
  assert.deepEqual(f.requests.map(url => new URL(url).pathname), [
    '/play/dressrosa-colosseum-data.js',
    '/play/dressrosa-colosseum-terrain.js',
    '/play/dressrosa-colosseum-world.js',
  ]);
});

// Resolving against the page location breaks standalone consumers in nested folders.
test('resolves dependencies and art from the loader URL while preserving explicit renderer options', async () => {
  const f = fixture({
    pageURL: 'https://game.example/play/prototypes/maps/dressrosa/index.html',
    scriptURL: 'https://cdn.example/releases/r17/dressrosa-colosseum.js?v=sha17',
  });
  const api = await f.root.MareDressrosaColosseum.load();
  assert.equal(typeof api?.createRenderer, 'function');
  assert.equal(f.requests[0], 'https://cdn.example/releases/r17/world-ambient-motion.js?v=sha17');
  assert.equal(api.createRenderer().options.baseUrl, 'https://cdn.example/releases/r17/');
  const custom = api.createRenderer({ baseUrl: 'https://art.example/', assetVersion: 'custom' });
  assert.equal(custom.options.baseUrl, 'https://art.example/');
  assert.equal(custom.options.assetVersion, 'custom');
});

// Caching a rejected load would permanently strand the future arena after a transient failure.
for (const failure of ['network', 'missing-export']) {
  test(`retries a ${failure} failure without requesting successful modules again`, async () => {
    const f = fixture({ failOnce: { 'dressrosa-colosseum-data.js': failure } });
    const first = f.root.MareDressrosaColosseum.load();
    await assert.rejects(first, /dressrosa-colosseum-data\.js/);
    const retry = f.root.MareDressrosaColosseum.load();
    assert.notEqual(retry, first);
    const api = await retry;
    assert.equal(api.layout.id, 'dressrosa-colosseum');
    assert.equal(api.data.art, 'living-arena');
    assert.deepEqual(f.requests.map(url => new URL(url).pathname), [
      '/play/world-ambient-motion.js',
      '/play/dressrosa-colosseum-map-data.js',
      '/play/dressrosa-colosseum-data.js',
      '/play/dressrosa-colosseum-data.js',
      '/play/dressrosa-colosseum-terrain.js',
      '/play/dressrosa-colosseum-world.js',
    ]);
    assert.equal(f.removed.length, 1);
  });
}

test('uses the page directory when the loader has no currentScript URL', async () => {
  const f = fixture({ scriptURL: null });
  const api = await f.root.MareDressrosaColosseum.load();
  assert.equal(f.requests[0], 'https://game.example/play/world-ambient-motion.js');
  assert.equal(api.createRenderer().options.baseUrl, 'https://game.example/play/');
});

test('rejects an unusable world export before exposing a factory and retries it', async () => {
  const f = fixture({ failOnce: { 'dressrosa-colosseum-world.js': 'invalid-export' } });
  await assert.rejects(f.root.MareDressrosaColosseum.load(), /dressrosa-colosseum-world\.js/);
  const api = await f.root.MareDressrosaColosseum.load();
  assert.equal(typeof api.createRenderer().prepare, 'function');
  assert.equal(f.requests.length, 6);
});

// Lazy modules inherit the loader version; changing their bytes must invalidate that URL.
test('published loader URLs change when a lazy dependency or arena art changes', () => {
  const program = `
import ast, hashlib, json, re, tempfile
from pathlib import Path
source = Path('tools/build_pages.py').read_text()
version_function = next(node for node in ast.parse(source).body if isinstance(node, ast.FunctionDef) and node.name == 'version_asset')
files = ['dressrosa-colosseum.js', 'dressrosa-colosseum-map-data.js', 'dressrosa-colosseum-data.js', 'dressrosa-colosseum-terrain.js', 'dressrosa-colosseum-world.js']
with tempfile.TemporaryDirectory() as temp:
    root = Path(temp)
    art = Path('assets/dressrosa-colosseum/living-arena')
    (root / art).mkdir(parents=True)
    for name in [*files, 'world-ambient-motion.js']:
        (root / name).write_text(name)
    (root / art / 'arena.png').write_bytes(b'first image')
    scope = dict(ROOT=root, OUT=root, retired_runtime_inputs=set(), web_files=files, asset_versions={}, hashlib=hashlib, dressrosa_colosseum_modules=files, dressrosa_colosseum_assets=art)
    exec(compile(ast.Module(body=[version_function], type_ignores=[]), 'tools/build_pages.py', 'exec'), scope)
    def rendered_url():
        scope['asset_versions'].clear()
        return re.sub(r'((?:src|href)=")([^"?]+)(")', scope['version_asset'], '<script src="dressrosa-colosseum.js"></script>')
    versions = [rendered_url()]
    (root / 'dressrosa-colosseum-data.js').write_text('changed atlas catalog')
    versions.append(rendered_url())
    (root / art / 'arena.png').write_bytes(b'changed image')
    versions.append(rendered_url())
    (root / 'world-ambient-motion.js').write_text('changed motion')
    versions.append(rendered_url())
    (root / 'unrelated.js').write_text('unrelated')
    versions.append(rendered_url())
    print(json.dumps(versions))
`;
  const result = spawnSync('python3', ['-c', program], { cwd: path.join(__dirname, '..'), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const versions = JSON.parse(result.stdout);
  assert.notEqual(versions[0], versions[1], 'lazy module changes must invalidate the loader');
  assert.notEqual(versions[1], versions[2], 'arena art changes must invalidate the loader');
  assert.notEqual(versions[2], versions[3], 'shared motion changes must invalidate the loader');
  assert.equal(versions[3], versions[4], 'unrelated files must not invalidate the arena');
});
