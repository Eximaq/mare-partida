"""Validate and publish the explicitly approved runtime image replacements.

Source masters stay in Git. Only paths listed by this manifest are retired from
the public export; unrelated PNGs and protected character skins are untouched.
"""
import hashlib
import json
import re
import shutil
from pathlib import PurePosixPath

MANIFEST_PATH = 'assets/runtime-image-formats/manifest.json'
PROTECTED_ROOTS = tuple('assets/skins/visual-completo/' + name + '/'
                        for name in ('luffy', 'coby', 'zoro'))


def _safe_path(value):
    if (not isinstance(value, str) or not value or '\\' in value or
            any(char in value for char in ('?', '#', '\0'))):
        raise ValueError(f'Invalid runtime image path: {value!r}')
    path = PurePosixPath(value)
    if path.is_absolute() or '..' in path.parts or path.as_posix() != value:
        raise ValueError(f'Invalid runtime image path: {value!r}')
    if value.startswith(PROTECTED_ROOTS):
        raise ValueError(f'Protected skin cannot be replaced: {value}')
    return value


def _verify(root, path, expected):
    if not isinstance(expected, str) or not re.fullmatch(r'[a-f0-9]{64}', expected):
        raise ValueError(f'Missing SHA-256 for runtime image: {path}')
    file = root / path
    if not file.is_file() or hashlib.sha256(file.read_bytes()).hexdigest() != expected:
        raise ValueError(f'Runtime image missing or outdated: {path}')


def load_runtime_images(root, *, verify_sources=False):
    """Read a strict mapping and verify delivered bytes before copying/indexing."""
    path = root / MANIFEST_PATH
    if not path.is_file():
        return []
    manifest = json.loads(path.read_text(encoding='utf-8'))
    if manifest.get('version') != 1 or not isinstance(manifest.get('entries'), list):
        raise ValueError('Invalid runtime image manifest version or entries')
    aliases = manifest.get('compatibilityAliases', [])
    if not isinstance(aliases, list):
        raise ValueError('Invalid runtime image compatibility aliases')
    entries, sources = [], set()
    for entry in [*manifest['entries'], *aliases]:
        if not isinstance(entry, dict):
            raise ValueError('Runtime image entry must be an object')
        source = _safe_path(entry.get('source'))
        runtime = _safe_path(entry.get('runtime'))
        if source in sources:
            raise ValueError(f'Duplicate runtime image source: {source}')
        sources.add(source)
        if PurePosixPath(runtime).suffix not in ('.webp', '.svg'):
            raise ValueError(f'Unsupported runtime image format: {runtime}')
        if source != runtime and PurePosixPath(source).suffix not in ('.png', '.gif'):
            raise ValueError(f'Only explicit PNG/GIF masters can be retired: {source}')
        if 'alias' in entry and type(entry['alias']) is not bool:
            raise ValueError(f'Invalid runtime image alias: {source}')
        if entry in aliases and entry.get('alias') is not True:
            raise ValueError(f'Compatibility alias must be explicit: {source}')
        _verify(root, runtime, entry.get('runtimeSha256'))
        if verify_sources and source != runtime and 'sourceSha256' in entry:
            # Catch changed art when a parallel PR later lands. Its conversion
            # must be regenerated instead of silently serving the prior pixels.
            _verify(root, source, entry['sourceSha256'])
        if 'preferred' in entry:
            preferred = _safe_path(entry['preferred'])
            if source != runtime or not runtime.endswith('.webp') or not preferred.endswith('.avif'):
                raise ValueError(f'AVIF requires an unchanged WebP fallback: {source}')
            _verify(root, preferred, entry.get('preferredSha256'))
        entries.append(entry)
    return entries


def retired_runtime_sources(entries):
    return {entry['source'] for entry in entries if entry['source'] != entry['runtime']}


def publish_runtime_images(source_root, output_root, entries=None):
    """Emit only explicit legacy aliases, using the new bytes even without a SW.

Hosts supporting _headers receive the actual MIME type for the few historical
PNG URLs. Existing security/cache headers are preserved verbatim.
"""
    entries = load_runtime_images(source_root, verify_sources=True) if entries is None else entries
    header_blocks = []
    for entry in entries:
        if not entry.get('alias') or entry['source'] == entry['runtime']:
            continue
        target = output_root / entry['source']
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source_root / entry['runtime'], target)
        mime = 'image/webp' if entry['runtime'].endswith('.webp') else 'image/svg+xml'
        header_blocks.append(f"/{entry['source']}\n  Content-Type: {mime}\n"
                             '  Cache-Control: public, max-age=0, must-revalidate\n')
    if header_blocks:
        headers = output_root / '_headers'
        existing = headers.read_text(encoding='utf-8') if headers.exists() else ''
        headers.write_text(existing.rstrip('\n') + '\n\n# Explicit runtime image compatibility aliases\n' +
                           '\n'.join(header_blocks), encoding='utf-8')
