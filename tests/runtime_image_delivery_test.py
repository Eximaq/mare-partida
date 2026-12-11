"""Regression coverage for explicitly approved image format replacements."""
import base64
import hashlib
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
from game_loading_catalog import build_catalog
from runtime_image_delivery import load_runtime_images, publish_runtime_images

WEBP = base64.b64decode('UklGRh4AAABXRUJQVlA4TBEAAAAvC8ACAAdQstIWpf+BiOh/AAA=')
PNG = b'original-png-master'
AVIF = b'\x00\x00\x00\x20ftypavif' + b'preferred-image-bytes'


def digest(data):
    return hashlib.sha256(data).hexdigest()


def put(root, path, data):
    target = root / path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
    return target


def manifest(root, entries, **extra):
    return put(root, 'assets/runtime-image-formats/manifest.json',
               json.dumps({'version': 1, 'entries': entries, **extra}).encode())


class RuntimeImageCatalogTest(unittest.TestCase):
    def test_public_alias_has_new_bytes_without_worker_and_preserves_security_headers(self):
        with tempfile.TemporaryDirectory() as tmp:
            root, output = Path(tmp) / 'source', Path(tmp) / 'public'
            source = 'assets/pets/icons/chouchou.png'
            runtime = 'assets/pets/icons/chouchou.webp'
            put(root, source, PNG)
            put(root, runtime, WEBP)
            manifest(root, [{'source': source, 'runtime': runtime,
                             'runtimeSha256': digest(WEBP), 'alias': True}])
            original_headers = '/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin\n'
            put(output, '_headers', original_headers.encode())
            publish_runtime_images(root, output)
            self.assertEqual((output / source).read_bytes(), WEBP)
            self.assertEqual((root / source).read_bytes(), PNG, 'The Git master must remain intact')
            headers = (output / '_headers').read_text()
            self.assertTrue(headers.startswith(original_headers))
            self.assertIn('/' + source + '\n  Content-Type: image/webp\n', headers)
            self.assertIn('Cache-Control: public, max-age=0, must-revalidate', headers)

    def test_missing_or_changed_delivered_image_fails_before_publication(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = 'assets/ui/medal.png'
            runtime = 'assets/ui/medal.webp'
            manifest(root, [{'source': source, 'runtime': runtime, 'runtimeSha256': digest(WEBP)}])
            with self.assertRaisesRegex(ValueError, 'missing or outdated'):
                load_runtime_images(root)
            put(root, runtime, b'wrong-revision')
            with self.assertRaisesRegex(ValueError, 'missing or outdated'):
                load_runtime_images(root)

    def test_changed_master_cannot_silently_publish_an_obsolete_compatibility_icon(self):
        with tempfile.TemporaryDirectory() as tmp:
            root, output = Path(tmp) / 'source', Path(tmp) / 'public'
            source = 'assets/pets/icons/chouchou.png'
            runtime = 'assets/pets/icons/chouchou.webp'
            put(root, source, b'new art from a later pet PR')
            put(root, runtime, WEBP)
            manifest(root, [{'source': source, 'sourceSha256': digest(PNG),
                             'runtime': runtime, 'runtimeSha256': digest(WEBP), 'alias': True}])
            with self.assertRaisesRegex(ValueError, 'missing or outdated'):
                publish_runtime_images(root, output)
            self.assertFalse((output / source).exists())

    def test_conversion_manifest_cannot_target_protected_character_skins(self):
        for character in ('luffy', 'coby', 'zoro'):
            with self.subTest(character=character), tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp)
                source = f'assets/skins/visual-completo/{character}/atlases/walk.png'
                runtime = source[:-4] + '.webp'
                put(root, runtime, WEBP)
                manifest(root, [{'source': source, 'runtime': runtime,
                                 'runtimeSha256': digest(WEBP)}])
                with self.assertRaisesRegex(ValueError, 'Protected skin'):
                    load_runtime_images(root)

    def test_explicit_alias_uses_webp_hash_even_when_the_old_png_is_present(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = 'assets/pets/icons/chouchou.png'
            runtime = 'assets/pets/icons/chouchou.webp'
            put(root, source, PNG)
            put(root, runtime, WEBP)
            manifest(root, [{'source': source, 'runtime': runtime,
                             'runtimeSha256': digest(WEBP), 'alias': True}])
            catalog = build_catalog(root)
            self.assertEqual(catalog['files'][source], catalog['files'][runtime],
                             'A release alias must use the new WebP bytes and hash')
            index, offset, size, mime = catalog['files'][source]
            self.assertEqual(mime, 'image/webp')
            unit = catalog['units'][index]
            payload = (root / unit[0]).read_bytes()
            self.assertEqual(payload[offset:offset + size], WEBP)
            self.assertNotIn(PNG, payload, 'The original must not enter a shared boot pack')

    def test_preferred_avif_is_cataloged_with_verified_webp_fallback(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            runtime = 'assets/ui/voyage-hd/scene.webp'
            preferred = 'assets/ui/voyage-hd/scene.avif'
            put(root, runtime, WEBP)
            put(root, preferred, AVIF)
            manifest(root, [{'source': runtime, 'runtime': runtime,
                             'runtimeSha256': digest(WEBP), 'preferred': preferred,
                             'preferredSha256': digest(AVIF)}])
            catalog = build_catalog(root)
            self.assertIn(preferred, catalog['files'])
            self.assertEqual(catalog['files'][preferred][3], 'image/avif')
            self.assertEqual(catalog['imageFallbacks'], {preferred: runtime})
            # The fallback must not depend on successfully fetching the failed AVIF pack.
            self.assertNotEqual(catalog['files'][preferred][0], catalog['files'][runtime][0])

    def test_non_alias_masters_are_retired_but_skins_and_creature_fallbacks_remain(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = 'assets/world/shared/buildings.png'
            runtime = 'assets/world/shared/buildings.webp'
            protected = ('assets/skins/visual-completo/luffy/atlases/walk.png',
                         'assets/skins/visual-completo/coby/atlases/walk.png',
                         'assets/skins/visual-completo/zoro/sources/walk.png',
                         'assets/sprites-combat-v2/creature/idle-south.png')
            for path in (source, *protected):
                put(root, path, PNG)
            put(root, runtime, WEBP)
            manifest(root, [{'source': source, 'runtime': runtime,
                             'runtimeSha256': digest(WEBP)}])
            catalog = build_catalog(root)
            self.assertNotIn(source, catalog['files'])
            self.assertIn(runtime, catalog['files'])
            for path in protected:
                self.assertIn(path, catalog['files'])
                self.assertEqual((root / path).read_bytes(), PNG)


if __name__ == '__main__':
    unittest.main()
