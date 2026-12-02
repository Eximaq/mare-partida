'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Tests exercise the map's real navigation without DOM, browser or fake sprites.
// Missing implementation is an assertion failure, never a MODULE_NOT_FOUND crash.
const root = path.resolve(__dirname, '..');
const context = vm.createContext({console});
const absent = [];
let loadError = null;
for (const file of ['map-data.js', 'world.js']) {
  const location = path.join(root, file);
  if (!fs.existsSync(location)) { absent.push(file); continue; }
  try { vm.runInContext(fs.readFileSync(location, 'utf8'), context, {filename: file}); }
  catch (error) { loadError = error; break; }
}
const M = context.ConchasMap;
const W = context.ConchasWorld;
const apiReady = !!M && !!W && ['isWalkable', 'findPath', 'move'].every(name => typeof W[name] === 'function');
const readyOptions = {skip: apiReady ? false : 'Implementação de ConchasMap/ConchasWorld ainda indisponível'};
const RADIUS = 10;

function rectangles() {
  return M.objects.flatMap(object => (object.feet || []).map(rect => ({...rect, owner: object.id})));
}

function doesFootOverlap(point, rect, radius = RADIUS) {
  const dx = Math.max(rect.x - point.x, 0, point.x - rect.x - rect.w);
  const dy = Math.max(rect.y - point.y, 0, point.y - rect.y - rect.h);
  return dx * dx + dy * dy < radius * radius - 0.0001;
}

function assertPosition(point, label) {
  assert(Number.isFinite(point?.x) && Number.isFinite(point?.y), label + ': posição finita');
  assert(W.isWalkable(point.x, point.y, RADIUS), label + ': personagem com raio 10 sobre piso livre');
  for (const rect of rectangles()) {
    assert(!doesFootOverlap(point, rect), label + ': pés não atravessam ' + rect.owner);
  }
}

function walk(from, destination, label) {
  assertPosition(from, label + ' início');
  assertPosition(destination, label + ' destino');
  const route = W.findPath(from.x, from.y, destination.x, destination.y, RADIUS);
  assert(Array.isArray(route) && route.length > 0, label + ': existe uma rota');
  let current = {x: from.x, y: from.y};
  for (const next of route) {
    assert(Number.isFinite(next?.x) && Number.isFinite(next?.y), label + ': nó finito');
    const distance = Math.hypot(next.x - current.x, next.y - current.y);
    const steps = Math.max(1, Math.ceil(distance / 4));
    const origin = {...current};
    for (let index = 1; index <= steps; index++) {
      const desired = {
        x: origin.x + (next.x - origin.x) * index / steps,
        y: origin.y + (next.y - origin.y) * index / steps,
      };
      // Checks every segment, not just the nodes returned by pathfinding.
      assertPosition(desired, label + ' segmento');
      current = W.move(current.x, current.y, desired.x - current.x, desired.y - current.y, RADIUS);
      assertPosition(current, label + ' movimento');
      assert(Math.hypot(current.x - desired.x, current.y - desired.y) < 0.75,
        label + ': movimento real alcança cada trecho sem ficar preso');
    }
  }
  assert(Math.hypot(current.x - destination.x, current.y - destination.y) < 0.75,
    label + ': chegada ao ponto exato');
  return current;
}

test('Conchas expõe dados e navegação em Node, sem depender do navegador', () => {
  assert.equal(loadError, null, 'Os módulos devem carregar sem document, window ou Image: ' + (loadError?.message || ''));
  assert.equal(absent.length, 0, 'API do protótipo ainda ausente: ' + absent.join(', '));
  assert(M && W, 'ConchasMap e ConchasWorld devem existir');
  for (const name of ['isWalkable', 'findPath', 'move']) assert.equal(typeof W[name], 'function', name + ' disponível');
});

test('chegada e retorno preservados ficam acessíveis dentro do mundo Conchas', readyOptions, () => {
  assert.equal(M.width, 3072);
  assert.equal(M.height, 2304);
  assert.equal(M.step, 16);
  assert.equal(M.spawn.x, 1536);
  assert.equal(M.spawn.y, 1968);
  const returnPoint = M.returnPoint || M.interactions.find(point => point.id === 'return');
  assert(returnPoint, 'Existe retorno ao porto');
  assert.equal(returnPoint.x, 1536);
  assert.equal(returnPoint.y, 2112);
  walk(M.spawn, returnPoint, 'Chegada → retorno');
  walk(returnPoint, M.spawn, 'Retorno → chegada');
});

test('água e limites do cenário impedem entrada do personagem', readyOptions, () => {
  for (const point of [{x:100,y:2200}, {x:-20,y:1808}, {x:3092,y:1808}, {x:1536,y:2324}]) {
    assert.equal(W.isWalkable(point.x, point.y, RADIUS), false,
      'Ponto fora do chão navegável: ' + point.x + ',' + point.y);
  }
});

test('todas as interações e metas são alcançáveis por movimentos reais com raio', readyOptions, () => {
  assert(Array.isArray(M.interactions) && M.interactions.length > 1, 'Cidade possui interações além do retorno');
  assert(Array.isArray(M.goals), 'Metas de navegação exportadas');
  const ids = new Set();
  for (const point of M.interactions) {
    assert(point.id && !ids.has(point.id), 'Cada interação possui ID próprio');
    ids.add(point.id);
    assert(point.title && point.kind && point.text, point.id + ': interação identificável');
    assert(point.radius > 0, point.id + ': alcance de interação positivo');
    walk(M.spawn, point, 'Interação ' + point.id);
  }
  for (const [index, point] of M.goals.entries()) walk(M.spawn, point, 'Meta ' + (point.id || index));
});

test('copa permite caminhar por trás e o tronco bloqueia os pés', readyOptions, () => {
  const trees = M.objects.filter(object => /tree|oak|palm/i.test(object.kind || '') && object.feet?.length);
  assert(trees.length > 0, 'Há árvores com base física separada da copa');
  const candidates = trees.flatMap(tree => tree.feet.map(foot => ({
    tree, foot,
    behind: {x: foot.x + foot.w / 2, y: foot.y - RADIUS - 3},
    front: {x: foot.x + foot.w / 2, y: foot.y + foot.h + RADIUS + 3},
  }))).filter(({tree, behind, front}) => behind.y > tree.y && behind.y < tree.base
    && W.isWalkable(behind.x, behind.y, RADIUS) && W.isWalkable(front.x, front.y, RADIUS));
  assert(candidates.length > 0, 'Uma árvore tem piso atrás da copa e à frente do tronco');
  const {tree, foot, behind, front} = candidates[0];
  walk(M.spawn, behind, 'Passagem atrás da árvore ' + tree.id);
  assert.equal(W.isWalkable(foot.x + foot.w / 2, foot.y + foot.h / 2, RADIUS), false,
    'Centro do tronco é sólido');
  assert.equal(W.isWalkable(behind.x, foot.y - RADIUS / 2, RADIUS), false,
    'Raio dos pés impede aproximar o centro demais do tronco');
  let current = {...behind};
  const attempts = Math.ceil((front.y - behind.y) / 4) + 5;
  for (let index = 0; index < attempts; index++) {
    current = W.move(current.x, current.y, 0, 4, RADIUS);
    assertPosition(current, 'Tentativa de atravessar tronco');
  }
  assert(current.y <= foot.y - RADIUS + 0.75, 'Movimento direto para na borda física do tronco');
  walk(behind, front, 'Contorno da árvore ' + tree.id);
});
