"""The exported lunge must contain two clothed legs, without a middle duplicate."""
import io
import json
import unittest
import zipfile
from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parents[1]


class SouthBladeFootOwnership(unittest.TestCase):
    def test_sword_lunge_keeps_both_legs_and_the_gap_between_them(self):
        with zipfile.ZipFile(ROOT / 'tools/rework-combat-wardrobe/south-blade-legs.zip') as archive:
            bank = json.loads(archive.read('register.json'))
            # Hand-inspected native coordinates in approved attack frame 5
            # (garment phase 4), independent of the generator's mapping math.
            for item, gap, left, right in (
                ('boots8', (295, 450, 312, 480), (213, 450, 243, 480), (351, 450, 379, 480)),
                ('pants21', (305, 410, 326, 430), (245, 410, 275, 430), (355, 410, 385, 430)),
            ):
                with self.subTest(item=item):
                    row = bank['rigs']['sword']['items'][item]['phases'][4]
                    canvas = Image.new('RGBA', (640, 640))
                    for part in ('rear', 'front'):
                        tile = row.get(part)
                        if tile:
                            plate = Image.open(io.BytesIO(archive.read(tile[0] + '.png'))).convert('RGBA')
                            canvas.alpha_composite(plate, tuple(tile[1:3]))
                    alpha = canvas.getchannel('A')
                    self.assertIsNone(alpha.crop(gap).getbbox(), item + ' generated a third leg in the lunge gap')
                    for foot in (left, right):
                        self.assertGreater(sum(alpha.crop(foot).histogram()[1:]), 400,
                                           item + ' lost a legitimate leg while removing the duplicate')


if __name__ == '__main__':
    unittest.main()
