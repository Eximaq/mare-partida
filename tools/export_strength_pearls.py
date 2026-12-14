#!/usr/bin/env python3
"""Export the five Strength Pearl symbol edits, preserving approved originals."""
import json
from pathlib import Path
from PIL import Image
from export_accessory_icons import ROOT, record, export_icon

SOURCE = ROOT / 'art-source/strength-pearls'
OUTPUT = ROOT / 'assets/ui/strength-pearls'


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    previous_path = OUTPUT / 'manifest.json'
    previous = json.loads(previous_path.read_text('utf-8')) if previous_path.exists() else {}
    previous_items = {e['catalogId']: e for e in previous.get('items', [])}
    entries = []
    for level in range(1, 6):
        catalog_id = 32 + level
        source_path = SOURCE / 'originals' / f'pearl-for-{level}.png'
        original = record(source_path)
        with Image.open(source_path) as source:
            if source.mode != 'RGBA':
                raise ValueError('Expected original transparent RGBA source')
            icon, bounds = export_icon(source)
        target = OUTPUT / f'pearl-for-{level}.webp'
        icon.save(target, 'WEBP', lossless=True, exact=True, method=6)
        with Image.open(target) as decoded:
            if decoded.convert('RGBA').tobytes() != icon.tobytes():
                raise ValueError('WebP changed source export pixels')
        old = previous_items.get(catalog_id, {})
        approved = old.get('approved') is True and old.get('original', {}).get('sha256') == original['sha256']
        entries.append({'catalogId': catalog_id, 'key': f'item-{catalog_id}',
                        'pearlId': f'pearl_for_{level}', 'name': f'Pérola de Força Nv.{level}',
                        'symbol': 'ivory clenched fist', 'level': level,
                        'approved': approved, 'productionEnabled': approved and old.get('productionEnabled') is True,
                        'original': original, 'icon': record(target),
                        'sourceVisibleBounds': list(bounds),
                        'previousApprovedIcon': record(ROOT / f'assets/ui/items-approved/item-{catalog_id}.png'),
                        'receipt': f'art-source/strength-pearls/receipts/pearl-for-{level}.json'})
    approved = previous.get('approved') is True and all(e['approved'] for e in entries)
    manifest = {'schemaVersion': 1, 'collection': 'Pérolas de Força — símbolo de atributo',
                'status': 'approved' if approved else 'pending-owner-visual-review',
                'approved': approved,
                'productionEnabled': approved and previous.get('productionEnabled') is True and all(e['productionEnabled'] for e in entries),
                'generation': {'method': 'built-in image_gen edit', 'individualImages': 5, 'originalsPreserved': True},
                'export': {'canvas': [128, 128], 'maximumContentDimension': 114,
                           'format': 'lossless WebP RGBA', 'resampling': 'nearest-neighbor',
                           'decodedPixelParity': True, 'embeddedRarityFrame': False},
                'items': entries,
                'totals': {'runtimeBytes': sum(e['icon']['bytes'] for e in entries)}}
    previous_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', 'utf-8')
    print(json.dumps({'count': len(entries), 'pixelParity': True, **manifest['totals']}))


if __name__ == '__main__':
    main()
