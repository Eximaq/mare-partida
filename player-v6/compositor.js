/* Kaizoku Idle — preview-only modular sprite compositor.
 * Draws authored source rasters; it never fabricates an animation pose.
 * Browser: window.KaizokuCompositor / window.WorkbenchCompositor.
 * Node: require('./compositor.js'), with createCanvas and loadImage adapters.
 */
(function (root) {
  'use strict';

  const NONE = new Set(['', 'none', 'null', 'undefined', 'empty']);
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const finite = n => Number.isFinite(Number(n));
  const clone = value => JSON.parse(JSON.stringify(value));
  const keyOf = (view, action) => `${view}/${action}`;
  const colorCache = new Map();

  function rgb(value) {
    if (Array.isArray(value) && value.length >= 3) return value.slice(0, 3).map(n => clamp(Number(n), 0, 255));
    if (typeof value !== 'string') return null;
    if (colorCache.has(value)) return colorCache.get(value);
    const text = value.trim();
    const hex = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(text);
    let result = null;
    if (hex) {
      const h = hex[1].length === 3 ? hex[1].split('').map(c => c + c).join('') : hex[1];
      result = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
    } else {
      const match = /^rgb\(\s*([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)\s*\)$/i.exec(text);
      if (match) result = match.slice(1).map(n => clamp(Number(n), 0, 255));
    }
    colorCache.set(value, result);
    return result;
  }

  const luma = c => (c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722) / 255;
  function hsl(c) {
    const r = c[0] / 255, g = c[1] / 255, b = c[2] / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    const lightness = (max + min) / 2;
    let hue = 0, saturation = 0;
    if (d) {
      saturation = d / (1 - Math.abs(2 * lightness - 1));
      hue = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      hue = (hue * 60 + 360) % 360;
    }
    return {hue, saturation, lightness};
  }

  function inRange(value, range, cyclic = false) {
    if (!Array.isArray(range) || range.length !== 2) return true;
    const lo = Number(range[0]), hi = Number(range[1]);
    return cyclic && lo > hi ? value >= lo || value <= hi : value >= lo && value <= hi;
  }

  function rectOf(value, fallback) {
    const v = value || fallback;
    if (Array.isArray(v) && v.length === 4 && v.every(finite)) {
      const n = v.map(Number);
      if (n[2] > 0 && n[3] > 0) return n;
    }
    if (v && !Array.isArray(v)) return rectOf([v.x, v.y, v.width ?? v.w, v.height ?? v.h], null);
    return null;
  }

  function interpolateRamp(value, ramp, stops) {
    if (ramp.length === 1) return ramp[0];
    if (value <= stops[0]) return ramp[0];
    if (value >= stops[stops.length - 1]) return ramp[ramp.length - 1];
    let i = 0;
    while (i < stops.length - 2 && value > stops[i + 1]) i++;
    const t = clamp((value - stops[i]) / Math.max(0.0001, stops[i + 1] - stops[i]), 0, 1);
    return ramp[i].map((c, k) => Math.round(c + (ramp[i + 1][k] - c) * t));
  }

  function canvasBlob(canvas, type = 'image/png') {
    if (typeof canvas.convertToBlob === 'function') return canvas.convertToBlob({type});
    if (typeof canvas.toBlob === 'function') return new Promise((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Não foi possível exportar a imagem.')), type);
    });
    if (typeof canvas.toBuffer === 'function') {
      const buffer = canvas.toBuffer(type);
      return Promise.resolve(typeof Blob === 'function' ? new Blob([buffer], {type}) : buffer);
    }
    return Promise.reject(new Error('Este ambiente não oferece exportação de Canvas.'));
  }

  class KaizokuCompositor {
    constructor(manifest, options = {}) {
      if (!manifest || !Array.isArray(manifest.slots)) throw new TypeError('Manifesto modular sem slots.');
      this.manifest = manifest;
      this.width = Math.max(1, Math.floor(Number(manifest.width ?? manifest.frame?.width) || 512));
      this.height = Math.max(1, Math.floor(Number(manifest.height ?? manifest.frame?.height) || 768));
      this.defaultView = manifest.defaultView || 'south';
      this.defaultAction = manifest.defaultAction || 'idle';
      this.options = options;
      this.images = new Map();
      this.sourceErrors = new Map();
      this.cache = new Map();
      this.cachePixels = 0;
      this.cacheLimit = Math.max(1, options.cacheLimit ?? 96);
      this.cachePixelLimit = Math.max(1024, options.cachePixelLimit ?? 16 * 1024 * 1024);
      this.slots = manifest.slots.map((slot, index) => ({...slot, _index: index}));
      this.slotMap = new Map(this.slots.map(slot => [slot.id, slot]));
      this.ready = this.load();
    }

    createCanvas(width, height) {
      const w = Math.max(1, Math.ceil(width)), h = Math.max(1, Math.ceil(height));
      if (this.options.createCanvas) return this.options.createCanvas(w, h);
      if (typeof document !== 'undefined') {
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        return canvas;
      }
      if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
      throw new Error('Canvas indisponível. Forneça options.createCanvas.');
    }

    async load() {
      const sources = this.manifest.sources || {};
      await Promise.all(Object.entries(sources).map(async ([id, info]) => {
        try {
          const url = typeof info === 'string' ? info : info.url;
          let image;
          if (this.options.loadImage) image = await this.options.loadImage(url, info);
          else if (typeof Image !== 'undefined') image = await new Promise((resolve, reject) => {
            const im = new Image();
            if (typeof info === 'object' && info.crossOrigin) im.crossOrigin = info.crossOrigin;
            im.decoding = 'async';
            im.onload = () => {
              if (typeof im.decode === 'function') im.decode().then(() => resolve(im), reject);
              else resolve(im);
            };
            im.onerror = () => reject(new Error(`Falha ao carregar a fonte ${id}.`));
            im.src = url;
          });
          else throw new Error('Image indisponível. Forneça options.loadImage.');
          if (!(image.width > 0 && image.height > 0)) throw new Error('Dimensões da imagem inválidas.');
          this.images.set(id, image);
        } catch (error) {
          this.sourceErrors.set(id, error?.message || String(error));
        }
      }));
      return {loaded: this.images.size, failed: [...this.sourceErrors].map(([source, message]) => ({source, message}))};
    }

    normalizeState(state = {}) {
      return {
        ...state,
        selection: {...state.selection},
        colors: {...state.colors},
        palettes: {...state.palettes},
        view: state.view || this.defaultView,
        action: state.action || this.defaultAction,
        frame: Math.max(0, Math.floor(Number(state.frame) || 0))
      };
    }

    optionFor(slot, state) {
      const chosen = Object.prototype.hasOwnProperty.call(state.selection, slot.id) ? state.selection[slot.id] : slot.default;
      if (chosen == null || NONE.has(String(chosen))) return {id: chosen, option: null, empty: true};
      const options = slot.options || {};
      const option = Array.isArray(options) ? options.find(item => String(item.id) === String(chosen)) : options[String(chosen)];
      return {id: String(chosen), option: option || null, empty: false};
    }

    clipFor(option, state) {
      if (!option) return null;
      if (option.clips) {
        const clip = option.clips[keyOf(state.view, state.action)];
        if (!clip) return null;
        if (Array.isArray(clip)) return {frames: clip, loop: option.loop === true, static: option.static === true};
        if (Array.isArray(clip.frames)) return clip;
        return {frames: [clip], loop: false, static: clip.static === true};
      }
      // A plain sprite descriptor only certifies the named pose, never all actions.
      if (state.view !== (option.view || this.defaultView) || state.action !== (option.action || this.defaultAction)) return null;
      return {frames: [option], loop: false, static: true};
    }

    coverageFor(option) {
      if (!option) return [];
      if (!option.clips) return [{view: option.view || this.defaultView, action: option.action || this.defaultAction, frames: 1}];
      return Object.entries(option.clips).map(([key, clip]) => {
        const slash = key.indexOf('/');
        const frames = Array.isArray(clip) ? clip : Array.isArray(clip.frames) ? clip.frames : [clip];
        return {view: key.slice(0, slash), action: key.slice(slash + 1), frames: frames.length};
      });
    }

    hiddenSlots(state, onlySlots) {
      const hidden = new Set();
      if (state.hideHeadgear || state.hideHelmet) hidden.add('head');
      for (const slot of this.slots) {
        if (hidden.has(slot.id) || (onlySlots && !onlySlots.has(slot.id))) continue;
        const {option} = this.optionFor(slot, state);
        if (!option) continue;
        for (const id of option.hides || []) hidden.add(id);
        if (option.hideHair) hidden.add('hair');
      }
      return hidden;
    }

    getCoverage(input = {}, options = {}) {
      const state = this.normalizeState(input);
      const onlySlots = options.onlySlots ? new Set(options.onlySlots) : null;
      const hidden = this.hiddenSlots(state, onlySlots);
      let common = null;
      for (const slot of this.slots) {
        if (hidden.has(slot.id) || (onlySlots && !onlySlots.has(slot.id))) continue;
        const selection = this.optionFor(slot, state);
        if (!selection.option) {
          if (!selection.empty || slot.required) return [];
          continue;
        }
        const current = new Map(this.coverageFor(selection.option).map(item => [keyOf(item.view, item.action), item]));
        if (common == null) common = current;
        else for (const [key, item] of common) {
          if (!current.has(key)) common.delete(key);
          else item.frames = Math.min(item.frames, current.get(key).frames);
        }
      }
      return common ? [...common.values()] : [];
    }

    buildPlan(input = {}, options = {}) {
      const state = this.normalizeState(input), diagnostics = [], layers = [], slotOcclusions = {};
      const onlySlots = options.onlySlots ? new Set(options.onlySlots) : null;
      const hidden = this.hiddenSlots(state, onlySlots);
      const hairClips = [], hairOcclusions = [];
      if (!hidden.has('head') && (!onlySlots || onlySlots.has('head'))) {
        const headSlot = this.slotMap.get('head');
        const head = headSlot && this.optionFor(headSlot, state).option;
        const clip = rectOf(head?.hairClip, null);
        if (clip) hairClips.push(clip);
        const occlusions = head?.hairOcclusionRects || (head?.hairOcclusionRect ? [head.hairOcclusionRect] : []);
        for (const value of occlusions) {const rect = rectOf(value, null); if (rect) hairOcclusions.push(rect);}
      }
      for (const slot of this.slots) {
        if (hidden.has(slot.id) || (onlySlots && !onlySlots.has(slot.id))) continue;
        const selection = this.optionFor(slot, state);
        if (!selection.option) {
          if (!selection.empty || slot.required) diagnostics.push({code: 'missing-option', slot: slot.id, item: selection.id, message: `Peça indisponível: ${slot.id}/${selection.id ?? 'vazio'}.`});
          continue;
        }
        const clip = this.clipFor(selection.option, state);
        if (!clip?.frames?.length) {
          diagnostics.push({code: 'missing-pose', slot: slot.id, item: selection.id, message: `A peça ${selection.id} não possui ${state.view}/${state.action}.`});
          continue;
        }
        let frame = state.frame;
        if (clip.static === true) frame = 0;
        else if (clip.loop === true) frame %= clip.frames.length;
        if (frame >= clip.frames.length) {
          diagnostics.push({code: 'missing-frame', slot: slot.id, item: selection.id, message: `Quadro ${state.frame} indisponível em ${slot.id}/${selection.id}.`});
          continue;
        }
        const frameData = clip.frames[frame];
        const passes = frameData?.passes || frameData?.layers || selection.option.layers || [frameData];
        for (const pass of passes) {
          const descriptor = {...selection.option, ...pass};
          const image = this.images.get(descriptor.source);
          if (!image) {
            diagnostics.push({code: 'missing-source', slot: slot.id, item: selection.id, source: descriptor.source, message: this.sourceErrors.get(descriptor.source) || `Fonte não carregada: ${descriptor.source}.`});
            continue;
          }
          const rect = rectOf(descriptor.rect, [0, 0, image.width, image.height]);
          if (!rect || rect[0] < 0 || rect[1] < 0 || rect[0] + rect[2] > image.width + 0.001 || rect[1] + rect[3] > image.height + 0.001) {
            diagnostics.push({code: 'invalid-rect', slot: slot.id, item: selection.id, message: `Recorte fora da imagem: ${slot.id}/${selection.id}.`});
            continue;
          }
          layers.push({slot: slot.id, item: selection.id, descriptor, rect, image, order: Number(descriptor.z ?? slot.z ?? slot._index), insertion: layers.length});
          for (const [target, boxes] of Object.entries(descriptor.occludes || {})) {
            const valid = boxes.map(value => rectOf(value, null)).filter(Boolean);
            if (valid.length) (slotOcclusions[target] ||= []).push(...valid);
          }
        }
      }
      layers.sort((a, b) => a.order - b.order || a.insertion - b.insertion);
      return {state, layers, hidden: [...hidden], hairClips, hairOcclusions, slotOcclusions, diagnostics, coverage: this.getCoverage(state, options)};
    }

    _maskData(mask, width, height) {
      if (!mask) return null;
      const image = this.images.get(mask.source);
      if (!image) throw new Error(`Máscara não carregada: ${mask.source}.`);
      const rect = rectOf(mask.rect, [0, 0, image.width, image.height]);
      if (!rect || rect[0] < 0 || rect[1] < 0 || rect[0] + rect[2] > image.width || rect[1] + rect[3] > image.height) throw new Error('Recorte de máscara inválido.');
      const canvas = this.createCanvas(width, height), ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(image, ...rect, 0, 0, width, height);
      return ctx.getImageData(0, 0, width, height).data;
    }

    _applyTint(data, width, height, tint, state) {
      const selectedPalette = state.palettes[tint.group];
      const selected = selectedPalette || state.colors[tint.group];
      if (!selected) return;
      const targetPalette = Array.isArray(selected) && typeof selected[0] !== 'number' ? selected.map(rgb).filter(Boolean) : null;
      const target = targetPalette ? targetPalette[Math.floor(targetPalette.length / 2)] : rgb(selected);
      if (!target) return;
      const sourcePalette = (tint.sourcePalette || []).map(rgb).filter(Boolean);
      const sourceStops = sourcePalette.length ? sourcePalette.map(luma) : tint.luminanceStops || (tint.group === 'skin' ? [0.14, 0.28, 0.44, 0.62, 0.80] : [0.055, 0.15, 0.29, 0.47, 0.70]);
      const stops = targetPalette && sourceStops.length === targetPalette.length ? sourceStops : targetPalette?.map((_, i) => 0.06 + i / Math.max(1, targetPalette.length - 1) * 0.76);
      const reference = rgb(tint.referenceColor) || sourcePalette[Math.floor(sourcePalette.length / 2)] || [132, 91, 61];
      const referenceLuma = Math.max(0.03, luma(reference));
      const mask = this._maskData(tint.mask, width, height);
      const preserveDark = tint.preserveDarkBelow ?? 16;
      const tolerance2 = (tint.tolerance ?? 36) ** 2;
      const mode = tint.mode || (sourcePalette.length ? 'palette' : 'luminance');
      const excluded = (tint.excludeRects || []).map(value => rectOf(value, null)).filter(Boolean);
      const included = (tint.includeRects || []).map(value => rectOf(value, null)).filter(Boolean);
      for (let i = 0; i < data.length; i += 4) {
        if (!data[i + 3] || (mask && !mask[i + 3])) continue;
        if (excluded.length || included.length) {
          const x = (i / 4) % width, y = Math.floor(i / 4 / width);
          const inside = r => x >= r[0] && y >= r[1] && x < r[0] + r[2] && y < r[1] + r[3];
          if (excluded.some(inside) || (included.length && !included.some(inside))) continue;
        }
        const color = [data[i], data[i + 1], data[i + 2]];
        if (Math.max(...color) < preserveDark) continue;
        if (mode === 'hue-range') {
          const value = hsl(color);
          if (!inRange(value.hue, tint.hue || [0, 65], true) || !inRange(value.saturation, tint.saturation || [0.12, 1]) || !inRange(value.lightness, tint.lightness || [0.04, 0.96])) continue;
        }
        let mapped;
        if (mode === 'palette' && sourcePalette.length) {
          let distance = Infinity, nearest = 0;
          sourcePalette.forEach((candidate, k) => {
            const d = candidate.reduce((sum, v, j) => sum + (v - color[j]) ** 2, 0);
            if (d < distance) {distance = d; nearest = k;}
          });
          if (distance > tolerance2) continue;
          mapped = targetPalette?.[Math.min(nearest, targetPalette.length - 1)];
        }
        if (!mapped && targetPalette) mapped = interpolateRamp(luma(color), targetPalette, stops);
        if (!mapped) {
          const factor = clamp(luma(color) / referenceLuma, 0.04, 3.5);
          mapped = target.map(value => clamp(Math.round(value * factor), 0, 255));
        }
        const weight = mask ? mask[i + 3] / 255 : 1;
        for (let c = 0; c < 3; c++) data[i + c] = Math.round(color[c] * (1 - weight) + mapped[c] * weight);
        // The authored transparency is invariant under all color choices.
      }
    }

    _preparedLayer(layer, state) {
      const descriptor = layer.descriptor;
      const tints = descriptor.tints || (descriptor.tint ? [descriptor.tint] : []);
      const active = tints.filter(tint => state.colors[tint.group] || state.palettes[tint.group]);
      if (!active.length) return {image: layer.image, rect: layer.rect};
      const relevantColors = Object.fromEntries(active.map(tint => [tint.group, state.palettes[tint.group] || state.colors[tint.group]]));
      const key = JSON.stringify([descriptor.source, layer.rect, active, relevantColors]);
      if (this.cache.has(key)) {
        const cached = this.cache.get(key); this.cache.delete(key); this.cache.set(key, cached);
        return {image: cached.canvas, rect: [0, 0, cached.canvas.width, cached.canvas.height]};
      }
      const width = Math.ceil(layer.rect[2]), height = Math.ceil(layer.rect[3]);
      const canvas = this.createCanvas(width, height), ctx = canvas.getContext('2d', {willReadFrequently: true});
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(layer.image, ...layer.rect, 0, 0, width, height);
      const pixels = ctx.getImageData(0, 0, width, height);
      active.forEach(tint => this._applyTint(pixels.data, width, height, tint, state));
      ctx.putImageData(pixels, 0, 0);
      const size = width * height;
      if (size <= this.cachePixelLimit) {
        this.cache.set(key, {canvas, pixels: size}); this.cachePixels += size;
        while (this.cache.size > this.cacheLimit || this.cachePixels > this.cachePixelLimit) {
          const first = this.cache.keys().next().value;
          this.cachePixels -= this.cache.get(first).pixels; this.cache.delete(first);
        }
      }
      return {image: canvas, rect: [0, 0, width, height]};
    }

    _destination(descriptor, rect) {
      if (descriptor.sourceAnchor && descriptor.anchor) {
        const scale = Number(descriptor.scale ?? 1);
        if (!(scale > 0)) throw new Error('Escala da peça inválida.');
        return [descriptor.anchor[0] - descriptor.sourceAnchor[0] * scale, descriptor.anchor[1] - descriptor.sourceAnchor[1] * scale, rect[2] * scale, rect[3] * scale];
      }
      const destination = rectOf(descriptor.dest, [0, 0, rect[2], rect[3]]);
      if (!destination) throw new Error('Destino da peça inválido.');
      // Fit inside the requested box, always preserving the source aspect ratio.
      const scale = Math.min(destination[2] / rect[2], destination[3] / rect[3]);
      const align = descriptor.align || [0.5, 0.5];
      const w = rect[2] * scale, h = rect[3] * scale;
      return [destination[0] + (destination[2] - w) * align[0], destination[1] + (destination[3] - h) * align[1], w, h];
    }

    render(canvas, input = {}, options = {}) {
      if (!canvas?.getContext) throw new TypeError('Canvas de destino inválido.');
      const plan = this.buildPlan(input, options);
      if (canvas.width !== this.width) canvas.width = this.width;
      if (canvas.height !== this.height) canvas.height = this.height;
      const ctx = canvas.getContext('2d');
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.width, this.height);
      ctx.imageSmoothingEnabled = false;
      if (options.background) {ctx.fillStyle = options.background; ctx.fillRect(0, 0, this.width, this.height);}
      const drawn = [];
      for (const layer of plan.layers) {
        try {
          const prepared = this._preparedLayer(layer, plan.state);
          const dest = this._destination(layer.descriptor, prepared.rect);
          ctx.save();
          try {
            for (const clip of plan.slotOcclusions[layer.slot] || []) {
              ctx.beginPath(); ctx.rect(0, 0, this.width, this.height); ctx.rect(...clip); ctx.clip('evenodd');
            }
            if (layer.slot === 'hair') {
              for (const clip of plan.hairClips) {ctx.beginPath(); ctx.rect(...clip); ctx.clip();}
              for (const clip of plan.hairOcclusions) {
                ctx.beginPath(); ctx.rect(0, 0, this.width, this.height); ctx.rect(...clip); ctx.clip('evenodd');
              }
            }
            if (layer.descriptor.opacity != null) ctx.globalAlpha = clamp(Number(layer.descriptor.opacity), 0, 1);
            if (layer.descriptor.flipX) {
              ctx.translate(dest[0] + dest[2], dest[1]); ctx.scale(-1, 1);
              ctx.drawImage(prepared.image, ...prepared.rect, 0, 0, dest[2], dest[3]);
            } else ctx.drawImage(prepared.image, ...prepared.rect, ...dest);
          } finally {ctx.restore();}
          drawn.push({slot: layer.slot, item: layer.item, source: layer.descriptor.source, rect: layer.rect, dest});
        } catch (error) {
          plan.diagnostics.push({code: 'render-error', slot: layer.slot, item: layer.item, message: error.message});
        }
      }
      ctx.restore();
      return {ok: !plan.diagnostics.length, diagnostics: plan.diagnostics, hidden: plan.hidden, drawn, coverage: plan.coverage, state: plan.state};
    }

    alphaBounds(canvas, threshold = 1) {
      const ctx = canvas.getContext('2d', {willReadFrequently: true});
      const {width, height} = canvas, pixels = ctx.getImageData(0, 0, width, height).data;
      let left = width, right = -1, top = height, bottom = -1;
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        if (pixels[(y * width + x) * 4 + 3] < threshold) continue;
        if (x < left) left = x; if (x > right) right = x;
        if (y < top) top = y; if (y > bottom) bottom = y;
      }
      return right >= left ? [left, top, right - left + 1, bottom - top + 1] : null;
    }

    thumbnail(slot, id, canvas, input = {}, options = {}) {
      const state = this.normalizeState(input); state.selection[slot] = String(id);
      state.hideHeadgear = false; state.hideHelmet = false;
      const sprite = this.createCanvas(this.width, this.height);
      const report = this.render(sprite, state, {onlySlots: [slot]});
      const width = canvas.width || 160, height = canvas.height || 160;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, width, height); ctx.imageSmoothingEnabled = false;
      const bounds = this.alphaBounds(sprite);
      if (bounds) {
        const padding = options.padding ?? 8;
        const scale = Math.min((width - padding * 2) / bounds[2], (height - padding * 2) / bounds[3]);
        ctx.drawImage(sprite, ...bounds, (width - bounds[2] * scale) / 2, (height - bounds[3] * scale) / 2, bounds[2] * scale, bounds[3] * scale);
      }
      return {...report, bounds};
    }

    async exportPNG(input = {}, options = {}) {
      await this.ready;
      const canvas = this.createCanvas(this.width, this.height);
      const report = this.render(canvas, input, options);
      if (!report.ok && options.allowPartial !== true) throw new Error(report.diagnostics.map(item => item.message).join(' '));
      return canvasBlob(canvas, options.type || 'image/png');
    }

    async exportSheet(states, options = {}) {
      await this.ready;
      if (!Array.isArray(states) || !states.length) throw new TypeError('Escolha ao menos uma configuração para exportar.');
      const columns = Math.max(1, Math.min(states.length, Math.floor(options.columns || Math.ceil(Math.sqrt(states.length)))));
      const cellWidth = Math.max(1, Math.floor(options.cellWidth || this.width));
      const cellHeight = Math.max(1, Math.floor(options.cellHeight || this.height));
      const rows = Math.ceil(states.length / columns), gap = Math.max(0, Math.floor(options.gap || 0));
      const sheet = this.createCanvas(columns * cellWidth + (columns - 1) * gap, rows * cellHeight + (rows - 1) * gap);
      const ctx = sheet.getContext('2d'); ctx.imageSmoothingEnabled = false;
      if (options.background) {ctx.fillStyle = options.background; ctx.fillRect(0, 0, sheet.width, sheet.height);}
      const metadata = {schema: 'kaizoku-modular-sheet-v1', width: sheet.width, height: sheet.height, columns, rows, cellWidth, cellHeight, gap, frames: [], notes: 'Cada célula corresponde à configuração informada; a folha não implica animação ou compatibilidade em outras poses.'};
      for (let i = 0; i < states.length; i++) {
        const sprite = this.createCanvas(this.width, this.height);
        const report = this.render(sprite, states[i], {onlySlots: options.onlySlots});
        if (!report.ok && options.allowPartial !== true) throw new Error(report.diagnostics.map(item => item.message).join(' '));
        const x = (i % columns) * (cellWidth + gap), y = Math.floor(i / columns) * (cellHeight + gap);
        const originalBounds = this.alphaBounds(sprite);
        const source = options.trim && originalBounds ? originalBounds : [0, 0, this.width, this.height];
        const padding = Math.max(0, options.padding ?? 0);
        const scale = Math.min(Math.max(1, cellWidth - padding * 2) / source[2], Math.max(1, cellHeight - padding * 2) / source[3]);
        const dest = [x + (cellWidth - source[2] * scale) / 2, y + (cellHeight - source[3] * scale) / 2, source[2] * scale, source[3] * scale];
        ctx.drawImage(sprite, ...source, ...dest);
        metadata.frames.push({index: i, cell: [x, y, cellWidth, cellHeight], source, rendered: dest, originalBounds, state: clone(report.state), diagnostics: report.diagnostics});
      }
      return {blob: await canvasBlob(sheet, options.type || 'image/png'), metadata, canvas: sheet};
    }

    exportConfiguration(input = {}) {
      return {schema: 'kaizoku-custom-character-v1', manifestVersion: this.manifest.version || this.manifest.schema || 1, state: clone(this.normalizeState(input)), coverage: this.getCoverage(input)};
    }

    clearCache() {this.cache.clear(); this.cachePixels = 0;}
    dispose() {this.clearCache(); this.images.clear(); this.sourceErrors.clear();}
  }

  KaizokuCompositor.parseColor = rgb;
  if (typeof module !== 'undefined' && module.exports) module.exports = KaizokuCompositor;
  root.KaizokuCompositor = KaizokuCompositor;
  root.WorkbenchCompositor = KaizokuCompositor;
})(typeof window !== 'undefined' ? window : globalThis);
