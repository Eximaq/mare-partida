#!/usr/bin/env python3
"""Export the approved UI icon masters as smaller, pixel-exact WebP files.

The checked-in manifest is the explicit scope. PNG files remain editing masters;
this tool does not select backgrounds, alter artwork, or update UI consumers.
Run with --check to validate every recorded source and delivered image.
"""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
from io import BytesIO
import json
from pathlib import Path

from PIL import Image, features


ROOT = Path(__file__).resolve().parent.parent
MANIFEST = Path('assets/ui/icon-formats/manifest.json')


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def git_blob(data: bytes) -> str:
    return hashlib.sha1(b'blob ' + str(len(data)).encode() + b'\0' + data).hexdigest()


def relative_path(root: Path, value: str, suffix: str) -> Path:
    path = Path(value)
    icon_roots = ('assets/ui/', 'assets/haki/mastery/', 'assets/akuma/', 'assets/skins/visual-completo/')
    if (path.is_absolute() or '..' in path.parts
            or not value.startswith(icon_roots) or path.suffix != suffix):
        raise ValueError(f'Invalid icon path: {value}')
    return root / path


def read_source(root: Path, entry: dict) -> tuple[bytes, Image.Image, dict]:
    source = relative_path(root, entry['source'], '.png')
    data = source.read_bytes()
    if git_blob(data) != entry['sourceGitBlob']:
        raise ValueError(f'Source differs from the approved master: {entry["source"]}')
    with Image.open(BytesIO(data)) as image:
        if image.format != 'PNG' or getattr(image, 'n_frames', 1) != 1:
            raise ValueError(f'Expected a static PNG master: {entry["source"]}')
        rgba = image.convert('RGBA')
        metadata = {'icc_profile': image.info['icc_profile']} if image.info.get('icc_profile') else {}
    return data, rgba, metadata


def encode(root: Path, entry: dict) -> tuple[dict, bytes | None]:
    original, rgba, metadata = read_source(root, entry)
    output = BytesIO()
    rgba.save(output, format='WEBP', lossless=True, exact=True, method=6, **metadata)
    encoded = output.getvalue()
    with Image.open(BytesIO(encoded)) as image:
        decoded = image.convert('RGBA')
    if decoded.size != rgba.size or decoded.tobytes() != rgba.tobytes():
        raise ValueError(f'WebP pixels differ from the master: {entry["source"]}')
    target = str(Path(entry['source']).with_suffix('.webp'))
    smaller = len(encoded) < len(original)
    record = {
        'source': entry['source'],
        'sourceGitBlob': entry['sourceGitBlob'],
        'sourceSha256': digest(original),
        'sourceBytes': len(original),
        'width': rgba.width,
        'height': rgba.height,
        'rgbaSha256': digest(rgba.tobytes()),
        'runtime': target if smaller else entry['source'],
        'runtimeBytes': len(encoded) if smaller else len(original),
        'runtimeSha256': digest(encoded) if smaller else digest(original),
        'status': 'lossless-webp' if smaller else 'png-smaller-than-lossless-webp',
    }
    if not smaller:
        record['candidateWebpBytes'] = len(encoded)
    return record, encoded if smaller else None


def verify(root: Path, entry: dict) -> None:
    original, rgba, _ = read_source(root, entry)
    if (entry['sourceSha256'] != digest(original)
            or entry['sourceBytes'] != len(original)
            or entry['width'] != rgba.width or entry['height'] != rgba.height
            or entry['rgbaSha256'] != digest(rgba.tobytes())):
        raise ValueError(f'Source metadata differs: {entry["source"]}')
    webp = entry['status'] == 'lossless-webp'
    expected = str(Path(entry['source']).with_suffix('.webp')) if webp else entry['source']
    if entry['runtime'] != expected:
        raise ValueError(f'Unexpected runtime path: {entry["runtime"]}')
    runtime = relative_path(root, entry['runtime'], '.webp' if webp else '.png').read_bytes()
    if len(runtime) != entry['runtimeBytes'] or digest(runtime) != entry['runtimeSha256']:
        raise ValueError(f'Runtime bytes differ: {entry["runtime"]}')
    if webp and len(runtime) >= len(original):
        raise ValueError(f'WebP does not save bytes: {entry["runtime"]}')
    with Image.open(BytesIO(runtime)) as image:
        expected_format = 'WEBP' if webp else 'PNG'
        if image.format != expected_format or getattr(image, 'n_frames', 1) != 1:
            raise ValueError(f'Unexpected runtime image format: {entry["runtime"]}')
        decoded = image.convert('RGBA')
    if decoded.size != rgba.size or decoded.tobytes() != rgba.tobytes():
        raise ValueError(f'Runtime pixels differ: {entry["runtime"]}')


def totals(entries: list[dict]) -> dict:
    source_bytes = sum(entry['sourceBytes'] for entry in entries)
    runtime_bytes = sum(entry['runtimeBytes'] for entry in entries)
    return {
        'files': len(entries),
        'webpFiles': sum(entry['status'] == 'lossless-webp' for entry in entries),
        'pngExceptions': sum(entry['status'] != 'lossless-webp' for entry in entries),
        'sourceBytes': source_bytes,
        'runtimeBytes': runtime_bytes,
        'savedBytes': source_bytes - runtime_bytes,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Validate existing outputs without rewriting them')
    args = parser.parse_args()
    if not features.check('webp'):
        raise SystemExit('Pillow must include WebP support.')
    path = ROOT / MANIFEST
    manifest = json.loads(path.read_text(encoding='utf-8'))
    entries = manifest['entries']
    sources = [entry['source'] for entry in entries]
    if not sources or sources != sorted(set(sources)):
        raise SystemExit('The icon source list must be nonempty, sorted, and unique.')
    if args.check:
        with ThreadPoolExecutor(max_workers=4) as pool:
            list(pool.map(lambda entry: verify(ROOT, entry), entries))
        if manifest.get('totals') != totals(entries):
            raise SystemExit('Manifest totals differ from its entries.')
    else:
        with ThreadPoolExecutor(max_workers=4) as pool:
            generated = list(pool.map(lambda entry: encode(ROOT, entry), entries))
        for record, data in generated:
            if data is not None:
                (ROOT / record['runtime']).write_bytes(data)
        entries = [record for record, _ in generated]
        manifest['entries'] = entries
        manifest['totals'] = totals(entries)
        path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({'verified': args.check, **totals(entries)}, ensure_ascii=False))


if __name__ == '__main__':
    main()
