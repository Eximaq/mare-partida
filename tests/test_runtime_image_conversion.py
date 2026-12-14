"""Regressions for the audited image conversion tool (Pillow required)."""

import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from PIL import Image


SCRIPT = Path(__file__).resolve().parents[1] / "tools/convert_runtime_image_formats.py"


class RuntimeImageConversionTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.sources = self.root / "sources"
        self.output = self.root / "output"
        self.sources.mkdir()
        self.output.mkdir()

    def source(self, name, image, **options):
        path = self.sources / name
        path.parent.mkdir(parents=True, exist_ok=True)
        image.save(path, **options)
        data = path.read_bytes()
        suffix = path.suffix
        runtime = name.replace(".png", ".webp").replace(".gif", "-animated.webp")
        entry = {
            "source": name,
            "runtime": runtime,
            "kind": {".png": "png-webp", ".webp": "webp-avif"}[suffix],
            "sourceSha256": hashlib.sha256(data).hexdigest(),
            "sourceBytes": len(data),
            "sourceGitBlob": hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest(),
        }
        if suffix == ".webp":
            entry["preferred"] = name.replace(".webp", ".avif")
        return entry

    def run_conversion(self, entries):
        plan = self.root / "plan.json"
        plan.write_text(json.dumps({"version": 1, "entries": entries}))
        return subprocess.run(
            [sys.executable, str(SCRIPT), "--plan", str(plan), "--source-root", str(self.sources),
             "--output-root", str(self.output)], capture_output=True, text=True, check=False,
        )

    def test_png_preserves_every_rgba_value_including_hidden_rgb(self):
        # Dropping exact=True corrupts nonzero RGB beneath fully transparent pixels.
        im = Image.new("RGBA", (3, 2))
        pixels = [(5, 81, 201, 0), (250, 17, 39, 1), (10, 200, 80, 127),
                  (60, 90, 120, 254), (255, 255, 255, 255), (0, 0, 0, 255)]
        im.putdata(pixels)
        entry = self.source("assets/test.png", im)
        original = (self.sources / entry["source"]).read_bytes()
        result = self.run_conversion([entry])
        self.assertEqual(result.returncode, 0, result.stderr)
        with Image.open(self.output / entry["runtime"]) as actual:
            self.assertEqual(actual.size, (3, 2))
            self.assertEqual(actual.convert("RGBA").tobytes(), bytes(value for pixel in pixels for value in pixel))
        self.assertEqual((self.sources / entry["source"]).read_bytes(), original)

    def test_changed_source_is_rejected_before_outputs_are_written(self):
        # Ignoring the source digest would silently convert a different PR revision.
        entry = self.source("assets/test.png", Image.new("RGBA", (2, 2), "red"))
        Image.new("RGBA", (2, 2), "blue").save(self.sources / entry["source"])
        result = self.run_conversion([entry])
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("source hash mismatch", result.stderr.lower())
        self.assertFalse((self.output / entry["runtime"]).exists())

    def test_check_validates_delivered_bytes_without_regenerating_them(self):
        entry = self.source("assets/test.png", Image.new("RGBA", (2, 2), "red"))
        self.assertEqual(self.run_conversion([entry]).returncode, 0)
        command = [sys.executable, str(SCRIPT), "--plan", str(self.root / "plan.json"),
                   "--source-root", str(self.sources), "--output-root", str(self.output), "--check"]
        clean = subprocess.run(command, capture_output=True, text=True, check=False)
        self.assertEqual(clean.returncode, 0, clean.stderr)
        path = self.output / entry["runtime"]
        Image.new("RGBA", (2, 2), "blue").save(path, lossless=True)
        modified = path.read_bytes()
        tampered = subprocess.run(command, capture_output=True, text=True, check=False)
        self.assertNotEqual(tampered.returncode, 0)
        self.assertIn("runtime hash mismatch", tampered.stderr.lower())
        self.assertEqual(path.read_bytes(), modified, "check must not repair a modified deliverable silently")

    def test_protected_skin_is_rejected(self):
        # A broad source list must not modify the user's protected character art.
        entry = self.source("assets/skins/visual-completo/luffy/test.png", Image.new("RGBA", (2, 2), "red"))
        result = self.run_conversion([entry])
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("protected", result.stderr.lower())
        self.assertFalse((self.output / entry["runtime"]).exists())

    def test_avif_keeps_webp_fallback_and_unmanaged_manifest_entries(self):
        # Rebuilding the conversion outputs must not remove UI SVG or compatibility aliases.
        im = Image.new("RGB", (64, 64))
        im.putdata([(x * 4, y * 4, (x + y) * 2) for y in range(64) for x in range(64)])
        entry = self.source("assets/background.webp", im, lossless=True)
        manifest_path = self.output / "assets/runtime-image-formats/manifest.json"
        manifest_path.parent.mkdir(parents=True)
        extra = {"source": "assets/settings.png", "runtime": "assets/settings.svg", "runtimeSha256": "svg-hash"}
        aliases = [{"source": "assets/heart.png", "runtime": "assets/heart.webp", "alias": True}]
        manifest_path.write_text(json.dumps({"version": 1, "entries": [extra], "compatibilityAliases": aliases}))
        result = self.run_conversion([entry])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual((self.sources / entry["source"]).read_bytes(), (self.output / entry["runtime"]).read_bytes())
        with Image.open(self.output / entry["preferred"]) as actual:
            self.assertEqual(actual.size, (64, 64))
            self.assertEqual(actual.format, "AVIF")
        manifest = json.loads(manifest_path.read_text())
        self.assertIn(extra, manifest["entries"])
        self.assertEqual(manifest["compatibilityAliases"], aliases)
        converted = next(x for x in manifest["entries"] if x["source"] == entry["source"])
        self.assertEqual(converted["runtime"], entry["source"])
        self.assertEqual(converted["preferred"], entry["preferred"])


if __name__ == "__main__":
    unittest.main()
