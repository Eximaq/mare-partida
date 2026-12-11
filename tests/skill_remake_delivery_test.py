"""Release contracts for the WebP ability renderer and its on-demand artwork."""
import ast
import hashlib
import re
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
from game_loading_catalog import build_catalog


class SkillRemakeDeliveryTest(unittest.TestCase):
    def test_every_remake_script_referenced_by_the_page_is_exported(self):
        # Inspect the build's real declarative file list; importing the complete
        # release builder would also export every character archive and map.
        tree = ast.parse((ROOT / 'tools/build_pages.py').read_text())
        exported = set()
        for node in tree.body:
            value = None
            if isinstance(node, ast.Assign) and any(
                    isinstance(target, ast.Name) and target.id == 'web_files'
                    for target in node.targets):
                value = node.value
            elif isinstance(node, ast.AugAssign) and isinstance(node.target, ast.Name) and node.target.id == 'web_files':
                value = node.value
            if isinstance(value, (ast.List, ast.Tuple)):
                exported.update(item.value for item in value.elts
                                if isinstance(item, ast.Constant) and isinstance(item.value, str))
        scripts = set(re.findall(r'<script\b[^>]*\bsrc="(skill-remake-[^"]+\.js)"',
                                 (ROOT / 'index.html').read_text()))
        self.assertEqual(len(scripts), 3, 'Manifest, renderer and scene adapter are required together')
        self.assertEqual(scripts - exported, set(),
                         'The public HTML must not request a remake script omitted from dist')
        for script in scripts:
            self.assertTrue((ROOT / script).is_file(), script)

    def test_small_skill_atlases_do_not_join_unrelated_boot_icon_packs(self):
        boot = 'assets/ui/boot.png'
        atlas = 'assets/skills-remake-v4/small-effect.webp'
        originals = {boot: b'boot-icon-pixels', atlas: b'cold-skill-atlas-pixels'}
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for name, data in originals.items():
                file = root / name
                file.parent.mkdir(parents=True, exist_ok=True)
                file.write_bytes(data)
            catalog = build_catalog(root)
            boot_unit = catalog['units'][catalog['files'][boot][0]]
            self.assertNotIn(originals[atlas], (root / boot_unit[0]).read_bytes(),
                             'Opening a boot icon must not fetch optional skill artwork')
            index, offset, size, mime = catalog['files'][atlas]
            self.assertEqual((offset, size, mime), (0, len(originals[atlas]), 'image/webp'))
            self.assertEqual(catalog['units'][index],
                             [atlas, size, hashlib.sha256(originals[atlas]).hexdigest()])


if __name__ == '__main__':
    unittest.main()
