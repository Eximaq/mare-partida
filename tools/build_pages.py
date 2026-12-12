"""Gera a pasta estática para hospedagem GitHub Pages, sem dados de desenvolvimento."""
from pathlib import Path
import shutil
import hashlib
import re
import json
import argparse
import subprocess
from build_portal import version_portal_assets
from player_v6_release import MODULES as PLAYER_V6_MODULES, verify_release
from runtime_image_delivery import load_runtime_images, retired_runtime_sources, publish_runtime_images

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--include-reviews", action="store_true", help="Also export optional boss previews and generation references")
parser.add_argument('--static-demo', action='store_true', help='Build the standalone demo without optional development APIs')
parser.add_argument('--renderer-fixture', action='store_true', help='Use a small install catalog for isolated renderer tests that intercept asset requests')
parser.add_argument('--pages-asset-ref', help='Publish a compact Pages demo with exact HD assets read from this Git revision')
parser.add_argument('--lossless-images', action='store_true',
                    help='Generate verified WebP creature atlases and PNG delivery variants (requires Pillow with WebP)')
optimization = parser.add_mutually_exclusive_group()
optimization.add_argument('--optimize', action='store_true', help='Require minified runtime bundles (run npm ci first)')
optimization.add_argument('--unoptimized', action='store_true', help='Keep individual readable scripts for profiling the baseline')
args = parser.parse_args()
if args.pages_asset_ref and (not args.static_demo or args.include_reviews or
                             not re.fullmatch(r'[0-9a-f]{40}', args.pages_asset_ref)):
    parser.error('--pages-asset-ref requires --static-demo and a full Git commit SHA')
if args.renderer_fixture and args.static_demo:
    parser.error('The public Pages demo requires the complete installation catalog.')
include_reviews = args.include_reviews
ROOT = Path(__file__).resolve().parent.parent
runtime_images = load_runtime_images(ROOT, verify_sources=True)
retired_runtime_inputs = retired_runtime_sources(runtime_images)
player_v6_release = verify_release(ROOT)
OUT = ROOT / 'dist'
if OUT.exists():
    shutil.rmtree(OUT)
OUT.mkdir(parents=True)
web_files = ['index.html', 'ui-preview.html', 'ui-art-direction.css', 'visual-completo.js', 'cosmetics.js', 'cosmetic-art.js', 'luffy-animation.js', 'visual-completo-luffy.js', 'coby-animation.js', 'visual-completo-coby.js', 'visual-completo-renderer.js', 'item-catalog.js', 'journal-feed.json', 'ui-tokens.css', 'ui-components.css', 'ui-finishing.css', 'nautical-windows.css', 'ui-nautical-assets.css', 'ui-hud.css', 'hud-zoom-expedition.css', 'ui-screens.css', 'ui-responsive.css', 'ui-system.js', 'operation-summary.js', 'acquisition-notices.js', 'game-tooltips.css', 'player-hub.css', 'creation-selection.css', 'creation-selection.js', 'gameplay-harmony.css', 'hud-nautical.css', 'captain-hd.css', 'hierarchy.css', 'styles.css', 'ui-nautical.css', 'audio-system.css', 'character-menu.css', 'modes-menu.css', 'inventory-compact.css', 'inventory-reference.css', 'forge-reference.css', 'character-status-nautical.css',
             'inventory-batch.js', 'inventory-controls.js', 'warehouse-system.js', 'loot-automation.js', 'loot-automation-ui.js', 'utilities-ui.js', 'utilities.css', 'point-reset.js', 'attribute-rules.js', 'character-system.js', 'character-catalog.js', 'bounty-system.js', 'akuma-passives.js','rank-c-data.js','rank-c-system.js','rank-c-expansion-data.js','rank-c-expansion.js','rank-b-data.js','rank-b-system.js','hoya-data.js','hoya-system.js','jiki-data.js','jiki-system.js','ryu-data.js','ryu-system.js','combat-action-policy.js', 'akuma-system.js', 'neko-system.js', 'ushi-rules.js', 'ushi-art-data.js', 'ushi-system.js', 'doru-data.js', 'doru-system.js', 'wolf-data.js', 'wolf-system.js', 'supa-art.js', 'zoan-art.js', 'zoan-transition-data.js', 'zoan-transition.js', 'combat-animation.js', 'combat-registry.js', 'combat-assets.js',
             'faction-assets.js', 'faction-sprites.js', 'forge-system.js',
             'forge-ui.js', 'game-tooltips.js', 'player-hub.js', 'hud-telemetry.js', 'notification-system.js', 'hierarchy-system.js', 'hierarchy-ui.js', 'combat-vfx-data.js', 'combat-vfx.js', 'class-weapon-vfx.js', 'fruit-body-aura-material.js', 'fruit-body-aura.js', 'item-art-data.js', 'item-art.js', 'contract-system.js', 'contracts-board.js', 'game.js', 'audio-system.js', 'island-assets.js', 'island-world.js', 'lobby-map-data.js', 'lobby-world.js', 'impel-down-world.js', 'alabasta-map-data.js', 'alabasta-world.js', 'alubarna-map-data.js', 'alubarna-world.js', 'skypiea-map-data.js', 'skypiea-world.js', 'ambient-weather.js',
              'dawn-map-data.js', 'dawn-world.js', 'dawn-renderer.js', 'rare-world.js', 'rare-renderer.js', 'new-islands-data.js', 'new-islands-objects.js', 'new-islands.js', 'monster-catalog.js', 'monster-game-catalog.js', 'new-islands-art.js', 'pixellab-world-maps-data.js', 'conchas-pixellab-data.js', 'conchas-structures.js', 'pixellab-world-maps.js', 'world-system.js', 'world-depth.js', 'orange-world.js', 'conchas-world.js', 'conchas-renderer.js', 'terrain-autotile.js', 'orange-terrain.js', 'orange-renderer.js', 'ember-world.js', 'ember-renderer.js', 'archipelago.js', 'prison-system.js', 'haki-progression.js', 'haki-mastery.css', 'haki-system.js', 'haki-ui.js', 'haki-art.js', 'achievement-system.js', 'achievement-ui.js', 'honors-hd.css', 'ultimate-system.js', 'talent-system.js', 'talent-combat.js', 'talent-ui.js', 'talents-hd.css', 'compendium-ui.js', 'compendium-hd.css', 'voyage-ui.js', 'voyage-hd.css', 'dev-tools.js', 'hunt-system.js', 'monster-behavior.js']
web_files += ['party-ui.js','party.css','crew-flag.js','crew-ui.js','crew-ui.css','crew-vessel.js','crew-vessel.css','crew-workspace.css','social-ui.js','social-ui.css','market-online-ui.js','market-online-ui.css','market-secondary.css','map-player-hud.js','hud-glass.css','hud-mobile.css','rebrand-adventure.css','rebrand-social.css','rebrand-character.css', 'rebrand-progression.css']
web_files += ['world-ambient-motion.js', 'lobby-harbor-data.js', 'lobby-harbor-terrain.js', 'lobby-harbor.js']
web_files += ['world-surface-detail.js', 'world-wildlife.js']
living_world_modules = ['world-detail-loader.js', 'world-environment-data.js', 'world-environment.js',
                        'world-ambient-actions-data.js', 'world-ambient-actions.js', 'world-ambient-actors.js',
                        'world-reactions.js', 'world-actor-expression.js', 'world-ambient-audio.js']
web_files += ['world-surface-cache.js', *living_world_modules]
web_files += ['boss-arena-living-data.js', 'boss-arena-living-terrain.js', 'boss-arena-living.js']
web_files += ['alubarna-living-data.js', 'alubarna-living-terrain.js', 'alubarna-living-world.js']
web_files += ['seven-blades-data.js', 'seven-blades-terrain.js', 'seven-blades-world.js']
dressrosa_colosseum_modules = ['dressrosa-colosseum.js', 'dressrosa-colosseum-map-data.js',
                              'dressrosa-colosseum-data.js', 'dressrosa-colosseum-terrain.js',
                              'dressrosa-colosseum-world.js']
dressrosa_colosseum_assets = Path('assets/dressrosa-colosseum/living-arena')
web_files += ['dressrosa-colosseum.js', 'dressrosa-colosseum-map-data.js',
              'dressrosa-colosseum-data.js', 'dressrosa-colosseum-terrain.js',
              'dressrosa-colosseum-world.js']
web_files += ['coliseu-rules.js', 'coliseu-arena.js', 'coliseu-ui.js', 'coliseu.css']
web_files += ['duel-arena.js', 'duel-peer-combat.js', 'duel-ui.js', 'duel.css']
web_files += ['pvp-result.js', 'pvp-result-events.js', 'pvp-result.css']
web_files += ['impel-down-living-data.js', 'impel-down-living-terrain.js', 'impel-down-living.js']
web_files += ['baratie-living-data.js', 'baratie-living.js']
web_files += ['enies-living-data.js', 'enies-living.js']
web_files += ['skypiea-living-data.js', 'skypiea-living.js']
web_files += ['syrup-modular-data.js', 'syrup-modular-terrain.js', 'syrup-modular.js']
web_files += ['marineford-living-data.js', 'marineford-living-terrain.js', 'marineford-living.js']
web_files += ['arlong-park-data.js', 'arlong-park-terrain.js', 'arlong-park.js']
web_files += ['sabaody-living-data.js', 'sabaody-living-terrain.js', 'sabaody-living.js']
web_files += ['loguetown-living-data.js', 'loguetown-living-objects.js', 'loguetown-living-terrain.js', 'loguetown-living-world.js']
web_files += ['thriller-living-data.js', 'thriller-living-objects.js', 'thriller-living-terrain.js', 'thriller-living-world.js']
web_files += ['alabasta-living.js', 'prototypes/maps/alabasta/map-data.js', 'prototypes/maps/alabasta/terrain.js', 'prototypes/maps/alabasta/ambient.js']
web_files += ['east-blue-modular-map-data.js', 'east-blue-modular-world.js']
web_files += ['good-valley-map-data.js', 'good-valley-terrain.js', 'good-valley-world.js', 'god-valley-war-ui.js', 'god-valley-war-ui.css']
web_files += ['prototypes/maps/dawn/map-data.js', 'prototypes/maps/dawn/terrain.js',
              'prototypes/maps/dawn/wind.js', 'prototypes/maps/dawn/shore-motion.js',
              'prototypes/maps/dawn/world.js']
web_files += ['prototypes/maps/conchas/map-data.js', 'prototypes/maps/conchas/terrain.js',
              'prototypes/maps/conchas/wind.js', 'prototypes/maps/conchas/shore-motion.js',
              'prototypes/maps/conchas/ambient.js', 'prototypes/maps/conchas/world.js']
web_files += ['prototypes/maps/orange/map-data.js', 'prototypes/maps/orange/terrain.js',
              'prototypes/maps/orange/wind.js', 'prototypes/maps/orange/shore-motion.js',
              'prototypes/maps/orange/ambient.js', 'prototypes/maps/orange/world.js']
web_files += ['prototypes/maps/rare/map-data.js', 'prototypes/maps/rare/terrain.js', 'prototypes/maps/rare/world.js']
web_files += ['world-map-exports-data.js','loguetown-map-data.js','arlong-map-data.js','baratie-map-data.js','syrup-map-data.js','loguetown-world.js','arlong-world.js','baratie-world.js','syrup-world.js', 'rare-animals-map-data.js', 'rare-animals-world.js','dawn-village-map-data.js','dawn-village-world.js','conchas-marine-map-data.js','conchas-marine-world.js','orange-town-map-data.js','orange-town-world.js','alabasta-desert-map-data.js','alabasta-desert-world.js','alubarna-city-map-data.js','alubarna-city-world.js','boss-arena-map-data.js','boss-arena-world.js','marineford-map-data.js','marineford-world.js','world-map-exports.js','quest-dungeons-data.js','quest-dungeons-world.js','boss-dungeon-system.js','boss-dungeon-combat.js','dungeon-boss-art-data.js','boss-dungeon-ui.js','save-writer.js','boss-dungeons.css']
web_files += ['rank-a-data.js', 'rank-a-expansion.js', 'rank-a-system.js', 'character-appearance.js', 'character-studio.js', 'character-studio.css', 'headgear-visibility.js', 'sprite-combat-v2-data.js', 'sprite-combat-v2.js', 'cp9-monsters.js', 'cp9-sprites.js', 'ui-navigator.css', 'character-hud.js', 'rank-s-data.js', 'rank-s-icon-art.js', 'rank-s-system.js', 'rank-s-rework-data.js', 'rank-s-rework.js', 'paramecia-rework-data.js', 'paramecia-rework-manifest.js', 'jiki-assembly-art.js']
web_files += [*PLAYER_V6_MODULES, 'player-v6-release.js']
web_files += ['sword-compendium.js','sword-compendium-ui.js','sword-compendium-ui.css','daily-sword-arena-data.js','sword-event-art.js']
web_files += ['fruit-art-cache.js','peer-fruit-art.js','kingdom-war.js','kingdom-war-map-data.js','kingdom-war-art-data.js','kingdom-war-terrain.js','kingdom-war-arena.js','kingdom-war-presentation.js','kingdom-war-voyages.js','kingdom-war-voyages.css','kingdom-war-ui.js','kingdom-war-ui.css']
web_files += ['weekly-boss-ui.js','referral-report-ui.js','weekly-boss-ui.css','akainu-art-data.js','akainu-art.js','weekly-admirals.js','weekly-admiral-art.js']
web_files += ['chronicles-rules.js','chronicles-world.js','chronicles-art.js','chronicles-ui.js','chronicles.css']
web_files += ['awakening-catalog.js','awakening-system.js','awakening-client.js','awakening-ui.js','awakening-ui.css']
web_files += ['daily-login-system.js','daily-login-ui.js','daily-login.css','reward-items.js']
web_files += ['profession-daily-rules.js','profession-daily-ui.js','profession-daily.css','profession-panel.js','profession-panel.css']
web_files += ['equipment-sets.js','equipment-sets-ui.js','equipment-sets.css','forge-transfer.css']
web_files += ['event-notifications.js','event-notifications.css','hud-event-theme.css','hud-heading-theme.css','kaizoku-guide.js','kaizoku-guide.css','hud-scale.css']
web_files += ['hud-context-help.js','hud-context-help.css']
web_files += ['social-compact.css','trade-compact.css','expedition-compact.css','hud-clarity.css']
web_files += ['profile-customization.css','private-chat.css','display-title-ui.js']
web_files += ['thriller-monsters.js','thriller-sprites.js']
web_files += ['enies-lobby-map-data.js','enies-lobby-world.js','enies-dungeon-art.js']
web_files += ['late-archipelago-map-data.js','late-archipelago-world.js','sabaody-dungeon-art.js']
web_files += ['sabaody-monsters.js','sabaody-sprites.js','sabaody-rendering.js']
web_files += ['marineford-monsters.js','marineford-sprites.js']
web_files += ['prepared-dungeon-bosses.js','prepared-dungeon-boss-art-data.js','prepared-dungeon-boss-fx.js']
web_files += ['daily-sword-boss-art-data.js', 'daily-sword-boss-combat.js']
web_files += ['combat-balance.js']
web_files += ['skill-remake-manifest.js', 'skill-remake-runtime.js', 'skill-remake-scene.js', 'weapon-projectile-data.js', 'weapon-projectile-art.js', 'extra-combat-vfx-data.js', 'extra-combat-vfx.js']
if include_reviews:
    web_files += ['daily-sword-boss-preview.html', 'daily-sword-boss-preview.js',
                  'daily-sword-boss-preview.css', 'daily-sword-boss-specials.json']
web_files += ['game-loading.js', 'game-loading.css', 'game-content-worker.js', 'combat-feedback.js']

for f in web_files:
    if not (ROOT / f).is_file():
        raise SystemExit(f'Arquivo necessário ausente: {f}')
    (OUT/f).parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(ROOT/f, OUT/f)
# Public portal uses the same cache protection as the dedicated Cloudflare build.
shutil.copytree(ROOT/'portal', OUT/'portal')
version_portal_assets(OUT/'portal')
# A new HTML document must never combine this release with cached older scripts.
# Content hashes change only when the referenced public file changes; saves are untouched.
asset_versions = {}

def version_asset(match):
    relative = match.group(2)
    source = OUT / relative
    if relative not in web_files or source.suffix not in ('.js', '.css'):
        return match.group(0)
    if relative not in asset_versions:
        digest = hashlib.sha256(source.read_bytes())
        if relative == 'pvp-result.js':
            for image in sorted((ROOT / 'assets/ui/pvp-results').glob('*')):
                if (image.suffix in ('.gif', '.png', '.webp', '.avif') and
                        image.relative_to(ROOT).as_posix() not in retired_runtime_inputs):
                    digest.update(image.name.encode() + b'\0' + image.read_bytes())
        if relative == 'sprite-combat-v2.js':
            digest.update((ROOT / 'sprite-combat-v2-data.js').read_bytes())
            digest.update((ROOT / 'dungeon-boss-art-data.js').read_bytes())
            for image in sorted((ROOT / 'assets/sprites-combat-v2').rglob('*.png')):
                digest.update(image.relative_to(ROOT).as_posix().encode() + b'\0' + image.read_bytes())
        if relative == 'world-detail-loader.js':
            for name in living_world_modules[1:]:
                digest.update(name.encode() + b'\0' + (ROOT / name).read_bytes())
            for image in sorted((ROOT / 'assets/world-living').glob('*.webp')):
                digest.update(image.name.encode() + b'\0' + image.read_bytes())
        if relative == 'dressrosa-colosseum.js':
            # The on-demand loader forwards its version to lazy modules and art.
            for name in ['world-ambient-motion.js', *dressrosa_colosseum_modules[1:]]:
                digest.update(name.encode() + b'\0' + (ROOT / name).read_bytes())
            for image in sorted((ROOT / dressrosa_colosseum_assets).rglob('*')):
                if (image.suffix in ('.png', '.webp', '.avif') and
                        image.relative_to(ROOT).as_posix() not in retired_runtime_inputs):
                    digest.update(image.relative_to(ROOT).as_posix().encode() + b'\0' + image.read_bytes())
        asset_versions[relative] = digest.hexdigest()[:16]
    version = asset_versions[relative]
    return f'{match.group(1)}{relative}?v={version}{match.group(3)}'

for page in ['index.html', 'ui-preview.html']:
    entry = OUT / page
    html = entry.read_text(encoding='utf-8')
    if args.static_demo:
        html = html.replace('<html ', '<html data-runtime="static-demo" ', 1)
    html = re.sub(r'((?:src|href)=")([^"?]+)(")', version_asset, html)
    entry.write_text(html, encoding='utf-8')
# The existing assets copy below also exports the arena's runtime art.
if not (ROOT / dressrosa_colosseum_assets).is_dir():
    raise SystemExit(f'Pasta necessária ausente: {dressrosa_colosseum_assets}')
# Old icon files remain source references for the approved character material
# audits. They are not runtime item art and must not enter the installation pack.
approved_item_manifest = json.loads((ROOT/'assets/ui/items-approved/manifest.json').read_text(encoding='utf-8'))
retired_item_inputs = set(approved_item_manifest['retiredRuntimePaths'])
ui_icon_manifest = json.loads((ROOT/'assets/ui/icon-formats/manifest.json').read_text(encoding='utf-8'))
retired_ui_icon_inputs = set()
for icon in ui_icon_manifest['entries']:
    delivered = ROOT / icon['runtime']
    if not delivered.is_file() or hashlib.sha256(delivered.read_bytes()).hexdigest() != icon['runtimeSha256']:
        raise SystemExit(f"Ícone de interface ausente ou desatualizado: {icon['runtime']}")
    if icon['runtime'] != icon['source']:
        retired_ui_icon_inputs.add(icon['source'])
for folder in ['assets', 'icones_menu_pirata']:
    if not (ROOT/folder).is_dir():
        raise SystemExit(f'Pasta necessária ausente: {folder}')
    # Original generation sheets are development inputs, never runtime crops.
    generation_inputs = {
        'assets/ui/contracts-hd/family-source.png', 'assets/ui/contracts-hd/pilot-source.png',
        'assets/ui/forge-hd/icons-source.png', 'assets/ui/inventory-final/controls-source.png',
        'assets/ui/inventory-final/icons-source.png', 'assets/ui/inventory-hd/controls-v2-source.png',
        'assets/ui/inventory-hd/frame-v2-source.png', 'assets/ui/inventory-hd/source-kit.png',
        'assets/dressrosa-colosseum/source',
        'assets/ui/coliseu/source',
        'assets/ui/pvp-results/source',
    }
    # These old faction sheets and empty paper-doll manifests have no game
    # consumers. Keep source/history, and export only for explicit reviews.
    retired_player_paths = {'assets/sprites', 'assets/paper-doll'}
    # The animated installation screen no longer requests these source illustrations.
    retired_loading_paths = {'assets/ui/loading-art'}
    # Cocox now draws from the directional V2 sheets. The import inputs remain in source.
    retired_monster_inputs = {f'assets/rare-animals/cocox/{pose}.png' for pose in ('idle', 'run', 'attack')}
    def ignore_generation_inputs(directory, names):
        excluded = generation_inputs | retired_player_paths | retired_loading_paths | retired_monster_inputs | retired_item_inputs | retired_ui_icon_inputs | retired_runtime_inputs
        return [name for name in names if (Path(directory)/name).relative_to(ROOT).as_posix() in excluded]
    ignored = None if include_reviews else ignore_generation_inputs
    shutil.copytree(ROOT/folder, OUT/folder, ignore=ignored)
publish_runtime_images(ROOT, OUT, runtime_images)
# Apenas artes dos atlas realmente referenciadas no runtime.
art_paths = [
    'prototypes/maps/rare/assets/rare-fauna-v1.png',
    'prototypes/maps/alabasta/assets/alabasta-structures.png',
    'prototypes/maps/alabasta/assets/alabasta-nature.png',
    'prototypes/maps/alabasta/assets/alabasta-props.png',
    'prototypes/maps/alabasta/assets/alabasta-materials.png',
    'pixellab-pip-generations/ilha-porto-20261018/port-buildings.png',
    'pixellab-pip-generations/ilha-porto-20261018/ocean-sand.png',
    'pixellab-pip-generations/ilha-porto-20261018/sand-grass.png',
    'pixellab-pip-generations/porto-compacto-20261018/harbor-props.png',
]
# The integrated East Blue maps share Dawn's environment sheets. Their previews,
# demonstration Luffy, metadata and duplicate copies are not runtime resources.
art_paths += [
    'prototypes/maps/dawn/assets/dawn-materials-v3.png',
    'prototypes/maps/dawn/assets/dawn-ground-details-v3.png',
    'prototypes/maps/dawn/assets/dawn-plants-v4.png',
    'prototypes/maps/dawn/assets/dawn-buildings-v2.png',
    'prototypes/maps/dawn/assets/dawn-nature-v2.png',
    'prototypes/maps/dawn/assets/dawn-objects.png',
    'prototypes/maps/dawn/assets/dawn-props-v2.png',
    'prototypes/maps/conchas/assets/conchas-architecture.png',
    'prototypes/maps/conchas/assets/conchas-objects.png',
    'prototypes/maps/orange/assets/orange-architecture.png',
    'prototypes/maps/orange/assets/orange-landmarks.png',
    'prototypes/maps/orange/assets/orange-props.png',
    'prototypes/maps/rare/assets/rare-materials.png',
    'prototypes/maps/rare/assets/rare-flora.png',
    'prototypes/maps/rare/assets/rare-landmarks.png',
]
for relative in art_paths:
    source = ROOT/relative
    if not source.is_file():
        raise SystemExit(f'Arte referenciada ausente: {relative}')
    dest = OUT/relative
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, dest)
# Current documentation is published even without the historical workbenches.
(OUT/"docs").mkdir(exist_ok=True)
shutil.copy2(ROOT/'docs/PLAYER-V6-INTEGRACAO.md', OUT/'docs/PLAYER-V6-INTEGRACAO.md')
(OUT/'.nojekyll').touch()
print(f'Site criado em: {OUT} (personagem V6; prévias adicionais: {include_reviews})')

# The content index is derived from the finished runtime export, after generated art exists.
from game_loading_catalog import write_catalog
logo = OUT / 'assets/ui/loading/kaizoku-idle.webp'
logo.parent.mkdir(parents=True, exist_ok=True)
shutil.copy2(ROOT / 'apps/account-client/art/kaizoku-idle.webp', logo)
for name in ['index.html', 'ui-preview.html']:
    entry = OUT / name
    entry.write_text(entry.read_text(encoding='utf-8').replace('apps/account-client/art/kaizoku-idle.webp', 'assets/ui/loading/kaizoku-idle.webp'), encoding='utf-8')
if args.lossless_images and not args.renderer_fixture:
    # A single mapping covers every current creature/Zoan catalogue, including
    # runtime-injected clips. Generate before bundling and cache indexing.
    from build_creature_atlases import install_atlases
    creatures = install_atlases(ROOT, OUT)
    print('Creature WebP atlases: ' + json.dumps(creatures['summary']))
if not args.unoptimized and (args.optimize or not args.renderer_fixture):
    # Production npm installations have the pinned build tools. Preserve the
    # dependency-free renderer fixtures; --optimize is the publication gate.
    available = shutil.which('node') and subprocess.run(
        ['node', '-e', "require.resolve('esbuild');require.resolve('acorn')"],
        cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0
    if available:
        subprocess.run(['node', str(ROOT/'tools/optimize_web_assets.cjs'), str(OUT)], cwd=ROOT, check=True)
    elif args.optimize:
        raise SystemExit('Runtime optimization requires npm ci before building.')
    else:
        print('Runtime kept readable: run npm ci, then rebuild with --optimize for publication.')
write_catalog(OUT, None, art_paths, args.renderer_fixture, args.pages_asset_ref, lossless_images=args.lossless_images)

