"""Validate the approved modular player and pin its runtime/assets as one release."""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import struct

ROOT = Path(__file__).resolve().parents[1]
ASSET_ROOT = Path('assets/player-v6')
MODULES = [
    'player-v6/compositor.js', 'player-v6/timelines.js', 'player-v6/pose-v3.js',
    'player-v6/weapon-effects-v6.js', 'player-v6/fit/fit-adapter.js',
    'player-v6/rig-engine.js', 'player-v6/lod.js',
    'player-v6/motion-expansion.js', 'player-v6/base-body-refinement.js',
    'player-v6/v7-arm-motion.js', 'player-v6/v7-body-proportions.js',
    'player-v6/v7-lifecycle.js', 'player-v6-runtime.js',
    'player-visual.js',
]
IDENTITY_MODULES = ['character-appearance.js', 'headgear-visibility.js', 'cosmetic-art.js']
PROFILES = ('desktop', 'mobile', 'economy')
CLASSES = {'sword', 'brawler', 'gunner', 'rogue', 'cyborg', 'strategist', 'healer'}


def webp_size(raw):
    if raw[:4] != b'RIFF' or raw[8:12] != b'WEBP':
        raise ValueError('Invalid WebP source')
    if raw[12:16] == b'VP8X':
        return [1 + int.from_bytes(raw[24:27], 'little'), 1 + int.from_bytes(raw[27:30], 'little')]
    if raw[12:16] == b'VP8L' and raw[20] == 0x2f:
        bits = int.from_bytes(raw[21:25], 'little')
        return [1 + (bits & 0x3fff), 1 + ((bits >> 14) & 0x3fff)]
    if raw[12:16] == b'VP8 ' and raw[23:26] == b'\x9d\x01\x2a':
        return [v & 0x3fff for v in struct.unpack('<HH', raw[26:30])]
    raise ValueError('Unsupported WebP source header')


def layer_sources(value):
    if isinstance(value, dict):
        found = {value['source']} if 'rect' in value and isinstance(value.get('source'), str) else set()
        for child in value.values():
            found.update(layer_sources(child))
        return found
    if isinstance(value, list):
        return set().union(*(layer_sources(child) for child in value)) if value else set()
    return set()


def validate_manifest(root, manifest, check_images=True):
    """Fail before publication if an action, direction, source or LOD is absent."""
    if manifest.get('version') != 6 or manifest.get('production', {}).get('renderer') != 'player-v6':
        raise ValueError('Expected the approved V6 production manifest')
    if set(manifest.get('capabilities', {}).get('directions', [])) != {'south', 'east', 'north', 'west'}:
        raise ValueError('Missing player direction')
    profiles = manifest.get('classProfiles', [])
    if {p['id'] for p in profiles} != CLASSES:
        raise ValueError('Missing player class')
    weapons = manifest.get('weaponOptions', {})
    weapon_items = {weapon for profile in profiles for weapon in profile.get('weaponIds', [])}
    if len(weapon_items) != 42 or weapon_items != {weapon for weapon in weapons if weapon.isdecimal()}:
        raise ValueError('Missing equippable weapon in the seven class profiles')
    for profile in profiles:
        actions = {action['kind']: action for action in profile.get('actions', [])}
        if not {'idle', 'walk', 'run', 'attack', 'cast', 'hurt'} <= actions.keys():
            raise ValueError('Missing action for class: ' + profile['id'])
        if any(a.get('frameCount', 0) < 8 or a.get('durationMs', 0) <= 0 for a in actions.values()):
            raise ValueError('Invalid action timing: ' + profile['id'])
        if not set(profile['weaponIds']) <= weapons.keys():
            raise ValueError('Missing class weapon: ' + profile['id'])
    source_ids = set(manifest['sources'])
    if manifest.get('visualRevision') == 'v7':
        refinement = manifest.get('baseBodyRefinement', {})
        bodies = refinement.get('bodies', {})
        if refinement.get('approved') is not True or set(bodies) != {'male', 'female'}:
            raise ValueError('Missing approved V7 base body registration')
        for gender, body in bodies.items():
            if body.get('source') not in source_ids:
                raise ValueError('Missing approved base body source: ' + gender)
            if not {'south', 'east', 'north'} <= body.get('registration', {}).keys():
                raise ValueError('Missing base body direction registration: ' + gender)
    missing = layer_sources(manifest) - source_ids
    if missing:
        raise ValueError('Missing layer source: ' + ', '.join(sorted(missing)))
    resources, counts = {}, {}
    for profile in PROFILES:
        lod = manifest.get('lods', {}).get(profile, {})
        sources = lod.get('sources', {})
        if set(sources) != source_ids:
            raise ValueError('Missing or mismatched LOD sources: ' + profile)
        total_bytes = total_pixels = 0
        for source_id, source in sources.items():
            relative = PurePosixPath(source['url'])
            if relative.is_absolute() or '..' in relative.parts or ':' in str(relative) or relative.suffix != '.webp':
                raise ValueError('Unsafe source path: ' + str(relative))
            path = root / relative
            if not path.resolve().is_relative_to(root.resolve()):
                raise ValueError('Source path outside release: ' + str(relative))
            size = [source.get('width'), source.get('height')]
            if any(not isinstance(v, int) or v < 1 or v > 8192 for v in size):
                raise ValueError('Invalid source dimensions: ' + source_id)
            if check_images:
                raw = path.read_bytes()
                digest = hashlib.sha256(raw).hexdigest()
                if digest != source.get('sha256'):
                    raise ValueError('Source hash mismatch: ' + str(relative))
                if webp_size(raw) != size:
                    raise ValueError('Source dimensions mismatch: ' + str(relative))
                total_bytes += len(raw)
            total_pixels += size[0] * size[1]
            resources[str(relative)] = source['sha256']
        counts[profile] = {'images': len(sources), 'bytes': total_bytes, 'pixels': total_pixels}
    return {'resources': resources, 'profiles': counts, 'classes': len(profiles),
            'weapons': len(weapons), 'weaponItems': len(weapon_items)}


def expected_release(root=ROOT):
    manifest_path = root / ASSET_ROOT / 'manifest.json'
    raw = manifest_path.read_bytes().replace(b'\r\n', b'\n')
    manifest = json.loads(raw)
    report = validate_manifest(root / ASSET_ROOT, manifest)
    digest = hashlib.sha256(raw)
    for name in [*MODULES, *IDENTITY_MODULES]:
        digest.update(name.encode() + b'\0' + (root / name).read_bytes().replace(b'\r\n', b'\n') + b'\0')
    return {
        'renderer': 'player-v6', 'revision': 'player-v6-' + digest.hexdigest()[:20],
        'visualRevision': manifest.get('visualRevision', 'v6'),
        'manifestURL': (ASSET_ROOT / 'manifest.json').as_posix() + '?v=' + hashlib.sha256(raw).hexdigest()[:20],
        'profiles': report['profiles'], 'classes': report['classes'], 'weapons': report['weapons'],
        'weaponItems': report['weaponItems'],
    }


def javascript(release):
    return '// Generated by tools/player_v6_release.py --write.\n' + \
        '(function(root){"use strict";root.MarePlayerV6Release=Object.freeze(' + \
        json.dumps(release, separators=(',', ':'), ensure_ascii=True) + ');})(globalThis);\n'


def verify_release(root=ROOT):
    result = expected_release(root)
    if (root / 'player-v6-release.js').read_text() != javascript(result):
        raise ValueError('V6 release is stale. Run python tools/player_v6_release.py --write')
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true')
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    if args.write:
        result = expected_release()
        (ROOT / 'player-v6-release.js').write_text(javascript(result))
    else:
        result = verify_release()
    print(json.dumps(result, ensure_ascii=False))
