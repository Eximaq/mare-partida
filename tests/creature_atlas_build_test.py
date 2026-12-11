"""Protect creature positions and actual image pixels across packing and deduplication."""
import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import unittest
from PIL import Image

TOOLS = Path(__file__).resolve().parents[1] / 'tools'
sys.path.insert(0, str(TOOLS))


class CreatureAtlasBuildTest(unittest.TestCase):
    def build(self, source, output, clips):
        spec = importlib.util.find_spec('build_creature_atlases')
        self.assertIsNotNone(spec, 'Creature atlas builder must produce real cropped WebP frames')
        import build_creature_atlases
        return build_creature_atlases.build_atlases(source, output, clips, max_edge=128)

    def source(self, root, name, positions):
        path = root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        sheet = Image.new('RGBA', (32 * len(positions), 32))
        for index, (x, y, color) in enumerate(positions):
            sheet.paste(color, (index * 32 + x, y, index * 32 + x + 4, y + 5))
        sheet.save(path)
        return sheet, {'size': 32, 'frames': len(positions)}

    def test_trim_deduplicate_and_reconstruct_every_frame_with_partial_alpha(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp) / 'source'; output = Path(temp) / 'published'
            name = 'assets/sprites-combat-v2/example/walk-south.png'
            original, clip = self.source(root, name, [(2, 22, (23,77,190,128)), (10,18,(90,30,200,255)), (2,22,(23,77,190,128)), (0,0,(0,0,0,0))])
            before = (root/name).read_bytes()
            result = self.build(root, output, {name:clip})
            mapping = result['mapping'][name]
            self.assertEqual(len(mapping['rects']), 4)
            self.assertEqual(mapping['rects'][0], mapping['rects'][2])
            self.assertTrue(mapping['image'].endswith('.webp'))
            self.assertLess(mapping['width']*mapping['height'], original.width*original.height)
            with Image.open(output/mapping['image']) as encoded:
                self.assertEqual(encoded.size, (mapping['width'], mapping['height']))
                for index, rect in enumerate(mapping['rects']):
                    x,y,w,h,ox,oy=rect
                    reconstructed=Image.new('RGBA',(32,32))
                    reconstructed.paste(encoded.crop((x,y,x+w,y+h)), (ox,oy))
                    self.assertEqual(reconstructed.tobytes(), original.crop((index*32,0,(index+1)*32,32)).tobytes())
            self.assertEqual((root/name).read_bytes(), before)
            self.assertEqual(self.build(root, output, {name:clip})['mapping'], result['mapping'])

    def test_multiple_clips_share_a_texture_and_preserve_edge_pixels(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp)/'source';output=Path(temp)/'out'
            a='assets/sprites-combat-v2/example/idle.png';b='assets/sprites-combat-v2/example/hurt.png'
            _,ca=self.source(root,a,[(0,0,(1,2,3,255))]);_,cb=self.source(root,b,[(28,27,(44,55,66,255))])
            result=self.build(root,output,{a:ca,b:cb})
            self.assertEqual(result['mapping'][a]['image'],result['mapping'][b]['image'])
            self.assertEqual(result['mapping'][a]['rects'][0][4:],[0,0])
            self.assertEqual(result['mapping'][b]['rects'][0][4:],[28,27])

    def test_bad_geometry_missing_sources_and_unsafe_paths_stop_the_build(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp)/'source';output=Path(temp)/'out'
            name='assets/sprites-combat-v2/example/idle.png'
            _,clip=self.source(root,name,[(1,2,(1,2,3,255))])
            self.build(root,output,{name:clip})
            with self.assertRaises(ValueError): self.build(root,output,{name:{'size':32,'frames':2}})
            with self.assertRaises((ValueError,FileNotFoundError)): self.build(root,output,{'../outside.png':clip})
            with self.assertRaises(FileNotFoundError): self.build(root,output,{name.replace('idle','absent'):clip})


if __name__ == '__main__': unittest.main()
