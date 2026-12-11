const test=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path'),{spawnSync}=require('node:child_process');

test('pet animation atlases stay on demand while icons remain available to the installation catalog',()=>{
 const program=`
import json, sys, tempfile
from pathlib import Path
sys.path.insert(0, 'tools')
from game_loading_catalog import build_catalog
with tempfile.TemporaryDirectory() as temp:
    root = Path(temp)
    files = {
        'assets/pets/icons/gonbe.png': b'ICON',
        'assets/pets/world/manifest.json': b'WORLD_MANIFEST',
        'assets/pets/world/gonbe-idle.webp': b'WORLD_IDLE',
        'assets/pets/world/gonbe-move.webp': b'WORLD_MOVE',
        'assets/pets/world/gonbe-gesture.webp': b'WORLD_GESTURE',
        'assets/pets/hud/manifest.json': b'HUD_MANIFEST',
        'assets/pets/hud/gonbe-idle.webp': b'HUD_IDLE',
        'assets/pets/hud/gonbe-gesture.webp': b'HUD_GESTURE',
        'prototypes/pets-hd/manifest.json': b'NATIVE_MANIFEST',
        'prototypes/pets-hd/sprites/gonbe-idle.webp': b'NATIVE_IDLE',
    }
    for name, data in files.items():
        target=root/name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
    results=[]
    for extras in [(), tuple(name for name in files if '/icons/' not in name)]:
        catalog=build_catalog(root, extra_files=extras)
        payload=b''.join((root/unit[0]).read_bytes() for unit in catalog['units'])
        results.append({'files': sorted(catalog['files']), 'payload': payload.decode(),
            'originals': all((root/name).read_bytes()==data for name, data in files.items())})
    print(json.dumps(results))
`;
 const run=spawnSync(process.platform==='win32'?'python':'python3',['-c',program],{cwd:path.join(__dirname,'..'),encoding:'utf8'});
 assert.equal(run.status,0,run.stderr);
 for(const result of JSON.parse(run.stdout)){
  assert.deepEqual(result.files,['assets/pets/icons/gonbe.png']);
  assert.equal(result.payload,'ICON','requesting an icon cannot also transfer unselected species or gestures');
  assert.equal(result.originals,true,'direct atlas URLs must remain available');
 }
});

test('changing a compact HUD atlas invalidates the renderer revision forwarded to asset URLs',()=>{
 const program=`
import ast, hashlib, json, re, tempfile
from pathlib import Path
source=Path('tools/build_pages.py').read_text()
function=next(node for node in ast.parse(source).body if isinstance(node,ast.FunctionDef) and node.name=='version_asset')
with tempfile.TemporaryDirectory() as temp:
    root=Path(temp)
    for name,data in {'pet-renderer.js':b'RENDERER','prototypes/pets-hd/manifest.json':b'MANIFEST','assets/pets/hud/gonbe-idle.webp':b'ATLAS_A'}.items():
        p=root/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(data)
    scope={'ROOT':root,'OUT':root,'web_files':['pet-renderer.js'],'asset_versions':{},'hashlib':hashlib}
    exec(compile(ast.Module(body=[function],type_ignores=[]),'build_pages.py','exec'),scope)
    match=re.match(r'(src=")([^"?]+)(")','src="pet-renderer.js"')
    before=scope['version_asset'](match)
    (root/'assets/pets/hud/gonbe-idle.webp').write_bytes(b'ATLAS_B')
    scope['asset_versions'].clear()
    after=scope['version_asset'](match)
    print(json.dumps({'before':before,'after':after}))
`;
 const run=spawnSync(process.platform==='win32'?'python':'python3',['-c',program],{cwd:path.join(__dirname,'..'),encoding:'utf8'});
 assert.equal(run.status,0,run.stderr);const {before,after}=JSON.parse(run.stdout);
 assert.notEqual(before,after,'artwork-only updates cannot reuse cached HUD atlases');
});
