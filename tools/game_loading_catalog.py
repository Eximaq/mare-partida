"""Index the public game payload and coalesce small objects for first installation."""
from collections import Counter, defaultdict
import hashlib
import json
import struct
import subprocess
import zipfile
from pathlib import Path

TYPES = {'.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg',
         '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.gif': 'image/gif',
         '.json': 'application/json', '.zip': 'application/zip', '.js': 'text/javascript',
         '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav',
         '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf'}
# Only production roots emitted by build_pages, never editor trees from --include-reviews.
ROOTS = ('assets', 'icones_menu_pirata', 'tools/paper-doll-96-v3', 'tools/rework-accessories',
         'tools/rework-weapons', 'tools/rework-outfits', 'tools/rework-base-hd',
         'tools/rework-weapon-layers-hd', 'tools/rework-modular-outfits-hd',
         'tools/rework-female-north-rig', 'tools/rework-female-profile-rig',
         'tools/rework-female-dagger-p22', 'tools/rework-firearm113-coat', 'tools/rework-sword0-checkpoint',
         'tools/rework-combat-wardrobe', 'tools/rework-female-dagger-wardrobe',
         'tools/rework-female-shared-base')


PAGES_EXTERNAL_ROOTS = (
    'assets/ui/items-hd/medalha-de-transferencia.png',
    'assets/ui/boss-dungeons/portraits/',
    'assets/ui/profession-daily/scenes/',
    'assets/skins/visual-completo/luffy/atlases/',
    'assets/skins/visual-completo/coby/atlases/',
    'assets/skins/visual-completo/zoro/sources/',
    'assets/sprites-combat-v2/', 'assets/akuma/reworks/', 'assets/weekly-boss/admirals/',
    'assets/skypiea/living-sky/',
    'assets/kingdom-war/bastion/',
    'tools/rework-accessories/assets/',
    'tools/rework-base-hd/archives/', 'tools/rework-weapon-layers-hd/archives/',
    'tools/rework-modular-outfits-hd/archives/', 'tools/rework-female-shared-base/archives/',
)
# These result images are requested only after combat, outside the installation
# catalogue. Keep metadata and any future files local unless explicitly listed.
PAGES_ON_DEMAND_ROOTS = ('assets/ui/pvp-results/',)
PAGES_ON_DEMAND_FILES = tuple(PAGES_ON_DEMAND_ROOTS[0] + name for name in (
    'victory.gif', 'victory.png', 'defeat.gif', 'defeat.png',
))
PAGES_BUDGET = 950_000_000  # Leave room below the 1 GB limit for tar headers.
EXTERNAL_TYPES = ('.png', '.webp', '.jpg', '.jpeg', '.gif', '.zip')


def external_asset(path, roots):
    # These hash-named pages are produced during the build. They do not exist
    # in the pinned source commit and must remain on the publication host.
    if path.startswith('assets/sprites-combat-v2/packed/'):
        return False
    return path.startswith(roots) and path.lower().endswith(EXTERNAL_TYPES)


HD_ROOTS = {'tools/rework-base-hd', 'tools/rework-weapon-layers-hd', 'tools/rework-modular-outfits-hd'}


def hd_patches(root, units):
    """Ship only missing bytes when another installed archive contains identical ZIP payloads."""
    sources = defaultdict(list)
    blocks = {}
    for index, (path, _, _) in enumerate(units):
        if not path.endswith('.zip') or '/'.join(path.split('/')[:2]) not in HD_ROOTS:
            continue
        entries = blocks[index] = []
        with (root / path).open('rb') as stream, zipfile.ZipFile(stream) as archive:
            for info in sorted(archive.infolist(), key=lambda entry: entry.header_offset):
                if info.compress_size < 1024:
                    continue
                stream.seek(info.header_offset + 26)
                name, extra = struct.unpack('<HH', stream.read(4))
                offset = info.header_offset + 30 + name + extra
                stream.seek(offset)
                key = hashlib.sha256(stream.read(info.compress_size)).digest()
                entries.append((offset, info.compress_size, key))
                sources[key].append((index, offset))

    # Keep original ZIP URLs for direct consumers. Limit additional Pages storage,
    # spending it on archives with the largest proportion of reusable bytes first.
    budget = 5 * 1024 * 1024
    patches, pinned = {}, set()
    def reuse_ratio(index):
        return sum(size for _, size, key in blocks[index] if len(sources[key]) > 1) / units[index][1]

    digest_counts = Counter(unit[2] for unit in units)
    for index in sorted(blocks, key=reuse_ratio, reverse=True):
        path, size, digest = units[index]
        if index in pinned or digest_counts[digest] > 1:
            continue
        spans = []
        for offset, count, key in blocks[index]:
            choices = [(i, start) for i, start in sources[key]
                       if (i == index and start < offset) or (i != index and units[i][2] not in patches
                                                              and units[i][2] != digest)]
            if choices:
                provider, start = min(choices, key=lambda ref: (ref[0] != index, ref[0] not in pinned, ref))
                spans.append([offset, provider, start, count])
        saved = sum(span[3] for span in spans)
        if saved < 64 * 1024 or size - saved > budget:
            continue
        data = (root / path).read_bytes()
        literal = bytearray()
        cursor = 0
        for offset, provider, _, count in spans:
            literal.extend(data[cursor:offset])
            cursor = offset + count
            if provider != index:
                pinned.add(provider)
        literal.extend(data[cursor:])
        patch = 'loading-packs/' + hashlib.sha256(literal).hexdigest()[:24] + '.delta'
        (root / patch).write_bytes(literal)
        patches[digest] = [patch, len(literal), spans]
        budget -= len(literal)
    return patches


def build_catalog(root, compatibility_files=None, extra_files=(), roots=ROOTS, external_roots=()):
    units, files, batch = [], {}, bytearray()
    pack_dir = root / 'loading-packs'
    pack_dir.mkdir(exist_ok=True)
    # Both builds retain the original files. Reserve Pages headroom for the
    # event/Coliseum art and content index by limiting duplicated small files.
    budget = (1 if external_roots else 36) * 1024 * 1024
    def flush():
        if batch:
            digest = hashlib.sha256(batch).hexdigest()
            target = pack_dir / (digest[:24] + '.bin')
            target.write_bytes(batch)
            units.append([target.relative_to(root).as_posix(), len(batch), digest])
            batch.clear()

    paths = sorted({f for prefix in roots for f in (root / prefix).rglob('*')
                    if f.is_file() and f.suffix.lower() in TYPES})
    paths.extend(root / path for path in extra_files)
    if roots == ROOTS and (root / 'journal-feed.json').exists():
        paths.append(root / 'journal-feed.json')
    # Arena and league-only frames stay available by URL, outside the first
    # installation payload. Apply after extra_files in every build variant.
    coliseu_on_demand = ('assets/dressrosa-colosseum/', 'assets/ui/coliseu/', 'assets/ui/pvp-results/')
    paths = [f for f in paths if not f.relative_to(root).as_posix().startswith(coliseu_on_demand)]
    # Spend the small-file budget on the smallest files first to avoid thousands
    # of HTTP requests without duplicating large archives in the Pages export.
    small = set()
    for f in sorted(paths, key=lambda item: (item.stat().st_size, item)):
        relative = f.relative_to(root).as_posix()
        # Optional scenes and creature textures remain independent units. A boot
        # icon or a packed atlas must not pull cold legacy creature sheets into
        # its transfer simply because both files are small.
        if relative.startswith(('assets/world-living/', 'assets/ui/items-approved/',
                                'assets/sprites-combat-v2/')) or external_asset(relative, external_roots):
            continue
        size = f.stat().st_size
        if size > 48 * 1024 or size > budget:
            break
        if size:
            small.add(f)
            budget -= size
    for f in paths:
        path = f.relative_to(root).as_posix()
        if compatibility_files is not None and path.startswith('tools/paper-doll-96-v3/'):
            if path.split('/', 2)[2] not in compatibility_files:
                continue
        data = f.read_bytes()
        size = len(data)
        mime = TYPES[f.suffix.lower()]
        if f in small:
            if len(batch) + size > 1024 * 1024:
                flush()
            files[path] = [len(units), len(batch), size, mime]
            batch.extend(data)
        else:
            # Direct files are appended after all packs to keep pending pack indices stable.
            files[path] = [None, 0, size, mime, hashlib.sha256(data).hexdigest()]
    flush()
    for path, entry in files.items():
        if entry[0] is None:
            entry[0] = len(units)
            units.append([path, entry[2], entry.pop()])
    return {'units': units, 'files': files, 'patches': hd_patches(root, units)}


def split_pages_assets(root, manifest, revision):
    """Leave committed originals in Git and publish their immutable revision."""
    remote_roots = (*PAGES_EXTERNAL_ROOTS, *PAGES_ON_DEMAND_ROOTS)
    subprocess.run(['git', 'diff', '--quiet', revision, '--', *remote_roots],
                   cwd=root.parent, check=True)
    tracked = set(subprocess.check_output([
        'git', 'ls-tree', '-r', '--name-only', '-z', revision, '--', *remote_roots,
    ], cwd=root.parent).decode('utf-8').split('\0'))
    external = [unit for unit in manifest['units'] if external_asset(unit[0], PAGES_EXTERNAL_ROOTS)]
    on_demand = [(path, (root / path).stat().st_size) for path in PAGES_ON_DEMAND_FILES
                 if (root / path).is_file()]
    if not external:
        raise ValueError('No external assets in the Pages catalogue')
    for path, *_ in [*external, *on_demand]:
        if path not in tracked:
            raise ValueError(f'Pages asset is absent from the source revision: {path}')
    total = sum(p.stat().st_size for p in root.rglob('*') if p.is_file())
    removed = sum(unit[1] for unit in external) + sum(size for _, size in on_demand)
    if total - removed > PAGES_BUDGET:
        raise ValueError(f'Compact Pages site exceeds {PAGES_BUDGET} bytes: {total - removed}')
    for unit in external:
        (root / unit[0]).unlink()
        unit.append(True)
    for path, _ in on_demand:
        (root / path).unlink()
    manifest['assetBase'] = f'https://raw.githubusercontent.com/Eximaq/mare-partida/{revision}/'
    print(f'Pages: {total - removed:,} local bytes; {removed:,} original bytes on demand')


def write_catalog(root, compatibility_files, extra_files, renderer_fixture=False, pages_asset_ref=None,
                  *, lossless_images=False):
    # Renderer suites intercept individual asset requests to exercise missing art and
    # fallback behavior. Run the same installer with a small, real fixture catalog.
    roots = ('assets/ui/loading',) if renderer_fixture else ROOTS
    manifest = build_catalog(root, compatibility_files, () if renderer_fixture else extra_files,
                             roots, PAGES_EXTERNAL_ROOTS if pages_asset_ref else ())
    if pages_asset_ref:
        split_pages_assets(root, manifest, pages_asset_ref)
    if lossless_images:
        from lossless_image_delivery import build_path_image_variants
        budget = None
        if pages_asset_ref:
            local_bytes = sum(p.stat().st_size for p in root.rglob('*') if p.is_file())
            index_bytes = len(json.dumps(manifest, separators=(',', ':')).encode())
            budget = max(0, PAGES_BUDGET - local_bytes - index_bytes - 4096)
        variants = build_path_image_variants(root, root, manifest, byte_budget=budget)
        if variants:
            manifest['imageVariantsByPath'] = variants
        print(f'{len(variants)} lossless WebP variants for on-demand image requests')
    data = json.dumps(manifest, separators=(',', ':'), ensure_ascii=True).encode()
    if pages_asset_ref and lossless_images:
        total = len(data) + sum(p.stat().st_size for p in root.rglob('*') if p.is_file())
        if total > PAGES_BUDGET:
            raise ValueError(f'Compact Pages site with WebP variants exceeds {PAGES_BUDGET} bytes: {total}')
    filename = 'game-content-' + hashlib.sha256(data).hexdigest()[:24] + '.json'
    (root / filename).write_bytes(data)
    fixture_attribute = ' data-renderer-fixture' if renderer_fixture else ''
    pages_attribute = ' data-remote-game-assets' if pages_asset_ref else ''
    result_attribute = (f' data-pvp-result-assets="{manifest["assetBase"]}{PAGES_ON_DEMAND_ROOTS[0]}"'
                        if pages_asset_ref else '')
    pages = ['index.html', 'ui-preview.html']
    if pages_asset_ref:
        pages.append('bancada-hd.html')
    for name in pages:
        html = root / name
        html.write_text(html.read_text(encoding='utf-8').replace(
            '<html ', f'<html{fixture_attribute}{pages_attribute}{result_attribute} data-game-content="{filename}" ', 1), encoding='utf-8')
