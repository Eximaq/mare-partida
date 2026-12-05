'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {createHash} = require('node:crypto');
const {execFileSync} = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const scripts = ['kingdom-war.js', 'kingdom-war-map-data.js', 'kingdom-war-art-data.js',
  'kingdom-war-terrain.js', 'kingdom-war-arena.js', 'kingdom-war-presentation.js', 'kingdom-war-ui.js'];
const runtime = [...scripts, 'kingdom-war-ui.css'];
const pages = ['index.html', 'ui-preview.html', 'bancada-hd.html'];
const art = require('../kingdom-war-art-data.js');
const sheets = Object.values(art.sheets).map(name => art.assetPath + name);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

test('normal Pages packaging preserves the bastion modules, five PNGs and versioned HTML dependencies', () => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'kingdom-war-pages-'));
  const source = path.join(temporary, 'source'), out = path.join(temporary, 'dist');
  try {
    assert.equal(sheets.length, 5);
    for (const relative of [...runtime, ...pages, ...sheets]) {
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
tree=ast.parse(Path(${JSON.stringify(path.join(ROOT, 'tools/build_pages.py'))}).read_text())
scope={'ROOT':Path(${JSON.stringify(source)}),'OUT':Path(${JSON.stringify(out)}),
       'Path':Path,'shutil':shutil,'hashlib':hashlib,'re':re,
       'include_reviews':False,'args':SimpleNamespace(static_demo=False)}
def assigned(node,names):
    targets=node.targets if isinstance(node,ast.Assign) else [node.target] if isinstance(node,ast.AugAssign) else []
    return any(isinstance(target,ast.Name) and target.id in names for target in targets)
def extending(node):
    return isinstance(node,ast.Expr) and isinstance(node.value,ast.Call) and isinstance(node.value.func,ast.Attribute) and isinstance(node.value.func.value,ast.Name) and node.value.func.value.id=='web_files'
def run(nodes):
    exec(compile(ast.Module(body=nodes,type_ignores=[]),'production-pages-fragment','exec'),scope)
declarations=[node for node in tree.body if assigned(node,{'web_files','review_scripts'}) or extending(node) or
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
      assert.equal(mime, 'image/png');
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
