"""Packed textures are local build products, not nonexistent GitHub source URLs."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tools'))
from game_loading_catalog import build_catalog, split_pages_assets
from build_creature_atlases import install_atlases


class CreaturePublicationTest(unittest.TestCase):
    def test_generated_atlas_stays_local_when_originals_use_pinned_source(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp); out=root/'dist'
            original=Path('assets/sprites-combat-v2/example/idle.png')
            (root/original).parent.mkdir(parents=True)
            Image.new('RGBA',(64,64),(20,40,80,255)).save(root/original)
            for command in (['git','init','-q'], ['git','add',str(original)], ['git','-c','user.name=Test','-c','user.email=test@example.invalid','commit','-qm','source']):
                subprocess.run(command,cwd=root,check=True,capture_output=True)
            revision=subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip()
            (out/original).parent.mkdir(parents=True);shutil.copy2(root/original,out/original)
            packed=out/'assets/sprites-combat-v2/packed/example-0123456789abcdef01234567.webp'
            packed.parent.mkdir();Image.new('RGBA',(8,8),(20,40,80,255)).save(packed,lossless=True)
            catalog=build_catalog(out,roots=('assets',),external_roots=('assets/sprites-combat-v2/',))
            try:
                split_pages_assets(out,catalog,revision)
            except ValueError as exc:
                self.fail('Generated local art was treated as a committed remote file: '+str(exc))
            self.assertTrue(packed.is_file(),'Generated WebP must stay on the publication host')
            self.assertFalse((out/original).exists())
            unit=catalog['units'][catalog['files'][packed.relative_to(out).as_posix()][0]]
            self.assertNotEqual(unit[-1],True)

    def test_generated_mapping_is_loaded_before_the_renderer_and_changes_with_pixels(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)/'source';out=Path(tmp)/'out';root.mkdir();out.mkdir()
            name='assets/sprites-combat-v2/example/idle.png'
            path=root/name;path.parent.mkdir(parents=True)
            Image.new('RGBA',(32,32),(20,80,140,255)).save(path)
            scripts=json.loads(subprocess.check_output(['node','-e',"process.stdout.write(JSON.stringify(require('./tools/index_creature_clips.cjs').scripts))"],cwd=ROOT,text=True))
            for file in scripts:(root/file).write_text('')
            (root/'sprite-combat-v2-data.js').write_text('globalThis.MareSpriteCombatV2Data='+json.dumps({'example':{'clips':{'idle':{'south':{'image':name,'size':32,'frames':1}}}}})+';')
            def html():
                for file in ['index.html','ui-preview.html']:(out/file).write_text('<html lang="pt"><script src="sprite-combat-v2.js?v=source"></script></html>')
            html();first=install_atlases(root,out)
            first_html=(out/'index.html').read_text()
            self.assertLess(first_html.index('sprite-atlas-data.js'),first_html.index('sprite-combat-v2.js'))
            self.assertIn(first['mapping'][name]['image'],(out/'sprite-atlas-data.js').read_text())
            Image.new('RGBA',(32,32),(140,80,20,255)).save(path)
            html();second=install_atlases(root,out)
            self.assertNotEqual(first['mapping'][name]['image'],second['mapping'][name]['image'])
            self.assertNotEqual(first_html,(out/'index.html').read_text())


if __name__=='__main__':unittest.main()
