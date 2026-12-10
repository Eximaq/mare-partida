'use strict';
// Precomputed t(0.975, n-1); for n > 200 use df=199 conservatively.
const t95 = require('./student-t-95.json');
const metrics = ['kills', 'xp', 'deaths', 'killsPerMinute', 'xpPerMinute', 'damage', 'dps',
  'damageReceived', 'healthPotions', 'manaPotions', 'meanHpPercent', 'meanManaPercent',
  'endHpPercent', 'endManaPercent', 'deadSeconds', 'travelDistance', 'combatTtk', 'firstKill'];

function group(rows, keys) {
  const groups = new Map();
  for (const row of rows) {
    const key = JSON.stringify(keys.map(k => row[k]));
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return [...groups.values()].map(items => ({
    key: Object.fromEntries(keys.map(k => [k, items[0][k]])), rows: items,
  }));
}

function describe(values) {
  const a = values.filter(Number.isFinite), n = a.length;
  const mean = n ? a.reduce((s, x) => s + x, 0) / n : null;
  const sd = n > 1 ? Math.sqrt(a.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1)) : null;
  return {n, mean, sd, ci95: n > 1 ? t95[Math.min(n, 200)] * sd / Math.sqrt(n) : null,
    min: n ? Math.min(...a) : null, max: n ? Math.max(...a) : null};
}

function summarizePve(rows) {
  return group(rows, ['level', 'equipmentLevel', 'gearSeed', 'area', 'classId']).map(({key, rows}) => ({
    ...key, name: rows[0].name, runs: rows.length,
    ...Object.fromEntries(metrics.map(metric => [metric, describe(rows.map(row => row[metric]))])),
    healthPotionsPer10Minutes: describe(rows.map(row => row.healthPotions * 600 / row.seconds)),
    healthPotionsPer1000Xp: describe(rows.map(row => row.xp > 0 ? row.healthPotions * 1000 / row.xp : null)),
    skills: [0, 1].map(i => describe(rows.map(row => row.skills?.[i])).mean),
  }));
}

module.exports = {group, describe, summarizePve};
