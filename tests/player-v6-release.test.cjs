'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
function python(body) {
  const result = spawnSync('python3', ['-c', `import sys,json,copy\nfrom pathlib import Path\nsys.path.insert(0,'tools')\nfrom player_v6_release import validate_manifest\nroot=Path('assets/player-v6')\nmanifest=json.loads((root/'manifest.json').read_text())\n${body}`], {cwd:root, encoding:'utf8'});
  assert.equal(result.status, 0, result.stderr || result.stdout);
}
test('every V6 LOD source is present with its exact image hash and dimensions', () => python(`
report=validate_manifest(root,manifest)
assert set(report['profiles']) == {'desktop','mobile','economy'}
assert len(report['resources']) >= 204
assert report['classes'] == 7
assert report['weapons'] == 43
assert report['weaponItems'] == 42
`));
test('publishing rejects a class that silently loses one equippable weapon', () => python(`
bad=copy.deepcopy(manifest)
bad['classProfiles'][0]['weaponIds'][0]=bad['classProfiles'][0]['weaponIds'][1]
try: validate_manifest(root,bad,check_images=False)
except ValueError as error: assert 'weapon' in str(error).lower()
else: raise AssertionError('an omitted equippable weapon was accepted')
`));
test('publishing rejects a damaged image or a missing LOD source', () => python(`
bad=copy.deepcopy(manifest)
name=next(iter(bad['lods']['mobile']['sources']))
bad['lods']['mobile']['sources'][name]['sha256']='0'*64
try: validate_manifest(root,bad)
except ValueError as error: assert 'hash' in str(error).lower()
else: raise AssertionError('damaged source accepted')
bad=copy.deepcopy(manifest)
del bad['lods']['economy']['sources'][name]
try: validate_manifest(root,bad)
except ValueError as error: assert 'source' in str(error).lower()
else: raise AssertionError('missing economy source accepted')
`));
test('publishing rejects a class without cast and any asset outside the release', () => python(`
bad=copy.deepcopy(manifest)
bad['classProfiles'][0]['actions']=[a for a in bad['classProfiles'][0]['actions'] if a['kind']!='cast']
try: validate_manifest(root,bad,check_images=False)
except ValueError as error: assert 'action' in str(error).lower()
else: raise AssertionError('missing cast accepted')
bad=copy.deepcopy(manifest)
next(iter(bad['lods']['desktop']['sources'].values()))['url']='../outside.webp'
try: validate_manifest(root,bad)
except ValueError as error: assert 'path' in str(error).lower()
else: raise AssertionError('unsafe path accepted')
`));
