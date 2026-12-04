"""Compare current character HUDs with the supplied V4 reference ZIP (Pillow)."""
import argparse
import io
import json
import zipfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageOps

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for k in ('archive', 'captures', 'output'):
        parser.add_argument(k, type=Path)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(args.archive) as archive:
        index, = [n for n in archive.namelist() if n.endswith('/mapa_implementacao.json') and n.count('/') == 1]
        entries = json.loads(archive.read(index).decode('utf-8-sig'))['entries']
        for e in entries[51:]:
            k = e['id']
            if k in ('HUD-070', 'HUD-071'):
                continue  # The journal has its own verification.
            capture = Image.open(args.captures / (k + '.png')).convert('RGB')
            box = json.loads((args.captures / (k + '.json')).read_text())['box']
            x, y, w, h = box
            actual = capture.crop((round(x), round(y), round(x+w), round(y+h)))
            ref = Image.open(io.BytesIO(archive.read(index.rsplit('/', 1)[0]+'/'+e['proposal']))).convert('RGB')
            # Keep individual proportions. Leave the reference's own margins visible.
            def plate(img):
                return ImageOps.pad(img, (540, 380), method=Image.Resampling.LANCZOS, color='#111519')
            a, b = plate(ref), plate(actual)
            sheet = Image.new('RGB', (1620, 414), '#101519')
            for col, im in enumerate([a, b, Image.blend(a, b, .5)]):
                sheet.paste(im, (col*540, 32))
            d = ImageDraw.Draw(sheet)
            for col, label in enumerate([k+'  |  Referência V4','Jogo  |  área da janela','Sobreposição 50%  |  proporções preservadas']):
                d.text((col*540+10, 8), label, fill='white')
            sheet.save(args.output / (k+'.webp'), quality=88)
if __name__ == '__main__':
    main()
