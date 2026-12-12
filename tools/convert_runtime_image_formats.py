#!/usr/bin/env python3
"""Reproduce the audited WebP/AVIF assets without changing their source masters.

Requires Pillow with WebP and AVIF support. Run from the repository root:
    python tools/convert_runtime_image_formats.py

Source SHA-256 and Git blob hashes are verified before any output is written.
PNG outputs must decode to the original RGBA pixels. The optimized GIF animations
remain unchanged after the documented size/quality evaluation. AVIF is a lossy preferred
background, with the original WebP retained as fallback and measured error.
"""

import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import math
from pathlib import Path, PurePosixPath
import re
import sys

from PIL import Image, ImageChops, ImageStat, __version__ as PILLOW_VERSION, features


MANIFEST = "assets/runtime-image-formats/manifest.json"
REPORT = "docs/runtime-image-formats/conversion-report.json"
WEBP_OPTIONS = {"lossless": True, "exact": True, "method": 6, "quality": 100}
AVIF_OPTIONS = {"quality": 95, "subsampling": "4:4:4", "speed": 6, "max_threads": 1}


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def safe_path(root, relative):
    path = PurePosixPath(relative)
    if path.is_absolute() or ".." in path.parts or not path.parts or "\\" in relative:
        raise ValueError(f"unsafe asset path: {relative}")
    if re.search(r"(^|[/_.-])(luffy|coby|zoro)([/_.-]|$)", relative, re.I) or "skins" in path.parts:
        raise ValueError(f"protected character asset: {relative}")
    resolved = (root / relative).resolve()
    if not resolved.is_relative_to(root.resolve()):
        raise ValueError(f"asset path escapes root: {relative}")
    return resolved


def verify_source(entry, source_root, output_root):
    path = safe_path(source_root, entry["source"])
    safe_path(output_root, entry["runtime"])
    if "preferred" in entry:
        safe_path(output_root, entry["preferred"])
    data = path.read_bytes()
    git_blob = hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()
    if (sha256(data) != entry["sourceSha256"] or len(data) != entry["sourceBytes"]
            or git_blob != entry["sourceGitBlob"]):
        raise ValueError(f"source hash mismatch: {entry['source']}")
    return path


def metadata(image):
    return {key: image.info[key] for key in ("icc_profile", "exif", "xmp") if image.info.get(key)}


def rgba_fingerprint(image):
    return sha256(image.convert("RGBA").tobytes())


def verify_identical(source, destination):
    with Image.open(destination) as actual:
        if source.size != actual.size or source.convert("RGBA").tobytes() != actual.convert("RGBA").tobytes():
            raise ValueError(f"decoded RGBA mismatch: {destination}")
        return {"rgbaEqual": True, "rgbaSha256": rgba_fingerprint(actual)}


def convert_png(source, destination, options):
    with Image.open(source) as original:
        rgba = original.convert("RGBA")
        rgba.save(destination, format="WEBP", **options, **metadata(original))
        validation = verify_identical(original, destination)
        return {"width": original.width, "height": original.height, "frames": 1,
                "validation": validation, "encoder": {"format": "WEBP", **options}}


def convert_avif(source, destination, fallback, options):
    with Image.open(source) as original:
        original.load()
        original.save(destination, format="AVIF", **options, **metadata(original))
        with Image.open(destination) as actual:
            actual.load()
            if original.size != actual.size:
                raise ValueError(f"AVIF dimensions mismatch: {destination}")
            before = original.convert("RGBA")
            after = actual.convert("RGBA")
            if before.getchannel("A").tobytes() != after.getchannel("A").tobytes():
                raise ValueError(f"AVIF alpha mismatch: {destination}")
            diff = ImageStat.Stat(ImageChops.difference(before.convert("RGB"), after.convert("RGB")))
            mse = sum(value * value for value in diff.rms) / 3
            psnr = 10 * math.log10(255 * 255 / mse) if mse else None
            if psnr is not None and psnr < 40:
                raise ValueError(f"AVIF fidelity below 40 dB PSNR: {destination} ({psnr:.3f})")
            icc_equal = original.info.get("icc_profile", b"") == actual.info.get("icc_profile", b"")
            if not icc_equal:
                raise ValueError(f"AVIF color profile mismatch: {destination}")
            validation = {"lossless": mse == 0, "alphaEqual": True, "iccProfileEqual": icc_equal,
                          "rgbPsnrDb": round(psnr, 6) if psnr is not None else None,
                          "rgbMeanAbsoluteError": round(sum(diff.mean) / 3, 6),
                          "rgbMaxAbsoluteError": max(value[1] for value in diff.extrema),
                          "sourceRgbaSha256": rgba_fingerprint(original), "preferredRgbaSha256": rgba_fingerprint(actual)}
        # The original decoded artwork and file bytes remain available as the fallback.
        data = source.read_bytes()
        if fallback != source:
            fallback.write_bytes(data)
        return {"width": original.width, "height": original.height, "frames": 1,
                "validation": validation, "encoder": {"format": "AVIF", **options}}


def convert_entry(entry, source_root, output_root, encoders):
    source = safe_path(source_root, entry["source"])
    runtime = safe_path(output_root, entry["runtime"])
    runtime.parent.mkdir(parents=True, exist_ok=True)
    if entry["kind"] == "png-webp":
        details = convert_png(source, runtime, {**WEBP_OPTIONS, **encoders.get("webp", {})})
    elif entry["kind"] == "webp-avif":
        preferred = safe_path(output_root, entry["preferred"])
        preferred.parent.mkdir(parents=True, exist_ok=True)
        details = convert_avif(source, preferred, runtime, {**AVIF_OPTIONS, **encoders.get("avif", {}), **entry.get("avif", {})})
    else:
        raise ValueError(f"unsupported conversion: {entry['kind']}")
    runtime_data = runtime.read_bytes()
    result = {"source": entry["source"], "runtime": entry["runtime"],
              "sourceSha256": entry["sourceSha256"], "sourceBytes": entry["sourceBytes"],
              "runtimeSha256": sha256(runtime_data), "runtimeBytes": len(runtime_data)}
    if entry.get("alias"):
        result["alias"] = True
    if "preferred" in entry:
        preferred_data = safe_path(output_root, entry["preferred"]).read_bytes()
        result.update(preferred=entry["preferred"], preferredSha256=sha256(preferred_data), preferredBytes=len(preferred_data))
    return result, {**entry, **result, **details}


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def check_outputs(entries, source_root, output_root):
    manifest = json.loads((output_root / MANIFEST).read_text(encoding="utf-8"))
    indexed = {entry["source"]: entry for entry in manifest["entries"]}
    for entry in entries:
        published = indexed.get(entry["source"], {})
        for field in ("runtime", "preferred"):
            if field not in entry:
                continue
            artifact = safe_path(output_root, entry[field])
            if published.get(field) != entry[field] or sha256(artifact.read_bytes()) != published.get(field + "Sha256"):
                raise ValueError(f"runtime hash mismatch: {entry[field]}")
        source = safe_path(source_root, entry["source"])
        with Image.open(source) as original:
            if entry["kind"] == "png-webp":
                verify_identical(original, safe_path(output_root, entry["runtime"]))
            else:
                with Image.open(safe_path(output_root, entry["preferred"])) as preferred:
                    if original.size != preferred.size or preferred.format != "AVIF":
                        raise ValueError(f"AVIF dimensions or format mismatch: {entry['preferred']}")
    print(json.dumps({"checkedEntries": len(entries), "status": "ok"}))


def delivery_totals(reports, external):
    png = [entry for entry in reports if entry["kind"] == "png-webp"]
    avif = [entry for entry in reports if entry["kind"] == "webp-avif"]
    png_source = sum(entry["sourceBytes"] for entry in png)
    png_runtime = sum(entry["runtimeBytes"] for entry in png)
    svg_source = sum(entry["sourceBytes"] for entry in external)
    svg_runtime = sum(entry["runtimeBytes"] for entry in external)
    avif_source = sum(entry["sourceBytes"] for entry in avif)
    avif_runtime = sum(entry["preferredBytes"] for entry in avif)
    return {"convertedPngCount": len(png), "svgCount": len(external), "preferredAvifCount": len(avif),
            "pngSourceBytes": png_source, "pngRuntimeBytes": png_runtime,
            "pngSavedBytes": png_source - png_runtime,
            "pngSavedPercent": round((1 - png_runtime / png_source) * 100, 6) if png_source else 0,
            "svgSourceBytes": svg_source, "svgRuntimeBytes": svg_runtime, "svgSavedBytes": svg_source - svg_runtime,
            "avifSourceWebpBytes": avif_source, "avifPreferredBytes": avif_runtime,
            "avifAlternativeSavedBytes": avif_source - avif_runtime,
            "avifAlternativeSavedPercent": round((1 - avif_runtime / avif_source) * 100, 6) if avif_source else 0,
            "note": "PNG/SVG figures compare replacement runtime files. AVIF figures compare optional alternatives only: both files remain published, and the scene Canvas still uses WebP. These are not package, repository or single-page-load savings."}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--plan", type=Path, default=Path(__file__).with_name("runtime_image_formats_plan.json"))
    parser.add_argument("--source-root", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--output-root", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--jobs", type=int, default=1)
    parser.add_argument("--check", action="store_true", help="validate sources and delivered bytes without regenerating")
    args = parser.parse_args()
    plan = json.loads(args.plan.read_text(encoding="utf-8"))
    entries = sorted(plan["entries"], key=lambda entry: entry["source"])
    if len({entry["source"] for entry in entries}) != len(entries):
        raise ValueError("duplicate conversion source")
    for entry in entries:
        verify_source(entry, args.source_root, args.output_root)
    if args.check:
        check_outputs(entries, args.source_root, args.output_root)
        return
    results = []
    reports = []
    with ThreadPoolExecutor(max_workers=max(1, args.jobs)) as executor:
        converted = executor.map(lambda entry: convert_entry(entry, args.source_root, args.output_root, plan.get("encoders", {})), entries)
        for runtime_entry, report_entry in converted:
            results.append(runtime_entry)
            reports.append(report_entry)
            print(json.dumps({"source": runtime_entry["source"], "bytes": runtime_entry["sourceBytes"],
                              "runtimeBytes": runtime_entry["runtimeBytes"], "preferredBytes": runtime_entry.get("preferredBytes")}), flush=True)
    manifest_path = args.output_root / MANIFEST
    manifest = json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.exists() else {"version": 1, "entries": []}
    managed = {entry["source"] for entry in entries}
    manifest["entries"] = sorted([entry for entry in manifest.get("entries", []) if entry["source"] not in managed] + results,
                                 key=lambda entry: entry["source"])
    write_json(manifest_path, manifest)
    write_json(args.output_root / REPORT, {"version": 1, "repository": plan.get("repository"),
                "encoderVersions": {"pillow": PILLOW_VERSION, "webp": features.version("webp"), "avif": features.version("avif")},
                "backgroundEvaluation": plan.get("backgroundEvaluation", []),
                "preservedAnimations": plan.get("preservedAnimations", []),
                "supplementalRuntimeEntries": plan.get("externalEntries", []),
                "totals": delivery_totals(reports, plan.get("externalEntries", [])), "entries": reports})


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, KeyError) as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)
