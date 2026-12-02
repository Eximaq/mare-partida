'use strict';
// Native Canvas harness. Only file transport and the browser host are replaced;
// geometry, image pixels, terrain, motion and rendering run from production code.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {pathToFileURL, fileURLToPath} = require('node:url');
const {createCanvas, Image} = require('@napi-rs/canvas');
const {PNG} = require('pngjs');

const ROOT = path.resolve(__dirname, '../..');
const SCRIPTS = [
  'impel-down-world.js',
  'world-system.js',
  'world-ambient-motion.js',
  'impel-down-living-data.js',
  'impel-down-living-terrain.js',
  'impel-down-living.js'
];

function localPath(input, root = ROOT) {
  const value = input && typeof input === 'object' && 'url' in input ? input.url : String(input);
  if (value.startsWith('file:')) return fileURLToPath(new URL(value));
  if (/^[a-z]+:/i.test(value)) throw new Error('Canvas harness only permits local assets: ' + value);
  return path.resolve(root, value.replace(/[?#].*$/, ''));
}

function nativeImageBytes(bytes) {
  // The test decoder cannot read the generated PNG provenance chunk. Re-encode
  // only the in-memory test copy; every shipped source file remains untouched.
  return bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
    ? PNG.sync.write(PNG.sync.read(bytes)) : bytes;
}

async function loadLiving(options = {}) {
  const root = options.root || ROOT;
  const images = [];
  const loaded = [];
  class LocalImage extends Image {
    constructor(...args) { super(...args); images.push(this); }
    set src(value) {
      this.requestedSource = value;
      const bytes = Buffer.isBuffer(value) ? value : fs.readFileSync(localPath(value, root));
      super.src = nativeImageBytes(bytes);
    }
    get src() { return this.requestedSource; }
  }
  const document = {
    currentScript: {src: pathToFileURL(path.join(root, 'impel-down-living.js')).href},
    hidden: false,
    createElement(tag) {
      if (tag !== 'canvas') throw new Error('Unexpected DOM element in Canvas test: ' + tag);
      return createCanvas(1, 1);
    },
    addEventListener() {},
    removeEventListener() {}
  };
  const media = {matches: !!options.reducedMotion, addEventListener() {}, removeEventListener() {}};
  const context = vm.createContext({
    console, URL, URLSearchParams, Promise, performance, setTimeout, clearTimeout,
    Image: LocalImage, document, matchMedia: () => media,
    fetch: async input => {
      const filename = localPath(input, root);
      loaded.push(path.relative(root, filename));
      try {
        return new Response(fs.readFileSync(filename), {
          status: 200,
          headers: {'content-type': filename.endsWith('.json') ? 'application/json' : 'application/octet-stream'}
        });
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        return new Response('Not found', {status: 404});
      }
    }
  });
  for (const file of options.scripts || SCRIPTS) {
    document.currentScript.src = pathToFileURL(path.join(root, file)).href;
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context, {filename: file});
  }
  const renderer = context.MareImpelLiving;
  if (!renderer) throw new Error('impel-down-living.js must export MareImpelLiving');
  if (options.prepare !== false) {
    await renderer.prepare();
    await Promise.all(images.map(image => image.decode()));
  }
  return {context, renderer, createCanvas, images, loaded, media, document};
}

module.exports = {ROOT, SCRIPTS, loadLiving, nativeImageBytes};
