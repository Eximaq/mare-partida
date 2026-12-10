#!/usr/bin/env python3
"""Re-export approved sanctuary textures without changing source pixels or runtime geometry."""
from __future__ import annotations
import hashlib
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'art-source/regional-guardians-arena/santuario-dos-poneglyphs-original.png'
OUT = ROOT / 'assets/regional-guardians-arena'


def record(path):
    raw = path.read_bytes()
    with Image.open(path) as image:
        return {'path': path.relative_to(ROOT).as_posix(), 'width': image.width,
                'height': image.height, 'bytes': len(raw),
                'sha256': hashlib.sha256(raw).hexdigest()}


def main():
    original_hash = hashlib.sha256(SOURCE.read_bytes()).hexdigest()
    OUT.mkdir(parents=True, exist_ok=True)
    with Image.open(SOURCE) as opened:
        source = opened.convert('RGB')
    if source.width * 3 != source.height * 4:
        raise ValueError('Expected a 4:3 map; never stretch the map to fit')
    path = SOURCE.parent / 'santuario-dos-poneglyphs-lossless.webp'
    source.save(path, format='WEBP', lossless=True, exact=True, method=6)
    with Image.open(path) as encoded:
        if source.tobytes() != encoded.convert('RGB').tobytes():
            raise ValueError('Optimized map must preserve every source RGB pixel')
    if hashlib.sha256(SOURCE.read_bytes()).hexdigest() != original_hash:
        raise ValueError('Original was modified')
    # Square tiles fit the existing world axes without resizing source pixels.
    # Native 362 px tiles map to 384 world units, each divisible by nav cell 16.
    if source.size != (1448, 1086):
        raise ValueError('Revisit tile/world coordinates if the master size changes')
    tiles = []
    reconstruction = Image.new('RGB', source.size)
    for row in range(3):
        for column in range(4):
            x, y = column * 362, row * 362
            tile_path = OUT / f'floor-{row}-{column}.webp'
            source.crop((x,y,x+362,y+362)).save(tile_path,format='WEBP',lossless=True,exact=True,method=6)
            with Image.open(tile_path) as tile:
                reconstruction.paste(tile.convert('RGB'),(x,y))
            tiles.append({**record(tile_path),'sourceX':x,'sourceY':y,
                          'worldX':column*384,'worldY':row*384,
                          'worldWidth':384,'worldHeight':384})
    if reconstruction.tobytes() != source.tobytes():
        raise ValueError('Tiled map must reconstruct every original RGB pixel')
    manifest = {
        'schemaVersion': 1,
        'id': 'regional-guardians-sanctuary',
        'name': 'Santuário dos Poneglyphs',
        'event': 'Crônicas do Século Perdido',
        'status': 'approved-integrated', 'approved': True,
        'productionEnabled': True, 'runtimeRegistered': True,
        'runtimeMapId': 'santuario-poneglyphs',
        'approval': {'date':'2026-12-10', 'source':'Explicit owner approval to integrate artwork and map in PR #505'},
        'original': record(SOURCE), 'optimized': record(path),
        'sourceAvailability': {'originalAndWholeMap':'delivery-archive',
                               'archive':'kaizoku_poneglyphs_guardioes_e_arena.zip',
                               'repositoryContains':'12 lossless texture tiles and manifest'},
        'tiles': tiles,
        'tileLayout': {'columns':4,'rows':3,'sourceTileSize':362,
                       'worldTileSize':384,'bytes':sum(tile['bytes'] for tile in tiles)},
        'tileReconstructionPixelParity': True,
        'losslessPixelParity': True,
        'art': {'camera': 'three-quarter overhead, no horizon',
                'filtering': 'nearest-neighbor', 'bakedActors': False,
                'bakedUI': False, 'bakedText': False,
                'layer': 'Approved static floor tiles; navigation supplied by chronicles-world.js'},
        'layoutProposal': {
            'status': 'runtime-geometry',
            'worldWidth': 1536, 'worldHeight': 1152, 'navigationCell': 16,
            'actorRadiusReference': 14,
            'combatFloorPolygon': [[240,272],[1296,272],[1424,352],[1424,736],
                                   [1264,896],[272,896],[112,752],[112,352]],
            'southBridgeRectangle': {'x':672,'y':880,'width':192,'height':272},
            'guardianFeet': {'x':768,'y':480},
            'partyFeet': [{'x':640,'y':832},{'x':736,'y':832},
                          {'x':832,'y':832},{'x':928,'y':832}],
            'returnPoint': {'x':768,'y':1072},
            'integrationNote': 'Runtime navigation uses this polygon and bridge through chronicles-world.js, shared by authoritative server and client.'
        },
        'references': {'pullRequest':505, 'referenceCommit':'1ca2b7f3a09a51a9ce14e2b4751429134b0981b3',
                       'currentMaps':['arena-espadachins','dressrosa-colosseum'],
                       'prompts':'art-source/regional-guardians-arena/art-direction.json'},
    }
    (OUT / 'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n','utf-8')
    print(json.dumps({'map':manifest['name'],'original':manifest['original'],
                      'optimized':manifest['optimized'],'pixelParity':True},ensure_ascii=False))


if __name__ == '__main__':
    main()
