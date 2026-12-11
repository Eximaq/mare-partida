'use strict';
// Check the shipped catalog and bytes, without loading the game or changing saves.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const manifest = require(path.join(root, 'skill-remake-manifest.js'));
const required = JSON.parse(fs.readFileSync(path.join(root, 'docs/skills-remake-v4/bindings-required.json'), 'utf8'));
const errors = [];
const bindings = new Set();
const missing = [];
for (const entry of required.bindings) {
  if (bindings.has(entry.binding)) errors.push('Duplicate required binding: ' + entry.binding);
  bindings.add(entry.binding);
  if (!manifest.clips[manifest.bindings[entry.binding]]) missing.push(entry.binding);
}
let authoredFrames = 0, preservedStaticFrames = 0, runtimeFrames = 0, webpBytes = 0, sourceBytes = 0;
for (const [id, clip] of Object.entries(manifest.clips)) {
  if (!/^assets\/skills-remake-v4\/[^/]+\.webp$/.test(clip.image)) {
    errors.push(id + ': image is outside the WebP delivery directory');
    continue;
  }
  const filename = path.join(root, clip.image);
  const metadataFile = path.join(root, 'docs/skills-remake-v4/sources', path.basename(clip.image, '.webp') + '.json');
  if (!fs.existsSync(filename) || !fs.existsSync(metadataFile)) {
    errors.push(id + ': missing image or provenance');
    continue;
  }
  const bytes = fs.readFileSync(filename);
  const meta = JSON.parse(fs.readFileSync(metadataFile, 'utf8'));
  const digest = crypto.createHash('sha256').update(bytes).digest('hex');
  if (bytes.subarray(0, 4).toString() !== 'RIFF' || bytes.subarray(8, 12).toString() !== 'WEBP') errors.push(id + ': invalid WebP container');
  if (digest !== meta.runtimeSha256 || bytes.length !== meta.runtimeBytes) errors.push(id + ': shipped bytes differ from provenance');
  if (!meta.rgbaRoundtripExact) errors.push(id + ': lossless roundtrip was not recorded');
  const boundary = meta.validation?.framesWithCoreOnBoundary;
  if (meta.validation?.coreCutByFrameBoundary || (Array.isArray(boundary) ? boundary.length > 0 : Boolean(boundary)) || meta.validation?.failures?.length) errors.push(id + ': rejected source artwork');
  if (clip.frames.length !== meta.frameCount) errors.push(id + ': frame count differs from provenance');
  if (meta.syntheticTweenFrames > 0) errors.push(id + ': synthetic tween frames are not authored poses');
  for (const [index, frame] of clip.frames.entries()) {
    if (![frame.x, frame.y, frame.w, frame.h, frame.durationMs].every(Number.isFinite) || frame.x < 0 || frame.y < 0 || frame.w <= 0 || frame.h <= 0 || frame.durationMs <= 0 || frame.x + frame.w > clip.sheet[0] || frame.y + frame.h > clip.sheet[1]) errors.push(id + ': invalid rectangle/time at frame ' + index);
  }
  for (const [name, phase] of Object.entries(clip.phases || {})) {
    if (!Number.isInteger(phase.start) || !Number.isInteger(phase.end) || phase.start < 0 || phase.end <= phase.start || phase.end > clip.frames.length) errors.push(id + ': invalid phase ' + name);
  }
  authoredFrames += meta.generatedFrames ?? meta.frameCount;
  preservedStaticFrames += meta.preservedFrames ?? 0;
  runtimeFrames += clip.frames.length;
  webpBytes += bytes.length;
  sourceBytes += meta.bytes;
}
for (const [binding, id] of Object.entries(manifest.bindings)) if (!manifest.clips[id]) errors.push(binding + ': points to a missing clip');
const report = {
  status: errors.length || missing.length ? 'incomplete' : 'passed',
  validation: 'declared bindings, delivered WebP bytes, provenance, rectangles and phase bounds; browser and online combat are separate checks',
  atlases: Object.keys(manifest.clips).length,
  requiredBindings: bindings.size,
  coveredBindings: bindings.size - missing.length,
  authoredFrames, preservedStaticFrames, runtimeFrames, webpBytes, pngSourceBytes: sourceBytes,
  reductionPercent: Number(((1 - webpBytes / sourceBytes) * 100).toFixed(2)),
  missingBindings: missing,
  errors,
};
console.log(JSON.stringify(report, null, 2));
if (report.status !== 'passed') process.exitCode = 1;
