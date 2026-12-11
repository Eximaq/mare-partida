'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const art=require('../item-art.js');
const defs=require('../item-catalog.js').create({forge:require('../forge-system.js'),prison:require('../prison-system.js'),haki:require('../haki-system.js'),akuma:require('../akuma-system.js'),hakiProgression:require('../haki-progression.js')}).items;
const source=fs.readFileSync(require.resolve('../game.js'),'utf8');
const start=source.indexOf('  function itemIcon('),end=source.indexOf('  function drawCharacterStatusPreview',start);
const escapeHTML=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function renderer(registry=art){
 assert(start>=0&&end>start,'exercise the production inventory renderer');
 const scope={itemDefs:defs,potions:{health:{id:'health-potion'},mana:{id:'mana-potion'}},window:{MareItemArt:registry},escapeHTML};
 vm.createContext(scope);vm.runInContext(source.slice(start,end),scope);
 return scope.itemIcon;
}

test('inventory renders every registered Poneglyph and guardian material as its WebP image',()=>{
 const render=renderer();
 for(let index=262;index<=275;index++){
  const expected='assets/ui/regional-relics/'+defs[index].id+'.webp';
  const html=render(index,defs[index].name,true);
  assert.match(html,/^<img /,defs[index].name);
  assert.ok(html.includes('src="'+expected+'"'),html);
  assert.ok(!html.includes('Imagem indisponível'),html);
  assert.match(html,/loading="lazy"/);
 }
});

test('regional numeric, named and legacy identities share one WebP cache URL',()=>{
 for(let index=262;index<=275;index++){
  const def=defs[index],expected='assets/ui/regional-relics/'+def.id+'.webp';
  for(const key of [index,def.id,'item-'+index,{def:index},def])assert.equal(art.path(key),expected);
  assert.equal(art.pathForLegacy(def.icon_path+'?old-cache=1'),expected);
 }
});

test('inventory never restores retired or unregistered images from a stale resolver',()=>{
 for(const path of ['assets/ui/items-hd/old.png','assets/ui/regional-relics/unknown.webp','https://example.invalid/icon.png']){
  const render=renderer({...art,path:()=>path});
  assert.match(render(262),/^<svg /,path);
  assert.ok(!render(262).includes('src='),path);
 }
 assert.match(renderer({path:()=>null})(262),/^<svg /);
 assert.match(renderer()(0),/^<img .*assets\/ui\/items-approved\//);
 const cosmetic=defs.findIndex(def=>def.kind==='visual-completo');
 assert(cosmetic>=0);assert.ok(renderer()(cosmetic).includes('src="'+escapeHTML(defs[cosmetic].icon_path)+'"'));
});
