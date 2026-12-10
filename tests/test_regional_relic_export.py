"""Exercise actual image export and retain approval only for the approved source."""
import contextlib
import importlib.util
import io
import json
from pathlib import Path
import tempfile
import unittest

from PIL import Image


REPO = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location('regional_export', REPO / 'tools/export_regional_relics.py')
exporter = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(exporter)


class RegionalRelicExportTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        exporter.ROOT = Path(self.temp.name)
        exporter.SOURCE = exporter.ROOT / 'art-source/regional-relics'
        exporter.OUTPUT = exporter.ROOT / 'assets/ui/regional-relics'
        (exporter.SOURCE / 'originals').mkdir(parents=True)
        self.direction = json.loads((REPO / 'art-source/regional-relics/art-direction.json').read_text())
        (exporter.SOURCE / 'art-direction.json').write_text(json.dumps(self.direction))
        for entry in self.direction['entries']:
            image = Image.new('RGBA', (20, 20), (0, 0, 0, 0))
            image.paste((18, 48, 82, 255), (2, 2, 18, 18))
            image.save(exporter.SOURCE / 'originals' / (entry['id'] + '.png'))
        self.manifest_path = exporter.OUTPUT / 'manifest.json'

    def export(self):
        with contextlib.redirect_stdout(io.StringIO()):
            exporter.main()
        return json.loads(self.manifest_path.read_text())

    def approved_manifest(self):
        manifest = self.export()
        manifest.update(approved=True, productionEnabled=True, status='approved-integrated')
        manifest['integration'] = {'catalogIdsAssigned': True, 'runtimeRegistered': True,
                                   'note': 'Registered through MareItemArt.'}
        for index, entry in enumerate(manifest['items']):
            entry.update(approved=True, productionEnabled=True, catalogId=262+index,
                         regionId='region-'+str(index % 7),
                         catalogKind='poneglyph' if index < 7 else 'guardian-material')
        self.manifest_path.write_text(json.dumps(manifest))
        return manifest

    def test_fresh_assets_remain_unapproved(self):
        manifest = self.export()
        self.assertFalse(manifest['approved'])
        self.assertFalse(manifest['productionEnabled'])
        self.assertFalse(manifest['integration']['runtimeRegistered'])
        self.assertEqual(len(manifest['items']), 14)
        for entry in manifest['items']:
            self.assertFalse(entry['approved'])
            self.assertNotIn('catalogId', entry)

    def test_reexport_preserves_approval_and_registration_by_identity(self):
        before = self.approved_manifest()
        # The same item keeps its catalog identity even if an art author reorders the source manifest.
        self.direction['entries'].reverse()
        (exporter.SOURCE / 'art-direction.json').write_text(json.dumps(self.direction))
        after = self.export()
        for field in ['approved', 'productionEnabled', 'status', 'integration']:
            self.assertEqual(after[field], before[field], field)
        by_id = {entry['id']: entry for entry in before['items']}
        for entry in after['items']:
            previous = by_id[entry['id']]
            for field in ['approved', 'productionEnabled', 'catalogId', 'regionId', 'catalogKind',
                          'original', 'icon', 'losslessAlternative', 'detailPreview']:
                self.assertEqual(entry[field], previous[field], (entry['id'], field))

    def test_changed_art_does_not_inherit_approval_but_retains_catalog_identity(self):
        before = self.approved_manifest()
        entry = before['items'][0]
        source = exporter.ROOT / entry['original']['path']
        with Image.open(source) as opened:
            changed = opened.copy()
        changed.putpixel((5, 5), (230, 180, 20, 255))
        changed.save(source)
        after = self.export()
        changed_entry = next(item for item in after['items'] if item['id'] == entry['id'])
        self.assertEqual(changed_entry.get('catalogId'), entry['catalogId'])
        self.assertFalse(changed_entry['approved'])
        self.assertFalse(changed_entry['productionEnabled'])
        self.assertFalse(after['approved'])
        self.assertFalse(after['productionEnabled'])
        self.assertFalse(after['integration']['runtimeRegistered'])
        self.assertEqual(sum(item['approved'] for item in after['items']), 13)


if __name__ == '__main__':
    unittest.main()
