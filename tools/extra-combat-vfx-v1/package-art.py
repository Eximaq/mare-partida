#!/usr/bin/env python3
"""Preserve generated PNG sources and serialize exact RGBA WebP atlases."""
import hashlib
import json
import shutil
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
DOCS = ROOT / 'docs/extra-combat-vfx-v1'
ASSETS = ROOT / 'assets/effects/extra-combat-vfx-v1'


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main():
    ASSETS.mkdir(parents=True, exist_ok=True)
    (DOCS / 'sources').mkdir(parents=True, exist_ok=True)
    manifest = {'version': 1, 'clips': {}, 'bindings': {}}
    for record in json.loads((DOCS / 'generation-inputs.json').read_text()):
        name = record['id']
        source = DOCS / 'sources' / (name + '.png')
        shutil.copyfile(record['sourceFile'], source)
        im = Image.open(source).convert('RGBA')
        width, height = im.size
        cells = []
        for i in range(32):
            x0, x1 = round(i % 8 * width / 8), round((i % 8 + 1) * width / 8)
            y0, y1 = round(i // 8 * height / 4), round((i // 8 + 1) * height / 4)
            tile = im.crop((x0, y0, x1, y1))
            a = np.array(tile)[:, :, 3]
            yy, xx = np.where(a > 5)
            assert len(xx), (name, i, 'empty frame')
            edge = max(a[0, :].max(), a[-1, :].max(), a[:, 0].max(), a[:, -1].max())
            assert edge <= 5, (name, i, 'clipped visible art')
            cells.append({'x': x0, 'y': y0, 'w': x1 - x0, 'h': y1 - y0,
                          'bounds': [int(xx.min()), int(yy.min()), int(xx.max()) + 1, int(yy.max()) + 1],
                          'edgeAlphaMax': int(edge)})
        # Rectangles select a common padded extent from every cell. Pixel data
        # remains untouched in the complete lossless atlas and source archive.
        crop = [max(0, min(c['bounds'][0] for c in cells) - 6),
                max(0, min(c['bounds'][1] for c in cells) - 6),
                min(min(c['w'] for c in cells), max(c['bounds'][2] for c in cells) + 6),
                min(min(c['h'] for c in cells), max(c['bounds'][3] for c in cells) + 6)]
        w, h = crop[2] - crop[0], crop[3] - crop[1]
        frames, hashes = [], []
        for c in cells:
            rect = (c['x'] + crop[0], c['y'] + crop[1], c['x'] + crop[2], c['y'] + crop[3])
            tile = np.array(im.crop(rect))
            measured = tile.copy()
            measured[measured[:, :, 3] <= 5] = 0
            hashes.append(hashlib.sha256(measured.tobytes()).hexdigest())
            frames.append({'x': rect[0], 'y': rect[1], 'w': w, 'h': h,
                           'offsetX': 0, 'offsetY': 0, 'durationMs': 25})
        assert len(set(hashes)) == 32, name + ': duplicate visible frames'
        output = ASSETS / (name + '.webp')
        im.save(output, 'WEBP', lossless=True, exact=True, method=6)
        assert Image.open(output).convert('RGBA').tobytes() == im.tobytes()
        clip = {'image': str(output.relative_to(ROOT)), 'sheet': [width, height], 'canvas': [w, h],
                'anchor': [0, h / 2] if record['mode'] == 'beam' else [w / 2, h - 5],
                'fit': 'stretch' if record['mode'] == 'beam' else 'height',
                'frames': frames, 'phases': {'sustain': {'start': 0, 'end': 32}}}
        manifest['clips'][name] = clip
        if record['mode'] == 'beam':
            manifest['bindings']['weekly:kizaru:light-flight'] = name
            manifest['bindings']['weekly:kizaru:chain-light'] = name
        else:
            manifest['bindings']['weekly:aokiji:frozen-shell'] = name
        report = {**record, 'source': str(source.relative_to(ROOT)), 'sourceSha256': sha(source),
                  'sourceBytes': source.stat().st_size, 'runtime': str(output.relative_to(ROOT)),
                  'runtimeSha256': sha(output), 'runtimeBytes': output.stat().st_size,
                  'rgbaIdentical': True, 'frameCount': 32, 'uniqueVisibleFrames': len(set(hashes)),
                  'sheet': [width, height], 'canvas': [w, h], 'commonCrop': crop,
                  'edgeAlphaMax': max(c['edgeAlphaMax'] for c in cells),
                  'measurementAlphaThreshold': 5, 'frames': cells,
                  'processing': 'No pixel editing, resizing or alpha cleanup. Original source and whole-atlas RGBA are preserved. Frame rectangles use one common padded crop; only alpha<=5 residual outside the crop is not drawn.'}
        (DOCS / (name + '.json')).write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
        canvas = Image.new('RGB', (1200, 400), '#101a2c')
        draw = ImageDraw.Draw(canvas)
        draw.text((15, 12), name + ' — representative frames', fill='#e9f3ff')
        for n, i in enumerate([0, 5, 10, 16, 23, 31]):
            f = frames[i]
            tile = im.crop((f['x'], f['y'], f['x'] + w, f['y'] + h))
            canvas.paste(tile, (n * 200 + (200 - w) // 2, 60), tile)
            draw.text((n * 200 + 90, 300), str(i + 1), fill='#d9e7ff')
        canvas.save(DOCS / (name + '-preview.png'))
        print(json.dumps({k: report[k] for k in ['id', 'sourceBytes', 'runtimeBytes', 'rgbaIdentical', 'uniqueVisibleFrames', 'edgeAlphaMax']}))
    (ASSETS / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')


if __name__ == '__main__':
    main()
