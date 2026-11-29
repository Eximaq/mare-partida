"""Register the eight v18 trouser fabrics on the actual sixteen-frame side walk.

This is a coordinate atlas, not new artwork. The existing open source frame
supplies each leg independently, as in register_blade_trousers.py. The native
renderer retains the current waistband, the separate hanging panels, the body,
and the attachment identities used by the position editor.
"""
import gzip
import hashlib
import io
import json
import sys
import zipfile
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RUNTIME = ROOT / 'player-rework-native-hd.js'
IDS = (133, 140, 147, 154, 161, 168, 175, 182)
# Measured on lower-redrawn, at physical density four. Each row records the
# near/far ankle, shaft reference, and upper-thigh reference. The declared rig
# joints are static placeholders and are deliberately not used as evidence.
LANDMARKS = (
    (414, 416, 340, 340, 300, 300),
    (414, 418, 340, 340, 300, 300),
    (405, 418, 340, 340, 300, 300),
    (397, 418, 340, 340, 300, 300),
    (385, 418, 338, 340, 300, 300),
    (418, 385, 340, 322, 300, 290),
    (418, 400, 340, 334, 300, 297),
    (418, 412, 340, 340, 300, 300),
    (418, 418, 340, 340, 300, 300),
    (397, 418, 340, 340, 300, 300),
    (374, 418, 338, 340, 300, 300),
    (418, 377, 340, 318, 300, 288),
    (418, 385, 340, 321, 300, 290),
    (418, 405, 340, 334, 300, 297),
    (418, 414, 340, 340, 300, 300),
    (416, 416, 340, 340, 300, 300),
)


def index(folder):
    p = folder / 'index.json'
    return json.loads(p.read_bytes() if p.exists() else gzip.decompress(Path(str(p) + '.gz').read_bytes()))


def generate():
    import numpy as np
    from PIL import Image

    base = ROOT / 'tools/rework-base-hd'
    outfits = ROOT / 'tools/rework-modular-outfits-hd'
    stores = {bank: json.loads((bank / 'archives/archive-index.json').read_bytes())['sources']
              for bank in (base, outfits)}

    @lru_cache(maxsize=40)
    def original(key):
        bank = next(b for b, rows in stores.items() if key in rows)
        row = stores[bank][key]
        with zipfile.ZipFile(bank / 'archives' / row['archive']) as archive:
            data = archive.read(row['path'])
        if hashlib.sha256(data).hexdigest() != key:
            raise ValueError('Changed walking source ' + key)
        im = Image.open(io.BytesIO(data)).convert('RGBA')
        if im.size != (512, 512):
            raise ValueError('Unexpected physical walking frame')
        return np.asarray(im)

    def spans(mask, y):
        runs = np.flatnonzero(np.diff(np.r_[False, mask[int(np.clip(round(y), 0, 511))], False])).reshape(-1, 2)
        runs = sorted((r for r in runs if r[1]-r[0] >= 5), key=lambda r: r[1]-r[0], reverse=True)[:2]
        if not runs:
            raise ValueError('Missing measured leg at ' + str(y))
        if len(runs) == 2:
            return np.array(sorted(runs, key=lambda r: r[0]), dtype=float)
        a, b = runs[0]
        return np.array([[a, (a+b)/2], [(a+b)/2, b]])

    def geometry(mask):
        # Interpolate measured sections rather than following each paint tick:
        # a gold seam must not acquire the small jagged edges of the skin mask.
        levels = np.array([280, 300, 320, 340, 360, 380, 400, 420], dtype=float)
        measured = np.array([np.median([spans(mask, y+d) for d in (-2, -1, 0, 1, 2)], axis=0) for y in levels])
        return lambda y: np.array([[np.interp(y, levels, measured[:, j, k]) for k in range(2)] for j in range(2)])

    receiver = next(r for r in index(base)['records'] if r['id'] == 'v7-male-walk-drawn-east-east')
    pack = receiver['pack']
    d = pack['directions']['east']
    lower = next(l for l in d['layers'] if l['id'] == 'lower-redrawn')
    if (pack['frame'] != dict(width=128, height=128) or pack['density'] != 4 or
            pack['pivot'] != dict(x=64, y=112) or d['clip'] != dict(frames=16, fps=16, loop=True) or
            lower['binding'] != dict(kind='fixed') or len(lower['frames']) != 16):
        raise ValueError('Changed receiving walk')
    records = {r['id']: r for r in index(outfits)['records']}
    atlas = dict(receiver=receiver['id'], body=lower['frames'], preserveUntil=272, start=288, rows={}, materials=[])
    targets = [geometry(original(key)[:, :, 3] > 80) for key in lower['frames']]
    for direction in ('east', 'west'):
        donor = records[f'male-pants133-walk-{direction}-source-v18-candidate']
        background = next(l for l in donor['pack']['directions'][direction]['layers'] if l['id'] == 'clothed018-visible-background')
        mask = original(background['frames'][0])[:, :, 3] > 80
        if direction == 'west':
            mask = mask[:, ::-1]
        source = geometry(mask)
        track = []
        for target, points in zip(targets, LANDMARKS, strict=True):
            phase = []
            for y in range(atlas['start'], 418):
                dest = target(y)
                midpoint = (dest[0, 1]+dest[1, 0])/2
                row = []
                for side in (0, 1):
                    sy = float(np.interp(y, [260, points[4+side], points[2+side], points[side]],
                                         [260, 300, 340, (416.5, 426.5)[side]]))
                    origin = source(sy)
                    center = np.mean(origin[side])
                    destination = np.mean(dest[side])
                    ratio = max(1.0, (dest[side, 1]-dest[side, 0])/(origin[side, 1]-origin[side, 0]))
                    blend = min(1, (y-atlas['start'])/24)
                    shift = (destination-center)*blend
                    ratio = 1+(ratio-1)*blend
                    # Inverse nearest-neighbor lookup, with explicit source-leg
                    # ownership so extrapolation cannot duplicate the other leg.
                    row.extend([round(sy), round(1/ratio, 8), round(center+(0.5-center-shift)/ratio, 8),
                                round((origin[0, 1]+origin[1, 0])/2, 8)])
                phase.append(row+[round(midpoint, 8)])
            track.append(phase)
        atlas['rows'][direction] = track
        for item in IDS:
            name = donor['id'] if item == 133 else f'frozen-male-pants{item}-{direction}-walk-v47'
            r = records[name]
            od = r['pack']['directions'][direction]
            cloth = next(l for l in od['layers'] if l['id'] == f'pants{item}-visible-cloth-only')
            original_body = next(l for l in od['layers'] if l['id'] == 'clothed018-visible-background')
            if (r['body'] != 'male' or r['equipment']['pants'] != item or
                    cloth['binding'] != dict(kind='fixed') or cloth['slot'] != 'pants' or
                    len(cloth['frames']) != 16 or original_body['frames'] != background['frames']):
                raise ValueError('Unregistered independent walking cloth ' + name)
            material = dict(item=item, direction=direction, record=name, frames=cloth['frames'])
            if item == 168:
                # This material was cut around its independent hanging panel.
                # Its white trouser edge is narrower than the v18 body used by
                # the other seven fabrics. A local far-thigh allowance keeps
                # those extraction gaps outside the receiving raised knee.
                material['farAllowance'] = .28
            atlas['materials'].append(material)
    return atlas


if __name__ == '__main__':
    marker = ' const walkingTrouserRegistration='
    content = RUNTIME.read_text(encoding='utf8')
    start = content.index(marker)+len(marker)
    old, _ = json.JSONDecoder().raw_decode(content[start:])
    new = generate()
    if '--verify' in sys.argv:
        if old != new:
            raise ValueError('Stale measured walking trouser registration')
        print('Verified eight original trouser fabrics on sixteen side-walk phases')
    elif '--write' in sys.argv:
        _, length = json.JSONDecoder().raw_decode(content[start:])
        RUNTIME.write_text(content[:start]+json.dumps(new, separators=(',', ':'))+content[start+length:], encoding='utf8')
        print('Registered eight original trouser fabrics; PNGs and position identities unchanged')
    else:
        raise SystemExit('Use --verify or --write')
