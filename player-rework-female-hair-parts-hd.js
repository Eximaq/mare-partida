/* Restoration of authored female hair parts. Source rasters,
   approved hair fits and the female idle head registration remain unchanged. */
(function (root) {
  'use strict';
  const PREFIX = 'tools/rework-accessories/assets/';
  function create({ appearance, partsIndex, makeCanvas, vendor = root.ReworkAccessoryVendor, appearanceAPI = root.MareAppearance96, composeFaceNeck, prepareHelmetHair } = {}) {
    if (!appearance?.compose || !appearance?.requiredFiles || !makeCanvas || !vendor?.hairPreview || !vendor?.compositor || partsIndex?.schema !== 'female-hair-parts-preview-v1') throw Error('Female hair parts dependencies missing');
    const rows = new Map(partsIndex.records.map(r => [r.style + '/' + r.direction, r]));
    const blank = () => makeCanvas(512, 512);
    const copy = image => { const c = blank(); c.getContext('2d').drawImage(image, 0, 0); return c; };
    function lookup(resolved) {
      const base = resolved.source, recipe = resolved.recipe;
      if (base?.body !== 'female' || base.pack?.density !== 4 || base.pack.frame.width !== 128 || base.pack.frame.height !== 128) throw Error('Hair parts require the original 512px female idle registration');
      if (!recipe || ['original', 'none'].includes(recipe.style)) return null;
      const row = rows.get(recipe.style + '/' + base.direction), source = recipe.source;
      const fittedHelmet=recipe.gearRecord&&recipe.gearPolicy==='approved-same-hairstyle-policy';
      if (!row || !source || source.body !== row.body || source.direction !== row.direction) throw Error('Hair source contract mismatch');
      if(fittedHelmet){
        if(!prepareHelmetHair||source!==recipe.gearRecord||source.style!==row.style||row.hairLayers.some(l=>!source.headgearPolicy.hairIds.includes(l.id)))throw Error('Missing approved complete helmet hair policy');
      }else{
        if(source.package !== row.package || source.snapshot !== row.snapshot || source.packSHA256 !== row.packSHA256)throw Error('Hair source contract mismatch');
        if (JSON.stringify(source.adjustmentRecord) !== JSON.stringify(row.adjustmentRecord)) throw Error('Approved hair fit changed');
      }
      const originalIDs = new Set(source.layers.map(l => l.id));
      for (const l of row.hairLayers) {
        if (!/^[a-f0-9]{64}$/.test(l.source) || l.binding?.kind !== 'fixed' || !row.entry.hairLayers[row.direction].some(x => x.id === l.id)) throw Error('Unregistered hair part');
        const old = source.layers.find(x => x.id === l.id);
        if (old && JSON.stringify(old) !== JSON.stringify(l)) throw Error('Existing hair source differs from complete catalog');
        if (!old && !row.missingLayerIDs.includes(l.id)) throw Error('Unexpected new hair part');
      }
      if (source.layers.filter(l => l.slot === 'hair').some(l => !row.hairLayers.some(x => x.id === l.id)) || !fittedHelmet&&row.sourceIndexLayerIDs.some(id => !originalIDs.has(id))) throw Error('Incomplete original hair identity');
      return row;
    }
    function requiredFiles(resolved) {
      const row = lookup(resolved);
      return [...new Set([...appearance.requiredFiles(resolved), ...(row ? row.hairLayers.map(l => PREFIX + l.source + '.png') : [])])];
    }
    function composeParts(resolved, images) {
      const row = lookup(resolved), base = resolved.source, recipe = resolved.recipe;
      if (!row) {
        // Complete all skin/neck work before the separate helmet overlay.
        const faceResolved=recipe?.gearRecord?{...resolved,recipe:{...recipe,id:recipe.id+':without-helmet',gearRecord:null}}:resolved;
        const faceNeck = appearance.compose(faceResolved, images);
        return { faceNeck, hairFront: blank(), hairRear: blank(), separated: recipe?.style === 'none', fallback: recipe?.style === 'none' ? null : 'original-hairstyle-remains-in-existing-head-compositor', registration: { width: 512, height: 512, translationOnly: true, nativeTranslation: { x: 0, y: 0 }, newGeometricAdjustment: false }, sourceLayers: [] };
      }
      // The existing face compositor owns skin, iris, fringe removal and neck.
      // Asking it for no named hair avoids inferring a facial mask from RGB.
      const faceResolved = { ...resolved, original: false, recipe: { ...recipe, id: recipe.id + ':hair-v3-face-only', style: 'none', source: null, gearRecord: null, hairColor: null } };
      const faceNeck = (composeFaceNeck || appearance.compose)(faceResolved, images);
      if (faceNeck.width !== 512 || faceNeck.height !== 512) throw Error('Face compositor changed registration');
      const raw = new Map(), temporary = [];
      for (const l of row.hairLayers) {
        if (raw.has(l.source)) continue;
        let image = images.get(PREFIX + l.source + '.png');
        if (!image || image.width !== 512 || image.height !== 512) throw Error('Missing or resized authored hair part: ' + l.source);
        if (recipe.hairColor) {
          if (!appearanceAPI?.hairs?.[recipe.hairColor]) throw Error('Unknown existing hair palette');
          const c = copy(image), ctx = c.getContext('2d'), pixels = ctx.getImageData(0, 0, 512, 512);
          pixels.data.set(appearanceAPI.recolor(pixels.data, appearanceAPI.materialMask(pixels.data, 'hair'), appearanceAPI.hairs[recipe.hairColor].ramp));
          ctx.putImageData(pixels, 0, 0); image = c; temporary.push(c);
        }
        raw.set(l.source, image);
      }
      // Apply exactly the archived approved fit, now to every hair ID it
      // declares. The full catalog labels rear tails as underArms/depth -1.
      let appliedFit = row.status === 'approved-adjustment'
        ? vendor.hairFemale.adjustment(row.adjustmentRecord.adjustment, row.entry, row.direction)
        : vendor.hairFemale.adjustment({ x: 0, y: 0, scale: 100, hideHair: false, layers: {} }, row.entry, row.direction);
      const fittedHelmet=recipe.gearRecord&&recipe.gearPolicy==='approved-same-hairstyle-policy';
      const adjusted = fittedHelmet?prepareHelmetHair(resolved,row,raw):vendor.hairPreview.prepare(row.entry, row.direction, raw, appliedFit, makeCanvas);
      if(fittedHelmet)appliedFit=adjusted.adjustment;
      const d = adjusted.pack.directions[row.direction], receiving = base.pack.directions[base.direction];
      const dx = Math.round((receiving.rest.NECK.x - row.rest.NECK.x) * 4), dy = Math.round((receiving.rest.NECK.y - row.rest.NECK.y) * 4);
      const isRear = layer => layer.slot === 'underArms' || layer.depth < 0;
      const renderPart = rear => {
        const local = blank(), result = blank(), layers = d.layers.filter(l => l.id===adjusted.gearId||isRear(l) === rear);
        if (layers.length) vendor.compositor.render(local.getContext('2d'), { ...adjusted.pack, directions: { [row.direction]: { ...d, layers } } }, adjusted.images, { direction: row.direction, frame: 0, density: 4 });
        result.getContext('2d').drawImage(local, dx, dy); local.width = 1; return result;
      };
      const hairRear = renderPart(true), hairFront = renderPart(false);
      for (const [key, c] of adjusted.images) if ((adjusted.raw||raw).get(key)!==c&&c.getContext) c.width = 1;
      if(adjusted.gearId)for(const [key,c] of adjusted.raw)if(!raw.has(key)&&c.getContext)c.width=1;
      for (const c of temporary) c.width = 1;
      return {
        faceNeck, hairFront, hairRear, separated: true, fallback: null,
        registration: { width: 512, height: 512, density: 4, sourceNeck: { ...row.rest.NECK }, receivingNeck: { ...receiving.rest.NECK }, translationOnly: true, nativeTranslation: { x: dx, y: dy }, approvedHairFit: appliedFit, newGeometricAdjustment: false },
        sourceLayers: row.hairLayers.map(l => ({ id: l.id, source: l.source, slot: l.slot, authoredDepth: l.depth, effectiveDepth: d.layers.find(x => x.id === l.id)?.depth ?? null, semanticRole: l.semanticRole || null, part: l.slot === 'underArms' || l.depth < 0 ? 'hairRear' : 'hairFront', restoredFromCatalog: row.missingLayerIDs.includes(l.id) })),
        order: { source: 'hairRear(depth -1), body/arms/head, hairFront(positive hair depths 12/13)', receivingPolicy: 'Keep faceNeck at the original head depth. Keep hairRear behind the receiving arms/body as authored. Draw hairFront above clothing, including positive-depth NORTH hair over the back; do not raise the face/neck layer.' },
        status: 'shared-body-source-preserving-adapter', productionEnabled: true,
      };
    }
    function compose(resolved, images) {
      const parts = composeParts(resolved, images), c = blank(), ctx = c.getContext('2d');
      for (const image of [parts.hairRear, parts.faceNeck, parts.hairFront]) ctx.drawImage(image, 0, 0);
      for (const image of [parts.hairRear, parts.faceNeck, parts.hairFront]) image.width = 1;
      return c;
    }
    return { resolve: appearance.resolve, requiredFiles, composeParts, compose };
  }
  const api = { create }; root.MareFemaleHairPartsV3 = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
