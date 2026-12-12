'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const get=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const html=get('index.html'),js=get('game.js'),css=get('modes-menu.css'),build=get('tools/build_pages.py');
new vm.Script(js,{filename:'game.js'});
assert.match(html,/id="modesMenuTrigger"[^>]*data-modes-menu-trigger[^>]*aria-haspopup="menu"[^>]*aria-expanded="false"/);
assert.match(html,/id="modesQuickMenu"[^>]*class="character-quick-menu modes-quick-menu hidden"/);
assert.equal((html.match(/data-quick-mode="/g)||[]).length,3,'three implemented modes');
for(const mode of ['map','prison','dungeons'])assert.ok(html.includes('data-quick-mode="'+mode+'"'),mode+' is directly accessible');
assert.ok(html.includes('aria-keyshortcuts="M"'));
assert.ok(html.includes('href="modes-menu.css"'));
assert.match(js,/function toggleModesMenu\(\)/);
assert.match(js,/function closeModesMenu\(restoreFocus=false\)/);
assert.match(js,/if\(panel==='modes'\)\{\s*if\(currentPanel\)closePanel\(\);\s*toggleModesMenu\(\);/);
const opener=js.slice(js.indexOf('function openPanel('),js.indexOf('function closePanel('));
assert.ok(opener.indexOf("if(panel==='modes')")<opener.indexOf('if(ONLINE_GAME)'), 'the online keyboard shortcut reaches the same menu');
assert.doesNotMatch(js,/function renderModes\(/,'no alternate game modes panel');
assert.match(js,/openPanel\(quickMode\.dataset\.quickMode\)/);
// ui-shortcut-toggle.test.cjs exercises M through the real keyboard dispatcher,
// including opening, closing, held keys, modifiers and confirmation dialogs.
assert.match(js,/if\(b\.hasAttribute\('data-modes-menu-trigger'\)\|\|b\.hasAttribute\('data-character-menu-trigger'\)\)return/,'no duplicate handler opens modal');
assert.match(js,/if\(!\$\('modesQuickMenu'\)\.classList\.contains\('hidden'\)\)/,'Esc closes Modes');
assert.match(js,/const activeQuickMenu=/,'shared keyboard navigation');
assert.match(js,/if\(navigation\.includes\(panel\)/,'existing voyage focus management retained');
assert.ok(css.includes('#mainMenu .modes-quick-menu'));
assert.ok(build.includes("'modes-menu.css'"));
console.log('Menu Modos: direct map/prison actions, keyboard navigation, escape, focus, CSS and Pages build OK');

assert.deepEqual([...html.matchAll(/data-quick-mode="([^"]+)"/g)].map(m=>m[1]),['map','prison','dungeons']);

assert.doesNotMatch(get('ui-system.js'),/getElementById\('modesQuickMenu'\)\.append\(entry\)/,'Expedition stays outside the Modes submenu');

for(const [id,icon,title] of [
  ['weeklyBossMenu','weekly-boss.webp','Boss Semanal'],
  ['swordEventMenu','seven-blades.webp','Desafio das Sete Lâminas']
]){
  const button=html.match(new RegExp('<button[^>]+id="'+id+'"[^>]*>[\\s\\S]*?<\\/button>'))?.[0];
  assert(button?.includes('hidden'),id+' waits for online data');
  assert(button.includes('assets/ui/hud-icons/'+icon),id+' has its dedicated icon');
  assert(button.includes('<span>'+title+'</span>'));
  assert.doesNotMatch(button,/<small\b/);
  assert.equal(fs.readFileSync(path.join(__dirname,'../assets/ui/hud-icons',icon)).toString('ascii',8,12),'WEBP');
}
assert.match(js,/\[role="menuitem"\]:not\(\[hidden\]\):not\(:disabled\)/);
