'use strict';
// Existing-art regressions. Load the browser's production sources and script order.
// No production code is copied into these tests.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const repo = path.resolve(__dirname, '..');
const source = name => fs.readFileSync(path.join(repo, name), 'utf8');
const assetFile = url => path.join(repo, url.split('?')[0]);
const assetBytes = url => fs.readFileSync(assetFile(url)).toString('base64');

function loadBrowser(names, beforeSource, entry = 'index.html') {
  const selected = new Set(names);
  const tags = [...source(entry).matchAll(/<script\b([^>]*)\bsrc=["']([^"']+)["'][^>]*>/g)]
    .filter(match => selected.has(match[2]));
  const blocking = tags.filter(match => !/\bdefer\b/.test(match[1]));
  const deferred = tags.filter(match => /\bdefer\b/.test(match[1]));
  const order = [...blocking, ...deferred].map(match => match[2]);
  assert.equal(order.length, names.length, 'Every selected module is loaded exactly once from ' + entry);
  assert.equal(new Set(order).size, names.length);
  const context = vm.createContext({});
  for (const file of order) {
    if (beforeSource) beforeSource(file, context);
    vm.runInContext(source(file), context, {filename: file});
  }
  return {context, order};
}

function publishedRankSEntries() {
  // The export names its HTML candidates literally and also publishes the portal.
  const entries = new Set([...source('tools/build_pages.py').matchAll(/['"]([^'"]+\.html)['"]/g)]
    .map(match => match[1]));
  entries.add('portal/index.html');
  return [...entries].filter(entry => fs.existsSync(path.join(repo, entry)) &&
    /<script\b[^>]*\bsrc=["'](?:[^"']*\/)?rank-s-system\.js(?:[?#][^"']*)?["']/i.test(source(entry))).sort();
}

const classFiles = ['character-catalog.js', 'ultimate-system.js', 'talent-system.js', 'talent-ui.js', 'item-art-data.js', 'item-art.js'];
const classes = loadBrowser(classFiles).context;
const starterArt = {sword: '0', brawler: '2', gunner: '4', rogue: '12', cyborg: '14', strategist: '16', healer: '31'};
const expectedClassArt = id => 'assets/ui/items-approved/item-' + starterArt[id] + '.png';

for (const id of Object.keys(starterArt)) {
  test('classe ' + id + ': o cabeçalho de talentos usa a arte própria da classe', () => {
    const expected = expectedClassArt(id);
    const html = classes.MareTalentUI.render({
      game: {classId: id, level: 60, talentLegacyBudget: 60, talentVersion: 3},
      draft: classes.MareTalents.empty(),
      selected: null,
      message: '',
      escapeHTML: String,
      canReset: true
    });
    const rendered = html.match(/class="talent-class-medallion" data-talent-medallion="([^"]+)"/);
    assert.ok(rendered, 'The class medallion is present in rendered HTML');
    assert.equal(rendered[1], expected);
    assert.equal(classes.MareItemArt.classPath(id), expected);
    assert.ok(fs.existsSync(assetFile(expected)), 'The selected class artwork exists');
    const talents = classes.MareTalentUI.TALENT_TREE_CONFIG[id].nodes;
    assert.ok(!talents.some(node => node.icon === expected), 'The class badge is distinct from talent effect icons');
  });
}

test('as sete classes têm imagens distintas e classe desconhecida não recebe ícone alheio', () => {
  const images = Object.keys(starterArt).map(expectedClassArt);
  assert.equal(new Set(images.map(assetBytes)).size, 7, 'Changing filenames must not hide duplicate image bytes');
  assert.equal(classes.MareItemArt.classPath('missing-class'), null);
  assert.equal(classes.MareItemArt.classPath('constructor'), null);
});

const fruitFiles = [
  "rank-s-data.js",
  "rank-s-rework-data.js",
  "rank-s-rework.js",
  "rank-s-icon-art.js",
  "rank-s-system.js",
  "rank-a-data.js",
  "rank-a-expansion.js",
  "paramecia-rework-manifest.js",
  "paramecia-rework-data.js",
  "rank-a-system.js",
  "neko-system.js",
  "ushi-rules.js",
  "ushi-art-data.js",
  "ushi-system.js",
  "doru-data.js",
  "doru-system.js",
  "wolf-data.js",
  "wolf-system.js",
  "akuma-passives.js",
  "rank-c-data.js",
  "rank-c-system.js",
  "rank-c-expansion-data.js",
  "rank-c-expansion.js",
  "rank-b-data.js",
  "rank-b-system.js",
  "hoya-data.js",
  "hoya-system.js",
  "jiki-data.js",
  "jiki-system.js",
  "ryu-data.js",
  "ryu-system.js",
  "akuma-system.js",
  "haki-progression.js",
  "haki-system.js",
  "item-art-data.js",
  "item-art.js"
];
let originalRankSkills;
const withoutIcon = value => JSON.stringify(value, (key, item) => key === 'icon_path' ? undefined : item);
const fruits = loadBrowser(fruitFiles, (file, context) => {
  if (file === 'rank-s-system.js') {
    originalRankSkills = Object.fromEntries(
      ['yami', 'mera', 'gura', 'hie'].map(id => [id, withoutIcon(context.MareRankSData.rules[id].skills)])
    );
  }
}).context;
const previewFruits = loadBrowser(fruitFiles, undefined, 'ui-preview.html').context;
const workbenchFruits = loadBrowser(fruitFiles.filter(name => !['item-art-data.js','item-art.js'].includes(name)), undefined, 'bancada-hd.html').context;

const rankFruits = {
  yami: 'akuma_yami_yami',
  mera: 'akuma_mera_mera',
  gura: 'akuma_gura_gura',
  hie: 'akuma_hie_hie'
};
const rankPaths = [];
for (const [fruit, id] of Object.entries(rankFruits)) {
  for (const key of ['1', '2', '3']) {
    const expected = 'assets/akuma/reworks/rank-s/icons/' + fruit + '-' + key + '.png';
    rankPaths.push(expected);
    test('Rank S ' + fruit + ' / ' + key + ': usa a arte revisada pertinente à habilidade', () => {
      const skill = fruits.MareAkuma.activeSkill(id, key);
      assert.ok(skill, 'The canonical fruit/skill identity is still available');
      assert.equal(skill.icon_path, expected);
      assert.equal(previewFruits.MareAkuma.activeSkill(id, key).icon_path, expected,
        'The published UI preview uses the same presentation overlay');
      assert.equal(workbenchFruits.MareAkuma.activeSkill(id, key).icon_path, expected,
        'The published HD workbench uses the same presentation overlay');
      assert.ok(fs.existsSync(assetFile(expected)), 'The selected skill artwork exists');
    });
  }
}

test('as doze artes Rank S são distintas e preservam os dados das habilidades', () => {
  assert.deepEqual(publishedRankSEntries(), ['bancada-hd.html', 'index.html', 'ui-preview.html'],
    'Every published Rank S entrypoint must have runtime icon coverage');
  assert.equal(new Set(rankPaths.map(assetBytes)).size, 12);
  for (const fruit of Object.keys(rankFruits)) {
    assert.equal(withoutIcon(fruits.MareRankS.rules[fruit].skills), originalRankSkills[fruit],
      'Only icon_path may change: ' + fruit);
  }
  // The browser overlay must not alter the server's canonical skill records.
  const serverRankS = require('../rank-s-system.js');
  const serverRulesBefore = JSON.stringify(serverRankS.rules);
  const serverExtensionBefore = globalThis.MareRankSReworkIcons;
  require('../rank-s-icon-art.js');
  assert.equal(globalThis.MareRankSReworkIcons, serverExtensionBefore);
  assert.equal(JSON.stringify(serverRankS.rules), serverRulesBefore);
  for (const [fruit, id] of Object.entries(rankFruits)) {
    for (const key of ['1', '2', '3']) {
      assert.equal(serverRankS.skill(id, key).icon_path,
        'assets/akuma/' + fruit + '/skill-' + key + '.png',
        'Server combat data keeps its original artwork path: ' + fruit + '/' + key);
    }
  }
  const allSkills = fruits.MareAkuma.catalog.flatMap(fruit => fruits.MareAkuma.activeSkills(fruit.id));
  assert.equal(allSkills.length, 65);
  for (const key of ['1', '2']) {
    assert.equal(fruits.MareAkuma.activeSkill('akuma_doru_doru', key).icon_path,
      'assets/akuma/doru/skill-' + key + '.png',
      'Doru animation sheets must not replace UI icons');
  }
  for (const key of ['1', '2', '3']) {
    assert.equal(fruits.MareAkuma.activeSkill('akuma_tori_phoenix', key).icon_path,
      'assets/akuma/phoenix/skill-' + key + '.png');
  }
});

test('o Livro da Vontade usa a arte HD em Haki e preserva os demais ícones', () => {
  const context = loadBrowser(['haki-progression.js', 'haki-ui.js', 'item-art-data.js', 'item-art.js']).context;
  assert.match(context.MareHakiUI.icon('book'), /assets\/ui\/items-approved\/item-61\.png/);
  for (const node of context.MareHakiProgression.nodes) {
    assert.ok(context.MareHakiUI.icon(node.icon).includes('assets/haki/mastery/' + node.icon + '.png'));
  }
});
