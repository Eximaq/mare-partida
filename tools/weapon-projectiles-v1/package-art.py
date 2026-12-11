#!/usr/bin/env python3
"""Copy provenance sources, package exact lossless RGBA, and audit generated flight atlases.

This script never redraws source pixels. Source PNGs are preserved byte-for-byte.
Only lossless WebP serialization, grid-coordinate metadata and QA compositing occur.
"""
import argparse
import hashlib
import json
import math
import shutil
from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / 'assets/effects/weapon-projectiles-v1'
DOCS = ROOT / 'docs/weapon-projectiles-v1'
COLS, ROWS, FRAME_MS = 8, 4, 25

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def package(spec):
    style = spec['style']
    source = Path(spec['sourceFile'])
    archive = DOCS / 'art-sources' / (style + '.png')
    archive.parent.mkdir(parents=True, exist_ok=True)
    if source.resolve() != archive.resolve():
        shutil.copyfile(source, archive)
    im = Image.open(archive).convert('RGBA')
    w, h = im.size
    runtime = ASSETS / (style + '.webp')
    ASSETS.mkdir(parents=True, exist_ok=True)
    im.save(runtime, 'WEBP', lossless=True, exact=True, method=6)
    webp = Image.open(runtime).convert('RGBA')
    assert im.tobytes() == webp.tobytes(), style + ': WebP RGBA changed'
    cell_w, cell_h = math.ceil(w / COLS), math.ceil(h / ROWS)
    crop = spec.get('cellCrop')
    # Optional shared integer crop box in each source cell, only for beam canvas geometry.
    if crop:
        cw, ch = crop[2] - crop[0], crop[3] - crop[1]
    else:
        cw, ch = cell_w, cell_h
    frames = []
    audits = []
    normalized_hashes = []
    preview = Image.new('RGB', (cell_w*COLS, 4*cell_h+80), '#101a2c')
    pd = ImageDraw.Draw(preview)
    pd.text((12, 12), style + ' / source grid / alpha composited on dark / 32 x 25ms', fill='#ecf4ff')
    for row in range(ROWS):
        for col in range(COLS):
            x0, x1 = round(col*w/COLS), round((col+1)*w/COLS)
            y0, y1 = round(row*h/ROWS), round((row+1)*h/ROWS)
            if crop:
                x0, x1 = x0+crop[0], min(x0+crop[2], x1)
                y0, y1 = y0+crop[1], min(y0+crop[3], y1)
            tile = im.crop((x0,y0,x1,y1))
            arr = np.array(tile)
            alpha = arr[:,:,3]
            significant = alpha > 5
            ys, xs = np.where(significant)
            bbox = [int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1)] if xs.size else None
            padding = [bbox[0],bbox[1],tile.width-bbox[2],tile.height-bbox[3]] if bbox else None
            edge = np.concatenate([alpha[0,:],alpha[-1,:],alpha[:,0],alpha[:,-1]])
            ox, oy = (cw-tile.width)/2, (ch-tile.height)/2
            frames.append(dict(x=x0,y=y0,w=tile.width,h=tile.height,offsetX=ox,offsetY=oy,durationMs=FRAME_MS))
            # Normalize to identical canvas before hashing, ignoring only <=5 alpha for analysis.
            normalized = Image.new('RGBA',(cw,ch))
            normalized.paste(tile,(int(ox),int(oy)))
            na = np.array(normalized)
            na[na[:,:,3] <= 5] = 0
            normalized_hashes.append(hashlib.sha256(na.tobytes()).hexdigest())
            audits.append(dict(frame=len(frames)-1,bboxAlphaAbove5=bbox,paddingAlphaAbove5=padding,edgeAlphaMax=int(edge.max()),visiblePixels=int(significant.sum())))
            # QA only; never used as game art.
            preview.paste(tile,(col*cell_w,60+row*cell_h),tile)
    anchor = spec.get('anchor') or ([0, ch/2] if spec['mode']=='beam' else [round(cw*.75),ch/2])
    clip = dict(image=str(runtime.relative_to(ROOT)),sheet=[w,h],canvas=[cw,ch],anchor=anchor,frames=frames,fit='contain',phases={'sustain':{'start':0,'end':32}})
    manifest_file = ASSETS / 'manifest.json'
    manifest = json.loads(manifest_file.read_text()) if manifest_file.exists() else dict(version=1,clips={},bindings={})
    manifest['clips']['weapon-'+style+'-32'] = clip
    manifest['bindings']['weapon:'+style] = 'weapon-'+style+'-32'
    manifest_file.write_text(json.dumps(manifest,indent=2)+'\n')
    provenance = dict(style=style,weaponId=spec['weaponId'],weaponName=spec['weaponName'],mode=spec['mode'],
      generator='image_gen.imagegen built-in',generationSource=str(source),source=str(archive.relative_to(ROOT)),
      sourceSha256=digest(archive),sourceBytes=archive.stat().st_size,runtime=str(runtime.relative_to(ROOT)),
      runtimeSha256=digest(runtime),runtimeBytes=runtime.stat().st_size,sheet=[w,h],canvas=[cw,ch],anchor=anchor,
      frameCount=len(frames),uniqueVisibleFrameHashes=len(set(normalized_hashes)),rgbaIdentical=True,
      edgeAlphaMax=max(a['edgeAlphaMax'] for a in audits),
      minimumVisiblePadding=min(min(a['paddingAlphaAbove5']) for a in audits if a['paddingAlphaAbove5']),
      visiblePaddingThreshold=5,cellCrop=crop,checks=audits,frameHashes=normalized_hashes,
      status=spec.get('status','generated-packaged'),reference=spec.get('reference'),prompt=spec['prompt'],
      processing='Source PNG byte-for-byte copied. Whole source RGBA serialized as exact lossless WebP. No alpha cleanup, resizing, or redrawing. Grid frame rectangles and optional shared integer beam crop are metadata only.')
    (DOCS / ('art-'+style+'.json')).write_text(json.dumps(provenance,indent=2)+'\n')
    preview.save(DOCS / ('art-'+style+'-preview.png'))
    assert len(frames)==32
    assert len(set(normalized_hashes))==32, style+': repeated visible frame hash'
    return {k:provenance[k] for k in ['style','sheet','canvas','anchor','runtimeBytes','uniqueVisibleFrameHashes','rgbaIdentical','edgeAlphaMax','minimumVisiblePadding']}

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('spec',help='JSON list of generation metadata, paths and prompts')
    args=parser.parse_args()
    for spec in json.loads(Path(args.spec).read_text()):
        print(json.dumps(package(spec),ensure_ascii=False))
