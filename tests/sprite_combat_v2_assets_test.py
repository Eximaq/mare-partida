"""Verify every packed native frame against its original decoded RGBA hash."""
import hashlib,json,unittest
from pathlib import Path
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]

class NativeFrames(unittest.TestCase):
    def test_original_pixels_and_playback_ranges(self):
        files=list((ROOT/'assets/sprites-combat-v2').glob('*/metadata.json'))
        dungeon_names={'dungeon-'+name for name in ('alvida','morgan','buggy','kuro','krieg','arlong','smoker','wapol','crocodile')}
        self.assertEqual({path.parent.name for path in files if path.parent.name.startswith('dungeon-')},dungeon_names)
        priests={'shura','gendatsu','ohm'}
        self.assertEqual(sum(not path.parent.name.startswith('dungeon-') for path in files),30)
        # These three approved strips have their original metadata preserved in
        # place; the runtime registration additionally pins the whole PNG.
        runtime=(ROOT/'sprite-combat-v2-data.js').read_text(encoding='utf8')
        registry=json.loads(runtime.split('Object.assign(globalThis.MareSpriteCombatV2Data, ',1)[1].strip()[:-2])
        self.assertEqual(set(registry),priests)
        self.assertIn('satori',{path.parent.name for path in files})
        # The HD Dachshund (54f47d5b) scales and anchors its original frames
        # before packing. Pin every complete strip and verify each alpha box.
        inu=json.loads((ROOT/'tests/fixtures/inu-hd-atlases.json').read_text(encoding='utf8'))
        count=0
        for path in files:
            entry=json.loads(path.read_text(encoding='utf8'))
            for action,directions in entry['clips'].items():
                for direction,clip in directions.items():
                    if path.parent.name in priests:
                        record=registry[path.parent.name]['clips'][action][direction]
                        filename=path.parent/clip['image']
                        self.assertEqual(ROOT/record['image'],filename)
                        self.assertEqual(hashlib.sha256(filename.read_bytes()).hexdigest(),record['png_sha256'])
                        with Image.open(filename) as sheet:
                            size,frames=clip['size'],clip['frames']
                            self.assertEqual(sheet.size,(size*frames,size))
                            alpha=sheet.convert('RGBA').getchannel('A')
                            bounds=[alpha.crop((i*size,0,(i+1)*size,size)).getbbox() for i in range(frames)]
                            self.assertEqual([list(b) for b in bounds],record['bounds'])
                        count+=frames
                        continue
                    sheet=Image.open(ROOT/clip['image']).convert('RGBA')
                    self.assertEqual(sheet.size,(clip['size']*clip['frames'],clip['size']))
                    source=clip if 'rgba_sha256' in clip else entry['provenance']['clips'][action][direction]
                    self.assertEqual(len(source['rgba_sha256']),clip['frames'])
                    self.assertEqual(len(source['source_sizes']),clip['frames'])
                    if path.parent.name=='inu':
                        self.assertEqual(hashlib.sha256((ROOT/clip['image']).read_bytes()).hexdigest(),inu.pop(clip['image']))
                        self.assertEqual(len(clip['bounds']),clip['frames'])
                    for i,((w,h),digest) in enumerate(zip(source['source_sizes'],source['rgba_sha256'])):
                        if path.parent.name=='inu':
                            size=clip['size']
                            frame=sheet.crop((i*size,0,(i+1)*size,size))
                            self.assertEqual(list(frame.getchannel('A').getbbox()),clip['bounds'][i])
                            count+=1
                            continue
                        dx,dy=(clip['size']-w)//2,(clip['size']-h)//2
                        pixels=sheet.crop((i*clip['size']+dx,dy,i*clip['size']+dx+w,dy+h)).tobytes()
                        self.assertEqual(hashlib.sha256(pixels).hexdigest(),digest,(path.parent.name,action,direction,i))
                        count+=1
                    if action=='hurt':
                        self.assertFalse(clip['loop'])
                        self.assertGreater(clip['fps'],0)
                    if action=='hurt' and 'playback_frames' in clip:
                        self.assertLessEqual(clip['playback_start']+clip['playback_frames'],clip['frames'])
                        self.assertGreaterEqual(clip['playback_seconds'],.12)
                        self.assertLessEqual(clip['playback_seconds'],.22)
        self.assertFalse(inu)
        print('Verified',count,'packed frames across',len(files),'characters.')

if __name__=='__main__':unittest.main()
