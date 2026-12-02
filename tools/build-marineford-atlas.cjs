'use strict';

// Records technical alpha bounds and provenance. Never rewrites generated PNGs.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { PNG } = require('pngjs');

const root = path.resolve(__dirname, '..');
const dir = path.join(root, 'assets/marineford/living-headquarters');
const date = '2026-12-02';
const sheets = {
  fortress: 'marineford-fortress.png',
  structures: 'marineford-structures.png',
  props: 'marineford-props.png',
  fleet: 'marineford-fleet.png',
  materials: 'marineford-materials.png'
};
const origins = {
  fortress: ['exec-ae9e0641-b416-4eb5-b224-a2dfa2f789ea.png', 'architecture-materials-prompts.json', 'fortress'],
  structures: ['exec-1b434284-d10d-4ecb-9d3d-a803b5127587.png', 'architecture-materials-prompts.json', 'structures'],
  props: ['exec-1b0e627b-98fc-43d2-a3d2-2772ef7439ef.png', 'marineford-props-prompt.json', 'prompt'],
  fleet: ['exec-d8f3edf9-12a2-4fa1-b40d-5b5dadab0014.png', 'marineford-fleet-prompt.json', 'prompt'],
  materials: ['exec-ba85c158-eb52-4185-a020-2b2e8fe2925d.png', 'architecture-materials-prompts.json', 'materials']
};
const decoded = {};
const frames = {};

function readSheet(sheet) {
  return decoded[sheet] || (decoded[sheet] = PNG.sync.read(fs.readFileSync(path.join(dir, sheets[sheet]))));
}

function alphaRect(sheet, region) {
  const png = readSheet(sheet);
  const [rx, ry, rw, rh] = region || [0, 0, png.width, png.height];
  let minX = rx + rw, minY = ry + rh, maxX = -1, maxY = -1;
  for (let y = ry; y < ry + rh; y++) {
    for (let x = rx; x < rx + rw; x++) {
      if (png.data[(y * png.width + x) * 4 + 3] <= 16) continue;
      minX = Math.min(minX, x); minY = Math.min(minY, y);
      maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
    }
  }
  if (maxX < minX || maxY < minY) throw new Error(`Empty alpha region: ${sheet} ${region}`);
  minX = Math.max(rx, minX - 2); minY = Math.max(ry, minY - 2);
  maxX = Math.min(rx + rw - 1, maxX + 2); maxY = Math.min(ry + rh - 1, maxY + 2);
  return [minX, minY, maxX - minX + 1, maxY - minY + 1];
}

function addFrame(name, sheet, region) {
  frames[name] = { sheet, rect: alphaRect(sheet, region), pivotNormalized: [.5, 1] };
}

function addGrid(sheet, columns, rows, names) {
  const png = readSheet(sheet);
  if (names.length !== columns * rows) throw new Error(`Incomplete grid: ${sheet}`);
  names.forEach((name, i) => {
    const col = i % columns, row = Math.floor(i / columns);
    const x = Math.floor(col * png.width / columns), y = Math.floor(row * png.height / rows);
    const right = Math.floor((col + 1) * png.width / columns);
    const bottom = Math.floor((row + 1) * png.height / rows);
    addFrame(name, sheet, [x, y, right - x, bottom - y]);
  });
}

addFrame('fortress', 'fortress');
addGrid('structures', 3, 2, ['scaffold-left', 'scaffold-right', 'scaffold-back', 'tower', 'parapet', 'ox-bell']);
// The generated parapet's footing starts at x509. Split the transparent gutter
// at x490 so its three leftmost pixels do not contaminate the tower's frame.
addFrame('tower', 'structures', [0, 512, 490, 512]);
addFrame('parapet', 'structures', [490, 512, 534, 512]);
addGrid('props', 3, 3, ['cannon-sw', 'cannon-se', 'barricade', 'ammunition', 'bollard', 'signal-flag', 'brazier', 'pine', 'planter']);
addGrid('fleet', 2, 2, ['warship-east', 'warship-west', 'whale-ship', 'patrol-boat']);

// Cloth is separate from the pole; source coordinates were visually inspected.
const [flagX, flagY, flagW, flagH] = frames['signal-flag'].rect;
const clothSource = [982, 463, 208, 141];
const cloth = [(clothSource[0] - flagX) / flagW, (clothSource[1] - flagY) / flagH,
  clothSource[2] / flagW, clothSource[3] / flagH];
if (cloth.some(v => v < 0 || v > 1) || cloth[0] + cloth[2] > 1 || cloth[1] + cloth[3] > 1) {
  throw new Error('Signal cloth must fit inside its padded frame');
}
frames['signal-flag'].effects = { cloth: [{ rect: cloth, anchor: 'left' }] };
frames.brazier.effects = { fire: { x: .5, y: .17, w: .7, h: .65 } };

const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const assets = Object.entries(sheets).map(([id, file]) => {
  const bytes = fs.readFileSync(path.join(dir, file));
  const png = readSheet(id);
  const [sourceFile, promptFile, promptKey] = origins[id];
  const sourcePath = path.resolve(root, '../generated_images', sourceFile);
  const sourceExists = fs.existsSync(sourcePath);
  const sourceSha256 = sourceExists ? hash(fs.readFileSync(sourcePath)) : null;
  const sha256 = hash(bytes);
  if (sourceExists && sha256 !== sourceSha256) throw new Error(`Generated original was modified: ${file}`);
  const prompts = JSON.parse(fs.readFileSync(path.join(dir, promptFile), 'utf8'));
  if (typeof prompts[promptKey] !== 'string') throw new Error(`Missing prompt: ${promptFile}#${promptKey}`);
  let transparentPixels = 0;
  for (let i = 3; i < png.data.length; i += 4) if (png.data[i] === 0) transparentPixels++;
  return {
    id, file, width: png.width, height: png.height, bytes: bytes.length, sha256,
    generator: 'image_gen built-in',
    origin: `Original image_gen generation for this Marineford update, ${date}`,
    sourcePath, sourceFile, sourceSha256, sourceVerified: sourceExists,
    sourceModified: sourceExists ? false : null,
    prompt: { file: promptFile, key: promptKey },
    transparentPixels,
    rights: 'AI-generated original composition at user request. One Piece reference ownership is not transferred.'
  };
});

const atlas = { version: 1, sheets, frames };
const manifest = {
  version: 1, project: 'Kaizoku Idle', map: 'marineford', date,
  generator: 'image_gen built-in',
  styleReference: 'PR422 Vila Dawn and Vila Syrup modular HD; style and renderer contract only, no scenery art reused',
  assets,
  references: [
    { url: 'https://one-piece.com/story/marineford/index.html', use: 'naval headquarters and Marineford battle setting' },
    { url: 'https://one-piece.com/anime/459/index.html', use: 'execution scaffold and headquarters preparation' },
    { url: 'https://one-piece.com/anime/461/index.html', use: 'Whitebeard fleet arriving inside the bay' },
    { url: 'https://one-piece.com/anime/473/index.html', use: 'naval enclosure walls around the bay' },
    { url: 'https://onepiece.fandom.com/wiki/Marineford', use: 'crescent harbor, coastal cannons and central plaza' },
    { url: 'https://onepiece.fandom.com/wiki/Moby_Dick', use: 'white-whale flagship silhouette; source image not bundled' }
  ],
  externalImagesBundled: false,
  objects: { types: Object.keys(frames).length },
  technicalProcessing: 'Alpha bounds above 16 with two-pixel object-region-limited padding; the lower structures row uses x490 as the tower/parapet gutter; atlas metadata only; source PNGs unchanged.'
};
fs.writeFileSync(path.join(dir, 'atlas.json'), JSON.stringify(atlas, null, 2) + '\n');
fs.writeFileSync(path.join(dir, 'assets.manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
const csv = ['id,file,width,height,bytes,sha256,origin', ...assets.map(a =>
  [a.id, a.file, a.width, a.height, a.bytes, a.sha256, `original image_gen ${date}`].join(','))];
fs.writeFileSync(path.join(dir, 'asset-register.csv'), csv.join('\n') + '\n');
console.log(JSON.stringify({ frames: Object.keys(frames).length, sheets: Object.keys(sheets).length,
  originalPngsVerified: assets.filter(a => a.sourceVerified).length, framesBounds: frames }, null, 2));
