"""Build optional, content-addressed WebP responses for standalone game images."""
import hashlib
import io
import os
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import PurePosixPath

from PIL import Image, features


def write_variant(directory, data, digest):
    name = 'loading-packs/images/' + digest + '.webp'
    target = directory / name
    if not target.exists() or hashlib.sha256(target.read_bytes()).hexdigest() != digest:
        target.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as handle:
            temporary = handle.name
            try:
                handle.write(data)
            except BaseException:
                handle.close()
                os.unlink(temporary)
                raise
        try:
            os.replace(temporary, target)
        finally:
            if os.path.exists(temporary):
                os.unlink(temporary)
    return [name, len(data), digest]


def encode(source, output, unit):
    name, size, expected = unit
    file = source / name
    if not file.is_file() or file.stat().st_size != size:
        return None
    data = file.read_bytes()
    if hashlib.sha256(data).hexdigest() != expected:
        return None
    # WebP cannot represent 16-bit channels, large dimensions, or every PNG
    # colour space. Never silently discard these or a frame of an APNG.
    if len(data) < 33 or data[:8] != b'\x89PNG\r\n\x1a\n' or data[24] > 8:
        return None
    start = 8
    while start + 12 <= len(data):
        length = int.from_bytes(data[start:start+4], 'big')
        if data[start+4:start+8] in (b'cICP', b'mDCV', b'cLLI', b'sBIT'):
            return None
        start += 12 + length
    with Image.open(io.BytesIO(data)) as original:
        if (original.n_frames != 1 or max(original.size) > 16383
                or original.width * original.height > 16_777_216
                or any(key in original.info for key in ('icc_profile', 'exif', 'chromaticity', 'cicp'))
                or original.info.get('gamma', 0.45455) != 0.45455
                or original.info.get('srgb', 0) != 0):
            return None
        pixels = original.convert('RGBA')
        # Some browser codecs round premultiplied colour differently at partial
        # alpha, even when both files decode to identical straight RGBA bytes.
        if any(pixels.getchannel('A').histogram()[1:255]):
            return None
        encoded = io.BytesIO()
        pixels.save(encoded, 'WEBP', lossless=True, exact=True, method=1)
        if size - encoded.tell() < max(512, size // 20):
            return None
        encoded.seek(0)
        with Image.open(encoded) as check:
            if check.size != pixels.size or check.convert('RGBA').tobytes() != pixels.tobytes():
                raise ValueError(f'Pixel mismatch in {name}')
    payload = encoded.getvalue()
    return expected, write_variant(output, payload, hashlib.sha256(payload).hexdigest())


def build_image_variants(source, output, manifest, jobs=3, byte_budget=None):
    if not features.check('webp'):
        raise RuntimeError('Pillow with lossless WebP support is required')
    candidates = {}
    for path, (index, offset, size, mime) in manifest['files'].items():
        unit = manifest['units'][index]
        # Keep packed icons together, external assets on their pinned host, and
        # source bytes available to fetch(), integrity checks and range requests.
        if (mime != 'image/png' or offset or size < 1024 or len(unit) != 3
                or unit[:2] != [path, size] or not path.startswith('assets/')
                or '..' in PurePosixPath(path).parts or '\\' in path or ':' in path):
            continue
        candidates.setdefault(unit[2], unit)
    selected = candidates.values()
    if byte_budget is not None:
        selected = []
        # Budget original sizes as an upper bound, plus space for the JSON
        # entry. Prefer the port on a space-constrained static host.
        for unit in sorted(candidates.values(), key=lambda u: (not u[0].startswith('assets/lobby'), u[1], u[0])):
            cost = unit[1] + 256
            if cost <= byte_budget:
                selected.append(unit)
                byte_budget -= cost
    with ThreadPoolExecutor(max_workers=jobs) as pool:
        return dict(result for result in pool.map(
            lambda unit: encode(source, output, unit), selected) if result)
