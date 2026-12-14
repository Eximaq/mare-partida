"""Validate the published V6 player and the unchanged surrounding game assets."""
import hashlib, json, re, subprocess, sys, unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'dist'
class ProductionPages(unittest.TestCase):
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

    def test_inventory_rarity_frames_publish_lossless_webp_and_keep_png_masters(self):
        from PIL import Image
        image_manifest = json.loads((ROOT/'assets/runtime-image-formats/manifest.json').read_text())
        replacements = {entry['source']: entry for entry in image_manifest['entries']}
        for rarity in ['common','uncommon','rare','epic','legendary','supreme']:
            with self.subTest(rarity=rarity):
                master = Path('assets/ui/inventory-slots')/(rarity+'.png')
                runtime = master.with_suffix('.webp')
                self.assertTrue((ROOT/master).is_file(), 'Git keeps the PNG master: '+str(master))
                self.assertFalse((OUT/master).exists(), 'PNG masters must not be published: '+str(master))
                self.assertTrue((OUT/runtime).is_file(), 'Published WebP is missing: '+str(runtime))
                entry = replacements[master.as_posix()]
                self.assertEqual(entry['runtime'], runtime.as_posix())
                self.assertEqual(hashlib.sha256((ROOT/master).read_bytes()).hexdigest(), entry['sourceSha256'])
                delivered = (OUT/runtime).read_bytes()
                self.assertEqual(delivered, (ROOT/runtime).read_bytes())
                self.assertEqual(hashlib.sha256(delivered).hexdigest(), entry['runtimeSha256'])
                with Image.open(ROOT/master) as original, Image.open(OUT/runtime) as image:
                    self.assertEqual(original.format, 'PNG')
                    self.assertEqual(image.format, 'WEBP')
                    self.assertEqual(image.size, original.size)
                    self.assertEqual(image.convert('RGBA').tobytes(), original.convert('RGBA').tobytes(),
                                     'Rarity frame pixels and alpha must remain unchanged: '+rarity)
    def test_current_html_dependencies(self):
        for name in ['index.html','ui-preview.html']:
            text=(OUT/name).read_text(encoding='utf-8')
            for url in re.findall(r'(?:src|href)="([^"?#]+)',text):
                if url.endswith(('.js','.css','.ttf')) and not url.startswith(('http:','https:')):
                    self.assertTrue((OUT/url).is_file(),f'{name}: {url}')
    def test_every_v6_release_resource_is_present_unchanged(self):
        base=Path('assets/player-v6')
        manifest=json.loads((ROOT/base/'manifest.json').read_text(encoding='utf-8'))
        self.assertEqual((ROOT/base/'manifest.json').read_bytes(),(OUT/base/'manifest.json').read_bytes())
        self.assertEqual(set(manifest['lods']), {'desktop','mobile','economy'})
        for profile in manifest['lods'].values():
            for source in profile['sources'].values():
                name=source['url']
                self.assertEqual((OUT/base/name).read_bytes(),(ROOT/base/name).read_bytes(),name)
                self.assertEqual(hashlib.sha256((OUT/base/name).read_bytes()).hexdigest(),source['sha256'],name)

    def test_published_v6_release_preserves_its_pinned_identity(self):
        program='require(process.argv[1]);console.log(JSON.stringify(globalThis.MarePlayerV6Release))'
        def release(folder):
            return json.loads(subprocess.check_output(['node','-e',program,str(folder/'player-v6-release.js')],text=True))
        self.assertEqual(release(ROOT),release(OUT))
        self.assertEqual(release(OUT)['classes'],7)
        self.assertEqual(release(OUT)['weaponItems'],42)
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
        for name in ['architecture', 'materials', 'props']:
            master = dressrosa/'living-arena'/(name + '.png')
            runtime = master.with_suffix('.webp')
            self.assertTrue((ROOT/master).is_file(), str(master))
            self.assertFalse((OUT/master).exists(), str(master))
            self.assertTrue((OUT/runtime).is_file(), str(runtime))
            self.assertEqual((ROOT/runtime).read_bytes(), (OUT/runtime).read_bytes(), str(runtime))

    def test_explicit_image_replacements_publish_only_verified_runtime_bytes(self):
        image_manifest = json.loads((ROOT/'assets/runtime-image-formats/manifest.json').read_text())
        entries = image_manifest['entries'] + image_manifest.get('compatibilityAliases', [])
        html = (OUT/'index.html').read_text()
        catalog_name = re.search(r'data-game-content="([^"]+)"', html).group(1)
        catalog = json.loads((OUT/catalog_name).read_text())
        compact = 'data-remote-game-assets' in html
        headers = (OUT/'_headers').read_text()
        on_demand = ('assets/dressrosa-colosseum/', 'assets/ui/pvp-results/')
        for entry in entries:
            with self.subTest(source=entry['source']):
                source, runtime = entry['source'], entry['runtime']
                data = (ROOT/runtime).read_bytes()
                self.assertEqual(hashlib.sha256(data).hexdigest(), entry['runtimeSha256'])
                if (OUT/runtime).is_file():
                    self.assertEqual((OUT/runtime).read_bytes(), data)
                elif compact and runtime.startswith('assets/ui/pvp-results/'):
                    self.assertIn('data-pvp-result-assets=', html)
                else:
                    self.assertTrue(compact, runtime)
                    unit = catalog['units'][catalog['files'][runtime][0]]
                    self.assertEqual(unit, [runtime, len(data), entry['runtimeSha256'], True])
                if source != runtime:
                    self.assertTrue((ROOT/source).is_file(), 'Git keeps the source master')
                    if entry.get('sourceSha256'):
                        self.assertEqual(hashlib.sha256((ROOT/source).read_bytes()).hexdigest(), entry['sourceSha256'])
                    if entry.get('alias'):
                        self.assertEqual((OUT/source).read_bytes(), data)
                        self.assertEqual(catalog['files'][source], catalog['files'][runtime])
                        self.assertEqual(catalog['files'][source][3], 'image/webp')
                        self.assertIn('/' + source + '\n  Content-Type: image/webp\n', headers)
                    else:
                        self.assertFalse((OUT/source).exists(), source)
                        self.assertNotIn(source, catalog['files'])
                if not runtime.startswith(on_demand):
                    self.assertIn(runtime, catalog['files'])
                if entry.get('preferred'):
                    preferred = entry['preferred']
                    self.assertEqual(hashlib.sha256((OUT/preferred).read_bytes()).hexdigest(), entry['preferredSha256'])
                    self.assertEqual(catalog['files'][preferred][3], 'image/avif')
                    self.assertEqual(catalog['imageFallbacks'][preferred], runtime)
                    self.assertNotEqual(catalog['files'][preferred][0], catalog['files'][runtime][0])

    def test_published_consumers_never_request_retired_image_masters(self):
        image_manifest = json.loads((ROOT/'assets/runtime-image-formats/manifest.json').read_text())
        entries = image_manifest['entries'] + image_manifest.get('compatibilityAliases', [])
        retired = {entry['source'] for entry in entries
                   if entry['source'] != entry['runtime'] and not entry.get('alias')}
        self.assertTrue(retired, 'The replacement manifest must contain retired masters')
        pattern = re.compile('|'.join(re.escape(path) for path in sorted(retired)))
        consumers = sorted(path for path in OUT.rglob('*')
                           if path.is_file() and path.suffix in ('.js', '.css', '.html'))
        self.assertTrue(consumers, 'Build the publication before checking its image consumers')
        broken = []
        for consumer in consumers:
            references = sorted(set(pattern.findall(consumer.read_text(encoding='utf-8'))))
            if references:
                broken.append(f'{consumer.relative_to(OUT)}: {", ".join(references)}')
        self.assertFalse(broken, 'Published consumers still request retired image masters:\n' + '\n'.join(broken))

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
            self.assertFalse((OUT/name).exists(), name)
        for name in ['daily-sword-boss-preview.html','daily-sword-boss-preview.js',
                     'daily-sword-boss-preview.css','daily-sword-boss-specials.json']:
            self.assertTrue((ROOT/name).exists(), name)
        for page in ['index.html', 'ui-preview.html']:
            html = (OUT/page).read_text(encoding='utf-8')
            self.assertNotIn('player-rework-accessory-pilot.js', html)
            self.assertNotIn('player-rework-accessory-test.js', html)
        self.assertFalse((OUT/'bancada-hd.html').exists())
        self.assertTrue((OUT/'daily-sword-boss-art-data.js').is_file())
        self.assertTrue((OUT/'daily-sword-boss-combat.js').is_file())

    def test_retired_player_resources_are_not_installed(self):
        html=(OUT/'index.html').read_text(encoding='utf-8')
        name=re.search(r'data-game-content="([^"]+)"',html).group(1)
        catalog=json.loads((OUT/name).read_bytes())
        for name in catalog['files']:
            self.assertFalse(name.startswith(('tools/rework-','tools/paper-doll-')),name)
        for name in ['tools/rework-weapons','tools/paper-doll-96-v3','tools/rework-base-hd',
                     'player-rework-native-hd.js','paper-doll-96-lobby.js']:
            self.assertFalse((OUT/name).exists(),name)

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
        self.assertIn(f'data-game-content="{name}"', (OUT/'ui-preview.html').read_text(encoding='utf-8'))

    def test_default_is_current_game_only(self):
        for name in ['paper-doll-review.js','paper-doll-assets.js','tools/paper-doll-inspector/index.html','pixellab-pip-generations/paper-doll-basic-sword-20261021/preview.html']:
            self.assertFalse((OUT/name).exists(),name)
        self.assertTrue((OUT/'.nojekyll').is_file())
if __name__=='__main__': unittest.main()
