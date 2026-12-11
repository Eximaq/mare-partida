"""Packing contract: no pixel loss and no adoption of clipped source art."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from PIL import Image

PACKER = Path(__file__).with_name('pack_chronicles_vfx.py')


class PackingContract(unittest.TestCase):
    def run_pack(self, root, source, binding='chronicles:test:effect'):
        receipt = root / 'receipt.json'
        receipt.write_text(json.dumps([{'id': 'chronicles-test-32',
            'binding': binding, 'sourcePath': str(source),
            'attachment': 'ground', 'nativeFacing': 'upright',
            'subject': 'test fixture', 'prompt': 'test fixture, never publish'}]))
        return subprocess.run([sys.executable, str(PACKER), '--repo', str(root),
            '--receipts', str(receipt)], text=True, capture_output=True)

    def fixture(self, root, clipped=False):
        # 32 visibly different one-pixel poses; hidden RGB must survive too.
        image = Image.new('RGBA', (80, 40), (19, 23, 29, 0))
        for i in range(32):
            row, column = divmod(i, 8)
            image.putpixel((column * 10 + (0 if clipped else 5), row * 10 + 6),
                           (40 + i, 80, 120, 255))
        path = root / 'source.png'
        image.save(path)
        return path

    def test_roundtrip_and_ground_contact_preserve_source_pixels(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = self.fixture(root)
            result = self.run_pack(root, source)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            runtime = root / 'assets/skills-remake-v4/chronicles-test-32.webp'
            self.assertEqual(Image.open(source).convert('RGBA').tobytes(),
                             Image.open(runtime).convert('RGBA').tobytes())
            metadata = json.loads((root / 'docs/skills-remake-v4/sources/chronicles-test-32.json').read_text())
            self.assertEqual(metadata['uniqueVisibleFrameHashes'], 32)
            clip = metadata['runtimeClip']
            # Ground contact is visible pixel's lower edge, never empty tile bottom.
            frame = clip['frames'][0]
            self.assertEqual(clip['anchor'][1] - frame['offsetY'], 7)
            self.assertEqual(clip['sheet'], [80, 40])
            self.assertEqual(len(clip['frames']), 32)

    def test_rejects_clipping_before_publishing_any_runtime_image(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            result = self.run_pack(root, self.fixture(root, clipped=True))
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('boundary', result.stdout + result.stderr)
            self.assertFalse((root / 'assets/skills-remake-v4/chronicles-test-32.webp').exists())

    def test_unknown_kid_binding_is_rejected_before_writes(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            catalog = root / 'docs/skills-remake-v4/bindings-required.json'
            catalog.parent.mkdir(parents=True)
            catalog.write_text(json.dumps({'bindings': [
                {'binding': 'chronicles:eustass-kid:metal-arm'}]}))
            source = self.fixture(root)
            rejected = self.run_pack(root, source, 'chronicles:kid:metal-arm')
            self.assertNotEqual(rejected.returncode, 0)
            self.assertIn('unknown binding', rejected.stdout + rejected.stderr)
            self.assertFalse((root / 'assets/skills-remake-v4/chronicles-test-32.webp').exists())
            self.assertFalse((root / 'docs/skills-remake-v4/sources/chronicles-test-32.json').exists())
            accepted = self.run_pack(root, source, 'chronicles:eustass-kid:metal-arm')
            self.assertEqual(accepted.returncode, 0, accepted.stdout + accepted.stderr)


if __name__ == '__main__':
    unittest.main()
