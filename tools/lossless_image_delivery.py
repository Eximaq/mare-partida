"""Build verified, content-addressed WebP responses for published game PNGs."""
from collections import defaultdict
import hashlib
import io
import os
import tempfile
from threading import Lock
from concurrent.futures import ThreadPoolExecutor
from pathlib import PurePosixPath

from PIL import Image, features


# Multiple logical images can encode to the same immutable file.
_write_lock = Lock()


def write_variant(directory, data, digest):
    with _write_lock:
        return _write_variant(directory, data, digest)


def _write_variant(directory, data, digest):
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


def encode_png(data, name):
    """Return smaller bytes only when straight RGBA and browser alpha are exact."""
    size = len(data)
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
    return encoded.getvalue()


def encode(source, output, unit):
    name, size, expected = unit
    file = source / name
    if not file.is_file() or file.stat().st_size != size:
        return None
    data = file.read_bytes()
    if hashlib.sha256(data).hexdigest() != expected:
        return None
    payload = encode_png(data, name)
    if payload is None:
        return None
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


def local_path(name):
    """Manifest paths must remain relative to the published tree."""
    return (isinstance(name, str) and bool(name) and '\\' not in name and ':' not in name
            and not PurePosixPath(name).is_absolute()
            and '..' not in PurePosixPath(name).parts
            and PurePosixPath(name).as_posix() == name)


def verified_unit(source, unit):
    name, size, expected = unit
    file = source / name
    if not file.resolve().is_relative_to(source.resolve()):
        return None
    if not file.is_file() or file.stat().st_size != size:
        return None
    data = file.read_bytes()
    return data if hashlib.sha256(data).hexdigest() == expected else None


def build_path_image_variants(source, output, manifest, jobs=3, byte_budget=None):
    """Map each logical PNG path to its variant, including members of packs.

    A pack is verified once before extracting any selected member. The original
    units/files are unchanged, so byte readers, integrity and ranges keep their
    exact PNG response. Only selected, verified and smaller variants are written;
    the conservative budget also reserves their path-index metadata.
    """
    if not features.check('webp'):
        raise RuntimeError('Pillow with lossless WebP support is required')
    units = manifest['units']
    candidates = []
    for name, entry in manifest['files'].items():
        if not local_path(name) or not isinstance(entry, (list, tuple)) or len(entry) != 4:
            continue
        index, offset, size, mime = entry
        if (mime != 'image/png' or not name.lower().endswith('.png')
                or type(index) is not int or not 0 <= index < len(units)
                or type(offset) is not int or offset < 0
                or type(size) is not int or size < 33):
            continue
        unit = units[index]
        # External resources stay on their pinned host. The source unit must
        # identify local immutable bytes, not merely an unverified loose copy.
        if (len(unit) != 3 or not local_path(unit[0]) or type(unit[1]) is not int
                or unit[1] < offset + size or not isinstance(unit[2], str)
                or len(unit[2]) != 64 or any(char not in '0123456789abcdef' for char in unit[2])):
            continue
        standalone = offset == 0 and unit[:2] == [name, size]
        packed = unit[0].startswith('loading-packs/') and unit[0].endswith('.bin')
        if standalone or packed:
            candidates.append((name, index, offset, size))
    selected = defaultdict(list)
    # Under an explicit host budget, prioritize map/port imagery and then larger
    # PNGs. No file is encoded or written before it fits this reservation.
    candidates.sort(key=lambda item: (
        not item[0].startswith(('assets/lobby', 'prototypes/maps/')), -item[3], item[0]))
    for name, index, offset, size in candidates:
        cost = size + len(name.encode('utf-8')) + 256
        if byte_budget is not None:
            if cost > byte_budget:
                continue
            byte_budget -= cost
        selected[index].append((name, offset, size))

    def convert_group(group):
        index, entries = group
        data = verified_unit(source, units[index])
        if data is None:
            return []
        result = []
        for name, offset, size in entries:
            payload = encode_png(data[offset:offset+size], name)
            if payload is not None:
                digest = hashlib.sha256(payload).hexdigest()
                result.append((name, write_variant(output, payload, digest)))
        return result

    with ThreadPoolExecutor(max_workers=jobs) as pool:
        return dict(entry for group in pool.map(convert_group, selected.items()) for entry in group)
