const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

// Omitting the exclusion, or applying it before extra_files, would download the
// dormant arena on every first installation despite its lazy JavaScript loader.
for (const forceExtraFiles of [false, true]) {
  test(`keeps arena art and league frames outside the initial content catalog${forceExtraFiles ? ' even through extra_files' : ''}`, () => {
    const program = `
import json, sys, tempfile
from pathlib import Path
sys.path.insert(0, 'tools')
from game_loading_catalog import build_catalog
with tempfile.TemporaryDirectory() as temp:
    root = Path(temp)
    assets = {
        'assets/ui/loading/common.png': b'COMMON',
        'assets/dressrosa-colosseum/living-arena/architecture.webp': b'ARENA_ARCHITECTURE',
        'assets/dressrosa-colosseum/living-arena/materials.webp': b'ARENA_MATERIALS',
        'assets/dressrosa-colosseum/living-arena/props.webp': b'ARENA_PROPS',
        'assets/dressrosa-colosseum/reference/arena.png': b'ARENA_REFERENCE',
        'assets/ui/pvp-results/victory.gif': b'PVP_VICTORY_ANIMATION',
        'assets/ui/pvp-results/defeat.gif': b'PVP_DEFEAT_ANIMATION',
        'assets/ui/pvp-results/victory.webp': b'PVP_REDUCED_MOTION',
        'assets/ui/pvp-results/defeat.webp': b'PVP_DEFEAT_REDUCED_MOTION',
    }
    for tier in ['bronze', 'prata', 'ouro', 'platina', 'diamante', 'mestre', 'lenda']:
        assets[f'assets/ui/coliseu/frames/{tier}.webp'] = ('LEAGUE_FRAME_' + tier).encode()
    for name, data in assets.items():
        target = root / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
    extra_files = tuple(name for name in assets if name.startswith(('assets/dressrosa-colosseum/', 'assets/ui/coliseu/', 'assets/ui/pvp-results/'))) if sys.argv[1] == 'extras' else ()
    catalog = build_catalog(root, extra_files=extra_files)
    payload = b''.join((root / unit[0]).read_bytes() for unit in catalog['units'])
    print(json.dumps({
        'files': sorted(catalog['files']),
        'payload': payload.decode(),
        'bytes': sum(unit[1] for unit in catalog['units']),
        'files_unchanged': all((root / name).read_bytes() == data for name, data in assets.items()),
    }))
`;
    const result = spawnSync(process.platform==='win32'?'python':'python3', ['-c', program, forceExtraFiles ? 'extras' : 'normal'], {
      cwd: path.join(__dirname, '..'), encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    const catalog = JSON.parse(result.stdout);
    assert.deepEqual(catalog.files, ['assets/ui/loading/common.png']);
    assert.equal(catalog.payload, 'COMMON', 'arena and league frame bytes must not leak into an installation pack');
    assert.equal(catalog.bytes, 6);
    assert.equal(catalog.files_unchanged, true, 'direct asset URLs must remain available on disk');
  });
}
