"""Index the public game payload and coalesce small objects for first installation."""
import hashlib
import json
import subprocess
from pathlib import Path
from runtime_image_delivery import load_runtime_images, retired_runtime_sources

TYPES = {'.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif', '.jpg': 'image/jpeg',
         '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.gif': 'image/gif',
         '.json': 'application/json', '.zip': 'application/zip', '.js': 'text/javascript',
         '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav',
         '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf'}
# Only production roots emitted by build_pages, never editor trees from --include-reviews.
ROOTS = ('assets', 'icones_menu_pirata', 'player-v6')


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
)
# These result images are requested only after combat, outside the installation
# catalogue. Keep metadata and any future files local unless explicitly listed.
PAGES_ON_DEMAND_ROOTS = ('assets/ui/pvp-results/',)
PAGES_ON_DEMAND_FILES = tuple(PAGES_ON_DEMAND_ROOTS[0] + name for name in (
    'victory.gif', 'victory.png', 'defeat.gif', 'defeat.png',
    'victory.webp', 'defeat.webp',
))
PAGES_BUDGET = 950_000_000  # Leave room below the 1 GB limit for tar headers.
EXTERNAL_TYPES = ('.png', '.webp', '.avif', '.jpg', '.jpeg', '.gif', '.zip')


def external_asset(path, roots):
    # These hash-named pages are produced during the build. They do not exist
    # in the pinned source commit and must remain on the publication host.
    if path.startswith('assets/sprites-combat-v2/packed/'):
        return False
    return path.startswith(roots) and path.lower().endswith(EXTERNAL_TYPES)


def build_catalog(root, compatibility_files=None, extra_files=(), roots=ROOTS, external_roots=()):
    units, files, batch = [], {}, bytearray()
    runtime_images = load_runtime_images(root)
    retired = retired_runtime_sources(runtime_images)
    # A failed preferred download must not also take its fallback out of service.
    independent_images = {entry[path] for entry in runtime_images if 'preferred' in entry
                          for path in ('runtime', 'preferred')}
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
    paths = [f for f in paths if f.relative_to(root).as_posix() not in retired and
             not f.relative_to(root).as_posix().startswith(coliseu_on_demand)]
    # Spend the small-file budget on the smallest files first to avoid thousands
    # of HTTP requests without duplicating large archives in the Pages export.
    small = set()
    for f in sorted(paths, key=lambda item: (item.stat().st_size, item)):
        relative = f.relative_to(root).as_posix()
        # Optional scenes and creature textures remain independent units. A boot
        # icon or a packed atlas must not pull cold legacy creature sheets into
        # its transfer simply because both files are small.
        if relative.startswith(('assets/world-living/', 'assets/ui/items-approved/',
                                'assets/akuma/body-aura-v2/',
                                'assets/sprites-combat-v2/')) or relative in independent_images or external_asset(relative, external_roots):
            continue
        size = f.stat().st_size
        if size > 48 * 1024 or size > budget:
            break
        # Remade abilities are decoded on demand, including very small atlases.
        # Do not transfer them incidentally when the installer opens a UI icon.
        if size and not relative.startswith('assets/skills-remake-v4/'):
            small.add(f)
            budget -= size
    for f in paths:
        path = f.relative_to(root).as_posix()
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
    fallbacks = {}
    for entry in runtime_images:
        runtime = entry['runtime']
        if runtime not in files:
            continue  # Renderer fixtures and result art remain outside installation.
        if entry.get('alias'):
            files[entry['source']] = files[runtime].copy()
        if entry.get('preferred') in files:
            fallbacks[entry['preferred']] = runtime
    manifest = {'units': units, 'files': files, 'patches': {}}
    if fallbacks:
        manifest['imageFallbacks'] = fallbacks
    return manifest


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
    for name in pages:
        html = root / name
        html.write_text(html.read_text(encoding='utf-8').replace(
            '<html ', f'<html{fixture_attribute}{pages_attribute}{result_attribute} data-game-content="{filename}" ', 1), encoding='utf-8')
