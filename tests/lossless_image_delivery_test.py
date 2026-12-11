import hashlib
import io
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
from lossless_image_delivery import build_image_variants, build_path_image_variants


class LosslessDeliveryTest(unittest.TestCase):
    def test_packed_icons_and_published_map_paths_get_exact_individual_responses(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            originals = {}
            for name, dimensions, color in [
                ('prototypes/maps/alabasta/assets/alabasta-structures.png', (64, 64), (120, 60, 20, 255)),
                ('assets/ui/marker.png', (12, 12), (180, 100, 40, 255)),
                ('assets/ui/quest.png', (12, 12), (40, 100, 180, 255)),
            ]:
                image = Image.new('RGBA', dimensions, color)
                file = root/name
                file.parent.mkdir(parents=True, exist_ok=True)
                image.save(file, compress_level=0)
                originals[name] = (file.read_bytes(), image)
            map_name, marker_name, quest_name = originals
            map_bytes, _ = originals[map_name]
            marker_bytes, _ = originals[marker_name]
            quest_bytes, _ = originals[quest_name]
            prefix = b'non-image pack member\0'
            packed = prefix + marker_bytes + quest_bytes
            pack_name = 'loading-packs/icons.bin'
            (root/pack_name).parent.mkdir()
            (root/pack_name).write_bytes(packed)
            catalog = {
                'units': [
                    [map_name, len(map_bytes), hashlib.sha256(map_bytes).hexdigest()],
                    [pack_name, len(packed), hashlib.sha256(packed).hexdigest()],
                ],
                'files': {
                    map_name: [0, 0, len(map_bytes), 'image/png'],
                    marker_name: [1, len(prefix), len(marker_bytes), 'image/png'],
                    quest_name: [1, len(prefix)+len(marker_bytes), len(quest_bytes), 'image/png'],
                },
            }
            variants = build_path_image_variants(root, root, catalog, jobs=1)
            self.assertEqual(set(variants), set(originals))
            self.assertNotEqual(variants[marker_name][2], variants[quest_name][2])
            for name, (source, image) in originals.items():
                target, size, digest = variants[name]
                self.assertLess(size, len(source))
                self.assertEqual(hashlib.sha256((root/target).read_bytes()).hexdigest(), digest)
                with Image.open(root/target) as variant:
                    self.assertEqual(variant.convert('RGBA').tobytes(), image.tobytes())
                self.assertEqual((root/name).read_bytes(), source)
            self.assertEqual((root/pack_name).read_bytes(), packed)
            self.assertEqual(build_path_image_variants(root, root, catalog, jobs=1), variants)
            self.assertEqual(len(list((root/'loading-packs/images').glob('*.webp'))), 3)
            constrained = root/'constrained'
            self.assertEqual(build_path_image_variants(root, constrained, catalog, jobs=1, byte_budget=500), {})
            self.assertFalse(list(constrained.rglob('*.webp')), 'unselected candidates must not leave orphan variants')

    def test_path_variants_validate_the_pack_and_slice_before_converting(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            image = Image.new('RGBA', (32, 32), (10, 70, 160, 255))
            buffer = io.BytesIO()
            image.save(buffer, 'PNG', compress_level=0)
            payload = buffer.getvalue()
            prefix = b'pack header'
            packed = prefix + payload
            pack_name = 'loading-packs/valid.bin'
            (root/pack_name).parent.mkdir()
            (root/pack_name).write_bytes(packed)
            valid_unit = [pack_name, len(packed), hashlib.sha256(packed).hexdigest()]
            logical = 'assets/ui/packed.png'
            valid_file = [0, len(prefix), len(payload), 'image/png']
            # No loose PNG exists: authoritative bytes come from the verified pack.
            variants = build_path_image_variants(root, root, {'units': [valid_unit], 'files': {logical: valid_file}}, jobs=1)
            self.assertIn(logical, variants)
            for unit, name, entry in [
                ([*valid_unit[:2], '0'*64], logical, valid_file),
                ([*valid_unit, True], logical, valid_file),
                (valid_unit, logical, [0, -1, len(payload), 'image/png']),
                (valid_unit, logical, [0, len(prefix)+1, len(payload), 'image/png']),
                (valid_unit, '../outside.png', valid_file),
                (valid_unit, '/absolute.png', valid_file),
                (valid_unit, 'assets\\outside.png', valid_file),
            ]:
                self.assertEqual(build_path_image_variants(root, root, {'units': [unit], 'files': {name: entry}}, jobs=1), {})

    def test_only_exact_individual_images_get_a_smaller_variant(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            original = root / 'assets/ui/test.png'
            original.parent.mkdir(parents=True)
            image = Image.new('RGBA', (64, 64), (50, 20, 100, 0))
            image.paste((180, 100, 40, 255), (8, 8, 56, 56))
            image.save(original, compress_level=0)
            source = original.read_bytes()
            digest = hashlib.sha256(source).hexdigest()
            unit = ['assets/ui/test.png', len(source), digest]
            files = {unit[0]: [0, 0, len(source), 'image/png']}
            catalog = {'units': [unit], 'files': files}
            variants = build_image_variants(root, root, catalog, jobs=1)
            name, size, output_hash = variants[digest]
            self.assertLess(size, len(source))
            self.assertEqual(hashlib.sha256((root/name).read_bytes()).hexdigest(), output_hash)
            with Image.open(root/name) as variant:
                self.assertEqual(variant.convert('RGBA').tobytes(), image.tobytes())
            self.assertEqual(original.read_bytes(), source)
            self.assertEqual(build_image_variants(root, root, catalog, jobs=1), variants)
            self.assertEqual(build_image_variants(root, root, catalog, jobs=1, byte_budget=500), {})
            for unavailable in [[*unit, True], ['loading-packs/test.bin', *unit[1:]],
                                [unit[0], unit[1], '0'*64]]:
                self.assertFalse(build_image_variants(root, root, {**catalog, 'units': [unavailable]}, jobs=1))

    def test_animation_and_colour_metadata_keep_original_delivery(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            directory = root/'assets'
            directory.mkdir()
            im = Image.new('RGB', (160, 160), 'red')
            im.save(directory/'animated.png', save_all=True, append_images=[Image.new('RGB', im.size, 'blue')], compress_level=0)
            im.save(directory/'profile.png', icc_profile=b'profile', compress_level=0)
            Image.new('RGBA', im.size, (80,120,150,190)).save(directory/'translucent.png', compress_level=0)
            Image.new('I;16', im.size, 4097).save(directory/'16bit.png', compress_level=0)
            files, units = {}, []
            for f in sorted(directory.iterdir()):
                data = f.read_bytes()
                name = f.relative_to(root).as_posix()
                files[name] = [len(units), 0, len(data), 'image/png']
                units.append([name, len(data), hashlib.sha256(data).hexdigest()])
            self.assertFalse(build_image_variants(root, root, {'units': units, 'files': files}, jobs=1))
            self.assertFalse(build_path_image_variants(root, root, {'units': units, 'files': files}, jobs=1))
            combined = bytearray()
            packed_files = {}
            for name, entry in files.items():
                data = (root/name).read_bytes()
                packed_files[name] = [0, len(combined), len(data), 'image/png']
                combined.extend(data)
            pack = root/'loading-packs/unsupported.bin'
            pack.parent.mkdir()
            pack.write_bytes(combined)
            packed_units = [['loading-packs/unsupported.bin', len(combined), hashlib.sha256(combined).hexdigest()]]
            self.assertFalse(build_path_image_variants(root, root, {'units': packed_units, 'files': packed_files}, jobs=1))


if __name__ == '__main__':
    unittest.main()
