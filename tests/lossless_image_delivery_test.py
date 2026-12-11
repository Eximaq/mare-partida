import hashlib
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
from lossless_image_delivery import build_image_variants


class LosslessDeliveryTest(unittest.TestCase):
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


if __name__ == '__main__':
    unittest.main()
