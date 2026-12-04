"""Compare HUD-001..019 with the current V4 proposals. Inputs and output stay local."""
import argparse
import io
import json
import zipfile
from pathlib import Path
from PIL import Image, ImageDraw

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("captures", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(args.archive) as archive:
        indices = [n for n in archive.namelist() if n.endswith("/mapa_implementacao.json") and n.count("/") == 1]
        if len(indices) != 1:
            raise ValueError("O mapa vigente do pacote V4 não pôde ser identificado.")
        base = indices[0].rsplit("/", 1)[0]
        manifest = json.loads(archive.read(indices[0]))
        for entry in manifest["entries"][:19]:
            key = entry["id"]
            reference = Image.open(io.BytesIO(archive.read(base + "/" + entry["proposal"]))).convert("RGB")
            game = Image.open(args.captures / (key + "-viewport.png")).convert("RGB")
            if game.size != reference.size:
                raise ValueError(f"{key}: captura {game.size}, proposta {reference.size}")
            overlay = Image.blend(reference, game, 0.5)
            views = [reference, game, overlay]
            sheet = Image.new("RGB", (720 * len(views), 30 + round(720 * game.height / game.width)), "#141719")
            draw = ImageDraw.Draw(sheet)
            for index, (title, view) in enumerate(zip(("Referência V4", "Jogo", "Sobreposição 50%"), views)):
                draw.text((index * 720 + 8, 8), f"{key} | {title}", fill="white")
                view.thumbnail((720, sheet.height - 30))
                sheet.paste(view, (index * 720, 30))
            sheet.save(args.output / (key + ".jpg"), quality=90)
        print("19 comparações geradas com a mesma resolução de origem.")

if __name__ == "__main__":
    main()
