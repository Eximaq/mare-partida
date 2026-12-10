"""Validate the current release closure separately from optional historical workbenches."""
import hashlib, json, re, sys, unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'dist'
class ProductionPages(unittest.TestCase):
    def test_pet_atlases_are_available_without_installing_them_at_boot(self):
        native = Path('prototypes/pets-hd')
        world = Path('assets/pets/world')
        manifest = json.loads((OUT/native/'manifest.json').read_bytes())
        sprites = {native/clip['file'] for pet in manifest['pets'] for clip in pet['clips'].values()}
        self.assertEqual(len(sprites), 30)
        catalog = json.loads(next(OUT.glob('game-content-*.json')).read_bytes())
        for relative in sprites | {path.relative_to(ROOT) for path in (ROOT/world).glob('*.webp')}:
            self.assertEqual((OUT/relative).read_bytes(), (ROOT/relative).read_bytes(), relative)
            self.assertNotIn(relative.as_posix(), catalog['files'])
        self.assertFalse((OUT/native/'preview.html').exists())

    def test_occupational_actions_are_published_only_through_optional_loader(self):
        modules=['world-ambient-actions-data.js','world-ambient-actions.js','world-reactions.js']
        for name in modules:
            self.assertTrue((OUT/name).is_file(),name)
        asset=Path('assets/world-living/occupational-actions-v2.webp')
        self.assertEqual((ROOT/asset).read_bytes(),(OUT/asset).read_bytes())
        for name in ['index.html','ui-preview.html']:
            html=(OUT/name).read_text(encoding='utf-8')
            for module in modules:
                self.assertNotRegex(html,r'<script[^>]+src="'+re.escape(module))
            self.assertNotIn(str(asset),html)

    def test_inventory_rarity_frames_are_published_unchanged(self):
        for rarity in ['common','uncommon','rare','epic','legendary','supreme']:
            relative=Path('assets/ui/inventory-slots')/(rarity+'.png')
            self.assertEqual((ROOT/relative).read_bytes(),(OUT/relative).read_bytes())
    def test_current_html_dependencies(self):
        for name in ['index.html','ui-preview.html','bancada-hd.html']:
            text=(OUT/name).read_text(encoding='utf-8')
            for url in re.findall(r'(?:src|href)="([^"?#]+)',text):
                if url.endswith(('.js','.css','.ttf')) and not url.startswith(('http:','https:')):
                    self.assertTrue((OUT/url).is_file(),f'{name}: {url}')
    def test_workbench_loads_the_dungeon_catalog_dependencies_in_order(self):
        html = (OUT/'bancada-hd.html').read_text(encoding='utf-8')
        scripts = re.findall(r'<script defer src="([^"?]+)', html)
        dungeon = scripts.index('boss-dungeon-system.js')
        for name in ['cp9-monsters.js', 'thriller-monsters.js', 'sabaody-monsters.js', 'prepared-dungeon-bosses.js']:
            self.assertLess(scripts.index(name), dungeon, name)
        self.assertLess(dungeon, scripts.index('item-catalog.js'))

    def test_every_native96_release_resource_is_present_unchanged(self):
        base=Path('tools/paper-doll-96-v3')
        release=json.loads((ROOT/base/'player-pack.json').read_text(encoding='utf-8'))
        for name in release['resources']:
            self.assertEqual((OUT/base/name).read_bytes(),(ROOT/base/name).read_bytes(),name)
    def test_current_character_hud_and_font(self):
        for name in ['Alabasta_Pirate.ttf','hd/status.png','hd/poster.png','hd/wood.png','hd/parchment.png']:
            self.assertTrue((OUT/'assets/ui/character-hud'/name).is_file(),name)
        for name in ['status.png','poster.png','portrait.png','ribbon.png','hp.png','energy.png','bounty.png']:
            self.assertFalse((OUT/'assets/ui/character-hud'/name).exists(),name)
    def test_original_generation_sheets_stay_in_development(self):
        for name in ["contracts-hd/family-source.png","forge-hd/icons-source.png","inventory-final/icons-source.png","inventory-hd/source-kit.png"]:
            self.assertTrue((ROOT/"assets/ui"/name).is_file(),name)
            self.assertFalse((OUT/"assets/ui"/name).exists(),name)
        dressrosa = Path('assets/dressrosa-colosseum')
        self.assertTrue((ROOT/dressrosa/'source'/'approved-reference.png').is_file())
        self.assertFalse((OUT/dressrosa/'source').exists())
        for name in ['architecture.png', 'materials.png', 'props.png']:
            atlas = dressrosa/'living-arena'/name
            self.assertTrue((OUT/atlas).is_file(), name)
            self.assertEqual((ROOT/atlas).read_bytes(), (OUT/atlas).read_bytes(), name)
    def test_isolated_art_reviews_stay_out_of_publication(self):
        for name in [
            'daily-sword-boss-preview.html', 'daily-sword-boss-preview.js',
            'daily-sword-boss-preview.css', 'daily-sword-boss-specials.json',
            'player-rework-test.js', 'player-rework-weapons.js',
            'player-rework-accessory-pilot.js', 'player-rework-accessory-test.js',
            'tools/rework10917', 'tools/rework-donor-f6-north',
            'tools/rework-weapons/catalog.json', 'tools/rework-weapons/generated',
            'tools/rework-outfits',
        ]:
            self.assertTrue((ROOT/name).exists(), name)
            self.assertFalse((OUT/name).exists(), name)
        for page in ['index.html', 'ui-preview.html']:
            html = (OUT/page).read_text(encoding='utf-8')
            self.assertNotIn('player-rework-accessory-pilot.js', html)
            self.assertNotIn('player-rework-accessory-test.js', html)
        self.assertTrue((OUT/'bancada-hd.html').is_file())
        self.assertTrue((OUT/'daily-sword-boss-art-data.js').is_file())
        self.assertTrue((OUT/'daily-sword-boss-combat.js').is_file())

    def test_live_weapon_grip_corrections_are_published_unchanged(self):
        folder = Path('tools/rework-weapons/grip-corrections')
        corrections = sorted((ROOT/folder).glob('*.png'))
        self.assertTrue(corrections, 'No grip corrections found in the source')
        for name in corrections:
            self.assertEqual(name.read_bytes(), (OUT/folder/name.name).read_bytes(), name.name)

    def test_compact_demo_preserves_hashes_and_keeps_modular_map_art_local(self):
        html = (OUT/'index.html').read_text(encoding='utf-8')
        if 'data-remote-game-assets' not in html:
            return  # Full package used by the existing online and local builds.
        name = re.search(r'data-game-content="([^"]+)"', html).group(1)
        raw = (OUT/name).read_bytes()
        self.assertEqual(name, 'game-content-' + hashlib.sha256(raw).hexdigest()[:24] + '.json')
        catalog = json.loads(raw)
        self.assertRegex(catalog['assetBase'], r'^https://raw\.githubusercontent\.com/Eximaq/mare-partida/[0-9a-f]{40}/$')
        external = [unit for unit in catalog['units'] if len(unit) == 4 and unit[3] is True]
        self.assertTrue(external)
        for path, size, digest, _ in external:
            original = (ROOT/path).read_bytes()
            self.assertEqual(len(original), size, path)
            self.assertEqual(hashlib.sha256(original).hexdigest(), digest, path)
            self.assertFalse((OUT/path).exists(), path)
        self.assertLess(sum(p.stat().st_size for p in OUT.rglob('*') if p.is_file()), 1_000_000_000)
        for path in catalog['files']:
            if path.startswith('assets/exported-maps/'):
                self.assertTrue((OUT/path).is_file(), path)
        for map_id in ['dawn', 'conchas', 'orange', 'rare']:
            prefix = f'prototypes/maps/{map_id}/assets/'
            paths = [p for p in catalog['files'] if p.startswith(prefix)]
            self.assertTrue(paths, map_id)
            for path in paths:
                self.assertEqual((OUT/path).read_bytes(), (ROOT/path).read_bytes(), path)
                self.assertEqual(len(catalog['units'][catalog['files'][path][0]]), 3, path)
        self.assertIn(f'data-game-content="{name}"', (OUT/'bancada-hd.html').read_text(encoding='utf-8'))

    def test_default_is_current_game_only(self):
        for name in ['paper-doll-review.js','paper-doll-assets.js','tools/paper-doll-inspector/index.html','pixellab-pip-generations/paper-doll-basic-sword-20261021/preview.html']:
            self.assertFalse((OUT/name).exists(),name)
        self.assertTrue((OUT/'.nojekyll').is_file())
        self.assertTrue((ROOT/'pixellab-pip-generations/paper-doll-basic-sword-20261021/preview.html').is_file())
if __name__=='__main__': unittest.main()
