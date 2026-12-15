"""Production V6 dependency closure, safe paths and complete LOD publication."""
import copy
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
from player_v6_release import validate_manifest


class PlayerV6Pages(unittest.TestCase):
    def setUp(self):
        self.manifest = json.loads((ROOT / 'assets/player-v6/manifest.json').read_text())

    def test_every_lod_and_layer_source_belongs_to_the_production_closure(self):
        release = validate_manifest(ROOT / 'assets/player-v6', self.manifest)
        self.assertEqual(set(release['profiles']), {'desktop', 'mobile', 'economy'})
        self.assertEqual(release['classes'], 7)
        self.assertEqual(release['weaponItems'], 42)
        for profile in release['profiles'].values():
            self.assertEqual(profile['images'], len(self.manifest['sources']))
            self.assertGreater(profile['bytes'], 0)
        self.assertEqual(len(release['resources']), len(self.manifest['sources']) * 3)

    def test_unsafe_or_non_image_resources_cannot_be_exported(self):
        key = next(iter(self.manifest['sources']))
        for path in ['../secret.webp', '/secret.webp', 'https://example.com/image.webp', 'saves.json']:
            with self.subTest(path=path), self.assertRaisesRegex(ValueError, 'Unsafe source path'):
                candidate = copy.deepcopy(self.manifest)
                candidate['lods']['economy']['sources'][key]['url'] = path
                validate_manifest(ROOT / 'assets/player-v6', candidate, check_images=False)

    def test_all_declared_sources_must_exist_in_every_lod(self):
        key = next(iter(self.manifest['sources']))
        for profile in ['desktop', 'mobile', 'economy']:
            with self.subTest(profile=profile), self.assertRaisesRegex(ValueError, 'LOD sources'):
                candidate = copy.deepcopy(self.manifest)
                del candidate['lods'][profile]['sources'][key]
                validate_manifest(ROOT / 'assets/player-v6', candidate, check_images=False)

    def test_v7_requires_both_approved_base_bodies_even_when_not_in_layer_catalog(self):
        self.assertEqual(self.manifest.get('visualRevision'), 'v7')
        for gender in ['male', 'female']:
            candidate = copy.deepcopy(self.manifest)
            source = candidate['baseBodyRefinement']['bodies'][gender]['source']
            del candidate['sources'][source]
            for profile in candidate['lods'].values():
                del profile['sources'][source]
            with self.subTest(gender=gender), self.assertRaisesRegex(ValueError, 'base body source'):
                validate_manifest(ROOT / 'assets/player-v6', candidate, check_images=False)

    def test_v7_cannot_publish_without_approved_base_registration(self):
        for amendment in ['missing', 'unapproved', 'incomplete']:
            candidate = copy.deepcopy(self.manifest)
            candidate['visualRevision'] = 'v7'
            if amendment == 'missing':
                candidate.pop('baseBodyRefinement', None)
            elif amendment == 'unapproved':
                candidate.setdefault('baseBodyRefinement', {})['approved'] = False
            else:
                candidate.setdefault('baseBodyRefinement', {}).setdefault('bodies', {}).pop('female', None)
            with self.subTest(amendment=amendment), self.assertRaisesRegex(ValueError, 'base body'):
                validate_manifest(ROOT / 'assets/player-v6', candidate, check_images=False)

    def test_all_four_directions_and_all_six_authored_actions_are_required(self):
        self.manifest['capabilities']['directions'].remove('west')
        with self.assertRaisesRegex(ValueError, 'Missing player direction'):
            validate_manifest(ROOT / 'assets/player-v6', self.manifest, check_images=False)
        self.setUp()
        self.manifest['classProfiles'][0]['actions'] = [a for a in self.manifest['classProfiles'][0]['actions'] if a['kind'] != 'hurt']
        with self.assertRaisesRegex(ValueError, 'Missing action'):
            validate_manifest(ROOT / 'assets/player-v6', self.manifest, check_images=False)


if __name__ == '__main__':
    unittest.main()
