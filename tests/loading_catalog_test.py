import hashlib
import json
import random
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
from game_loading_catalog import build_catalog, write_catalog


class CatalogTest(unittest.TestCase):
    def test_body_aura_materials_stay_independent_of_boot_icon_packs(self):
        boot = 'assets/ui/boot-icon.png'
        optional = {
            'assets/akuma/body-aura-v2/yami.material.webp': b'yami-aura-material',
            'assets/akuma/body-aura-v2/mera.material.webp': b'mera-aura-material',
            'assets/akuma/body-aura-v2/manifest.json': b'{"frames":48}',
        }
        originals = {boot: b'boot-icon-pixels', **optional}
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for name, payload in originals.items():
                target = root / name
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(payload)
            for external_roots in ((), ('assets/akuma/reworks/',)):
                with self.subTest(compact=bool(external_roots)):
                    catalog = build_catalog(root, external_roots=external_roots)
                    boot_unit = catalog['units'][catalog['files'][boot][0]][0]
                    boot_bytes = (root / boot_unit).read_bytes()
                    self.assertIn(originals[boot], boot_bytes)
                    for name, payload in optional.items():
                        self.assertNotIn(payload, boot_bytes,
                                         'Opening an icon also transferred an unequipped aura')
                        index, offset, size, mime = catalog['files'][name]
                        self.assertEqual((offset, size), (0, len(payload)))
                        self.assertEqual(mime, 'application/json' if name.endswith('.json') else 'image/webp')
                        self.assertEqual(catalog['units'][index],
                                         [name, len(payload), hashlib.sha256(payload).hexdigest()])
                        self.assertEqual((root / name).read_bytes(), payload)

    def test_creature_atlases_do_not_pull_legacy_sheets_into_boot_packs(self):
        boot = 'assets/ui/boot-icon.png'
        original = 'assets/sprites-combat-v2/monster/idle-south.png'
        atlas = 'assets/sprites-combat-v2/packed/monster-abcd.webp'
        originals = {boot: b'boot-icon', original: b'cold-legacy-creature-pixels',
                     atlas: b'active-packed-creature-pixels'}
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for name, data in originals.items():
                target = root / name
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(data)
            for external_roots in ((), ('assets/sprites-combat-v2/',)):
                with self.subTest(compact=bool(external_roots)):
                    catalog = build_catalog(root, external_roots=external_roots)
                    boot_unit = catalog['units'][catalog['files'][boot][0]]
                    boot_bytes = (root / boot_unit[0]).read_bytes()
                    self.assertNotIn(originals[original], boot_bytes,
                                     'Loading the boot icon also transferred a retired creature sheet')
                    self.assertNotIn(originals[atlas], boot_bytes,
                                     'The boot icon must not pull a creature into the startup transfer')
                    for name in (original, atlas):
                        index, offset, size, _ = catalog['files'][name]
                        self.assertEqual((offset, size), (0, len(originals[name])))
                        self.assertEqual(catalog['units'][index],
                                         [name, len(originals[name]), hashlib.sha256(originals[name]).hexdigest()])

    def test_world_living_assets_stay_cacheable_without_joining_boot_packs(self):
        # A boot icon must not download optional animation bytes through its pack.
        boot = 'assets/ui/boot-icon.png'
        optional = {
            'assets/world-living/town-actions.webp': b'optional-worker-poses',
            'assets/world-living/actions/fisher.png': b'optional-fishing-poses',
            'assets/world-living/actions/frames.json': b'{"optional_frames":[0,1,2]}',
        }
        originals = {boot: b'boot-icon-pixels', **optional}
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for name, payload in originals.items():
                target = root / name
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(payload)
            for external_roots in ((), ('assets/sprites-combat-v2/',)):
                with self.subTest(compact=bool(external_roots)):
                    catalog = build_catalog(root, external_roots=external_roots)
                    self.assertEqual(set(catalog['files']), set(originals))
                    boot_index = catalog['files'][boot][0]
                    boot_bytes = (root / catalog['units'][boot_index][0]).read_bytes()
                    self.assertIn(originals[boot], boot_bytes)
                    for name, payload in optional.items():
                        self.assertNotIn(payload, boot_bytes,
                                         'Opening the boot icon fetched optional animation bytes')
                        index, offset, size, mime = catalog['files'][name]
                        expected_mime = ('application/json' if name.endswith('.json') else
                                         'image/webp' if name.endswith('.webp') else 'image/png')
                        self.assertEqual((offset, size, mime), (0, len(payload), expected_mime))
                        self.assertEqual(catalog['units'][index],
                                         [name, len(payload), hashlib.sha256(payload).hexdigest()])
                        self.assertEqual((root / name).read_bytes(), payload)

    def test_transfer_medal_keeps_native_art_in_the_versioned_pages_transport(self):
        medal = 'assets/ui/items-hd/medalha-de-transferencia.png'
        metadata = 'assets/ui/items-hd/medalha-de-transferencia.provenance.json'
        ordinary = 'assets/ui/items-hd/ordinary.png'
        existing = 'assets/sprites-combat-v2/existing.png'
        source = Path(__file__).resolve().parents[1]
        originals = {medal: (source / medal).read_bytes(),
                     metadata: (source / metadata).read_bytes(),
                     ordinary: b'keep-other-inventory-icons-local',
                     existing: b'original' * 8192}
        with tempfile.TemporaryDirectory() as tmp:
            repo = Path(tmp)
            for name, data in originals.items():
                target = repo / name
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(data)
            subprocess.run(['git', 'init', '--quiet'], cwd=repo, check=True)
            subprocess.run(['git', 'add', 'assets'], cwd=repo, check=True)
            subprocess.run(['git', '-c', 'user.name=Catalogue test', '-c',
                            'user.email=catalogue@example.invalid', '-c', 'commit.gpgsign=false',
                            'commit', '--quiet', '-m', 'Native transfer medal'], cwd=repo, check=True)
            revision = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=repo).decode().strip()

            def publish(name, asset_ref=None):
                site = repo / name
                shutil.copytree(repo / 'assets', site / 'assets')
                for page in ('index.html', 'ui-preview.html'):
                    (site / page).write_text('<html lang="pt-BR"><body>Game</body></html>')
                write_catalog(site, None, (), pages_asset_ref=asset_ref)
                return site, json.loads(next(site.glob('game-content-*.json')).read_text())

            full_site, full = publish('full')
            with patch('game_loading_catalog.PAGES_BUDGET', 100_000):
                compact_site, compact = publish('compact', revision)
            self.assertEqual((full_site / medal).read_bytes(), originals[medal])
            self.assertEqual((repo / medal).read_bytes(), originals[medal])
            self.assertFalse((compact_site / medal).exists())
            self.assertEqual(compact['assetBase'],
                             f'https://raw.githubusercontent.com/Eximaq/mare-partida/{revision}/')
            index, offset, size, mime = compact['files'][medal]
            self.assertEqual((offset, size, mime), (0, len(originals[medal]), 'image/png'))
            self.assertEqual(compact['units'][index],
                             [medal, size, hashlib.sha256(originals[medal]).hexdigest(), True])
            self.assertEqual(set(compact['files']), set(full['files']))
            for name in (metadata, ordinary):
                self.assertEqual((compact_site / name).read_bytes(), originals[name])
                self.assertEqual(len(compact['units'][compact['files'][name][0]]), 3)
            self.assertLess(sum(f.stat().st_size for f in compact_site.rglob('*') if f.is_file()),
                            100_000)

    def test_skypiea_pages_publication_keeps_art_versioned_and_metadata_local(self):
        with tempfile.TemporaryDirectory() as tmp:
            repo = Path(tmp)
            sky_root = 'assets/skypiea/living-sky/'
            sky_art = {
                sky_root + name + '.png': bytes([index + 1]) * (64 * 1024)
                for index, name in enumerate(('architecture', 'materials', 'objects',
                                              'monuments', 'flora'))
            }
            existing_art = {'assets/sprites-combat-v2/existing.png': b'original' * 8192}
            metadata = {
                sky_root + 'atlas.json': json.dumps({'images': list(sky_art)}).encode(),
                sky_root + 'assets.manifest.json': b'{"revision":"original-art"}',
                sky_root + 'prompts.json': b'{"source":"original-generation"}',
                'assets/skypiea/preview.png': b'local-preview',
            }
            originals = {**sky_art, **existing_art, **metadata}
            for path, payload in originals.items():
                target = repo / path
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(payload)
            subprocess.run(['git', 'init', '--quiet'], cwd=repo, check=True)
            subprocess.run(['git', 'add', 'assets'], cwd=repo, check=True)
            subprocess.run(['git', '-c', 'user.name=Catalogue test', '-c',
                            'user.email=catalogue@example.invalid', '-c', 'commit.gpgsign=false',
                            'commit', '--quiet', '-m', 'Original art fixture'], cwd=repo, check=True)
            revision = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=repo).decode().strip()

            def publish(name, asset_ref=None):
                site = repo / name
                shutil.copytree(repo / 'assets', site / 'assets')
                for page in ('index.html', 'ui-preview.html'):
                    (site / page).write_text('<html lang="pt-BR"><body>Game</body></html>')
                write_catalog(site, None, (), pages_asset_ref=asset_ref)
                manifest = next(site.glob('game-content-*.json'))
                return site, json.loads(manifest.read_text())

            full_site, full = publish('full')
            self.assertNotIn('assetBase', full)
            self.assertEqual(set(full['files']), set(originals))
            for path, payload in originals.items():
                index, offset, size, _ = full['files'][path]
                unit = full['units'][index]
                self.assertEqual(len(unit), 3)
                self.assertEqual((full_site / path).read_bytes(), payload)
                self.assertEqual((full_site / unit[0]).read_bytes()[offset:offset + size], payload)

            # Model the Pages size limit without allocating a gigabyte in the fixture.
            # The original external family alone cannot bring this release under budget.
            with patch('game_loading_catalog.PAGES_BUDGET', 100_000):
                compact_site, compact = publish('compact', revision)
            external = {**sky_art, **existing_art}
            self.assertEqual({unit[0] for unit in compact['units']
                              if len(unit) == 4 and unit[3]}, set(external))
            self.assertEqual(compact['assetBase'],
                             f'https://raw.githubusercontent.com/Eximaq/mare-partida/{revision}/')
            self.assertEqual(set(compact['files']), set(full['files']))
            for path, payload in external.items():
                index, offset, size, mime = compact['files'][path]
                self.assertEqual((offset, size, mime), (0, len(payload), 'image/png'))
                self.assertEqual(compact['units'][index],
                                 [path, len(payload), hashlib.sha256(payload).hexdigest(), True])
                self.assertFalse((compact_site / path).exists())
            for path, payload in metadata.items():
                index, offset, size, _ = compact['files'][path]
                unit = compact['units'][index]
                self.assertEqual(len(unit), 3)
                self.assertEqual((compact_site / path).read_bytes(), payload)
                self.assertEqual((compact_site / unit[0]).read_bytes()[offset:offset + size], payload)
            for path, payload in originals.items():
                self.assertEqual((repo / path).read_bytes(), payload)
            self.assertLess(sum(f.stat().st_size for f in compact_site.rglob('*') if f.is_file()),
                            100_000)
            for page in ('index.html', 'ui-preview.html'):
                self.assertIn('data-remote-game-assets', (compact_site / page).read_text())
                self.assertNotIn('data-remote-game-assets', (full_site / page).read_text())

    def test_v6_transport_preserves_exact_standalone_atlas_bytes(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            originals = {
                f'assets/player-v6/{profile}/body.fixture.webp':
                    random.Random(seed).randbytes(100_000)
                for seed, profile in enumerate(('desktop', 'mobile', 'economy'))
            }
            for name, payload in originals.items():
                target = root / name
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(payload)
            catalog = build_catalog(root)
            self.assertEqual(set(catalog['files']), set(originals))
            self.assertEqual(build_catalog(root), catalog)
            for name, payload in originals.items():
                index, offset, size, mime = catalog['files'][name]
                self.assertEqual((offset, size, mime), (0, len(payload), 'image/webp'))
                self.assertEqual(catalog['units'][index],
                                 [name, len(payload), hashlib.sha256(payload).hexdigest()])
                self.assertEqual((root / name).read_bytes(), payload)

    def test_compact_pages_caps_only_the_duplicated_small_file_bytes(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            target = root / 'assets/ui'
            target.mkdir(parents=True)
            payload = bytes(40 * 1024)
            for index in range(660):
                (target / f'{index}.png').write_bytes(payload)
            local = build_catalog(root)
            compact = build_catalog(root, external_roots=('assets/sprites-combat-v2/',))
            packed = lambda catalog: sum(size for path, size, _ in catalog['units']
                                         if path.startswith('loading-packs/'))
            self.assertGreater(packed(local), 24 * 1024 * 1024)
            self.assertLessEqual(packed(compact), 1024 * 1024)
            self.assertEqual(local['files'].keys(), compact['files'].keys())
            units = [(root / path).read_bytes() for path, _, _ in compact['units']]
            for path, (index, offset, size, _) in compact['files'].items():
                self.assertEqual(units[index][offset:offset + size], payload)
                self.assertEqual((root / path).read_bytes(), payload)

    def test_release_bytes_are_complete_and_versioned(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for path in ['assets/ui/slot.png', 'assets/player-v6/manifest.json',
                         'assets/player-v6/desktop/body.fixture.webp',
                         'player-v6/rig-engine.js', 'tools/rework-base-hd/base.zip',
                         'tools/rework-female-shared-base/index.json',
                         'portal/test.png', 'docs/review.png']:
                target = root / path
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(path.encode())
            first = build_catalog(root)
            self.assertEqual(set(first['files']), {
                'assets/ui/slot.png', 'assets/player-v6/manifest.json',
                'assets/player-v6/desktop/body.fixture.webp', 'player-v6/rig-engine.js'})
            for path, (unit, offset, size, _) in first['files'].items():
                data = (root / first['units'][unit][0]).read_bytes()
                self.assertEqual(data[offset:offset + size], (root / path).read_bytes())
            self.assertEqual(build_catalog(root), first)
            (root / 'assets/player-v6/desktop/body.fixture.webp').write_bytes(b'changed')
            self.assertNotEqual(first, build_catalog(root))


class BossPortraitPagesTest(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.repo = Path(self.temporary.name)
        self.prefix = 'assets/ui/boss-dungeons/portraits/'
        self.images = {self.prefix + name: bytes([index + 1]) * 65536
                       for index, name in enumerate(('krieg.png', 'buggy.jpg', 'akainu-hd.webp'))}
        self.retained = {
            self.prefix + 'late-bosses-provenance.json': b'{"source":"approved-originals"}',
            'assets/ui/boss-dungeons/preview.png': b'keep-the-preview-local',
            'assets/player-v6/manifest.json': b'{"version":6}',
            'boss-dungeon-ui.js': b'globalThis.bossUI = "original-direct-consumer";',
        }
        self.existing = 'assets/sprites-combat-v2/existing.png'
        self.originals = {**self.images, **self.retained, self.existing: b'existing' * 8192}
        for name, payload in self.originals.items():
            target = self.repo / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(payload)
        subprocess.run(['git', 'init', '--quiet'], cwd=self.repo, check=True)
        subprocess.run(['git', 'add', 'assets', 'boss-dungeon-ui.js'],
                       cwd=self.repo, check=True)
        self.revision = self.commit('Original boss portrait fixture')

    def commit(self, message):
        subprocess.run(['git', '-c', 'user.name=Catalogue test', '-c',
                        'user.email=catalogue@example.invalid', '-c', 'commit.gpgsign=false',
                        'commit', '--quiet', '-m', message], cwd=self.repo, check=True)
        return subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=self.repo).decode().strip()

    def site(self, name):
        site = self.repo / name
        for relative in self.originals:
            target = site / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(self.repo / relative, target)
        for page in ('index.html', 'ui-preview.html'):
            (site / page).write_text('<html lang="pt-BR"><script defer src="boss-dungeon-ui.js"></script></html>')
        return site

    def test_portraits_use_exact_revision_bytes_and_preserve_direct_consumers_under_budget(self):
        full_site, compact_site = self.site('full'), self.site('compact')
        write_catalog(full_site, None, ())
        # The existing external family alone cannot fit these original portraits.
        with patch('game_loading_catalog.PAGES_BUDGET', 100_000):
            write_catalog(compact_site, None, (), pages_asset_ref=self.revision)
        full = json.loads(next(full_site.glob('game-content-*.json')).read_text())
        compact = json.loads(next(compact_site.glob('game-content-*.json')).read_text())
        self.assertEqual(set(compact['files']), set(full['files']))
        self.assertEqual(compact['assetBase'],
                         f'https://raw.githubusercontent.com/Eximaq/mare-partida/{self.revision}/')
        for name, payload in self.images.items():
            index, offset, size, _ = compact['files'][name]
            self.assertEqual((offset, size), (0, len(payload)))
            self.assertEqual(compact['units'][index],
                             [name, len(payload), hashlib.sha256(payload).hexdigest(), True])
            self.assertFalse((compact_site / name).exists())
        for name, payload in self.originals.items():
            self.assertEqual((self.repo / name).read_bytes(), payload)
            self.assertEqual((full_site / name).read_bytes(), payload)
        for name, payload in self.retained.items():
            self.assertEqual((compact_site / name).read_bytes(), payload)
        for page in ('index.html', 'ui-preview.html'):
            html = (compact_site / page).read_text()
            self.assertIn('data-remote-game-assets', html)
            self.assertIn('src="boss-dungeon-ui.js"', html)
        self.assertLess(sum(p.stat().st_size for p in compact_site.rglob('*') if p.is_file()),
                        100_000)

    def test_modified_portrait_cannot_bind_an_older_revision(self):
        name = self.prefix + 'krieg.png'
        (self.repo / name).write_bytes(b'changed unpublished portrait')
        site = self.site('modified')
        with self.assertRaises(subprocess.CalledProcessError):
            write_catalog(site, None, (), pages_asset_ref=self.revision)
        self.assertTrue(all((site / name).exists() for name in self.images))

    def test_untracked_portrait_cannot_point_at_an_absent_remote_file(self):
        name = self.prefix + 'buggy.jpg'
        subprocess.run(['git', 'rm', '--cached', '--quiet', name], cwd=self.repo, check=True)
        revision = self.commit('Leave one portrait untracked')
        site = self.site('untracked')
        with self.assertRaisesRegex(ValueError, 'absent from the source revision'):
            write_catalog(site, None, (), pages_asset_ref=revision)
        self.assertTrue(all((site / name).exists() for name in self.images))

    def test_portraits_do_not_bypass_the_remaining_pages_budget(self):
        site = self.site('oversized')
        with patch('game_loading_catalog.PAGES_BUDGET', 100):
            with self.assertRaisesRegex(ValueError, 'Compact Pages site exceeds 100 bytes'):
                write_catalog(site, None, (), pages_asset_ref=self.revision)
        self.assertTrue(all((site / name).exists() for name in self.images))


class PvpPagesTest(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.repo = Path(self.temporary.name)
        self.prefix = 'assets/ui/pvp-results/'
        self.images = {self.prefix + name: bytes([index + 1]) * 65536
                       for index, name in enumerate(('victory.gif', 'victory.webp',
                                                     'defeat.gif', 'defeat.webp'))}
        self.retained = {self.prefix + 'manifest.json': b'{"source":"original-art"}',
                         self.prefix + 'extra.png': b'keep-unregistered-images-local',
                         'assets/ui/loading/common.png': b'common' * 100}
        self.existing = 'assets/sprites-combat-v2/existing.png'
        self.originals = {**self.images, **self.retained, self.existing: b'original' * 8192}
        for name, payload in self.originals.items():
            target = self.repo / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(payload)
        subprocess.run(['git', 'init', '--quiet'], cwd=self.repo, check=True)
        subprocess.run(['git', 'add', 'assets'], cwd=self.repo, check=True)
        self.revision = self.commit('Original PvP art fixture')

    def commit(self, message):
        subprocess.run(['git', '-c', 'user.name=Catalogue test', '-c',
                        'user.email=catalogue@example.invalid', '-c', 'commit.gpgsign=false',
                        'commit', '--quiet', '-m', message], cwd=self.repo, check=True)
        return subprocess.check_output(['git', 'rev-parse', 'HEAD'],
                                       cwd=self.repo).decode().strip()

    def site(self, name):
        site = self.repo / name
        shutil.copytree(self.repo / 'assets', site / 'assets')
        for page in ('index.html', 'ui-preview.html'):
            (site / page).write_text('<html lang="pt-BR"><body>Game</body></html>')
        return site

    def test_only_the_four_result_images_leave_compact_pages_without_entering_installation(self):
        full_site = self.site('full')
        write_catalog(full_site, None, ())
        compact_site = self.site('compact')
        # The regular external image alone is insufficient. These four result
        # images must leave Pages without becoming part of the initial download.
        with patch('game_loading_catalog.PAGES_BUDGET', 100_000):
            write_catalog(compact_site, None, (), pages_asset_ref=self.revision)
        for site in (full_site, compact_site):
            catalog = json.loads(next(site.glob('game-content-*.json')).read_text())
            self.assertFalse(any(name.startswith(self.prefix) for name in catalog['files']))
            self.assertFalse(any(unit[0].startswith(self.prefix) for unit in catalog['units']))
        for name, payload in self.images.items():
            self.assertEqual((full_site / name).read_bytes(), payload)
            self.assertFalse((compact_site / name).exists())
            self.assertEqual((self.repo / name).read_bytes(), payload)
        for name, payload in self.retained.items():
            self.assertEqual((compact_site / name).read_bytes(), payload)
        compact = json.loads(next(compact_site.glob('game-content-*.json')).read_text())
        self.assertEqual([unit[0] for unit in compact['units'] if len(unit) == 4],
                         [self.existing])
        expected = ('data-pvp-result-assets="https://raw.githubusercontent.com/'
                    f'Eximaq/mare-partida/{self.revision}/{self.prefix}"')
        for page in ('index.html', 'ui-preview.html'):
            self.assertIn(expected, (compact_site / page).read_text())
            self.assertNotIn('data-pvp-result-assets', (full_site / page).read_text())
        self.assertLess(sum(f.stat().st_size for f in compact_site.rglob('*') if f.is_file()),
                        100_000)

    def test_modified_result_art_cannot_bind_an_older_revision(self):
        name = self.prefix + 'victory.gif'
        (self.repo / name).write_bytes(b'new unpublished animation')
        site = self.site('modified')
        with self.assertRaises(subprocess.CalledProcessError):
            write_catalog(site, None, (), pages_asset_ref=self.revision)
        self.assertTrue((site / name).exists(), 'validation fails before removing any artwork')
        self.assertNotIn('data-pvp-result-assets', (site / 'index.html').read_text())

    def test_untracked_result_art_cannot_be_published_at_an_absent_remote_url(self):
        name = self.prefix + 'defeat.webp'
        subprocess.run(['git', 'rm', '--cached', '--quiet', name], cwd=self.repo, check=True)
        revision = self.commit('Leave one result image untracked')
        site = self.site('untracked')
        with self.assertRaisesRegex(ValueError, 'absent from the source revision'):
            write_catalog(site, None, (), pages_asset_ref=revision)
        self.assertTrue((site / name).exists())

    def test_result_externalization_does_not_bypass_the_remaining_pages_budget(self):
        site = self.site('oversized')
        with patch('game_loading_catalog.PAGES_BUDGET', 100):
            with self.assertRaisesRegex(ValueError, 'Compact Pages site exceeds 100 bytes'):
                write_catalog(site, None, (), pages_asset_ref=self.revision)
        self.assertTrue(all((site / name).exists() for name in self.images))
        self.assertTrue((site / self.existing).exists())


if __name__ == '__main__':
    unittest.main()

