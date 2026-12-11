/*
 * Compare the real creature renderer against its original PNG source in Chromium.
 * Build atlases first, then run:
 *   CHROME_PATH=/path/to/chromium node tests/sprite-atlas-browser.cjs [atlas-directory]
 * The default atlas directory is dist/. No game sessions or server accounts are used.
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');
const { scripts, inventory } = require('../tools/index_creature_clips.cjs');

const root = path.resolve(__dirname, '..');
const atlasRoot = path.resolve(process.argv[2] || path.join(root, 'dist'));
const entries = Object.entries(inventory(root).images);
const mapping = fs.readFileSync(path.join(atlasRoot, 'sprite-atlas-data.js'));
const renderer = fs.readFileSync(process.env.KAIZOKU_SPRITE_RUNTIME || path.join(root, 'sprite-combat-v2.js'));
const scriptsHtml = packed => scripts.map(file =>
  (packed && file === 'sprite-combat-v2.js' ? '<script src="/sprite-atlas-data.js"></script>' : '') +
  '<script src="/' + file + '"></script>').join('');

async function run() {
  const failures = [];
  const report = { sourceImages: entries.length, frames: 0, samples: 0, differingSamples: 0,
    differentBytes: 0, packedOriginalRequests: 0, atlasRequests: 0, examples: [] };
  const server = http.createServer((request, response) => {
    const url = new URL(request.url, 'http://localhost');
    if (url.pathname === '/') return response.writeHead(200, { 'Content-Type': 'text/html' })
      .end('<!doctype html><title>Creature raster comparison</title><iframe id="original" src="/original"></iframe><iframe id="packed" src="/packed"></iframe>');
    if (['/original', '/packed'].includes(url.pathname)) return response.writeHead(200, { 'Content-Type': 'text/html' })
      .end('<!doctype html><title>Creature renderer</title>' + scriptsHtml(url.pathname === '/packed'));
    if (url.pathname === '/sprite-atlas-data.js') return response.writeHead(200, { 'Content-Type': 'text/javascript' }).end(mapping);
    if (url.pathname === '/sprite-combat-v2.js') return response.writeHead(200, { 'Content-Type': 'text/javascript' }).end(renderer);
    const directory = url.pathname.includes('/packed/') ? atlasRoot : root;
    const file = path.resolve(directory, '.' + decodeURIComponent(url.pathname));
    if (!file.startsWith(directory + path.sep)) return response.writeHead(404).end();
    try {
      const content = fs.readFileSync(file);
      const type = file.endsWith('.js') ? 'text/javascript' : file.endsWith('.webp') ? 'image/webp' : 'image/png';
      response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'public, max-age=31536000, immutable' }).end(content);
    } catch {
      failures.push(url.pathname);
      response.writeHead(404).end();
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined });
    const page = await browser.newPage();
    page.on('request', request => {
      const url = new URL(request.url());
      if (!url.pathname.startsWith('/assets/sprites-combat-v2/')) return;
      if (url.pathname.includes('/packed/')) report.atlasRequests++;
      if (url.pathname.endsWith('.png') && request.frame().url().endsWith('/packed')) report.packedOriginalRequests++;
    });
    await page.goto('http://127.0.0.1:' + server.address().port);
    await page.waitForFunction(() => ['original', 'packed'].every(id =>
      document.getElementById(id).contentWindow.MareSpriteCombatV2));
    for (const profile of [
      { width: 1280, height: 900, scale: 1 },
      { width: 390, height: 844, scale: .817 },
    ]) {
      await page.setViewportSize({ width: profile.width, height: profile.height });
      for (let at = 0; at < entries.length; at += 25) {
        const batch = await page.evaluate(async ({ records, scale }) => {
          const views = ['original', 'packed'].map(id => {
            const view = document.getElementById(id).contentWindow;
            const canvas = view.document.createElement('canvas');
            return { view, canvas, ctx: canvas.getContext('2d', { willReadFrequently: true }) };
          });
          const result = { frames: 0, samples: 0, differingSamples: 0, differentBytes: 0, examples: [] };
          for (const [file, record] of records) {
            const { id, action, direction } = record.consumers[0];
            let entry, clip;
            for (const target of views) {
              entry = target.view.MareSpriteCombatV2Data[id] || target.view.MareCp9SpriteData?.[id];
              if (!entry) throw Error('Missing production actor: ' + id);
              // Render every authored source cell, including poses omitted from
              // a logical action window. Both contexts retain identical timing.
              clip = { ...entry.clips[action][direction], playback_start: undefined, playback_frames: undefined };
              const idle = entry.clips.idle[direction] || entry.clips.idle.south;
              target.view.MareSpriteCombatV2Data['atlas-probe'] = {
                ...entry, clips: { idle: { [direction]: idle }, sample: { [direction]: clip } },
              };
              if (!await target.view.MareSpriteCombatV2.prepare('atlas-probe')) throw Error('Prepare failed: ' + file);
            }
            const base = entry.clips.idle[direction] || entry.clips.idle.south;
            const b = base.bounds[0], extent = Math.max(b[2] - b[0], b[3] - b[1]);
            const reference = entry.idle_extent_ratio ? extent / entry.idle_extent_ratio : b[3] - b[1];
            const gameHeight = entry.monster ? views[0].view.MareSpriteCombatV2.monsterHeight(id) : entry.legacyHeight ?? entry.worldHeight;
            if (!Number.isFinite(gameHeight) || gameHeight <= 0) throw Error('Missing production height: ' + id);
            const height = gameHeight * scale;
            const factor = height / reference * (entry.direction_scale?.[direction] ?? 1);
            const edge = Math.round(clip.size * factor) + 32;
            for (const target of views) target.canvas.width = target.canvas.height = edge;
            result.frames += record.frames;
            for (const mirrored of [false, true]) for (let frame = 0; frame < record.frames; frame++) {
              const options = { height, action: 'sample', direction, progress: (frame + .25) / record.frames };
              for (const target of views) {
                target.ctx.clearRect(0, 0, edge, edge);
                target.ctx.save();
                if (mirrored) { target.ctx.translate(edge, 0); target.ctx.scale(-1, 1); }
                const drawn = target.view.MareSpriteCombatV2.draw(target.ctx, 'atlas-probe', edge / 2 + .2,
                  clip.anchor[1] * factor + 16.3, options);
                target.ctx.restore();
                if (!drawn) throw Error('Draw failed: ' + file + ' frame ' + frame);
              }
              const a = views[0].ctx.getImageData(0, 0, edge, edge).data;
              const b = views[1].ctx.getImageData(0, 0, edge, edge).data;
              let differences = 0;
              for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) differences++;
              result.samples++;
              if (differences) {
                result.differingSamples++;
                result.differentBytes += differences;
                if (result.examples.length < 3) result.examples.push({ file, frame, scale, mirrored, differences });
              }
            }
          }
          return result;
        }, { records: entries.slice(at, at + 25), scale: profile.scale });
        for (const key of ['frames', 'samples', 'differingSamples', 'differentBytes']) report[key] += batch[key];
        report.examples.push(...batch.examples.slice(0, Math.max(0, 12 - report.examples.length)));
        if (at % 250 === 0) console.log(JSON.stringify({ viewport: profile.width, images: Math.min(at + 25, entries.length),
          samples: report.samples, differingSamples: report.differingSamples }));
      }
    }
    report.frames /= 2; // Each authored cell is visited in both viewport profiles.
    console.log(JSON.stringify(report));
    assert.equal(report.differingSamples, 0, 'Packed and original sprites must draw the same pixels at both scales');
    assert.equal(report.packedOriginalRequests, 0, 'Packed preloading must not fetch legacy PNG sheets');
    assert.equal(failures.filter(file => file !== '/favicon.ico').length, 0, 'All production image paths must resolve');
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
