"""Refresh a private staging release's on-demand image catalogue before activation."""
import argparse
import hashlib
import json
import re
from pathlib import Path

IMAGES = {'.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
          '.gif': 'image/gif', '.avif': 'image/avif', '.webp': 'image/webp',
          '.svg': 'image/svg+xml'}
CATALOG = re.compile(r'data-game-content="(game-content-[0-9a-f]{24}\.json)"')


def sync(template, root, overlay, output):
    """Index only public art supplied with the release. Keep port and legacy pack IDs."""
    html = template.read_bytes().decode('utf8')
    (previous,) = CATALOG.findall(html)
    original = (root / previous).read_bytes()
    if hashlib.sha256(original).hexdigest()[:24] != previous[13:-5]:
        raise ValueError('Base catalog hash mismatch')
    manifest = json.loads(original)
    units, files = manifest['units'], manifest['files']
    added = updated = 0
    for path in sorted((overlay / 'assets').rglob('*')):
        mime = IMAGES.get(path.suffix.lower())
        if not mime or not path.is_file():
            continue
        if not path.resolve().is_relative_to(overlay.resolve() / 'assets'):
            raise ValueError('Asset outside static tree')
        relative = path.relative_to(overlay).as_posix()
        if relative.startswith(('assets/ui/coliseu/', 'assets/ui/pvp-results/', 'assets/dressrosa-colosseum/')):
            continue
        data = path.read_bytes()
        if not data:
            raise ValueError(f'Empty image: {relative}')
        digest = hashlib.sha256(data).hexdigest()
        old = files.get(relative)
        index = len(units)
        if old:
            key, start, size, _ = old
            unit = units[key]
            if unit[0] == relative:
                if unit[2] == digest:
                    continue
                index = key
            elif not relative.startswith('assets/ui/items-approved/') and size == len(data):
                pack = root / unit[0]
                if pack.is_file():
                    with pack.open('rb') as stream:
                        stream.seek(start)
                        if stream.read(size) == data:
                            continue
            updated += 1
        else:
            added += 1
        entry = [relative, len(data), digest]
        if index == len(units):
            units.append(entry)
        else:
            units[index] = entry
        files[relative] = [index, 0, len(data), mime]
    raw = json.dumps(manifest, separators=(',', ':'), ensure_ascii=True).encode()
    version = 'game-content-' + hashlib.sha256(raw).hexdigest()[:24] + '.json'
    output.mkdir(exist_ok=True, parents=True)
    (output / version).write_bytes(raw)
    tmp = template.with_suffix('.html.pending')
    tmp.write_bytes(html.replace(previous, version).encode())
    tmp.replace(template)
    return dict(added=added, updated=updated, catalog=version)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for field in ['template', 'root', 'overlay', 'output']:
        parser.add_argument(field, type=Path)
    print(json.dumps(sync(**vars(parser.parse_args()))))
