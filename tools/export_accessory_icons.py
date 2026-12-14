#!/usr/bin/env python3
"""Export the thirty individually generated accessory icons without repainting.

Original PNGs and exact prompts remain in art-source/accessory-sets. The game
receives only lossless transparent WebP128; larger sources never enter dist.
Reexporting a different source invalidates the previous visual approval.
"""
from __future__ import annotations
import hashlib
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'art-source/accessory-sets'
OUTPUT = ROOT / 'assets/ui/accessory-sets'
SIZE, CONTENT, ALPHA_THRESHOLD = 128, 114, 8


def record(path: Path) -> dict:
    raw = path.read_bytes()
    with Image.open(path) as image:
        return {'path': path.relative_to(ROOT).as_posix(), 'width': image.width,
                'height': image.height, 'bytes': len(raw),
                'sha256': hashlib.sha256(raw).hexdigest()}


def export_icon(source: Image.Image) -> tuple[Image.Image, tuple]:
    alpha = source.getchannel('A')
    if alpha.getextrema()[0] != 0 or alpha.getextrema()[1] < 240:
        raise ValueError('Expected a solid object on a transparent background')
    bounds = alpha.point(lambda a: 255 if a >= ALPHA_THRESHOLD else 0).getbbox()
    if not bounds:
        raise ValueError('Empty source image')
    cropped = source.crop(bounds)
    ratio = CONTENT / max(cropped.size)
    dimensions = tuple(max(1, round(value * ratio)) for value in cropped.size)
    icon = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
    icon.paste(cropped.resize(dimensions, Image.Resampling.NEAREST),
               ((SIZE-dimensions[0])//2, (SIZE-dimensions[1])//2))
    return icon, bounds


def main() -> None:
    direction = json.loads((SOURCE / 'art-direction.json').read_text('utf-8'))
    entries = direction['entries']
    if [e['catalogId'] for e in entries] != list(range(276, 306)):
        raise ValueError('Expected the append-only catalog IDs 276–305')
    manifest_path = OUTPUT / 'manifest.json'
    previous = json.loads(manifest_path.read_text('utf-8')) if manifest_path.exists() else {}
    previous_items = {e['catalogId']: e for e in previous.get('items', [])}
    OUTPUT.mkdir(parents=True, exist_ok=True)
    exported = []
    for entry in entries:
        source_path = SOURCE / 'originals' / (entry['id'] + '.png')
        source_record = record(source_path)
        with Image.open(source_path) as original:
            if original.mode != 'RGBA':
                raise ValueError(f'{source_path}: expected RGBA')
            icon, bounds = export_icon(original)
        target = OUTPUT / (entry['id'] + '.webp')
        icon.save(target, 'WEBP', lossless=True, exact=True, method=6)
        with Image.open(target) as decoded:
            if decoded.convert('RGBA').tobytes() != icon.tobytes():
                raise ValueError(f'{target}: decoded pixels changed')
            visible = decoded.getchannel('A').point(lambda a: 255 if a >= ALPHA_THRESHOLD else 0).getbbox()
            if not visible or min(visible[0], visible[1], SIZE-visible[2], SIZE-visible[3]) < 6:
                raise ValueError(f'{target}: insufficient transparent padding')
        if record(source_path)['sha256'] != source_record['sha256']:
            raise ValueError('Original source changed during export')
        old = previous_items.get(entry['catalogId'], {})
        approved = old.get('approved') is True and old.get('original', {}).get('sha256') == source_record['sha256']
        exported.append({key: entry[key] for key in ('id', 'catalogId', 'name', 'slot', 'rarity')} | {
            'approved': approved, 'productionEnabled': approved and old.get('productionEnabled') is True,
            'original': source_record, 'icon': record(target),
            'sourceVisibleBounds': list(bounds), 'iconVisibleBounds': list(visible),
            'receipt': 'art-source/accessory-sets/receipts/' + entry['id'] + '.json',
        })
    if len({e['icon']['sha256'] for e in exported}) != 30:
        raise ValueError('Every accessory must have distinct artwork')
    approved = previous.get('approved') is True and all(e['approved'] for e in exported)
    manifest = {
        'schemaVersion': 1, 'collection': direction['collection'],
        'status': 'approved' if approved else 'pending-owner-visual-review',
        'approved': approved,
        'productionEnabled': approved and previous.get('productionEnabled') is True and all(e['productionEnabled'] for e in exported),
        'reference': direction['reference'],
        'generation': {'method': 'built-in image_gen', 'individualImages': 30,
                       'originalsPreserved': True, 'prompts': 'art-source/accessory-sets/art-direction.json'},
        'export': {'canvas': [SIZE, SIZE], 'maximumContentDimension': CONTENT,
                   'resampling': 'nearest-neighbor', 'alphaBoundsThreshold': ALPHA_THRESHOLD,
                   'format': 'lossless WebP RGBA', 'decodedPixelParity': True,
                   'embeddedFrame': False, 'rarityHandledByInventory': True,
                   'originalAlphaUnchanged': True},
        'items': exported,
        'totals': {'originalBytes': sum(e['original']['bytes'] for e in exported),
                   'runtimeBytes': sum(e['icon']['bytes'] for e in exported)},
    }
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', 'utf-8')
    print(json.dumps({'count': len(exported), 'pixelParity': True, **manifest['totals']}, ensure_ascii=False))


if __name__ == '__main__':
    main()
