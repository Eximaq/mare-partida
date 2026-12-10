"""Exercise the real publication copy/cache stages with the expedition assets."""
import ast
import hashlib
from pathlib import Path
import re
import shutil
import tempfile
import unittest


REPO = Path(__file__).resolve().parents[1]
TREE = ast.parse((REPO / 'tools/build_pages.py').read_text(encoding='utf-8'))


def statement(predicate):
    return next(node for node in TREE.body if predicate(node))


def execute(node, scope):
    exec(compile(ast.Module(body=[node], type_ignores=[]), 'tools/build_pages.py', 'exec'), scope)


class ExpeditionPublication(unittest.TestCase):
    def test_versioned_scripts_and_art_share_one_export_without_copy_collision(self):
        scripts = ['assets/monsters/sea-king/encounter.js', 'assets/monsters/sea-king/neck-rig.js']
        html = (REPO / 'index.html').read_text(encoding='utf-8')
        for name in scripts:
            self.assertIn('src="' + name + '"', html)
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory) / 'source'
            out = Path(directory) / 'dist'
            (root / 'assets/monsters').mkdir(parents=True)
            shutil.copytree(REPO / 'assets/monsters/sea-king', root / 'assets/monsters/sea-king')
            (root / 'icones_menu_pirata').mkdir()
            retired = root / 'assets/ui/contracts-hd/family-source.png'
            retired.parent.mkdir(parents=True)
            retired.write_bytes(b'source-only')
            scope = dict(ROOT=root, OUT=out, web_files=scripts, Path=Path, shutil=shutil,
                         hashlib=hashlib, include_reviews=False, retired_item_inputs=set(), asset_versions={})
            execute(statement(lambda n: isinstance(n, ast.For) and isinstance(n.target, ast.Name)
                              and n.target.id == 'f' and isinstance(n.iter, ast.Name) and n.iter.id == 'web_files'), scope)
            execute(statement(lambda n: isinstance(n, ast.FunctionDef) and n.name == 'version_asset'), scope)
            versioned = re.sub(r'((?:src|href)=")([^"?]+)(")', scope['version_asset'], html)
            for name in scripts:
                expected = hashlib.sha256((root / name).read_bytes()).hexdigest()[:16]
                self.assertIn('src="' + name + '?v=' + expected + '"', versioned)
            execute(statement(lambda n: isinstance(n, ast.For) and isinstance(n.target, ast.Name)
                              and n.target.id == 'folder' and isinstance(n.iter, ast.List)
                              and ast.literal_eval(n.iter) == ['assets', 'icones_menu_pirata']), scope)
            for name in [*scripts, 'assets/monsters/sea-king/idle.webp', 'assets/monsters/sea-king/atlas.json']:
                self.assertEqual((out / name).read_bytes(), (root / name).read_bytes())
            self.assertFalse((out / retired.relative_to(root)).exists())


if __name__ == '__main__':
    unittest.main()
