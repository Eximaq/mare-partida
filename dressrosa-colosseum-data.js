'use strict';

// Render-only composition for the Coliseum activity. Geometry and entry points
// remain in the shared layout; these sprites never become catalog obstacles.
(function expose(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./dressrosa-colosseum-map-data.js'));
  } else {
    root.MareDressrosaColosseumData = factory(root.MareDressrosaColosseumLayout);
  }
})(globalThis, function createData(layout) {
  if (!layout) throw new Error('Load dressrosa-colosseum-map-data.js before the Coliseum art data.');

  const prefix = 'assets/dressrosa-colosseum/living-arena/';
  const assets = {
    architecture: prefix + 'architecture.webp',
    materials: prefix + 'materials.webp',
    props: prefix + 'props.webp'
  };
  const materialRects = {
    arena: [0, 0, 512, 512], water: [512, 0, 512, 512], wall: [1024, 0, 512, 512],
    coping: [0, 512, 512, 512], grate: [512, 512, 512, 512], approach: [1024, 512, 512, 512]
  };
  const atlas = {
    bridgeVertical: { sheet: 'props', rect: [120, 40, 276, 448] },
    bridgeHorizontal: { sheet: 'props', rect: [532, 200, 472, 158] },
    crowdARow1: { sheet: 'props', rect: [1040, 144, 480, 132] },
    crowdARow2: { sheet: 'props', rect: [1040, 280, 480, 128] },
    crowdBRow1: { sheet: 'props', rect: [12, 640, 490, 145] },
    crowdBRow2: { sheet: 'props', rect: [12, 785, 490, 140] },
    crowdC: { sheet: 'props', rect: [552, 638, 440, 296] },
    crowdATwoRows: { sheet: 'props', rect: [1040, 144, 480, 264] },
    crowdBTwoRows: { sheet: 'props', rect: [12, 640, 490, 285] },
    fish1: { sheet: 'props', rect: [1104, 560, 260, 125] },
    fish2: { sheet: 'props', rect: [1230, 690, 285, 140] },
    fish3: { sheet: 'props', rect: [1090, 834, 280, 140] }
  };

  const props = [];
  const shellWidth = 1448, shellHeight = 1086;
  const scaleX = layout.width / shellWidth, scaleY = layout.height / shellHeight;

  // Neighboring pieces share the exact same transform, preserving the approved
  // shell without a new layout or resampling it into a flattened map texture.
  function architecture(kind, rect, layer, base) {
    atlas[kind] = { sheet: 'architecture', rect };
    const [sx, sy, sw, sh] = rect;
    props.push({
      id: 'colosseum-' + kind, kind, x: sx * scaleX, y: sy * scaleY,
      w: sw * scaleX, h: sh * scaleY, base, feet: [], ground: null, layer
    });
  }

  const upperBases = [900, 720, 580, 560, 580, 720, 900];
  for (let i = 0; i < 7; i++) {
    const left = Math.round(i * shellWidth / 7), right = Math.round((i + 1) * shellWidth / 7);
    architecture('upperStand' + (i + 1), [left, 0, right - left, 450], 'background', upperBases[i]);
  }
  const lowerPieces = [
    ['lowerWestOuter', 0, 315], ['lowerWestInner', 315, 315],
    ['lowerEastInner', 817, 315], ['lowerEastOuter', 1132, 316]
  ];
  for (const [kind, x, w] of lowerPieces) architecture(kind, [x, 780, w, 306], 'foreground', layout.height);
  architecture('southPortal', [630, 780, 187, 306], 'foreground', layout.height);

  // Twenty-four groups of twelve spectators use independently placed six-person
  // rows. Their 30–40-unit torsos stay below the 105-unit arena actor's full body.
  // Staggered rows follow the actual seating arcs, avoiding stairs and arch faces.
  const tiers = [
    { h: 32, gap: 18, left: [[150, 113], [235, 80], [310, 56], [480, 39]] },
    { h: 36, gap: 22, left: [[170, 187], [250, 155], [330, 132], [488, 112]] },
    { h: 40, gap: 24, left: [[190, 250], [270, 220], [350, 195], [488, 165]] }
  ];
  const stands = props.filter(object => object.layer === 'background');
  const crowdGroups = [], crowdKinds = ['crowdARow1', 'crowdBRow2', 'crowdBRow1', 'crowdARow2'];
  tiers.forEach((tier, tierIndex) => {
    const seats = [...tier.left, ...tier.left.map(([x, y]) => [shellWidth - x, y]).reverse()];
    seats.forEach(([cx, footY], seatIndex) => {
      const groupIndex = tierIndex * 8 + seatIndex;
      const group = { id: 'colosseum-crowd-group-' + (groupIndex + 1), tier: tierIndex + 1, people: 12, objects: [] };
      for (let row = 0; row < 2; row++) {
        const index = groupIndex * 2 + row, kind = crowdKinds[(groupIndex + row) % crowdKinds.length];
        const rect = atlas[kind].rect, h = tier.h - (row ? 0 : 2), w = h * rect[2] / rect[3];
        const stagger = (seatIndex < 4 ? 1 : -1) * (row ? 1.5 : -1.5);
        const x = (cx + stagger) * scaleX - w / 2;
        const anchorY = (footY - (row ? 0 : tier.gap)) * scaleY;
        // Full-width overlap also handles rows crossing two shell slices.
        const supports = stands.filter(stand => stand.x < x + w && stand.x + stand.w > x);
        const base = Math.max(...supports.map(stand => stand.base)) + 1 + (tierIndex + 1) * 0.01 + row * 0.001;
        const object = {
          id: 'colosseum-crowd-' + (index + 1), groupId: group.id, kind, x, y: anchorY - h,
          w, h, base, anchorY, mountedOn: supports.map(stand => stand.id),
          feet: [], ground: null, layer: 'crowd', motion: 'crowd',
          tier: tierIndex + 1, people: 6, seed: (index + 1) * 1.61803398875,
          phase: (index * 2.39996322973) % (Math.PI * 2), amplitude: 0.55 + tierIndex * 0.12
        };
        props.push(object);group.objects.push(object.id);
      }
      crowdGroups.push(group);
    });
  });

  // Fish stay in the water pass. x/y describe the unanimated top-left corner;
  // angle is in radians and the renderer supplies the shared environmental clock.
  const fish = [
    { id: 'colosseum-fish-north', kind: 'fish1', x: 850, y: 600, w: 166, h: 80, angle: 0.12, phase: 0.4, speed: 0.24, driftX: 22, driftY: 8, alpha: 0.55 },
    { id: 'colosseum-fish-west', kind: 'fish2', x: 236, y: 1430, w: 188, h: 92, angle: -0.2, phase: 2.1, speed: 0.2, driftX: 16, driftY: 12, alpha: 0.5 },
    { id: 'colosseum-fish-east', kind: 'fish3', x: 2700, y: 1380, w: 176, h: 88, angle: 0.24, phase: 4.0, speed: 0.26, driftX: 18, driftY: 10, alpha: 0.56 },
    { id: 'colosseum-fish-south', kind: 'fish1', x: 2070, y: 1775, w: 178, h: 86, angle: Math.PI - 0.12, phase: 5.1, speed: 0.18, driftX: 24, driftY: 8, alpha: 0.52 }
  ];

  return {
    version: 1, mapId: layout.id, renderOnly: true, productionEnabled: true,
    width: layout.width, height: layout.height, step: layout.step,
    assets, atlas, materialRects, props, objects: props, crowdGroups,
    byId: Object.fromEntries(props.map(object => [object.id, object])),
    arena: layout.arena, bridges: layout.bridges, entryPads: layout.entryPads,
    walkableAreas: layout.walkableAreas, spawn: { ...layout.spawn },
    bridgeSprites: { north: 'bridgeVertical', south: 'bridgeVertical', west: 'bridgeHorizontal', east: 'bridgeHorizontal' },
    waterBounds: { x: 0, y: 520, w: layout.width, h: 1520 },
    fish,
    provenance: {
      authoritativeLayout: 'dressrosa-colosseum-map-data.js',
      referenceArt: layout.referenceArt,
      architectureSourceSize: { width: shellWidth, height: shellHeight },
      architectureScale: { x: scaleX, y: scaleY }
    }
  };
});
