#!/usr/bin/env python3
"""Deterministically extract approved Kaizoku item art; never draw new art.

Pillow is the only dependency.  The approved mapa_substituicao.json rectangles and
exclusions are authoritative.  Native crops preserve every retained RGBA pixel;
runtime PNGs use only nearest-neighbor resampling and transparent padding.
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import re
from collections import Counter
from pathlib import Path, PurePosixPath
from zipfile import ZipFile

import PIL
from PIL import Image, ImageDraw


EXPECTED_COUNT = 286
EXPECTED_ATLASES = 19
EXCLUDED_CATALOG_IDS = {187, 246, 251}
PNG_OPTIONS = {"format": "PNG", "compress_level": 9, "optimize": False}


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def png_bytes(image: Image.Image) -> bytes:
    stream = io.BytesIO()
    image.save(stream, **PNG_OPTIONS)
    return stream.getvalue()


def write_atomic(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_bytes(data)
    temporary.replace(path)


def write_json(path: Path, value: object) -> None:
    write_atomic(path, (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode())


def rectangle(value: object, width: int, height: int, label: str) -> tuple[int, int, int, int]:
    if not isinstance(value, list) or len(value) != 4:
        raise ValueError(f"{label}: expected [left, top, right, bottom]")
    if any(not isinstance(v, int) for v in value):
        raise ValueError(f"{label}: coordinates must be integer source pixels")
    left, top, right, bottom = value
    if not (0 <= left < right <= width and 0 <= top < bottom <= height):
        raise ValueError(f"{label}: invalid rectangle {value} for {width}x{height}")
    return left, top, right, bottom


def intersect(first: tuple[int, ...], second: tuple[int, ...]) -> tuple[int, ...] | None:
    left, top = max(first[0], second[0]), max(first[1], second[1])
    right, bottom = min(first[2], second[2]), min(first[3], second[3])
    return (left, top, right, bottom) if left < right and top < bottom else None


def alpha_count(image: Image.Image, floor: int = 1) -> int:
    return sum(image.getchannel("A").histogram()[floor + 1 :])


def pixels(image: Image.Image):
    return getattr(image, "get_flattened_data", image.getdata)()


def opaque_colors(image: Image.Image) -> set[tuple[int, int, int, int]]:
    return {tuple(pixel) for pixel in pixels(image) if pixel[3] > 1}


def extract(entry: dict, atlas: Image.Image) -> tuple[Image.Image, dict]:
    key = entry["key"]
    source_rect = rectangle(entry["source_rect"], *atlas.size, f"{key}.source_rect")
    approved_bbox = rectangle(entry["source_bbox"], *atlas.size, f"{key}.source_bbox")
    if intersect(source_rect, approved_bbox) != approved_bbox:
        raise ValueError(f"{key}: approved bbox must be contained by the source rectangle")

    image = atlas.crop(source_rect)
    unmasked_visible = alpha_count(image)
    excluded_visible = 0
    exclusion_records = []
    for raw in entry.get("source_exclude_rects", []):
        exclude = rectangle(raw, *atlas.size, f"{key}.source_exclude_rects")
        clipped = intersect(source_rect, exclude)
        if clipped is None:
            raise ValueError(f"{key}: exclusion does not intersect the source rectangle")
        local = (
            clipped[0] - source_rect[0],
            clipped[1] - source_rect[1],
            clipped[2] - source_rect[0],
            clipped[3] - source_rect[1],
        )
        excluded_here = alpha_count(image.crop(local))
        excluded_visible += excluded_here
        exclusion_records.append({"source_rect": list(exclude), "masked_alpha_gt_1": excluded_here})
        # These exclusions reproduce the already-approved PDF clip.  They remove
        # neighboring atlas symbols, never an inferred/automatically chosen area.
        ImageDraw.Draw(image).rectangle(
            (local[0], local[1], local[2] - 1, local[3] - 1), fill=(0, 0, 0, 0)
        )

    retained_visible = alpha_count(image)
    if retained_visible + excluded_visible != unmasked_visible:
        raise AssertionError(f"{key}: exclusion accounting failed")

    # The user authorized background cleanup only at alpha <= 1.  Preserve every
    # RGBA value at alpha >= 2; do not threshold faint outlines, recolor, or sharpen.
    original_pixels = list(pixels(image))
    cleaned_pixels = [(0, 0, 0, 0) if pixel[3] <= 1 else pixel for pixel in original_pixels]
    changed_alpha_one = sum(pixel[3] == 1 for pixel in original_pixels)
    image.putdata(cleaned_pixels)
    if alpha_count(image) != retained_visible:
        raise AssertionError(f"{key}: cleanup changed a retained visible pixel")
    if any(before != after for before, after in zip(original_pixels, cleaned_pixels) if before[3] > 1):
        raise AssertionError(f"{key}: cleanup changed retained RGBA values")

    native_bbox = image.getchannel("A").getbbox()
    if native_bbox is None:
        raise ValueError(f"{key}: source is empty after the approved exclusions")
    tight = image.crop(native_bbox)
    if alpha_count(tight) != retained_visible:
        raise AssertionError(f"{key}: tight crop lost retained alpha")
    global_bbox = [
        source_rect[0] + native_bbox[0], source_rect[1] + native_bbox[1],
        source_rect[0] + native_bbox[2], source_rect[1] + native_bbox[3],
    ]
    return tight, {
        "source_rect": list(source_rect),
        "source_bbox": list(approved_bbox),
        "source_exclude_rects": entry.get("source_exclude_rects", []),
        "exclusion_audit": exclusion_records,
        "extraction_bbox": global_bbox,
        "native_size": list(tight.size),
        "source_rect_alpha_gt_1": unmasked_visible,
        "excluded_alpha_gt_1": excluded_visible,
        "retained_alpha_gt_1": retained_visible,
        "cleaned_alpha_1": changed_alpha_one,
        "native_rgba_sha256": sha256(tight.tobytes()),
    }


def normalize(native: Image.Image, source: dict, size: int, occupancy: float) -> tuple[Image.Image, dict]:
    # Reproduce the approved PDF's projection exactly: source_bbox determines the
    # visual center/scale, while source_rect + exclusions determine the mask.
    # Faint atlas dust must not shrink or recenter the approved principal symbol.
    left, top, right, bottom = source["source_bbox"]
    native_left, native_top, _, _ = source["extraction_bbox"]
    factor = size * occupancy / max(right - left, bottom - top)
    center_x, center_y = (left + right) / 2, (top + bottom) / 2
    offset_x = size / 2 + (native_left - center_x) * factor
    offset_y = size / 2 + (native_top - center_y) * factor
    inverse = (1 / factor, 0, -offset_x / factor, 0, 1 / factor, -offset_y / factor)

    # Audit every source pixel whose center would fall outside the fixed canvas.
    # Alpha 2..32 is recorded rather than silently cleaned.  Never crop a detail
    # above that explicitly authorized guard threshold.
    clipped = []
    for index, pixel in enumerate(pixels(native)):
        if pixel[3] <= 1:
            continue
        x, y = index % native.width, index // native.width
        projected_x = offset_x + (x + 0.5) * factor
        projected_y = offset_y + (y + 0.5) * factor
        if not (0 <= projected_x < size and 0 <= projected_y < size):
            clipped.append([native_left + x, native_top + y, pixel[3]])
    clipped_max = max((pixel[2] for pixel in clipped), default=0)
    if clipped_max > 32:
        raise ValueError(f"Projection would clip source alpha {clipped_max} > 32; adjust the approved margin explicitly")

    # Nearest-neighbor selects existing RGBA values; there is no compositing or
    # smoothing.  Transparent fill is used only beyond the extracted source.
    canvas = native.transform(
        (size, size), Image.Transform.AFFINE, inverse,
        resample=Image.Resampling.NEAREST, fillcolor=(0, 0, 0, 0),
    )
    if not opaque_colors(canvas).issubset(opaque_colors(native)):
        raise AssertionError("Normalization introduced an RGBA color absent from the approved art")
    alpha_min, alpha_max = canvas.getchannel("A").getextrema()
    if alpha_min != 0 or alpha_max < 128:
        raise AssertionError("Runtime PNG must retain transparent and substantially opaque pixels")
    bbox = canvas.getchannel("A").getbbox()
    if bbox is None:
        raise AssertionError("Runtime art is empty")
    opaque_bbox = canvas.getchannel("A").point(lambda alpha: 255 if alpha >= 128 else 0).getbbox()
    return canvas, {
        "canvas_size": [size, size],
        "projected_native_size": [dimension * factor for dimension in native.size],
        "placement": [offset_x, offset_y],
        "inverse_affine": list(inverse),
        "scale": factor,
        "output_bbox_alpha_gt_1": list(bbox),
        "output_bbox_alpha_ge_128": list(opaque_bbox) if opaque_bbox else None,
        "requested_occupancy": occupancy,
        "actual_occupancy_alpha_gt_1": max(bbox[2] - bbox[0], bbox[3] - bbox[1]) / size,
        "actual_occupancy_alpha_ge_128": max(opaque_bbox[2] - opaque_bbox[0], opaque_bbox[3] - opaque_bbox[1]) / size if opaque_bbox else 0,
        "clipped_source_alpha_gt_1": len(clipped),
        "clipped_source_alpha_max": clipped_max,
        "clipped_source_pixels_x_y_alpha": clipped,
        "clip_guard_alpha_max": 32,
        "resampling": "nearest-neighbor",
        "runtime_rgba_sha256": sha256(canvas.tobytes()),
    }



def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, epilog=(
        "Example: python tools/export_approved_item_icons.py approved-sources.zip "
        "--output-dir exported --verify-manifest previous-export-manifest.json"))
    parser.add_argument("source", type=Path, help="Approved ZIP or its extracted directory")
    parser.add_argument("--output-dir", type=Path, required=True)
    parser.add_argument("--verify-manifest", type=Path, help="Compare every PNG hash with a prior export manifest")
    args = parser.parse_args()
    archive = None if args.source.is_dir() else ZipFile(args.source)

    def read(relative: str) -> bytes:
        path = PurePosixPath(relative)
        if path.is_absolute() or ".." in path.parts or "\\" in relative:
            raise ValueError("Approved package paths must be relative POSIX paths")
        return archive.read(relative) if archive else (args.source / path).read_bytes()

    try:
        mapping_bytes = read("mapa_substituicao.json")
        mapping = json.loads(mapping_bytes)
        entries = mapping["entries"]
        keys = [entry["key"] for entry in entries]
        if len(entries) != EXPECTED_COUNT or len(set(keys)) != EXPECTED_COUNT:
            raise ValueError(f"Expected exactly {EXPECTED_COUNT} unique approved item keys")
        if any(not re.fullmatch(r"[a-z0-9][a-z0-9-]*", key) for key in keys):
            raise ValueError("An item key is not a safe runtime filename")
        if any(entry.get("id") in EXCLUDED_CATALOG_IDS for entry in entries):
            raise ValueError("Full-character visuals are excluded from this item export")
        paths = sorted({entry["new_atlas"] for entry in entries})
        if len(paths) != EXPECTED_ATLASES:
            raise ValueError(f"Expected {EXPECTED_ATLASES} approved source atlases")
        expected = None
        if args.verify_manifest:
            expected = {entry["key"]: entry["png_sha256"]
                        for entry in json.loads(args.verify_manifest.read_text())["entries"]}
            if set(expected) != set(keys):
                raise ValueError("Golden manifest does not cover exactly the approved keys")

        atlases, atlas_records = {}, []
        for path in paths:
            if not path.startswith("artes/"):
                raise ValueError("Approved atlases must be under artes/ in the source package")
            data = read(path)
            declared = mapping["art_files"][path]
            if sha256(data) != declared["sha256"]:
                raise ValueError(f"Approved atlas hash differs: {path}")
            image = Image.open(io.BytesIO(data))
            image.load()
            if image.mode != "RGBA" or list(image.size) != declared["dimensions"]:
                raise ValueError(f"Approved atlas dimensions/mode differ: {path}")
            atlases[path] = image
            atlas_records.append({"path": path, "sha256": sha256(data), "size": list(image.size)})

        exported = []
        for entry in entries:
            key = entry["key"]
            try:
                native, source_audit = extract(entry, atlases[entry["new_atlas"]])
                icon, normalization_audit = normalize(native, source_audit, 128, 0.9)
            except Exception as error:
                raise RuntimeError(f"{key} ({entry['name']}): {error}") from error
            data = png_bytes(icon)
            digest = sha256(data)
            if expected is not None and digest != expected[key]:
                raise AssertionError(f"Approved PNG hash differs: {key}")
            filename = key + ".png"
            write_atomic(args.output_dir / filename, data)
            record = {field: entry.get(field) for field in (
                "key", "id", "name", "category", "rarity", "scope", "old_path",
                "new_atlas", "cell_index", "pdf_page", "slot_animation")}
            record.update(source_audit)
            record.update(normalization_audit)
            record.update({"file": filename, "png_sha256": digest, "png_bytes": len(data)})
            exported.append(record)

        manifest = {
            "format_version": 1,
            "source_repo": mapping["source_repo"],
            "source_commit": mapping["source_commit"],
            "approved_package": args.source.name,
            "approved_mapping": "mapa_substituicao.json",
            "approved_mapping_sha256": sha256(mapping_bytes),
            "approved_pdf": mapping.get("pdf"),
            "pillow_version": PIL.__version__,
            "source_atlases": atlas_records,
            "canvas_size": [128, 128], "occupancy": 0.9,
            "alpha_cleanup_max": 1, "clip_guard_alpha_max": 32,
            "png_compression": "lossless RGBA8; compression_level=9; optimize=false",
            "projection": "source_bbox sets 90% scale/center; source_rect and source_exclude_rects set the mask; nearest-neighbor only",
            "pixel_policy": "Preserve retained source RGBA; clear only alpha<=1 and approved exclusions. Record clipped source alpha 2..32; abort above32. No drawing, recoloring, smoothing, sharpening, or palette changes.",
            "css_policy": "100% canvas size; image-rendering:pixelated; object-fit:contain; do not apply a second 90% scale",
            "excluded_visuals": mapping["excluded_visuals"],
            "count": len(exported),
            "categories": dict(Counter(entry["category"] for entry in exported)),
            "total_runtime_bytes": sum(entry["png_bytes"] for entry in exported),
            "entries": exported,
        }
        write_json(args.output_dir / "export-manifest.json", manifest)
        print(json.dumps({"count": len(exported), "canvas_size": [128, 128],
                          "source_atlases": len(atlases), "total_runtime_bytes": manifest["total_runtime_bytes"],
                          "golden_hashes_verified": expected is not None}, indent=2))
    finally:
        if archive:
            archive.close()


if __name__ == "__main__":
    main()
