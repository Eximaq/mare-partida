#!/usr/bin/env python3
"""Validate the icon delivery from real PNG/PDF bytes and produce review evidence.

This is a read-only check of repository assets. Rendered pages and reports are
written only to --output. It does not regenerate or rewrite game artwork.
"""
from __future__ import annotations

import argparse
from collections import Counter
import hashlib
import json
import math
import os
from pathlib import Path
import re
import sys
import unicodedata

import PIL
from PIL import Image, ImageDraw
import pymupdf


ROOT = Path(__file__).resolve().parents[1]
CONTRACT_SIZES = {
    "assets/ui/character-studio/attributes/vitality.png": (64, 64),
    "assets/ui/talents/special/energyShield.png": (256, 256),
    "assets/ui/character-studio/summary/survival.png": (64, 64),
    "assets/ui/character-studio/summary/regeneration.png": (64, 64),
}


def local_file(value: str) -> Path:
    if not isinstance(value, str) or not value or Path(value).is_absolute():
        raise ValueError(f"Expected a repository-relative file: {value!r}")
    path = (ROOT / value).resolve()
    if not path.is_relative_to(ROOT) or not path.is_file():
        raise ValueError(f"Missing or out-of-repository file: {value}")
    return path


def text_key(value: str) -> str:
    value = unicodedata.normalize("NFKD", value).casefold()
    return re.sub(r"[^a-z0-9]+", "", value)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", default="assets/ui/icon-refresh-20261205/manifest.json")
    parser.add_argument("--pdf", default="docs/icon-audit-20261205/Kaizoku_Idle_Catalogo_Icones.pdf")
    parser.add_argument("--output", type=Path, default=Path("/tmp/mare-icon-identity"))
    parser.add_argument("--expected-assets", type=int, default=34)
    parser.add_argument("--expected-pages", type=int, default=13)
    parser.add_argument("--expected-pdf-images", type=int, default=57)
    parser.add_argument("--render-pages", type=int, nargs="+", default=[1, 3, 6, 12])
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    errors: list[str] = []
    warnings: list[str] = []
    report = {"manifest": args.manifest, "pngs": [], "variants": [], "sources": {}, "pdf": {},
              "errors": errors, "warnings": warnings,
              "versions": {"pillow": PIL.__version__, "pymupdf": getattr(pymupdf, "VersionBind", getattr(pymupdf, "__version__", "unknown"))}}

    def require(ok, message):
        if not ok:
            errors.append(str(message))
        return bool(ok)

    try:
        manifest = json.loads(local_file(args.manifest).read_text(encoding="utf-8"))
        assets, variants = manifest["assets"], manifest.get("variants", [])
        require(isinstance(assets, list), "manifest.assets must be an array")
        require(isinstance(variants, list), "manifest.variants must be an array")
    except Exception as exc:
        errors.append(f"Manifest: {exc}")
        assets, variants = [], []
    require(len(assets) == args.expected_assets, f"Expected {args.expected_assets} new artworks; found {len(assets)}")
    require(len(variants) == 2, f"Expected two character-summary derivatives; found {len(variants)}")
    ids, paths, pixel_hashes = set(), set(), {}
    source_sizes, size_counts = {}, Counter()

    def inspect_icon(entry, derivative=False):
        label = entry.get("id") or entry.get("path", "(unnamed)")
        try:
            relative = entry["path"]
            path = local_file(relative)
            require(relative not in paths, f"Duplicate output path: {relative}")
            paths.add(relative)
            if not derivative:
                require(bool(entry.get("id")) and entry["id"] not in ids, f"Missing/duplicate icon ID: {label}")
                ids.add(entry.get("id"))
                require(entry.get("status") == "integrated", f"Unintegrated asset: {label}")
            expected = (entry["width"], entry["height"])
            require(expected in [(64, 64), (96, 96), (256, 256)], f"Unexpected declared dimensions: {label} {expected}")
            if relative in CONTRACT_SIZES:
                require(expected == CONTRACT_SIZES[relative], f"Changed canonical dimension contract: {relative}")
            raw = path.read_bytes()
            require(raw[:8] == b"\x89PNG\r\n\x1a\n", f"Not PNG: {relative}")
            require(len(raw) > 26 and raw[24:26] == b"\x08\x06", f"Expected RGBA8 PNG: {relative}")
            with Image.open(path) as check:
                check.verify()
            with Image.open(path) as opened:
                opened.load()
                require(opened.format == "PNG" and opened.mode == "RGBA", f"Expected PNG/RGBA: {relative}")
                require(opened.size == expected, f"PNG dimensions differ from manifest: {relative} {opened.size} != {expected}")
                rgba = opened.convert("RGBA")
            alpha = rgba.getchannel("A")
            low, high = alpha.getextrema()
            require(low == 0 and high > 0, f"Missing transparent background or empty artwork: {relative}")
            bbox = alpha.getbbox()
            require(bbox is not None, f"Blank artwork: {relative}")
            width, height = rgba.size
            edges = [alpha.crop((0, 0, width, 1)), alpha.crop((0, height - 1, width, height)),
                     alpha.crop((0, 0, 1, height)), alpha.crop((width - 1, 0, width, height))]
            edge_alpha = max(edge.getextrema()[1] for edge in edges)
            require(edge_alpha == 0, f"Artwork touches the export boundary: {relative}")
            clear = alpha.histogram()[0] / (width * height)
            require(0.02 < clear < 0.98, f"Suspicious empty/opaque coverage: {relative}: {clear:.3f}")
            if relative.startswith("assets/ui/character-studio/"):
                require(0.20 < clear < 0.95, f"Character studio transparent-symbol contract: {relative}: {clear:.3f}")
            digest = hashlib.sha256(raw).hexdigest()
            if entry.get("sha256"):
                require(digest == entry["sha256"], f"PNG sha256 differs from manifest: {relative}")
            # Compare pixels, not metadata. Derivatives intentionally reuse their source.
            pixels = hashlib.sha256(rgba.resize((96, 96), Image.Resampling.NEAREST).tobytes()).hexdigest()
            if not derivative:
                require(pixels not in pixel_hashes, f"Duplicate artwork pixels: {label} and {pixel_hashes.get(pixels)}")
                pixel_hashes[pixels] = label
                size_counts[width] += 1
            record = {"id": label, "path": relative, "width": width, "height": height,
                      "bytes": len(raw), "sha256": digest, "normalizedPixelSha256": pixels,
                      "transparentFraction": round(clear, 5), "alphaBounds": bbox, "edgeAlpha": edge_alpha}
            report["variants" if derivative else "pngs"].append(record)
            source = entry.get("source")
            if not derivative or source:
                source_path = local_file(source)
                if source not in source_sizes:
                    with Image.open(source_path) as original:
                        original.load()
                        source_sizes[source] = original.size
                rect = entry.get("sourceRect")
                if not derivative or rect is not None:
                    require(isinstance(rect, list) and len(rect) == 4 and all(isinstance(v, int) for v in rect),
                            f"Invalid source rectangle: {label}")
                    if isinstance(rect, list) and len(rect) == 4 and all(isinstance(v, int) for v in rect):
                        x, y, w, h = rect
                        sw, sh = source_sizes[source]
                        require(x >= 0 and y >= 0 and w > 0 and h > 0 and x + w <= sw and y + h <= sh,
                                f"Source rectangle exceeds original artwork: {label} {rect} within {(sw, sh)}")
        except Exception as exc:
            errors.append(f"{label}: {exc}")

    for entry in assets:
        inspect_icon(entry)
    for entry in variants:
        inspect_icon(entry, derivative=True)
    require(dict(size_counts) == {64: 1, 96: 15, 256: 18},
            f"Unexpected export contract distribution: {dict(size_counts)}")
    report["sources"] = {name: {"width": size[0], "height": size[1]} for name, size in sorted(source_sizes.items())}
    report["sizeCounts"] = dict(size_counts)

    # Canonical metadata must describe the bytes consumed by the existing UI.
    try:
        studio = json.loads(local_file("assets/ui/character-studio/manifest.json").read_text(encoding="utf-8"))
        studio_files = {entry["file"]: entry for entry in studio["files"]}
        for record in report["pngs"] + report["variants"]:
            prefix = "assets/ui/character-studio/"
            if not record["path"].startswith(prefix):
                continue
            short = record["path"][len(prefix):]
            item = studio_files.get(short)
            require(item is not None, f"Canonical character manifest is missing {short}")
            if item:
                require((item.get("width"), item.get("height")) == (record["width"], record["height"]),
                        f"Stale character manifest dimensions: {short}")
                require(item.get("sha256") == record["sha256"], f"Stale character manifest checksum: {short}")
    except Exception as exc:
        errors.append(f"Character manifest: {exc}")

    try:
        pdf_path = local_file(args.pdf)
        with pymupdf.open(pdf_path) as document:
            require(document.is_pdf and not document.needs_pass, "Catalog must be an unencrypted PDF")
            require(not document.is_repaired, "MuPDF had to repair the PDF structure")
            require(document.page_count == args.expected_pages,
                    f"Expected {args.expected_pages} PDF pages; found {document.page_count}")
            page_reports, image_xrefs, mask_xrefs, all_text, thumbnails = [], set(), set(), [], []
            for number, page in enumerate(document, 1):
                bounds = page.rect
                # INFINITE_RECT is intentional: default extraction omits clipped text,
                # which would conceal exactly the overflow this check must detect.
                data = page.get_text("dict", flags=0, clip=pymupdf.INFINITE_RECT())
                spans = [span for block in data["blocks"] if block["type"] == 0
                         for line in block["lines"] for span in line["spans"] if span["text"].strip()]
                require(bool(spans), f"PDF page {number} has no readable text")
                overflows = []
                for span in spans:
                    rect = pymupdf.Rect(span["bbox"])
                    if not all(math.isfinite(v) for v in rect) or rect.x0 < bounds.x0 - 1 or rect.y0 < bounds.y0 - 1 or rect.x1 > bounds.x1 + 1 or rect.y1 > bounds.y1 + 1:
                        overflows.append({"text": span["text"], "bbox": list(rect)})
                    require("\ufffd" not in span["text"], f"PDF page {number} contains replacement glyphs")
                require(not overflows, f"PDF page {number} has {len(overflows)} text spans outside its page")
                all_text.extend(span["text"] for span in spans)
                images = page.get_image_info(xrefs=True)
                image_overflows = []
                for info in images:
                    xref = info.get("xref", 0)
                    if xref:
                        image_xrefs.add(xref)
                    rect = pymupdf.Rect(info["bbox"])
                    if rect.x0 < bounds.x0 - 1 or rect.y0 < bounds.y0 - 1 or rect.x1 > bounds.x1 + 1 or rect.y1 > bounds.y1 + 1:
                        image_overflows.append(list(rect))
                require(not image_overflows, f"PDF page {number} has images outside its page")
                for image in page.get_images(full=True):
                    if image[1]:
                        mask_xrefs.add(image[1])
                page_reports.append({"page": number, "textSpans": len(spans), "images": len(images),
                                     "textOverflows": overflows, "imageOverflows": image_overflows})
                if number in args.render_pages:
                    page.get_pixmap(dpi=120, alpha=False).save(str(args.output / f"catalog-page-{number:02d}.png"))
                pix = page.get_pixmap(matrix=pymupdf.Matrix(0.34, 0.34), alpha=False)
                thumbnails.append(Image.frombytes("RGB", (pix.width, pix.height), pix.samples))
            require(len(image_xrefs) == args.expected_pdf_images,
                    f"Expected {args.expected_pdf_images} unique PDF artwork images; found {len(image_xrefs)}")
            require(bool(mask_xrefs), "PDF lost all image transparency masks")
            for number in args.render_pages:
                require(1 <= number <= document.page_count, f"Requested render page does not exist: {number}")
            corpus = text_key(" ".join(all_text))
            missing_labels = [entry.get("name", entry.get("id", "?")) for entry in assets
                              if not text_key(entry.get("name", "")) or text_key(entry.get("name", "")) not in corpus]
            if missing_labels:
                warnings.append("Catalog label wording requires review: " + ", ".join(missing_labels))
            if thumbnails:
                cell_w, cell_h, cols = max(im.width for im in thumbnails) + 12, max(im.height for im in thumbnails) + 24, 4
                sheet = Image.new("RGB", (cols * cell_w, math.ceil(len(thumbnails) / cols) * cell_h), "#d8dde4")
                draw = ImageDraw.Draw(sheet)
                for i, thumb in enumerate(thumbnails):
                    x, y = (i % cols) * cell_w + 6, (i // cols) * cell_h + 18
                    sheet.paste(thumb, (x, y))
                    draw.text((x, y - 14), f"Page {i + 1:02d}", fill="#15202b")
                sheet.save(args.output / "catalog-contact-sheet.png")
            report["pdf"] = {"path": args.pdf, "bytes": pdf_path.stat().st_size,
                             "sha256": hashlib.sha256(pdf_path.read_bytes()).hexdigest(),
                             "pageCount": document.page_count, "uniqueArtworkImages": len(image_xrefs),
                             "softMasks": len(mask_xrefs), "pages": page_reports,
                             "renderedPages": args.render_pages, "labelsForReview": missing_labels}
    except Exception as exc:
        errors.append(f"PDF: {exc}")

    report["ok"] = not errors
    (args.output / "review.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    lines = ["## Icon identity review", "",
             f"- PNG artwork files checked: {len(report['pngs'])}/{args.expected_assets}",
             f"- Character summary derivatives: {len(report['variants'])}/2",
             f"- Export dimensions: {dict(size_counts)}",
             f"- PDF pages: {report['pdf'].get('pageCount', 'unavailable')}/{args.expected_pages}",
             f"- Unique PDF artwork images: {report['pdf'].get('uniqueArtworkImages', 'unavailable')}/{args.expected_pdf_images}",
             f"- Errors: {len(errors)}", f"- Review notes: {len(warnings)}", "",
             "PNG alpha/pixel checks and PDF bounds checks do not replace visual review of the rendered pages.", ""]
    if errors:
        lines += ["### Errors", ""] + [f"- {message}" for message in errors] + [""]
    if warnings:
        lines += ["### Review notes", ""] + [f"- {message}" for message in warnings] + [""]
    summary = "\n".join(lines) + "\n"
    (args.output / "review.md").write_text(summary, encoding="utf-8")
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as handle:
            handle.write(summary)
    print(summary)
    print(f"Evidence: {args.output}")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
