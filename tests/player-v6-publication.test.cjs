'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');

// A page that omits the player modules (or evaluates the rig before its base)
// must fail before game.js creates the map and portrait renderers.
for (const page of ['index.html', 'ui-preview.html']) {
  test(`${page} prepares the complete V7 renderer before the game starts`, () => {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    const scripts = [...html.matchAll(/<script\b[^>]*\bsrc="([^"?]+)(?:\?[^\"]*)?"[^>]*>/g)].map(match => match[1]);
    const context = vm.createContext({URL, console, setTimeout, clearTimeout});
    let started = false;
    for (const name of scripts) {
      if (name === 'game.js') {
        assert.equal(typeof context.MarePlayerVisual?.create, 'function', 'map and portrait renderer is unavailable');
        assert.equal(typeof context.MarePlayerV6Runtime?.create, 'function', 'V6 runtime is unavailable');
        assert.equal(typeof context.KaizokuRigCompositor, 'function', 'V6 articulated compositor is unavailable');
        assert.equal(typeof context.KaizokuBaseBodies?.prepareManifest, 'function', 'approved base source registration is unavailable');
        assert.equal(typeof context.KaizokuV7Arms?.sample, 'function', 'V7 arm choreography is unavailable');
        assert.equal(typeof context.KaizokuV7Proportions?.decorateRenderer, 'function', 'V7 equipment proportions are unavailable');
        assert.equal(typeof context.KaizokuV7Lifecycle?.decorateRenderer, 'function', 'V7 articulated death is unavailable');
        for (const classId of ['sword', 'brawler', 'gunner', 'rogue', 'cyborg', 'strategist', 'healer']) {
          const timeline = context.KaizokuTimelines;
          for (const index of [0, 1]) {
            const id = `skill_${classId}_${index}`, skill = timeline.meta(id, {classId});
            assert.equal(skill.id, id, `${classId} skill ${index} was lost in the page loading order`);
            assert.equal(skill.category, 'skill');
          }
          assert.equal(timeline.meta(`dodge_${classId}`, {classId}).kind, 'dodge', `${classId} dodge was lost in the page loading order`);
        }
        assert.equal(context.KaizokuTimelines.meta('death').durationMs, 1440);
        assert.equal(context.KaizokuTimelines.meta('death').frameCount, 72);
        assert.match(context.MarePlayerV6Release?.revision || '', /^player-v6-[a-f0-9]{20}$/);
        assert.equal(context.MarePlayerV6Release?.visualRevision, 'v7');
        started = true;
        break;
      }
      if (name.startsWith('player-v6/') || ['player-v6-release.js', 'player-v6-runtime.js', 'player-visual.js'].includes(name)) {
        vm.runInContext(fs.readFileSync(path.join(root, name), 'utf8'), context, {filename:name});
      }
    }
    assert.equal(started, true, 'entry point must reach game startup');
  });
}

test('installation includes V6 and preserved actors without old player payloads', () => {
  const result = spawnSync('python3', ['-c', `
import json,sys,tempfile
from pathlib import Path
sys.path.insert(0,'tools')
from game_loading_catalog import build_catalog
with tempfile.TemporaryDirectory() as directory:
    root=Path(directory)
    inputs={
        'assets/player-v6/desktop/body.webp':b'V6_BODY',
        'assets/skins/visual-completo/luffy/atlas.json':b'LUFFY',
        'assets/sprites-combat-v2/boss.png':b'BOSS',
        'player-v6/compositor.js':b'COMPOSITOR',
        'tools/paper-doll-96-v3/assets/old.png':b'OLD_BASE',
        'tools/rework-accessories/assets/old.png':b'OLD_HAIR',
        'tools/rework-weapon-layers-hd/assets/old.png':b'OLD_WEAPON',
    }
    for name,data in inputs.items():
        target=root/name
        target.parent.mkdir(parents=True,exist_ok=True)
        target.write_bytes(data)
    result=build_catalog(root)
    print(json.dumps({'files':sorted(result['files']),
        'payload':b''.join((root/item[0]).read_bytes() for item in result['units']).decode()}))
`], {cwd:root, encoding:'utf8'});
  assert.equal(result.status, 0, result.stderr);
  const catalog = JSON.parse(result.stdout);
  assert.deepEqual(catalog.files, [
    'assets/player-v6/desktop/body.webp',
    'assets/skins/visual-completo/luffy/atlas.json',
    'assets/sprites-combat-v2/boss.png',
    'player-v6/compositor.js',
  ]);
  assert.doesNotMatch(catalog.payload, /OLD_/);
});
