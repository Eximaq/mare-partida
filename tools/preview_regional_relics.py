#!/usr/bin/env python3
"""Build the offline art review gallery and exact-size reading boards.

No network or game runtime is used. Run after the regional relics exporter.
"""
from __future__ import annotations

import argparse
import base64
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

PALETTE = {
    "sea": "#101a27",
    "panel": "#152235",
    "line": "#30465a",
    "text": "#f3ece1",
    "muted": "#a5b6c4",
    "gold": "#cba25b",
}
FONT_DIR = Path("/usr/share/fonts/truetype/dejavu")


def font(size: int, *, bold: bool = False, serif: bool = False):
    stem = "DejaVuSerif" if serif else "DejaVuSans"
    suffix = "-Bold" if bold else ""
    candidates = [
        FONT_DIR / f"{stem}{suffix}.ttf",
        Path("/usr/share/fonts/truetype/liberation2")
        / ("LiberationSerif-Bold.ttf" if serif else "LiberationSans-Regular.ttf"),
    ]
    for candidate in candidates:
        if candidate.is_file():
            return ImageFont.truetype(str(candidate), size)
    return ImageFont.load_default(size=size)


def wrap(draw, text: str, face, width: int) -> list[str]:
    lines: list[str] = []
    current = ""
    for word in text.split():
        trial = f"{current} {word}".strip()
        if current and draw.textlength(trial, font=face) > width:
            lines.append(current)
            current = word
        else:
            current = trial
    if current:
        lines.append(current)
    return lines


def centered(draw, text: str, x: int, y: int, width: int, face, fill, line_gap=6):
    lines = wrap(draw, text, face, width)
    box = face.getbbox("Ágj")
    step = box[3] - box[1] + line_gap
    for line in lines:
        line_width = draw.textlength(line, font=face)
        draw.text((x + (width - line_width) / 2, y), line, font=face, fill=fill)
        y += step
    return y


def paste_asset(board: Image.Image, path: Path, x: int, y: int, size: int):
    image = Image.open(path).convert("RGBA")
    image.thumbnail((size, size), Image.Resampling.NEAREST)
    board.alpha_composite(
        image, (x + (size - image.width) // 2, y + (size - image.height) // 2)
    )


def pair_entries(entries: list[dict]) -> list[tuple[dict, dict]]:
    stones = [entry for entry in entries if entry["kind"] == "poneglyph"]
    materials = {
        entry["guardianId"]: entry for entry in entries if entry["kind"] == "material"
    }
    return [(stone, materials[stone["guardianId"]]) for stone in stones]


def overview(root: Path, pairs: list[tuple[dict, dict]], output: Path):
    width, height = 2240, 1140
    board = Image.new("RGBA", (width, height), PALETTE["sea"])
    draw = ImageDraw.Draw(board)
    draw.rectangle((0, 0, width, 7), fill=PALETTE["gold"])
    draw.text(
        (46, 35), "Crônicas do Século Perdido",
        font=font(48, bold=True, serif=True), fill=PALETTE["text"]
    )
    draw.text(
        (48, 100), "Poneglyphs regionais e materiais dos guardiões",
        font=font(27), fill=PALETTE["muted"]
    )
    right_label = "14 artes  /  Lendária"
    rf = font(26, bold=True)
    draw.text(
        (width - 48 - draw.textlength(right_label, font=rf), 102),
        right_label, font=rf, fill=PALETTE["gold"]
    )
    gap, column, left = 14, 294, 49
    for index, (stone, material) in enumerate(pairs):
        x = left + index * (column + gap)
        draw.rectangle((x, 162, x + column, 1084), fill=PALETTE["panel"])
        draw.line((x, 162, x + column, 162), fill=PALETTE["gold"], width=3)
        centered(
            draw, stone["region"], x + 7, 181, column - 14,
            font(25, bold=True, serif=True), PALETTE["text"]
        )
        centered(
            draw, stone["guardian"], x + 7, 222, column - 14,
            font(21), PALETTE["muted"]
        )
        for entry, image_y, title_y in [(stone, 270, 557), (material, 682, 970)]:
            path = root / "art-source/regional-relics/hd512" / f"{entry['id']}.webp"
            paste_asset(board, path, x + 11, image_y, 272)
            centered(
                draw, entry["name"], x + 11, title_y, column - 22,
                font(23, bold=True), PALETTE["text"], line_gap=7
            )
        draw.line((x + 20, 654, x + column - 20, 654), fill=PALETTE["line"], width=1)
    draw.text(
        (49, 1104), "Prévia para avaliação visual. Fundos e nomes pertencem à prancha; os arquivos individuais são transparentes.",
        font=font(19), fill=PALETTE["muted"]
    )
    board.convert("RGB").save(output, optimize=True)


def inventory_reading(root: Path, entries: list[dict], output: Path):
    ordered = [entry for pair in pair_entries(entries) for entry in pair]
    width, row_height = 1280, 102
    board = Image.new("RGBA", (width, 170 + row_height * len(ordered) + 46), PALETTE["sea"])
    draw = ImageDraw.Draw(board)
    draw.rectangle((0, 0, width, 6), fill=PALETTE["gold"])
    draw.text((35, 26), "Leitura no inventário", font=font(36, bold=True, serif=True), fill=PALETTE["text"])
    draw.text(
        (36, 78), "Exibição em pixels reais. Amplie a imagem a 100% para comparar a leitura.",
        font=font(21), fill=PALETTE["muted"]
    )
    centers = [575, 765, 955, 1145]
    sizes = [32, 40, 56, 72]
    for center, size in zip(centers, sizes):
        centered(draw, f"{size} × {size} px", center - 80, 126, 160, font(22, bold=True), PALETTE["gold"])
    for index, entry in enumerate(ordered):
        y = 169 + index * row_height
        if index % 2 == 0:
            draw.rectangle((25, y, width - 25, y + row_height), fill=PALETTE["panel"])
        text_y = y + 22
        for line in wrap(draw, entry["name"], font(21, bold=True), 455):
            draw.text((40, text_y), line, font=font(21, bold=True), fill=PALETTE["text"])
            text_y += 27
        draw.text((40, y + 75), entry["guardian"], font=font(17), fill=PALETTE["muted"])
        source = root / "assets/ui/regional-relics" / f"{entry['id']}.png"
        for center, size in zip(centers, sizes):
            # This preview slot is UI decoration, never part of the exported asset.
            x, top = center - size // 2, y + (row_height - size) // 2
            draw.rectangle((x - 2, top - 2, x + size + 1, top + size + 1), outline=PALETTE["gold"], width=1)
            paste_asset(board, source, x, top, size)
    board.convert("RGB").save(output, optimize=True)


HTML_TEMPLATE = r"""<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>Poneglyphs e materiais — Kaizoku Idle</title>
<style>
:root{--sea:#101a27;--panel:#152235;--line:#30465a;--text:#f3ece1;--muted:#a5b6c4;--gold:#cba25b;--size:256px;--column:288px}
*{box-sizing:border-box}
html{background:var(--sea);color:var(--text);font-family:Arial,"DejaVu Sans",sans-serif}
body{margin:0;border-top:6px solid var(--gold)}
button,a,input{font:inherit}
button{cursor:pointer}
button:focus-visible,a:focus-visible{outline:3px solid #f2d590;outline-offset:4px}
[hidden]{display:none!important}
main{max-width:2100px;margin:auto;padding:32px clamp(16px,3vw,52px) 48px}
header{display:flex;align-items:flex-end;justify-content:space-between;gap:24px;margin-bottom:28px}
h1{font-family:Georgia,"DejaVu Serif",serif;font-size:clamp(30px,3.4vw,46px);line-height:1.12;margin:0 0 12px}
.subtitle{font-size:18px;color:var(--muted);margin:0;max-width:65ch;line-height:1.45}
.review{color:var(--gold);white-space:nowrap;font-size:16px;margin:0 0 3px}
.controls{display:flex;flex-wrap:wrap;align-items:flex-end;gap:16px 28px;border-top:1px solid var(--line);border-bottom:1px solid var(--line);padding:20px 0;margin-bottom:22px}
fieldset{border:0;padding:0;margin:0;min-width:0}
legend{font-size:14px;color:var(--muted);margin-bottom:9px;padding:0}
.buttons{display:flex;flex-wrap:wrap;gap:6px}
.choice{min-height:40px;border:1px solid #526376;background:var(--sea);color:var(--text);padding:8px 13px;border-radius:5px}
.choice[aria-pressed=true]{color:#101a27;background:var(--gold);border-color:var(--gold);font-weight:700}
.count{margin:0 0 9px auto;color:var(--muted);font-size:14px}
.gallery{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,var(--column)),1fr));gap:20px 18px;align-items:start}
.asset{margin:0;min-width:0;background:var(--panel);border-top:2px solid #7e6742;padding:16px 12px 18px}
.place{display:flex;flex-wrap:wrap;justify-content:center;gap:5px 10px;font-size:14px;color:var(--muted);margin:0 0 12px;line-height:1.4}
.place strong{color:var(--gold);font-weight:600}
.art-button{display:flex;border:0;padding:0;margin:0 auto;background:none;color:inherit;max-width:100%;border-radius:3px}
.stage{display:grid;place-items:center;isolation:isolate;width:min(var(--size),100%);max-width:100%;aspect-ratio:1;background:#101a27}
.art-button .stage{width:var(--size)}
.stage img{display:block;width:100%;height:100%;object-fit:contain;image-rendering:pixelated}
body[data-background=light] .stage{background:#f1eadf}
body[data-background=checker] .stage{background-color:#d0d4d9;background-image:linear-gradient(45deg,#a6b1bb 25%,transparent 25%),linear-gradient(-45deg,#a6b1bb 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#a6b1bb 75%),linear-gradient(-45deg,transparent 75%,#a6b1bb 75%);background-size:24px 24px;background-position:0 0,0 12px,12px -12px,-12px 0}
figcaption{text-align:center;margin-top:13px;max-width:36ch;margin-inline:auto}
.asset-name{font-size:18px;font-weight:700;line-height:1.35;margin:0}
.asset-kind{display:block;color:var(--muted);font-size:13px;margin-top:7px}
footer{margin-top:28px;max-width:85ch;color:var(--muted);font-size:14px;line-height:1.6}
dialog{padding:0;border:1px solid var(--gold);border-radius:7px;background:var(--panel);color:var(--text);width:min(720px,calc(100% - 24px));max-height:calc(100dvh - 24px);overflow:auto}
dialog::backdrop{background:rgba(0,8,18,.88)}
.dialog-header{display:flex;align-items:flex-start;gap:12px;padding:20px 20px 12px}
.dialog-header h2{font-family:Georgia,"DejaVu Serif",serif;margin:0 0 8px;font-size:clamp(22px,3vw,30px);line-height:1.15}
.dialog-header p{color:var(--muted);margin:0;font-size:15px}
.close{flex-shrink:0;margin-left:auto;color:var(--text);background:var(--sea);border:1px solid var(--line);border-radius:5px;min-width:44px;min-height:44px;font-size:24px}
.dialog-art{padding:0 20px}
.dialog-art .stage{width:min(512px,100%);margin:auto}
.dialog-footer{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:18px 20px 22px}
.dialog-footer a{color:#101a27;background:var(--gold);border-radius:5px;text-decoration:none;font-weight:700;padding:12px 16px}
.dialog-footer span{color:var(--muted);font-size:14px}
@media(max-width:600px){main{padding-top:24px}header{display:block}.review{margin-top:17px}.controls{gap:15px}.count{margin:0;align-self:center}.choice{padding:8px 11px}.gallery{gap:16px}.asset{padding:13px 10px 16px}.subtitle{font-size:16px}.dialog-header{padding:16px 16px 12px}.dialog-art{padding:0 12px}}
</style>
</head>
<body data-background="dark">
<main>
<header>
<div><h1>Crônicas do Século Perdido</h1><p class="subtitle">Poneglyphs e materiais dos guardiões regionais do Kaizoku Idle.</p></div>
<p class="review">Prévia para avaliação visual</p>
</header>
<section class="controls" aria-label="Controles da prévia">
<fieldset><legend>Artes</legend><div class="buttons" data-control="kind">
<button class="choice" type="button" data-value="all" aria-pressed="true">Todas</button>
<button class="choice" type="button" data-value="poneglyph" aria-pressed="false">Poneglyphs</button>
<button class="choice" type="button" data-value="material" aria-pressed="false">Materiais</button>
</div></fieldset>
<fieldset><legend>Fundo da arte</legend><div class="buttons" data-control="background">
<button class="choice" type="button" data-value="dark" aria-pressed="true">Escuro</button>
<button class="choice" type="button" data-value="light" aria-pressed="false">Claro</button>
<button class="choice" type="button" data-value="checker" aria-pressed="false">Xadrez</button>
</div></fieldset>
<fieldset><legend>Tamanho da visualização</legend><div class="buttons" data-control="size">
<button class="choice" type="button" data-value="128" aria-pressed="false">128 px</button>
<button class="choice" type="button" data-value="256" aria-pressed="true">256 px</button>
<button class="choice" type="button" data-value="512" aria-pressed="false">512 px</button>
</div></fieldset>
<p class="count" id="count" aria-live="polite">14 artes</p>
</section>
<section id="gallery" class="gallery" aria-label="Catálogo de artes regionais"></section>
<footer>Selecione uma arte para ampliar. Todos os itens têm raridade Lendária; as imagens individuais possuem fundo transparente, sem moldura de inventário. Os tamanhos se ajustam à largura disponível em telas pequenas. Esta prévia funciona inteiramente offline.</footer>
</main>
<dialog id="detail" aria-labelledby="detail-title">
<div class="dialog-header"><div><h2 id="detail-title"></h2><p id="detail-meta"></p></div><button class="close" id="close-detail" type="button" aria-label="Fechar ampliação">×</button></div>
<div class="dialog-art"><div class="stage"><img id="detail-image" alt="" width="512" height="512"></div></div>
<div class="dialog-footer"><span>Arte transparente em 512 × 512 px</span><a id="download" download>Baixar arte HD</a></div>
</dialog>
<script>
"use strict";
const entries = __ENTRIES__;
const gallery = document.getElementById("gallery");
const detail = document.getElementById("detail");
function openDetail(entry) {
  document.getElementById("detail-title").textContent = entry.name;
  document.getElementById("detail-meta").textContent = entry.region + " • " + entry.guardian + " • Lendária";
  const img = document.getElementById("detail-image");
  img.src = entry.image;
  img.alt = entry.name;
  const download = document.getElementById("download");
  download.href = entry.image;
  download.download = entry.id + "-512.webp";
  detail.showModal();
  document.getElementById("close-detail").focus();
}
entries.forEach(entry => {
  const figure = document.createElement("figure");
  figure.className = "asset";
  figure.dataset.kind = entry.kind;
  const place = document.createElement("p");
  place.className = "place";
  const region = document.createElement("strong");
  region.textContent = entry.region;
  const guardian = document.createElement("span");
  guardian.textContent = entry.guardian;
  place.append(region, guardian);
  const button = document.createElement("button");
  button.type = "button";
  button.className = "art-button";
  button.setAttribute("aria-label", "Ampliar " + entry.name);
  const stage = document.createElement("span");
  stage.className = "stage";
  const img = document.createElement("img");
  img.src = entry.image;
  img.alt = entry.name;
  img.width = 512;
  img.height = 512;
  img.decoding = "async";
  stage.append(img);
  button.append(stage);
  button.addEventListener("click", () => openDetail(entry));
  const caption = document.createElement("figcaption");
  const name = document.createElement("p");
  name.className = "asset-name";
  name.textContent = entry.name;
  const kind = document.createElement("span");
  kind.className = "asset-kind";
  kind.textContent = entry.kind === "poneglyph" ? "Poneglyph lendário" : "Material lendário";
  caption.append(name, kind);
  figure.append(place, button, caption);
  gallery.append(figure);
});
document.querySelectorAll("[data-control]").forEach(group => {
  group.addEventListener("click", event => {
    const button = event.target.closest("button[data-value]");
    if (!button) return;
    group.querySelectorAll("button").forEach(item =>
      item.setAttribute("aria-pressed", String(item === button)));
    const value = button.dataset.value;
    if (group.dataset.control === "kind") {
      let shown = 0;
      gallery.querySelectorAll(".asset").forEach(asset => {
        asset.hidden = value !== "all" && asset.dataset.kind !== value;
        if (!asset.hidden) shown += 1;
      });
      document.getElementById("count").textContent = shown + " artes";
    } else if (group.dataset.control === "background") {
      document.body.dataset.background = value;
    } else if (group.dataset.control === "size") {
      document.documentElement.style.setProperty("--size", value + "px");
      document.documentElement.style.setProperty("--column", (Number(value) + 32) + "px");
    }
  });
});
document.getElementById("close-detail").addEventListener("click", () => detail.close());
detail.addEventListener("click", event => {
  if (event.target !== detail) return;
  const rect = detail.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom) detail.close();
});
</script>
</body>
</html>
"""


def html_gallery(root: Path, entries: list[dict], output: Path, *, embed_images: bool = True):
    ordered = [entry for pair in pair_entries(entries) for entry in pair]
    embedded = []
    for entry in ordered:
        path = root / "art-source/regional-relics/hd512" / f"{entry['id']}.webp"
        if embed_images:
            encoded = base64.b64encode(path.read_bytes()).decode("ascii")
            image_url = f"data:image/webp;base64,{encoded}"
        else:
            image_url = f"../../../art-source/regional-relics/hd512/{entry['id']}.webp"
        embedded.append({
            "id": entry["id"], "name": entry["name"], "region": entry["region"],
            "guardian": entry["guardian"], "kind": entry["kind"],
            "image": image_url,
        })
    payload = json.dumps(embedded, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    template = HTML_TEMPLATE
    if not embed_images:
        template = template.replace(
            "Esta prévia funciona inteiramente offline.",
            "Esta prévia usa os arquivos HD da pasta do projeto e funciona offline "
            "quando a estrutura de diretórios é preservada.",
        )
    output.write_text(template.replace("__ENTRIES__", payload), encoding="utf-8")


def repository_thumbnail(source: Path, output: Path, size: tuple[int, int]) -> Path:
    """Reduce a review board; prefer PNG, then lossless or high-quality WebP.

    Lossy encoding, when needed for the 400 KB preview budget, affects only the
    thumbnail. The full-size review board and the individual art remain intact.
    """
    if not source.is_file():
        raise SystemExit(f"Missing full-size review image: {source}")
    with Image.open(source) as original:
        image = original.convert("RGB")
        image.thumbnail(size, Image.Resampling.LANCZOS)
        image.save(output, optimize=True)
        if output.stat().st_size >= 400_000:
            fallback = output.with_suffix(".webp")
            image.save(fallback, lossless=True, method=6, exact=True)
            output.unlink()
            output = fallback
            for quality in (95, 92, 88):
                if output.stat().st_size < 400_000:
                    break
                image.save(output, quality=quality, method=6, exact=True)
        if output.stat().st_size >= 400_000:
            raise SystemExit(f"Repository thumbnail exceeds 400 KB: {output}")
    return output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument(
        "--repo-only", action="store_true",
        help="Generate only lightweight repository previews; preserve existing full-size outputs.",
    )
    args = parser.parse_args()
    root = args.root.resolve()
    source = root / "art-source/regional-relics/art-direction.json"
    data = json.loads(source.read_text(encoding="utf-8"))
    entries = data["entries"]
    if len(entries) != 14 or len({entry["id"] for entry in entries}) != 14:
        raise SystemExit("The art direction must contain 14 distinct items.")
    pairs = pair_entries(entries)
    if len(pairs) != 7:
        raise SystemExit("Exactly seven regional Poneglyph/material pairs are required.")
    for entry in entries:
        for folder, extension, size in [
            ("assets/ui/regional-relics", "png", (128, 128)),
            ("art-source/regional-relics/hd512", "webp", (512, 512)),
        ]:
            path = root / folder / f"{entry['id']}.{extension}"
            if not path.is_file():
                raise SystemExit(f"Missing exported asset: {path}")
            with Image.open(path) as image:
                if image.size != size or image.mode != "RGBA":
                    raise SystemExit(f"Expected transparent RGBA {size}, found {image.mode} {image.size}: {path}")
    destination = root / "docs/chefes-regionais/poneglyphs"
    destination.mkdir(parents=True, exist_ok=True)
    files = []
    if not args.repo_only:
        overview(root, pairs, destination / "previa-geral.png")
        inventory_reading(root, entries, destination / "leitura-inventario.png")
        html_gallery(root, entries, destination / "previa.html")
        files.extend(destination / name for name in ("previa-geral.png", "leitura-inventario.png", "previa.html"))
    repository_html = destination / "previa-repo.html"
    html_gallery(root, entries, repository_html, embed_images=False)
    files.append(repository_html)
    files.append(repository_thumbnail(
        destination / "previa-geral.png", destination / "previa-geral-thumb.png", (1120, 570)
    ))
    files.append(repository_thumbnail(
        destination / "santuario-escala.png", destination / "santuario-escala-thumb.png", (960, 960)
    ))
    print(json.dumps({
        "items": len(entries), "regionalPairs": len(pairs),
        "files": [
            {"path": str(path), "bytes": path.stat().st_size}
            for path in files
        ],
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
