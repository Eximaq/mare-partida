# Runtime image formats

This delivery converts the remaining audited PNG artwork from PR #534 and the ten pet icon masters from PR #518. Luffy, Coby and Zoro art is outside the conversion plan and is rejected by the converter. Source PNG files remain editing masters in the repository; the build uses the explicit runtime manifest to publish their derivatives. The two optimized PvP GIFs are an explicit runtime exception after the documented comparison.

## Reproduce

Use Python 3.10+ with the pinned encoder wheel. The audited run used Pillow 13.0.0, libwebp 1.6.0 and libavif 1.4.2. Exact encoded hashes are reproducible with these encoder versions and the plan options; future encoder upgrades may produce different bytes even when the decoded pixels are identical.

```sh
python -m pip install -r tools/requirements-image-formats.txt
python tools/convert_runtime_image_formats.py --check
# Regenerate only when masters or encoder settings intentionally change:
python tools/convert_runtime_image_formats.py --jobs 4
python -m unittest discover -s tests -p 'test_runtime_image_conversion.py'
node --test tests/pvp-result-assets.test.cjs
```

`--source-root` and `--output-root` allow an isolated regeneration. Every source file must first match both SHA-256 and its original Git blob hash. The converter preserves entries it does not manage (for example the settings SVG), as well as the separate compatibility alias group. It never rewrites a PNG/GIF master.

## Acceptance rules

- **51 PNG → WebP:** lossless encoding, exact RGBA comparison across every pixel, original dimensions, partial alpha and RGB beneath fully transparent pixels retained.
- **Two PvP GIFs retained:** keep the original bytes, 60 frames of 50 ms (3 seconds), and a single play. Lossless/mixed WebP and full-frame atlases were larger. A native-patch lossless atlas saves only 6.94% / 11.80%, at the cost of a new disposal-previous renderer and roughly 32–34 MB of decoded sheet pixels. Preserve the current renderer and GIFs; their separate static WebP files serve reduced motion. All trial sizes and fidelity results are recorded.
- **Scene 4K → preferred AVIF:** original 4096×2731 dimensions, 4:4:4 chroma, quality 95, unchanged alpha/color profile, measured PSNR above 40 dB, and a visual comparison of the overview and native-pixel detail. AVIF is lossy; the original WebP remains available as fallback.
- **Four voyage backgrounds:** keep their existing WebP. The evaluated AVIF candidates are larger, including the lower quality 85 / effort 4 trial; adding AVIF would increase transfer size. Detailed candidate results are in the plan and conversion report.
- **Settings:** the UI change supplies the SVG derivative. Its manifest entry is preserved by this converter; this tool does not redraw the icon.

## Evidence and ownership

`assets/runtime-image-formats/manifest.json` is the delivery contract. `tools/runtime_image_formats_plan.json` records immutable source commits and encoder settings. `conversion-report.json` records input/output hashes, bytes, dimensions, decoded RGBA evidence and animation timing. `asset-register.csv` traces every converted or evaluated image back to existing repository art.

All assets retain their original ownership, license and credit requirements. The register does not assign a new license or claim that existing art is CC0. No new art, animation pose, collision data, game rule, save data or character skin is authored by the binary conversion.

## Measured size changes

The 51 PNG replacements total 42,898,050 → 29,986,608 bytes, saving 12,911,442 bytes (30.0980%) with identical decoded RGBA. Settings changes 913 → 443 bytes. The optional scene AVIF is 8,167,688 bytes versus its 10,558,968-byte WebP (22.647% smaller); this comparison is conditional on selecting AVIF. Both scene formats remain published, and the Canvas still consumes WebP. These totals do not describe repository/package size or a single page load.

The six inventory rarity frames (`common`, `uncommon`, `rare`, `epic`, `legendary`, `supreme`) are included in that total: 886,022 → 613,362 bytes, saving 272,660 bytes (30.7735%). Their original 400×382 dimensions, partial alpha and all decoded RGBA values are unchanged. Their PNG masters match PR #534 and remain available for editing.
