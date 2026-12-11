'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process'),path=require('node:path');
const root=path.resolve(__dirname,'..');
function python(body){
 const run=spawnSync('python3',['-c',body],{cwd:root,encoding:'utf8',env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}});
 assert.equal(run.status,0,run.stderr||run.stdout);return run.stdout;
}
test('the packaged player release validates its actual WebP bytes and signed runtime',()=>{
 const output=python("import sys,json\nsys.path.insert(0,'tools')\nfrom player_v6_release import verify_release\nprint(json.dumps(verify_release()))");
 const release=JSON.parse(output);assert.equal(release.renderer,'player-v6');
 assert.match(release.revision,/^player-v6-[a-f0-9]{20}$/);assert.equal(release.classes,7);
 assert.equal(Object.keys(release.profiles).length,3);
});
test('a stale runtime or appearance module cannot use the prior signed release',()=>{
 python(`import sys,tempfile,shutil
from pathlib import Path
sys.path.insert(0,'tools')
from player_v6_release import MODULES,IDENTITY_MODULES,expected_release,javascript,verify_release
root=Path.cwd()
with tempfile.TemporaryDirectory() as directory:
 target=Path(directory)
 (target/'assets').symlink_to(root/'assets',target_is_directory=True)
 for name in MODULES+IDENTITY_MODULES:
  dest=target/name;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(root/name,dest)
 release=expected_release(target);(target/'player-v6-release.js').write_text(javascript(release))
 assert verify_release(target)==release
 for name in ['player-v6-runtime.js','character-appearance.js']:
  dest=target/name;before=dest.read_bytes();dest.write_bytes(before+b'\\n// Runtime change requires a new release.\\n')
  try: verify_release(target)
  except ValueError as error: assert 'stale' in str(error).lower()
  else: raise AssertionError('outdated release accepted '+name)
  dest.write_bytes(before)
`);
});
