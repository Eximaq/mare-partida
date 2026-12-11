"""Pack approved pet pixels for world or HUD; original atlases are never changed.

The world sampling stays at the authored 0.5 nearest-neighbor scale. Only empty
padding and byte-identical rasters are shared. Frame order and per-frame anchors
remain explicit. The HUD profile keeps native resolution (1:1), with no resize.
--verify reconstructs every output frame against the corresponding source.
"""
from pathlib import Path
from PIL import Image, ImageChops
import argparse
import hashlib
import json
import math

ROOT = Path(__file__).resolve().parent.parent
ART = ROOT / 'prototypes/pets-hd'
ALIASES = {'den-den-mushi': 'den_den_mushi', 'dugongo-kung-fu': 'kung_fu_dugong'}


def source_frame(sheet, manifest, clip, direction, index, pixel_ratio=0.5):
    width, height = manifest['cell']
    x = index % clip['cols'] * width
    y = (direction * clip['rowsPerDirection'] + index // clip['cols']) * height
    frame = sheet.crop((x, y, x + width, y + height))
    if pixel_ratio == 1:
        return frame
    return frame.resize((width // 2, height // 2), Image.Resampling.NEAREST)


def pack(manifest, profile='world'):
    pixel_ratio = 1 if profile == 'hud' else 0.5
    output = ROOT / 'assets/pets' / profile
    output.mkdir(parents=True, exist_ok=True)
    result = {'version': 1, 'sourceAnimationRevision': manifest['animationRevision'],
              'sourceManifestSha256': hashlib.sha256((ART / 'manifest.json').read_bytes()).hexdigest(),
              'pixelRatio': pixel_ratio, 'pets': {}}
    for pet in manifest['pets']:
        pet_id = ALIASES.get(pet['id'], pet['id'])
        result['pets'][pet_id] = {}
        for action, clip in pet['clips'].items():
            unique, indices, frames = [], {}, []
            with Image.open(ART / clip['file']) as original:
                sheet = original.convert('RGBA')
                for direction in range(4):
                    row = []
                    for index in range(clip['frames']):
                        frame = source_frame(sheet, manifest, clip, direction, index, pixel_ratio)
                        box = frame.getchannel('A').getbbox()
                        if box is None:
                            raise ValueError(f'Empty approved frame: {pet_id}/{action}/{direction}/{index}')
                        cropped = frame.crop(box)
                        key = (cropped.size, hashlib.sha256(cropped.tobytes()).digest())
                        if key not in indices:
                            indices[key] = len(unique)
                            unique.append(cropped)
                        row.append([indices[key], box[0], box[1]])
                    frames.append(row)
            columns = min(8, len(unique))
            cell_width = max(image.width for image in unique) + 2
            cell_height = max(image.height for image in unique) + 2
            sheet = Image.new('RGBA', (columns * cell_width, math.ceil(len(unique) / columns) * cell_height))
            rectangles = []
            for index, image in enumerate(unique):
                x, y = index % columns * cell_width + 1, index // columns * cell_height + 1
                sheet.alpha_composite(image, (x, y))
                rectangles.append([x, y, image.width, image.height])
            filename = pet_id + '-' + action + '.webp'
            sheet.save(output / filename, lossless=True, method=4, exact=True)
            result['pets'][pet_id][action] = {'file': 'assets/pets/' + profile + '/' + filename,
                'size': list(sheet.size), 'rects': rectangles, 'frames': frames}
    (output / 'manifest.json').write_text(json.dumps(result, separators=(',', ':')) + '\n', encoding='utf8')
    return result


def verify(manifest, packed):
    count = 0
    pixel_ratio = packed['pixelRatio']
    for pet in manifest['pets']:
        pet_id = ALIASES.get(pet['id'], pet['id'])
        for action, clip in pet['clips'].items():
            entry = packed['pets'][pet_id][action]
            with Image.open(ART / clip['file']) as source, Image.open(ROOT / entry['file']) as atlas:
                source, atlas = source.convert('RGBA'), atlas.convert('RGBA')
                if list(atlas.size) != entry['size']:
                    raise ValueError('Packed atlas dimensions mismatch')
                for direction in range(4):
                    for index in range(clip['frames']):
                        expected = source_frame(source, manifest, clip, direction, index, pixel_ratio)
                        raster, left, top = entry['frames'][direction][index]
                        x, y, width, height = entry['rects'][raster]
                        reconstructed = Image.new('RGBA', expected.size)
                        reconstructed.alpha_composite(atlas.crop((x, y, x + width, y + height)), (left, top))
                        difference = ImageChops.difference(reconstructed, expected)
                        # Transparent RGB is irrelevant to rendering; compare every
                        # visible channel and the complete alpha plane independently.
                        if difference.getchannel('A').getbbox() or difference.convert('RGB').getbbox():
                            raise ValueError(f'World raster changed pixels: {pet_id}/{action}/{direction}/{index}')
                        count += 1
    decoded = sum(c['size'][0] * c['size'][1] * 4 for p in packed['pets'].values()
                  for action, c in p.items() if action != 'gesture')
    print(json.dumps({'verifiedFrames': count, 'pixelRatio': pixel_ratio,
                      'worldIdleMoveDecodedBytes': decoded,
                      'allDecodedBytes': sum(c['size'][0] * c['size'][1] * 4
                          for p in packed['pets'].values() for c in p.values()),
                      'worldAtlasCount': sum(len(p) for p in packed['pets'].values())}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--profile', choices=('world', 'hud'), default='world',
                        help='World at authored 0.5 scale, or HUD at native resolution')
    parser.add_argument('--verify', action='store_true', help='Verify checked-in world atlases without replacing them')
    args = parser.parse_args()
    manifest = json.loads((ART / 'manifest.json').read_text())
    output = ROOT / 'assets/pets' / args.profile
    packed = json.loads((output / 'manifest.json').read_text()) if args.verify else pack(manifest, args.profile)
    verify(manifest, packed)
