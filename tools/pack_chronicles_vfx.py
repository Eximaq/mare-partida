#!/usr/bin/env python3
"""Validate imagegen receipts and pack unchanged RGBA atlases as lossless WebP.

Example: python tools/pack_chronicles_vfx.py --repo . --receipts /path/receipts.json
Receipts contain id, binding, sourcePath, prompt, attachment and nativeFacing.
This tool never resizes, redraws, removes a background, or synthesizes frames.
"""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image


def digest(data):
    return hashlib.sha256(data).hexdigest()


def pack(receipt, repo):
    ident = receipt['id']
    if not ident.startswith('chronicles-') or Path(ident).name != ident:
        raise ValueError('only chronicles-* assets may be packed')
    catalog_path = repo / 'docs/skills-remake-v4/bindings-required.json'
    if catalog_path.exists():
        catalog = json.loads(catalog_path.read_text())
        allowed = {entry['binding'] for entry in catalog['bindings']}
        if receipt['binding'] not in allowed:
            raise ValueError('unknown binding: ' + receipt['binding'])
    source = Path(receipt['sourcePath'])
    original = source.read_bytes()
    rgba = Image.open(source).convert('RGBA')
    pixels = np.asarray(rgba)
    width, height = rgba.size
    alpha = pixels[:, :, 3]
    if width < 80 or height < 40 or abs(width / height - 2) > .02:
        raise ValueError('source must have an 8x4 landscape grid')
    if alpha.min() != 0 or float((alpha == 0).mean()) < .01:
        raise ValueError('source background has insufficient true transparency')
    xb = [round(width * i / 8) for i in range(9)]
    yb = [round(height * i / 4) for i in range(5)]
    frames, hashes, relative_bounds, bad = [], [], [], []
    maximum = 0
    for index in range(32):
        row, col = divmod(index, 8)
        x, y, right, bottom = xb[col], yb[row], xb[col + 1], yb[row + 1]
        tile = pixels[y:bottom, x:right]
        a = tile[:, :, 3]
        edge = np.concatenate([a[:2].ravel(), a[-2:].ravel(), a[:, :2].ravel(), a[:, -2:].ravel()])
        edge_max = int(edge.max())
        maximum = max(maximum, edge_max)
        if edge_max > 16:
            bad.append({'index': index, 'maxAlpha': edge_max})
        yy, xx = np.where(a > 16)
        if not len(xx):
            raise ValueError(f'empty visible frame {index}')
        left, top, vr, vb = int(xx.min()), int(yy.min()), int(xx.max()) + 1, int(yy.max()) + 1
        visible = tile[top:vb, left:vr].copy()
        visible[visible[:, :, 3] <= 16] = 0
        hashes.append(digest(visible.tobytes()))
        fw, fh = right - x, bottom - y
        px, py = fw / 2, fh / 2
        relative_bounds.append((left - px, top - py, vr - px, vb - py))
        frames.append({'index': index, 'x': x, 'y': y, 'w': fw, 'h': fh,
                       'pivotX': px, 'pivotY': py, 'durationMs': 35, 'phase': 'sequence',
                       'visibleCoreBounds': {'x': left, 'y': top, 'w': vr - left, 'h': vb - top}})
    if bad:
        raise ValueError('visible core crosses frame boundary: ' + json.dumps(bad))
    if len(set(hashes)) != 32:
        raise ValueError('source has duplicated visible frames')
    padding = 8
    left = min(b[0] for b in relative_bounds)
    top = min(b[1] for b in relative_bounds)
    right = max(b[2] for b in relative_bounds)
    bottom = max(b[3] for b in relative_bounds)
    canvas = [right - left + padding * 2, bottom - top + padding * 2]
    attachment = receipt.get('attachment', 'center')
    anchor = [-left + padding, (bottom if attachment == 'ground' else 0) - top + padding]
    runtime_frames = []
    for frame in frames:
        ox = -left + padding - frame['pivotX']
        oy = -top + padding - frame['pivotY']
        if attachment == 'ground':
            frame['pivotY'] += bottom
        frame['logicalOffsetX'], frame['logicalOffsetY'] = ox, oy
        runtime_frames.append({**{k: frame[k] for k in ['x', 'y', 'w', 'h', 'durationMs']},
                               'offsetX': ox, 'offsetY': oy})
    phases = {}
    if receipt['binding'].endswith(':amaru'):
        phases = {'intro': {'start': 0, 'end': 6}, 'sustain': {'start': 6, 'end': 26},
                  'outro': {'start': 26, 'end': 32}}
        for frame in frames:
            frame['phase'] = 'intro' if frame['index'] < 6 else 'sustain' if frame['index'] < 26 else 'outro'
    runtime_path = Path('assets/skills-remake-v4') / (ident + '.webp')
    target = repo / runtime_path
    target.parent.mkdir(parents=True, exist_ok=True)
    # exact=True preserves even RGB values beneath zero alpha.
    rgba.save(target, format='WEBP', lossless=True, quality=100, method=6, exact=True)
    if Image.open(target).convert('RGBA').tobytes() != rgba.tobytes():
        target.unlink()
        raise ValueError('WebP roundtrip changed RGBA pixels')
    webp = target.read_bytes()
    runtime_clip = {'image': runtime_path.as_posix(), 'sheet': [width, height],
                    'canvas': canvas, 'anchor': anchor, 'frames': runtime_frames,
                    'phases': phases, 'fit': 'contain'}
    metadata = {
        'version': 2, 'id': ident.replace('-', '_'), 'sequenceId': 'seq-' + digest(original)[:12],
        'canonicalAbilityIds': [receipt['binding']], 'image': source.name,
        'width': width, 'height': height, 'bytes': len(original), 'bytesPNG': len(original),
        'sha256': digest(original), 'grid': {'columns': 8, 'rows': 4, 'xBounds': xb, 'yBounds': yb,
            'sourceRects': 'explicit; original pixels unchanged'},
        'frameCount': 32, 'generatedFrames': 32, 'uniqueVisibleFrameHashes': len(set(hashes)),
        'duplicatedFrames': 0, 'syntheticTweenFrames': 0, 'visibleFrameHashes': hashes,
        'frames': frames, 'logicalCanvas': {'width': canvas[0], 'height': canvas[1],
            'pivotX': anchor[0], 'pivotY': anchor[1], 'padding': padding,
            'basis': 'fixed union of alpha>16 bounds relative to cell center; no pixel edits'},
        'attachment': attachment, 'nativeFacing': receipt.get('nativeFacing', 'east'),
        'anchorBasis': 'fixed bottom of visible alpha>16 union' if attachment == 'ground' else 'fixed geometric cell center',
        'authoringDurationMs': 1120, 'phases': phases, 'loop': False, 'fit': 'contain',
        'constraints': {'id': receipt['binding'], 'description': receipt.get('subject', '')},
        'origin': {'tool': 'image_gen.imagegen', 'newArtwork': True,
            'originalFilename': source.name, 'prompt': receipt['prompt'],
            'revision': receipt.get('revision', 'v1'),
            'sourceReferences': receipt.get('sourceReferences', []),
            'requestedFrames': 32, 'requestedGrid': [8, 4], 'transparentBackground': True},
        'validation': {'maxBoundaryAlpha': maximum, 'boundaryWidthPixels': 2,
            'visibleCoreThreshold': 16, 'coreCutByFrameBoundary': False, 'badBoundaries': [],
            'visibleHashesDistinct': True, 'playbackInGameTested': False,
            'zeroAlphaPixelRatio': float((alpha == 0).mean())},
        'combatTiming': 'authoring preview only; runtime uses authoritative original combat clocks',
        'runtimeImage': runtime_path.as_posix(), 'runtimeBytes': len(webp),
        'runtimeSha256': digest(webp), 'encoding': 'WebP lossless exact RGBA',
        'rgbaRoundtripExact': True, 'runtimeClip': runtime_clip,
    }
    output = repo / 'docs/skills-remake-v4/sources' / (ident + '.json')
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + '\n')
    return {'id': ident, 'image': str(target), 'metadata': str(output), 'bytes': len(webp),
            'maxBoundaryAlpha': maximum, 'uniqueFrames': len(set(hashes))}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo', type=Path, default=Path('.'))
    parser.add_argument('--receipts', type=Path, nargs='+', required=True)
    parser.add_argument('--skip-rejected', action='store_true')
    parser.add_argument('--report', type=Path)
    args = parser.parse_args()
    receipts = {}
    for path in args.receipts:
        for receipt in json.loads(path.read_text()):
            receipts[receipt['id']] = receipt
    report = {'accepted': [], 'rejected': []}
    for ident, receipt in receipts.items():
        try:
            result = pack(receipt, args.repo)
            report['accepted'].append(result)
            print(json.dumps(result))
        except (ValueError, OSError, KeyError) as error:
            result = {'id': ident, 'error': str(error)}
            report['rejected'].append(result)
            print(json.dumps(result))
    if args.report:
        args.report.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    return 1 if report['rejected'] and not args.skip_rejected else 0


if __name__ == '__main__':
    raise SystemExit(main())
