#!/usr/bin/env python3
"""Export the 14 regional item icons; never modifies originals.

Run from any directory: python tools/export_regional_relics.py
Requires Pillow. The generated PNG is the current catalogue-compatible format.
Existing approvals and catalog registration survive reexports of the same source.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'art-source/regional-relics'
OUTPUT = ROOT / 'assets/ui/regional-relics'
ALPHA_THRESHOLD = 8
ICON_SIZE = 128
ICON_CONTENT = 114


def file_record(path: Path) -> dict:
    raw = path.read_bytes()
    with Image.open(path) as image:
        return {
            'path': path.relative_to(ROOT).as_posix(),
            'width': image.width,
            'height': image.height,
            'bytes': len(raw),
            'sha256': hashlib.sha256(raw).hexdigest(),
        }


def fit(source: Image.Image, bbox: tuple, size: int) -> Image.Image:
    cropped = source.crop(bbox)
    content = round(size * ICON_CONTENT / ICON_SIZE)
    scale = content / max(cropped.size)
    dims = tuple(max(1, round(value * scale)) for value in cropped.size)
    resized = cropped.resize(dims, Image.Resampling.NEAREST)
    canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    # A direct RGBA paste preserves alpha instead of applying it twice.
    canvas.paste(resized, ((size - dims[0]) // 2, (size - dims[1]) // 2))
    return canvas


def main() -> None:
    direction = json.loads((SOURCE / 'art-direction.json').read_text('utf-8'))
    entries = direction['entries']
    if len(entries) != 14 or len({entry['id'] for entry in entries}) != 14:
        raise ValueError('Expected exactly 14 distinct item definitions')
    if sum(entry['kind'] == 'poneglyph' for entry in entries) != 7:
        raise ValueError('Expected seven Poneglyphs')
    manifest_path = OUTPUT / 'manifest.json'
    previous = json.loads(manifest_path.read_text('utf-8')) if manifest_path.exists() else {}
    previous_items = {entry['id']: entry for entry in previous.get('items', [])}
    OUTPUT.mkdir(parents=True, exist_ok=True)
    (SOURCE / 'hd512').mkdir(parents=True, exist_ok=True)
    exported = []
    for entry in entries:
        original = SOURCE / 'originals' / (entry['id'] + '.png')
        original_hash = hashlib.sha256(original.read_bytes()).hexdigest()
        previous_entry = previous_items.get(entry['id'], {})
        same_source = previous_entry.get('original', {}).get('sha256') == original_hash
        approved = same_source and previous_entry.get('approved') is True
        registration = {field: previous_entry[field]
                        for field in ('catalogId', 'regionId', 'catalogKind') if field in previous_entry}
        with Image.open(original) as opened:
            if opened.mode != 'RGBA':
                raise ValueError(f'{original}: original must have RGBA alpha')
            source = opened.copy()
        alpha = source.getchannel('A')
        if alpha.getextrema()[0] != 0 or alpha.getextrema()[1] < 240:
            raise ValueError(f'{original}: expected transparent background and solid object')
        # The generator can emit alpha 1-7 outside the visible silhouette.
        # This threshold only determines the crop; source alpha is never rewritten.
        bbox = alpha.point(lambda value: 255 if value >= ALPHA_THRESHOLD else 0).getbbox()
        if not bbox:
            raise ValueError(f'{original}: empty silhouette')
        png = OUTPUT / (entry['id'] + '.png')
        webp = OUTPUT / (entry['id'] + '.webp')
        hd = SOURCE / 'hd512' / (entry['id'] + '.webp')
        icon = fit(source, bbox, ICON_SIZE)
        icon.save(png, format='PNG', optimize=True, compress_level=9)
        icon.save(webp, format='WEBP', lossless=True, exact=True, method=6)
        fit(source, bbox, 512).save(hd, format='WEBP', lossless=True, exact=True, method=6)
        with Image.open(png) as image:
            if image.mode != 'RGBA' or image.size != (128, 128):
                raise ValueError(f'{png}: invalid icon contract')
            visible = image.getchannel('A').point(lambda value: 255 if value >= ALPHA_THRESHOLD else 0).getbbox()
            if not visible or min(visible[0], visible[1], 128-visible[2], 128-visible[3]) < 6:
                raise ValueError(f'{png}: icon is not safely inside its canvas')
            with Image.open(webp) as alternative:
                if image.tobytes() != alternative.convert('RGBA').tobytes():
                    raise ValueError(f'{webp}: WebP must preserve every RGBA pixel of PNG')
        if hashlib.sha256(original.read_bytes()).hexdigest() != original_hash:
            raise ValueError(f'{original}: source was modified')
        exported.append({
            'id': entry['id'], 'name': entry['name'], 'kind': entry['kind'],
            'region': entry['region'], 'guardian': entry['guardian'],
            'guardianId': entry['guardianId'],
            'rarity': 'legendary', 'rarityLabel': 'Lendária',
            'approved': approved,
            'productionEnabled': approved and previous_entry.get('productionEnabled') is True,
            **registration,
            'sourceVisibleBounds': list(bbox), 'iconVisibleBounds': list(visible),
            'original': file_record(original),
            'icon': file_record(png), 'losslessAlternative': file_record(webp),
            'detailPreview': file_record(hd),
        })
    approved = previous.get('approved') is True and all(entry['approved'] for entry in exported)
    production_enabled = (approved and previous.get('productionEnabled') is True
                          and all(entry['productionEnabled'] for entry in exported))
    integration = {
        'catalogIdsAssigned': False, 'runtimeRegistered': False,
        'note': 'Art-only review package. Append catalogue IDs and connect MareItemArt after visual approval and gameplay implementation.',
        **previous.get('integration', {}),
    }
    integration['catalogIdsAssigned'] = all(type(entry.get('catalogId')) is int for entry in exported)
    integration['runtimeRegistered'] = (integration.get('runtimeRegistered') is True
                                        and integration['catalogIdsAssigned'] and production_enabled)
    manifest = {
        'schemaVersion': 1,
        'collection': 'Kaizoku Idle — Poneglyphs e materiais dos guardiões',
        'status': previous.get('status', 'approved') if approved else 'pending-art-approval',
        'approved': approved, 'productionEnabled': production_enabled,
        'reference': direction['reference'],
        'generation': {'method': 'built-in image_gen', 'individualImages': 14,
                       'originalsPreserved': True,
                       'prompts': 'art-source/regional-relics/art-direction.json'},
        'sourceAvailability': {'originals':'delivery-archive',
                               'archive':'kaizoku_poneglyphs_guardioes_e_arena.zip',
                               'repositoryContains':'PNG/WebP128, WebP512, prompts, manifests and exporters',
                               'reproduction':'Extract the delivery archive at repository root before exporting from originals.'},
        'export': {'catalogCanvas': [128, 128], 'maximumContentDimension': 114,
                   'resampling': 'nearest-neighbor', 'alphaBoundsThreshold': ALPHA_THRESHOLD,
                   'originalAlphaUnchanged': True, 'embeddedFrame': False,
                   'rarityHandledByInventory': True,
                   'webp': 'lossless RGBA, pixel-identical to PNG at the same size'},
        'integration': integration,
        'items': exported,
        'totals': {key: sum(item[key]['bytes'] for item in exported)
                   for key in ('original', 'icon', 'losslessAlternative', 'detailPreview')},
    }
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', 'utf-8')
    print(json.dumps({'items': len(exported), 'poneglyphs': 7, 'materials': 7,
                      'originalsUnchanged': True, 'webpPixelParity': True,
                      'bytes': manifest['totals']}, ensure_ascii=False))


if __name__ == '__main__':
    main()
