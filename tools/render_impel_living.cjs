'use strict';
// Reproducible review exports from the production Canvas renderer. This is not
// browser footage or a measurement of browser FPS. No intermediate frames on disk.
const fs = require('node:fs');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {performance} = require('node:perf_hooks');
const {createHash} = require('node:crypto');
const {ROOT, loadLiving} = require('../tests/helpers/impel-living-harness.cjs');

function options(args) {
  const value = flag => { const i = args.indexOf(flag); return i < 0 ? undefined : args[i + 1]; };
  const duration = Number(value('--duration') || 9), fps = Number(value('--fps') || 24);
  if (!Number.isFinite(duration) || duration < 2 || duration > 30) throw new Error('--duration must be from 2 through 30 seconds');
  if (!Number.isInteger(fps) || fps < 12 || fps > 60) throw new Error('--fps must be an integer from 12 through 60');
  return {dest: path.resolve(ROOT, value('--dest') || 'docs/review/impel'), duration, fps, video: !args.includes('--no-video')};
}

async function main() {
  const opts = options(process.argv.slice(2));
  const {context, renderer, createCanvas} = await loadLiving();
  if (renderer.state() !== 'ready') throw new Error('Impel Down atlases did not become ready');
  const map = context.MareImpel.map, data = context.MareImpelLivingData;
  fs.mkdirSync(opts.dest, {recursive: true});
  const overview = {x: 0, y: 0, width: map.width, height: map.height};
  const detail = {x: 116, y: 148, width: 800, height: 500};
  const surface = createCanvas(1440, 900), c = surface.getContext('2d');
  function render(view, seconds, paused = false) {
    const scale = Math.min(surface.width / view.width, surface.height / view.height);
    const ox = (surface.width - view.width * scale) / 2, oy = (surface.height - view.height * scale) / 2;
    c.resetTransform(); c.fillStyle = '#101923'; c.fillRect(0, 0, surface.width, surface.height);
    c.save(); c.translate(ox, oy); c.scale(scale, scale); c.translate(-view.x, -view.y);
    renderer.ground(c, view, view.width, view.height, seconds, paused);
    // Same stable foot-depth ordering as game.js, including mounted decorations.
    const ordered = context.MareWorld.sortDepth(renderer.props().map(p => ({obj: p, y: p.base})));
    for (const item of ordered) renderer.prop(c, item.obj, seconds, paused);
    renderer.foreground(c, view, view.width, view.height, seconds, paused);
    c.restore();
  }
  const digest = () => createHash('sha256').update(c.getImageData(0, 0, surface.width, surface.height).data).digest('hex');
  const snapshot = (file, width, height, view, seconds) => {
    surface.width = width; surface.height = height; render(view, seconds);
    fs.writeFileSync(path.join(opts.dest, file), surface.toBuffer('image/png'));
  };
  snapshot('Impel_Down_Preview.png', 2176, 1344, overview, 1.25);
  snapshot('Impel_Down_Detalhe.png', 1440, 900, detail, 2.25);
  const camera = new context.MareWorld.Camera(); camera.width = 393; camera.height = 852;
  camera.update(map.spawn, map, 0, true, map.spawn);
  snapshot('Impel_Down_Mobile.png', 393, 852, {x: camera.x, y: camera.y, width: 393, height: 852}, 3.25);

  surface.width = 1366; surface.height = 768;
  camera.width = 1366; camera.height = 768; camera.update(map.spawn, map, 0, true, map.spawn);
  const benchView = {x: camera.x, y: camera.y, width: 1366, height: 768};
  for (let i = 0; i < 6; i++) render(benchView, 4 + i / 24);
  const times = [];
  for (let i = 0; i < 60; i++) { const start = performance.now(); render(benchView, 5 + i / 24); times.push(performance.now() - start); }
  const sorted = [...times].sort((a, b) => a - b);
  const benchmark = {engine: '@napi-rs/canvas', viewport: '1366x768', measuredFrames: 60, warmupFrames: 6,
    includes: 'terrain draw, depth sorting, visible props and ambient effects; excludes image encoding',
    meanMs: times.reduce((a, b) => a + b, 0) / times.length, medianMs: sorted[30], p95Ms: sorted[56], maxMs: sorted[59],
    note: 'Native Canvas wall time in this executor. This does not measure browser FPS or gameplay performance.'};
  render(benchView, 8); const movingA = digest(); render(benchView, 9); const movingB = digest();
  render(benchView, 10, true); const pausedA = digest(); render(benchView, 30, true); const pausedB = digest();
  if (movingA === movingB) throw new Error('No animated pixel changed in the entry view');
  if (pausedA !== pausedB) throw new Error('Paused presentation changed pixels');

  const counts = {};
  for (const p of data.objects()) counts[p.kind] = (counts[p.kind] || 0) + 1;
  const report = {captureMethod: 'Native Canvas; production modules and game depth ordering, no game-server session',
    objectCounts: counts, totalObjects: data.objects().length,
    effects: {braziers: counts.brazier, lanterns: counts.lantern, hangingChains: counts.chain,
      waterChannels: data.channels.length, puddles: data.puddles.length, drips: data.puddles.filter(p => p.drop).length, drainVapourZones: 2},
    animationPixelsChange: movingA !== movingB, pausedPixelsStable: pausedA === pausedB,
    benchmark, diagnostics: renderer.diagnostics(), files: ['Impel_Down_Preview.png', 'Impel_Down_Detalhe.png', 'Impel_Down_Mobile.png']};

  if (opts.video) {
    surface.width = 1440; surface.height = 900;
    const filename = path.join(opts.dest, 'Impel_Down_Movimento.mp4');
    const encoder = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'rawvideo', '-pixel_format', 'rgba',
      '-video_size', '1440x900', '-framerate', String(opts.fps), '-i', 'pipe:0', '-an', '-c:v', 'libx264', '-preset', 'fast',
      '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', filename], {stdio: ['pipe', 'ignore', 'pipe']});
    let errors = ''; encoder.stderr.on('data', chunk => { errors = (errors + chunk.toString()).slice(-8000); });
    const finished = once(encoder, 'close');
    const totalFrames = Math.round(opts.duration * opts.fps);
    for (let i = 0; i < totalFrames; i++) {
      const progress = i / Math.max(1, totalFrames - 1);
      const u = Math.max(0, Math.min(1, (progress - .34) / .18));
      const ease = u * u * (3 - 2 * u);
      const view = Object.fromEntries(['x', 'y', 'width', 'height'].map(k => [k, overview[k] + (detail[k] - overview[k]) * ease]));
      // Resume once after the pause proof; time then advances at an exact 24Hz.
      render(view, 31 + i / opts.fps, false);
      const raw = Buffer.from(c.getImageData(0, 0, surface.width, surface.height).data);
      if (!encoder.stdin.write(raw)) await once(encoder.stdin, 'drain');
    }
    encoder.stdin.end(); const [code] = await finished;
    if (code !== 0) throw new Error('ffmpeg failed: ' + errors);
    report.files.push('Impel_Down_Movimento.mp4');
    report.video = {width: 1440, height: 900, fps: opts.fps, frames: totalFrames, duration: totalFrames / opts.fps,
      codec: 'H.264', soundtrack: false, description: 'Overview, smooth camera move, detail of braziers/chains/water. Frames from production renderer.'};
  }
  fs.writeFileSync(path.join(opts.dest, 'render-verification.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({destination: opts.dest, files: report.files, totalObjects: report.totalObjects, effects: report.effects,
    benchmark, animationPixelsChange: report.animationPixelsChange, pausedPixelsStable: report.pausedPixelsStable, video: report.video}));
}

main().catch(error => { console.error(error.stack || error.message); process.exitCode = 1; });
