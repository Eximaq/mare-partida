"""Private static catalogue coverage without credentials or a live origin."""
import hashlib
import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
from sync_runtime_cache import sync


class CatalogueSync(unittest.TestCase):
    def test_only_art_and_stable_hashes(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            overlay = root / 'delta'
            content = {'units': [['assets/old.png', 1, hashlib.sha256(b'a').hexdigest()]],
                       'files': {'assets/old.png': [0, 0, 1, 'image/png']},
                       'portUnits': [0], 'patches': {}}
            data = json.dumps(content).encode()
            name = 'game-content-' + hashlib.sha256(data).hexdigest()[:24] + '.json'
            (root / name).write_bytes(data)
            html = root / 'game.html'
            html.write_text(f'<html data-game-content="{name}">', encoding='utf8')
            for rel in ('assets/old.png', 'assets/ui/items-approved/apple.webp', 'assets/ui/coliseu/frame.png',
                        'assets/ignore.json', 'private/profile.png'):
                file = overlay / rel
                file.parent.mkdir(parents=True, exist_ok=True)
                file.write_bytes(b'new')
            first = sync(html, root, overlay, root)
            self.assertEqual((first['added'], first['updated']), (1, 1))
            updated = json.loads((root / first['catalog']).read_bytes())
            self.assertEqual(updated['portUnits'], [0])
            self.assertEqual(len(updated['files']), 2)
            self.assertIn('assets/ui/items-approved/apple.webp', updated['files'])
            self.assertEqual(updated['units'][0][2], hashlib.sha256(b'new').hexdigest())
            self.assertEqual((root / name).read_bytes(), data)
            self.assertEqual(sync(html, root, overlay, root),
                             {'catalog': first['catalog'], 'added': 0, 'updated': 0})
            before = html.read_bytes()
            (root / first['catalog']).write_bytes(b'corrupt')
            with self.assertRaises(ValueError):
                sync(html, root, overlay, root)
            self.assertEqual(before, html.read_bytes())


if __name__ == '__main__':
    unittest.main()
