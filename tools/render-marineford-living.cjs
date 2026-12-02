/* Export the actual Marineford Canvas renderer and existing character art.
 * This is a local visual review, not a browser or an online event session.
 * Usage: node --expose-gc tools/render-marineford-living.cjs [--out directory] [--video | --video-only]
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { fileURLToPath, pathToFileURL } = require('node:url');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const repo = path.resolve(__dirname, '..');
let canvasRuntime;
try { canvasRuntime = require('@napi-rs/canvas'); }
catch { canvasRuntime = require(path.join(repo, 'prototypes/maps/dawn/node_modules/@napi-rs/canvas')); }
const { createCanvas, Image } = canvasRuntime;
const args = process.argv.slice(2), outIndex = args.indexOf('--out');
const directory = outIndex >= 0 ? args[outIndex + 1] : args.find(arg => !arg.startsWith('--'));
const output = path.resolve(directory || path.join(repo, 'docs/review/marineford-living'));
const imagePromises = [], imageResources = new Map(), fetchedResources = new Map();

function localPath(value) {
  const raw = String(value);
  if (raw.startsWith('file:')) return fileURLToPath(new URL(raw));
  if (/^https?:/.test(raw)) throw new Error('External resources are not allowed in this local export: ' + raw);
  return path.resolve(repo, raw.split(/[?#]/)[0]);
}
class LocalImage extends Image {
  set src(value) {
    const file = typeof value === 'string' && !value.startsWith('data:') ? localPath(value) : value;
    const previousLoad = this.onload, previousError = this.onerror;
    imagePromises.push(new Promise((resolve, reject) => {
      this.onload = (...event) => {
        if (typeof file === 'string' && !file.startsWith('data:')) imageResources.set(file, {
          file: path.relative(repo, file), width: this.naturalWidth || this.width,
          height: this.naturalHeight || this.height, bytes: fs.statSync(file).size
        });
        if (previousLoad) previousLoad.apply(this, event);
        resolve(this);
      };
      this.onerror = error => {
        if (previousError) previousError.call(this, error);
        reject(new Error('Image failed to load: ' + file + ' — ' + String(error)));
      };
      super.src = file;
    }));
  }
  get src() { return super.src; }
}
const document = {
  currentScript: null,
  createElement(tag) {
    if (tag !== 'canvas') throw new Error('Unexpected DOM element: ' + tag);
    return createCanvas(1, 1);
  }
};
const context = vm.createContext({
  console, URL, document, Image: LocalImage, performance, setTimeout, clearTimeout,
  Uint8Array, Uint8ClampedArray, Float32Array, Float64Array, Int32Array, Map, Set, Math,
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  location: { href: pathToFileURL(path.join(repo, 'prototypes/maps/marineford/index.html')).href },
  async fetch(value) {
    const file = localPath(value), bytes = await fs.promises.readFile(file);
    fetchedResources.set(file, { file: path.relative(repo, file), bytes: bytes.length });
    return { ok: true, status: 200, url: pathToFileURL(file).href,
      json: async () => JSON.parse(bytes.toString('utf8')), text: async () => bytes.toString('utf8'),
      arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
  }
});
context.window = context;
function load(file) {
  document.currentScript = { src: pathToFileURL(path.join(repo, file)).href };
  vm.runInContext(fs.readFileSync(path.join(repo, file), 'utf8'), context, { filename: file });
}
for (const file of ['world-map-exports-data.js', 'marineford-map-data.js', 'world-map-exports.js',
  'world-system.js', 'world-ambient-motion.js', 'marineford-living-data.js', 'marineford-living-terrain.js',
  'marineford-living.js', 'weekly-admirals.js', 'weekly-admiral-art.js',
  'prototypes/maps/dawn/assets/luffy/metadata.js']) load(file);
const renderer = context.MareMarinefordLiving, meta = context.DawnLuffyMetadata;
const admirals = context.MareWeeklyAdmirals, admiralArt = context.MareWeeklyAdmiralArt;

function loadAvatar() {
  return Promise.all(['idle', 'walk'].flatMap(kind => ['north', 'south', 'east'].map(dir =>
    new Promise((resolve, reject) => {
      const image = new LocalImage(); image.onload = () => resolve([kind + '-' + dir, image]); image.onerror = reject;
      image.src = path.join(repo, 'prototypes/maps/dawn/assets/luffy/luffy-' + kind + '-' + dir + '.png');
    })))).then(entries => Object.fromEntries(entries));
}
function bossModel(id, position, seconds) {
  return { ...position, source: 'weekly-boss', weeklyBossId: id, weeklyAdmiralVersion: 1,
    alive: true, moving: false, emberFacing: 'south', emberElapsed: seconds };
}
async function loadAdmirals(anchor) {
  const probe = createCanvas(256, 256).getContext('2d');
  for (const id of admirals.ids) admiralArt.draw(probe, bossModel(id, anchor, 3.7), 3700);
  await Promise.all(imagePromises);
  return admirals.ids.map(id => {
    const file = path.join(repo, 'assets/weekly-boss/admirals', id, 'south-idle.webp');
    const resource = imageResources.get(file);
    if (!resource || resource.width !== 1536 || resource.height !== 384) throw new Error('Invalid admiral idle sheet: ' + id);
    const accepted = admiralArt.draw(probe, bossModel(id, { x: 128, y: 200 }, 3.7), 3700);
    if (!accepted) throw new Error('MareWeeklyAdmiralArt rejected admiral: ' + id);
    return { id, name: admirals.roster[id].name, height: admiralArt.height(bossModel(id, anchor, 0)),
      drawnWith: 'MareWeeklyAdmiralArt.draw', idleResource: resource,
      filesOnDisk: fs.readdirSync(path.dirname(file)).filter(name => name.endsWith('.webp')).sort()
        .map(name => ({ file: path.relative(repo, path.join(path.dirname(file), name)), bytes: fs.statSync(path.join(path.dirname(file), name)).size })) };
  });
}
function drawAvatar(ctx, hero, seconds, images) {
  const kind = hero.walking ? 'walk' : 'idle', dir = hero.dir === 'west' ? 'east' : hero.dir;
  const clip = meta.clips[kind + '_brawler_bare'];
  const index = Math.floor(seconds * clip.fps) % 8, frame = clip.frames[dir][index];
  const scale = 105 / clip.directions[dir].bodyHeight;
  const offset = hero.walking ? (meta.worldPresentation?.walkOffsets?.walk_brawler_bare?.[hero.dir]?.[index] || 0) : 0;
  ctx.save(); ctx.translate(hero.x + offset * scale, hero.y);
  ctx.fillStyle = '#15383845'; ctx.beginPath(); ctx.ellipse(0, 1, 15, 5, 0, 0, Math.PI * 2); ctx.fill();
  if (hero.dir === 'west') ctx.scale(-1, 1);
  ctx.drawImage(images[kind + '-' + dir], ...frame.rect, -frame.anchor[0] * scale, -frame.anchor[1] * scale, 512 * scale, 512 * scale);
  ctx.restore();
}
function draw(width, height, camera, hero, seconds, images, boss, target) {
  const canvas = target || createCanvas(width, height), ctx = canvas.getContext('2d');
  ctx.fillStyle = '#3b8b9b'; ctx.fillRect(0, 0, width, height);
  ctx.save(); ctx.scale(camera.zoom, camera.zoom); ctx.translate(-camera.x, -camera.y);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  if (!renderer.ground(ctx, camera, camera.width, camera.height, seconds, false)) throw new Error('Marineford ground renderer is not ready');
  const queue = renderer.props().map(object => ({ base: object.base ?? object.pivotY ?? object.y + object.h, object }));
  queue.push({ base: hero.y, hero: true });
  if (boss) queue.push({ base: boss.y, boss: true });
  queue.sort((a, b) => a.base - b.base);
  for (const item of queue) {
    if (item.hero) drawAvatar(ctx, hero, seconds, images);
    else if (item.boss) {
      boss.emberElapsed = seconds;
      if (!admiralArt.draw(ctx, boss, seconds * 1000)) throw new Error('Actual weekly admiral renderer rejected the displayed boss');
    } else renderer.prop(ctx, item.object, seconds, false);
  }
  renderer.foreground(ctx, camera, camera.width, camera.height, seconds, false);
  ctx.restore(); return canvas;
}
function standardCamera(width, height, hero, map) {
  const camera = new context.MareWorld.Camera(); camera.width = width; camera.height = height; camera.zoom = 1;
  camera.update(hero, map, 0, true); return camera;
}
function plainCamera(camera) {
  return { x: camera.x, y: camera.y, width: camera.width, height: camera.height, zoom: camera.zoom };
}
async function exportVideo(images, map, scenes) {
  const file = path.join(output, 'Marineford_Mundo_Vivo.mp4'), fps = 24, seconds = 11, width = 1366, height = 768;
  const ff = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'image2pipe', '-vcodec', 'png',
    '-framerate', String(fps), '-i', 'pipe:0', '-an', '-c:v', 'libx264', '-preset', 'fast', '-crf', '22',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file]);
  let errors = ''; ff.stderr.on('data', data => { errors += data; });
  const finished = once(ff, 'close');
  const target = createCanvas(width, height);
  const fit = height / map.height;
  const overviewCamera = { x: -(width / fit - map.width) / 2, y: 0, width: width / fit, height: map.height, zoom: fit };
  for (let i = 0; i < fps * seconds; i++) {
    const t = i / fps;
    const scene = t < 2 ? { camera: overviewCamera, hero: scenes.arrival.hero } :
      t < 5 ? scenes.arrival : t < 8 ? scenes.fortress : scenes.weekly;
    draw(width, height, scene.camera, scene.hero, 4 + t, images, scene.boss, target);
    if (!ff.stdin.write(target.toBuffer('image/png'))) await once(ff.stdin, 'drain');
    if (i % (fps * 2) === 0) console.log(JSON.stringify({ videoFramesWritten: i + 1, totalFrames: fps * seconds }));
    if (i % fps === 0 && global.gc) global.gc();
  }
  ff.stdin.end(); const [code] = await finished;
  if (code !== 0) throw new Error('Video export failed: ' + errors);
  return { file: path.relative(repo, file), fps, seconds, width, height, frames: fps * seconds,
    renderCanvasCount: 1, audio: false,
    segments: [{ from: 0, to: 2, view: 'full-map review' }, { from: 2, to: 5, view: 'normal arrival camera' },
      { from: 5, to: 8, view: 'fortress review camera' }, { from: 8, to: 11, view: 'weekly review camera' }],
    renderer: 'actual MareMarinefordLiving and MareWeeklyAdmiralArt Canvas draw calls; not a browser recording',
    sceneChanges: 'Review cuts between fixed viewpoints; no gameplay traversal or teleport is claimed.' };
}

(async () => {
  if (!renderer || !admiralArt) throw new Error('Required Marineford renderers were not installed');
  const started = performance.now();
  const [, images] = await Promise.all([renderer.prepare(), loadAvatar()]);
  const map = context.MareMapExports.build('marineford'), source = context.MareMarinefordLayout.source;
  const navigation = new context.MareWorld.Navigation(map, 16);
  const arrivalHero = { ...map.spawn, dir: 'south', walking: false };
  const anchor = { ...source.weeklyBossSpawn };
  const config = admirals.defaultConfig('akainu', { spawn: anchor, entry: map.spawn });
  const weeklyHero = { ...config.entry, dir: 'north', walking: false };
  const boss = bossModel('akainu', anchor, 3.7);
  const fortressPoint = source.goals.find(goal => goal.id === 'headquarters-stair');
  if (!fortressPoint) throw new Error('Marineford headquarters-stair review point is missing');
  const fortressHero = { x: fortressPoint.x, y: fortressPoint.y, dir: 'south', walking: false };
  const points = { arrival: arrivalHero, weeklyEntry: weeklyHero, weeklyBoss: anchor, fortressReview: fortressHero };
  const walkability = Object.fromEntries(Object.entries(points).map(([key, point]) => [key, navigation.walkable(point.x, point.y)]));
  if (Object.values(walkability).some(value => !value)) throw new Error('A real Marineford review point is blocked: ' + JSON.stringify(walkability));
  const admiralInventory = await loadAdmirals(anchor);
  fs.mkdirSync(output, { recursive: true });
  const arrival = { camera: plainCamera(standardCamera(1366, 768, arrivalHero, map)), hero: arrivalHero };
  const fortressZoom = .8;
  const fortress = { camera: { x: (map.width - 1366 / fortressZoom) / 2, y: 0,
    width: 1366 / fortressZoom, height: 768 / fortressZoom, zoom: fortressZoom }, hero: fortressHero };
  const weekly = { camera: { x: (map.width - 1366) / 2, y: 1100, width: 1366, height: 768, zoom: 1 }, hero: weeklyHero, boss };
  const overview = { camera: { x: 0, y: 0, width: map.width, height: map.height, zoom: .5 }, hero: arrivalHero };
  const mobile = { camera: plainCamera(standardCamera(393, 852, arrivalHero, map)), hero: arrivalHero };
  const captures = [];
  for (const [name, width, height, scene, format, purpose] of [
    ['Marineford_Visao_Geral.jpg', 1536, 1152, overview, 'image/jpeg', 'Full-map review at 50% scale'],
    ['Marineford_Chegada.png', 1366, 768, arrival, 'image/png', 'Actual MareWorld.Camera at the regional/default weekly entry; 100% scale'],
    ['Marineford_Fortaleza.png', 1366, 768, fortress, 'image/png', 'Separate upper-map review framing; 80% scale; hero on the existing headquarters stair goal'],
    ['Marineford_Boss_Semanal.png', 1366, 768, weekly, 'image/png', 'Review camera y1100 at 100% scale, showing actual Akainu anchor and actual default entry together'],
    ['Marineford_Mobile.png', 393, 852, mobile, 'image/png', 'Actual MareWorld.Camera at the entry in a narrow Canvas viewport; 100% scale']
  ]) {
    const file = path.join(output, name);
    if (!args.includes('--video-only')) {
      const canvas = draw(width, height, scene.camera, scene.hero, 3.7, images, scene.boss);
      fs.writeFileSync(file, format === 'image/jpeg' ? canvas.toBuffer(format, 94) : canvas.toBuffer(format));
    } else if (!fs.existsSync(file)) throw new Error('Existing still capture required for --video-only: ' + name);
    captures.push({ file: path.relative(repo, file), width, height, camera: scene.camera, hero: scene.hero,
      boss: scene.boss ? { id: scene.boss.weeklyBossId, x: scene.boss.x, y: scene.boss.y, renderer: 'MareWeeklyAdmiralArt.draw' } : null, purpose });
  }
  const report = {
    renderer: '@napi-rs/canvas with actual MareMarinefordLiving and MareWeeklyAdmiralArt',
    browserPlaytest: false, onlineSession: false, eventActivated: false, rewardsSimulated: false,
    navigationSource: "MareMapExports.build('marineford')", world: { width: map.width, height: map.height },
    avatar: { existingArt: 'prototypes/maps/dawn/assets/luffy', worldHeight: 105 },
    points, walkability,
    weekly: { bossId: 'akainu', anchor, defaultEntry: config.entry,
      entrySource: 'apps/game-server/src/characters/weekly-boss.ts calls defaultConfig with arena.weeklyBossSpawn and arena.spawn',
      entryApproximated: false, cameraIsReviewFraming: true,
      description: 'Visual preview of the actual weekly sprite and shared arena. No event, combat, rewards or online session was started.' },
    admiralInventory, captures, snapshot: renderer.snapshot(),
    resources: { images: [...imageResources.values()], fetched: [...fetchedResources.values()] },
    stillCapturesReused: args.includes('--video-only'),
    stillRenderMs: args.includes('--video-only') ? null : Math.round(performance.now() - started)
  };
  if (args.includes('--video') || args.includes('--video-only')) report.video = await exportVideo(images, map, { arrival, fortress, weekly });
  report.snapshot = renderer.snapshot();
  report.totalRenderMs = Math.round(performance.now() - started);
  fs.writeFileSync(path.join(output, 'render-verification.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
})().catch(error => { console.error(error); process.exitCode = 1; });
