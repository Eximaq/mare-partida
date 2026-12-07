#!/usr/bin/env node
'use strict';

// Independent Node/Skia oracle for W15/W117 South contact composition.
// Canonical runtime paths are disabled in memory; original drawImage, clip,
// material rendering and source guards remain active. No assets are written.
// Usage: node --expose-gc tools/audit-cyborg-south-opaque.cjs --out report.json
// Add --runtime-root DIR / --assets-root DIR for a published bundle.
// --smoke explicitly selects four configurations instead of the full matrix.
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const crypto = require('node:crypto');
const ROOT = path.resolve(__dirname, '..');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

async function main() {
  const options = {runtimeRoot: ROOT, assetsRoot: path.join(ROOT, 'dist'), smoke: false};
  const names = {'--runtime-root': 'runtimeRoot', '--assets-root': 'assetsRoot', '--out': 'out'};
  for (let i = 2; i < process.argv.length; i++) {
    const flag = process.argv[i];
    if (flag === '--smoke') {options.smoke = true; continue;}
    if (!names[flag] || !process.argv[i + 1] || process.argv[i + 1].startsWith('--'))
      throw Error('Expected --out FILE, optional --runtime-root DIR, --assets-root DIR and --smoke');
    options[names[flag]] = path.resolve(process.argv[++i]);
  }
  if (!options.out) throw Error('--out FILE is required');
  const {runtimeRoot, assetsRoot} = options;
  process.env.HD_PUBLISHED_ROOT = runtimeRoot;
  process.env.HD_ASSET_ROOT = assetsRoot;

  const target = fs.realpathSync(path.join(runtimeRoot, 'player-rework-weapon-native-hd.js'));
  const original = fs.readFileSync(target, 'utf8');
  if (require.cache[target]) throw Error('Run this auditor in a fresh Node process');
  const marker = 'const source=draw(cannonSouthRaw),actual=draw(shaded);let count=0;';
  if (original.split(marker).length !== 2) throw Error('Original composition capture point changed');
  const captureName = '__auditCyborgSouthOpaque';
  let instrumented = original.replace(marker, marker + '\nif(r.item===15||r.item===117)globalThis.' +
    captureName + '(r,Number(s.state),l,patch,mask,source,actual,cannonSouthRaw,shaded,gear);');
  for (const [name, call] of [
    ['canonicalCannon15SouthBoundary', 'canonicalCannon15SouthBoundary(r,s,l,cannonSouthRaw,shaded,gear[0],patch,mask,makeCanvas)'],
    ['canonicalCyborgSouthOpaque', 'canonicalCyborgSouthOpaque(r,s,l,cannonSouthRaw,shaded,gear[0],patch,mask,cannonBoundary,makeCanvas)']
  ]) {
    if (original.includes('function ' + name + '(') && original.split(call).length !== 2)
      throw Error(name + ' changed; refusing to use a canonical helper as the oracle');
    instrumented = instrumented.replace(call, 'new Map()');
  }
  const oldLoader = Module._extensions['.js'];
  Module._extensions['.js'] = function(module, file) {
    return file === target ? module._compile(instrumented, file) : oldLoader(module, file);
  };
  let support;
  try {support = require(path.join(ROOT, 'tests/rework-integration-support.cjs'));}
  finally {Module._extensions['.js'] = oldLoader;}
  const {make, cv} = support;
  const A = require(path.join(runtimeRoot, 'character-appearance.js'));
  for (const file of ['player-rework-hair-anatomy-hd', 'player-rework-skin-hd', 'player-rework-female-head-palette-data',
    'player-rework-female-head-materials', 'player-rework-female-hair-parts-hd', 'player-rework-female-shared-appearance-hd',
    'player-rework-female-base-garment-hd', 'player-rework-female-body-skin-hd', 'player-rework-female-atomic-north-hd',
    'player-rework-female-atomic-weapon-hd', 'player-rework-female-signed-garment-hd', 'player-rework-female-shared-base-hd',
    'player-rework-sword0-checkpoint']) require(path.join(runtimeRoot, file + '.js'));
  const {polygonAreaInPixel} = require('./generate-w15-south-boundary-witness.cjs');
  const declaration = original.match(/const cannon15SouthBoundaryWitness=([^\n]+);/);
  if (!declaration) throw Error('Signed W15 boundary coordinates are missing');
  const boundary = JSON.parse(declaration[1]).map(points => new Set(points.map(row => row[0])));
  const contains = (pixel, polygon) => {
    if (!polygon) return false;
    const x = pixel % 640 + .5, y = Math.floor(pixel / 640) + .5;
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const [ax, ay] = polygon[i], [bx, by] = polygon[j];
      if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
    }
    return inside;
  };
  const compose = (base, gear, i, k) => Math.round(gear[i + k] * gear[i + 3] / 255) +
    Math.round(base[i + k] * (255 - gear[i + 3]) / 255);
  const pixels = canvas => canvas.getContext('2d').getImageData(0, 0, 640, 640).data;
  const frames = {}, configurations = [];
  let current, seen;
  globalThis[captureName] = (r, state, layer, patch, mask, source, actual, rawCanvas, shadedCanvas, gear) => {
    if (gear.length !== 1 || r.item !== current.item || !Number.isInteger(state) || state < 0 || state > 7 || seen.has(state))
      throw Error('Unexpected or duplicate signed South contact');
    seen.add(state);
    const raw = pixels(rawCanvas), shaded = pixels(shadedCanvas), canvas = cv.createCanvas(640, 640);
    canvas.getContext('2d').drawImage(gear[0], 0, 0);
    const metal = pixels(canvas); canvas.width = 1;
    const key = r.item + '/' + state;
    const stat = frames[key] ??= {item: r.item, state, configurations: 0, masked: 0, opaqueOutside: 0,
      geometryProofs: 0, nonOpaque: 0, insideOrBoundary: 0};
    stat.configurations++;
    for (let i = 0; i < mask.length; i += 4) if (mask[i]) {
      stat.masked++;
      const pixel = i / 4, restored = contains(pixel, layer.ownCannon15Restore);
      const pinned = r.item === 15 && boundary[state].has(pixel);
      if (layer.ownCannon15Restore && !pinned) {
        const area = polygonAreaInPixel(layer.ownCannon15Restore, pixel % 640, Math.floor(pixel / 640));
        // Epsilon classifies geometry only. Every RGBA comparison below is exact.
        if ((!restored) !== (area < 1e-9)) throw Error('Restore classification differs at ' + key + '/' + pixel);
        stat.geometryProofs++;
      }
      if (restored || pinned) {stat.insideOrBoundary++; continue;}
      if (raw[i + 3] !== 255 || shaded[i + 3] !== 255) {stat.nonOpaque++; continue;}
      if (patch[i + 3] !== 255 || source[i + 3] !== 255 || actual[i + 3] !== 255)
        throw Error('Opaque output alpha differs');
      for (let k = 0; k < 3; k++) if (compose(raw, metal, i, k) !== patch[i + k] ||
        compose(raw, metal, i, k) !== source[i + k] || compose(shaded, metal, i, k) !== actual[i + k])
        throw Error('Canonical source-over differs ' + JSON.stringify({look: current, key, pixel, channel: k,
          patch: patch[i + k], source: source[i + k], actual: actual[i + k], raw: raw[i + k],
          shaded: shaded[i + k], gear: metal[i + k], alpha: metal[i + 3]}));
      stat.opaqueOutside++;
    }
  };

  try {
    const api = make(); await api.ready;
    const world = require(path.join(runtimeRoot, 'paper-doll-96-lobby.js'));
    const catalogPath = path.join(assetsRoot, 'tools/paper-doll-96-v3/weapons.json');
    const catalogBytes = fs.readFileSync(catalogPath), weapons = JSON.parse(catalogBytes);
    const all = [];
    for (const item of [15, 117]) for (const gender of ['masculino', 'feminino']) {
      for (const skin of Object.keys(A.skins)) for (const hair of Object.keys(A.hairs))
        all.push({item, gender, skin, hair, eye: 'blue'});
      for (const skin of ['light', 'porcelain', 'ebony']) for (const eye of Object.keys(A.eyes).filter(eye => eye !== 'blue'))
        all.push({item, gender, skin, hair: 'black', eye});
    }
    const plan = options.smoke ? all.filter(look => look.skin === 'light' && look.hair === 'black' && look.eye === 'blue') : all;
    if (!plan.length) throw Error('No configurations selected');
    for (const look of plan) {
      current = look; seen = new Set();
      const player = A.commit({classId: 'cyborg', equipment: {weapon: {def: look.item}}}, {gender: look.gender,
        skinColor: look.skin, hairColor: look.hair, eyeColor: look.eye, hairStyle: 'original', eyeStyle: 'original'}, () => true);
      const pose = {action: 'attack', direction: 'south', consumer: 'world'};
      const source = world.selectWorldHDOnly(api, weapons, player, pose);
      if (!source) throw Error('No approved route for ' + JSON.stringify(look));
      let bundle;
      try {bundle = await api.prepareConfiguration([{player, options: pose, source}], {resolve: entry => entry});}
      finally {bundle?.release();}
      if (seen.size !== 8) throw Error('Expected all eight native states for ' + JSON.stringify(look));
      configurations.push(look); global.gc?.();
      if (configurations.length % 20 === 0)
        console.log(JSON.stringify({completed: configurations.length, planned: plan.length}));
    }
    const report = {status: 'passed', scope: 'Original Node Canvas composition; canonical helpers disabled in memory; no asset or production output modified',
      completeMatrix: !options.smoke, node: process.version, sourceRoot: runtimeRoot, sourceSHA256: sha(original),
      auditorSHA256: sha(fs.readFileSync(__filename)), weaponsSHA256: sha(catalogBytes),
      formula: 'round(gearRGB*gearAlpha/255)+round(baseRGB*(255-gearAlpha)/255); opaque base/material only, outside W15 restore',
      availableConfigurations: all.length, configurations: configurations.length, canonicalFrames: configurations.length * 8,
      frames: Object.values(frames), looks: configurations};
    if (!report.frames.every(frame => frame.opaqueOutside > 0)) throw Error('An empty contact cannot prove composition');
    fs.mkdirSync(path.dirname(options.out), {recursive: true});
    fs.writeFileSync(options.out, JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify({status: report.status, completeMatrix: report.completeMatrix, configurations: report.configurations,
      frames: report.canonicalFrames, opaqueOutside: report.frames.reduce((sum, frame) => sum + frame.opaqueOutside, 0)}));
  } finally {delete globalThis[captureName];}
}

main().catch(error => {console.error(error); process.exitCode = 1;});
