'use strict';

// Prepared geometry only. Importing this module never registers a destination,
// event, server catalog entry, reward, or persisted world migration.
(function expose(root, factory) {
  const layout = factory();
  if (typeof module === 'object' && module.exports) module.exports = layout;
  else root.MareDressrosaColosseumLayout = layout;
})(globalThis, function createLayout() {
  const id = 'dressrosa-colosseum';
  const width = 3072, height = 2304, step = 16, actorRadius = 14;
  const arena = { cx: 1536, cy: 1180, rx: 1088, ry: 480, rimDepth: 128 };
  const bridges = [
    { id: 'north', x: 1416, y: 520, w: 240, h: 224 },
    { id: 'south', x: 1416, y: 1632, w: 240, h: 416 },
    { id: 'west', x: 128, y: 1088, w: 384, h: 192 },
    { id: 'east', x: 2560, y: 1088, w: 384, h: 192 }
  ];
  const entryPads = [
    { id: 'north', x: 1168, y: 448, w: 736, h: 104 },
    { id: 'south', x: 1296, y: 2024, w: 480, h: 280 },
    { id: 'west', x: 0, y: 960, w: 176, h: 464 },
    { id: 'east', x: 2896, y: 960, w: 176, h: 464 }
  ];
  const entries = [
    { id: 'north', x: 1536, y: 496 },
    { id: 'south', x: 1536, y: 2208 },
    { id: 'west', x: 96, y: 1184 },
    { id: 'east', x: 2976, y: 1184 }
  ];
  const spawn = { x: 1536, y: 2208 }, returnPoint = { ...spawn };
  const combatCenter = { x: 1536, y: 1180 };
  const rectangles = [...bridges, ...entryPads];

  function containsWalkable(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x >= width || y >= height) return false;
    const ellipse = ((x - arena.cx) / arena.rx) ** 2 + ((y - arena.cy) / arena.ry) ** 2 <= 1;
    return ellipse || rectangles.some(r => x >= r.x && y >= r.y && x <= r.x + r.w && y <= r.y + r.h);
  }

  // The renderer can trace these polygons without introducing a different floor.
  // Physics retains the mathematical ellipse; its decorative stone rim is excluded.
  const walkableAreas = [Array.from({ length: 128 }, (_, i) => {
    const angle = i * Math.PI * 2 / 128;
    return { x: arena.cx + Math.cos(angle) * arena.rx, y: arena.cy + Math.sin(angle) * arena.ry };
  }), ...rectangles.map(r => [
    { x: r.x, y: r.y }, { x: r.x + r.w, y: r.y },
    { x: r.x + r.w, y: r.y + r.h }, { x: r.x, y: r.y + r.h }
  ])];
  const rows = Array.from({ length: height / step }, (_, y) =>
    Array.from({ length: width / step }, (_, x) => containsWalkable((x + 0.5) * step, (y + 0.5) * step) ? 'g' : '.').join(''));
  const coverage = Array.from({ length: height / step }, () => 'g'.repeat(width / step));
  const offsets = r => [[0, 0], [-r, -r], [r, -r], [-r, r], [r, r], [-r, 0], [r, 0], [0, -r], [0, r]];
  const maskPass = (x, y) => rows[Math.floor(y / step)]?.[Math.floor(x / step)] === 'g';

  function terrainWalkable(x, y, radius = actorRadius) {
    if (!Number.isFinite(radius) || radius < 0) return false;
    return offsets(radius).every(([dx, dy]) => containsWalkable(x + dx, y + dy) && maskPass(x + dx, y + dy));
  }

  const source = {
    id, width, height, origin: [0, 0], spriteMode: 'modular',
    rows, coverage, props: [], spawn, returnPoint, combatCenter, entries,
    interactions: [], safeZones: [], districts: [],
    goals: [{ id: 'combat-center', ...combatCenter }, ...entries], walkableAreas, terrainWalkable
  };

  // The existing Navigation.projectileClear uses physical rectangles, not the
  // terrain predicate. Compact the blocked mask into rectangles once so both
  // movement sweeps and shots respect the same moat and bridge boundaries.
  const boundaryColliders = [];
  let previousRuns = new Map();
  for (let y = 0; y < rows.length; y++) {
    const currentRuns = new Map();
    for (let x = 0; x < rows[y].length;) {
      if (rows[y][x] === 'g') { x++; continue; }
      const first = x;
      while (x < rows[y].length && rows[y][x] !== 'g') x++;
      const key = first + ':' + x;
      let collider = previousRuns.get(key);
      if (collider) collider.h += step;
      else {
        collider = {
          id: id + '-boundary-' + boundaryColliders.length,
          x: first * step, y: y * step, w: (x - first) * step, h: step,
          isSolid: true, blocksMovement: true, blocksProjectiles: true
        };
        boundaryColliders.push(collider);
      }
      currentRuns.set(key, collider);
    }
    previousRuns = currentRuns;
  }

  function toNavigationMap() {
    return {
      id, width, height, origin: { x: 0, y: 0 }, navigationCell: step,
      playerFootprint: null, spawn: { ...spawn }, returnPoint: { ...returnPoint },
      colliders: boundaryColliders.map(collider => ({ ...collider })), terrainWalkable,
      visualCoverage: { rows: [...coverage], tile: step, version: 1 },
      navigationGoals: source.goals.map(goal => ({ ...goal })),
      interactions: [], safeZones: [], spawnZones: []
    };
  }

  return {
    id, version: 1, productionEnabled: false, width, height, step, actorRadius,
    referenceArt: 'assets/dressrosa-colosseum/source/approved-reference.png',
    arena, bridges, entryPads, entries, spawn, returnPoint, combatCenter,
    source, walkableAreas, containsWalkable, terrainWalkable, toNavigationMap
  };
});
