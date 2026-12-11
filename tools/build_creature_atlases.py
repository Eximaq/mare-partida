"""Pack existing creature poses into pixel-verified, bounded WebP textures.

Source drawings, timing, directions and collision data stay authoritative. Only
transparent margins and duplicate pixel payloads are removed from delivery.
"""
from collections import defaultdict
import argparse
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import re
import subprocess
from PIL import Image, ImageChops, features

PREFIX = 'assets/sprites-combat-v2/'


def arrange(frames, max_edge):
    """Deterministic shelf packing; try several widths to avoid long strips."""
    ordered = sorted(frames, key=lambda key: (-frames[key].height, -frames[key].width, key))
    minimum = max((frames[key].width + 2 for key in ordered), default=3)
    widths = sorted({max_edge, *[n for n in (128, 256, 512, 768, 1024, 1536, 2048) if minimum <= n <= max_edge]})
    best = None
    for width in widths:
        if width < minimum:
            continue
        x = y = row_height = used_width = 0
        placements = {}
        for key in ordered:
            frame = frames[key]
            w, h = frame.width + 2, frame.height + 2
            if x + w > width:
                y += row_height
                x = row_height = 0
            if y + h > max_edge:
                break
            placements[key] = (x + 1, y + 1)
            x += w
            row_height = max(row_height, h)
            used_width = max(used_width, x)
        else:
            height = y + row_height
            candidate = (used_width * height, used_width, height, placements)
            if best is None or candidate[:3] < best[:3]:
                best = candidate
    return best


def visible_equal(a, b):
    if a.size != b.size or a.getchannel('A').tobytes() != b.getchannel('A').tobytes():
        return False
    mask = a.getchannel('A').point(lambda x: 255 if x else 0)
    return ImageChops.multiply(ImageChops.difference(a.convert('RGB'), b.convert('RGB')),
                               mask.convert('RGB')).getbbox() is None


def read_clip(source, name, clip):
    path = PurePosixPath(name)
    if (not re.fullmatch(r'assets/sprites-combat-v2/[a-z0-9-]+/[a-zA-Z0-9_.-]+\.(png|webp)', name)
            or '..' in path.parts):
        raise ValueError('Unsafe creature source: ' + name)
    size, count = clip.get('size'), clip.get('frames')
    if (not isinstance(size, int) or not isinstance(count, int) or size <= 0 or count <= 0):
        raise ValueError('Invalid creature geometry: ' + name)
    file = (source / name).resolve()
    if not file.is_relative_to(source.resolve()):
        raise ValueError('Creature source escapes root: ' + name)
    payload = file.read_bytes()
    with Image.open(io.BytesIO(payload)) as original:
        if original.n_frames != 1 or original.size != (size * count, size):
            raise ValueError('Creature dimensions differ from the active catalogue: ' + name)
        sheet = original.convert('RGBA')
    images = {}
    references = []
    for index in range(count):
        frame = sheet.crop((index * size, 0, (index + 1) * size, size))
        box = frame.getchannel('A').getbbox()
        ox, oy = box[:2] if box else (0, 0)
        crop = frame.crop(box) if box else Image.new('RGBA', (1, 1))
        key = hashlib.sha256(str(crop.size).encode() + crop.tobytes()).hexdigest()
        images.setdefault(key, crop)
        references.append((key, ox, oy))
        reconstructed = Image.new('RGBA', (size, size))
        reconstructed.paste(crop, (ox, oy))
        if not visible_equal(frame, reconstructed):
            raise ValueError('Trim changed visible pixels: ' + name)
    return images, references, {'bytes': len(payload), 'pixels': sheet.width * sheet.height,
                                'frames': count, 'uniqueFrames': len(images),
                                'sha256': hashlib.sha256(payload).hexdigest()}


def build_atlases(source, output, clips, max_edge=2048):
    source, output = Path(source), Path(output)
    if not features.check('webp'):
        raise RuntimeError('Pillow with WebP support is required')
    if not isinstance(max_edge, int) or not 32 <= max_edge <= 4096:
        raise ValueError('Atlas edge must be 32..4096 pixels')
    grouped = defaultdict(list)
    for name, clip in sorted(clips.items()):
        if not name.startswith(PREFIX):
            raise ValueError('Only active creature sprites belong in this atlas: ' + name)
        grouped[PurePosixPath(name).parent.name].append((name, clip))
    mapping, pages, sources = {}, [], {}

    def publish(actor, images, references, layout):
        _, width, height, positions = layout
        atlas = Image.new('RGBA', (width, height))
        for key, (x, y) in positions.items():
            atlas.paste(images[key], (x, y))
        buffer = io.BytesIO()
        atlas.save(buffer, 'WEBP', lossless=True, exact=True, method=4)
        payload = buffer.getvalue()
        with Image.open(io.BytesIO(payload)) as decoded:
            if decoded.convert('RGBA').tobytes() != atlas.tobytes():
                raise ValueError('WebP encoder changed packed pixels: ' + actor)
        digest = hashlib.sha256(payload).hexdigest()
        path = PREFIX + 'packed/' + actor + '-' + digest[:24] + '.webp'
        target = output / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(payload)
        for name, sequence in references.items():
            rects = []
            for key, ox, oy in sequence:
                x, y = positions[key]
                image = images[key]
                rects.append([x, y, image.width, image.height, ox, oy])
            mapping[name] = {'image': path, 'width': width, 'height': height, 'rects': rects}
        pages.append({'image': path, 'bytes': len(payload), 'pixels': width * height,
                      'uniqueFrames': len(images), 'sha256': digest})

    for actor, entries in grouped.items():
        images, references, layout = {}, {}, None
        for name, clip in entries:
            addition, sequence, details = read_clip(source, name, clip)
            sources[name] = details
            candidate = {**images, **addition}
            packed = arrange(candidate, max_edge)
            if packed is None and images:
                publish(actor, images, references, layout)
                images, references = {}, {}
                candidate = addition
                packed = arrange(candidate, max_edge)
            if packed is None:
                raise ValueError('A single clip exceeds the texture limit: ' + name)
            images, layout = candidate, packed
            references[name] = sequence
        if images:
            publish(actor, images, references, layout)
    original_bytes = sum(s['bytes'] for s in sources.values())
    original_pixels = sum(s['pixels'] for s in sources.values())
    summary = {'sourceImages': len(sources), 'actorDirectories': len(grouped),
               'frames': sum(s['frames'] for s in sources.values()), 'atlases': len(pages),
               'sourceBytes': original_bytes, 'atlasBytes': sum(p['bytes'] for p in pages),
               'sourceDecodedBytes': original_pixels * 4,
               'atlasDecodedBytes': sum(p['pixels'] for p in pages) * 4,
               'packedUniqueFrames': sum(p['uniqueFrames'] for p in pages),
               'maxTextureEdge': max_edge, 'visiblePixelsVerified': True, 'timingChanged': False}
    output.mkdir(parents=True, exist_ok=True)
    data = 'globalThis.MareSpriteAtlasData=' + json.dumps(mapping, separators=(',', ':'), sort_keys=True) + ';\n'
    (output / 'sprite-atlas-data.js').write_text(data, encoding='utf-8')
    report = {'summary': summary, 'pages': pages, 'sources': sources}
    (output / 'creature-atlas-report.json').write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
    return {'mapping': mapping, **report}


def collect_clips(source):
    collector = Path(__file__).with_name('index_creature_clips.cjs')
    data = subprocess.check_output(['node', str(collector), str(source)], text=True)
    parsed = json.loads(data)
    return parsed.get('images', parsed)


def install_atlases(source, output):
    result = build_atlases(source, output, collect_clips(source))
    revision = hashlib.sha256((output / 'sprite-atlas-data.js').read_bytes()).hexdigest()[:16]
    for name in ('index.html', 'ui-preview.html'):
        entry = output / name
        text = entry.read_text(encoding='utf-8')
        tag = '<script src="sprite-atlas-data.js?v=' + revision + '"></script>\n'
        text, count = re.subn(r'(?=<script\b[^>]*\bsrc=[\"\']sprite-combat-v2\.js(?:[?\"\']))',
                             lambda match: tag, text, count=1)
        if count != 1:
            raise ValueError('Creature renderer entry missing from ' + name)
        entry.write_text(text, encoding='utf-8')
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--catalog', type=Path)
    parser.add_argument('--max-edge', type=int, default=2048)
    args = parser.parse_args()
    data = json.loads(args.catalog.read_text()) if args.catalog else collect_clips(args.source)
    result = build_atlases(args.source, args.output, data.get('images', data), args.max_edge)
    print(json.dumps(result['summary']))


if __name__ == '__main__': main()
