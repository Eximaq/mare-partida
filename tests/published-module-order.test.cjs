'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {publishedScripts,exportedModule,assertBefore}=require('./helpers/published-module-order.cjs');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const rules=read('coliseu-rules.js'),arena=read('coliseu-arena.js'),ui=read('coliseu-ui.js');
const bundle=parts=>parts.map(code=>';(function(){'+code+'\n}).call(globalThis);').join('\n');
const entry=(code,tag='<script defer src="runtime-fixture.js?v=0123456789abcdef"></script>')=>publishedScripts(tag,()=>code);

test('publication order follows actual exported modules inside one loaded private bundle',()=>{
 const scripts=entry(bundle([rules,arena,ui]));
 const r=exportedModule(scripts,'MareColiseuRules'),a=exportedModule(scripts,'MareColiseuArena'),u=exportedModule(scripts,'MareColiseuUI');
 assertBefore(r,a,'rules precede replay');assertBefore(a,u,'replay precedes HUD');
 assert.equal(r.script.name,'runtime-fixture.js');assert.equal(r.script,u.script);
});

test('reversing rules and HUD inside a bundle fails the same dependency contract',()=>{
 const scripts=entry(bundle([ui,rules,arena]));
 assert.throws(()=>assertBefore(exportedModule(scripts,'MareColiseuRules'),exportedModule(scripts,'MareColiseuUI'),'rules before HUD'),/rules before HUD/);
});

test('unloaded, duplicate and unordered module definitions cannot satisfy publication checks',()=>{
 const missing=entry('/* root.MareColiseuRules = api; */\n(function(root){root.description="MareColiseuRules";})(globalThis);');
 assert.throws(()=>exportedModule(missing,'MareColiseuRules'),/defined exactly once/);
 assert.throws(()=>exportedModule(entry(bundle([rules,rules])),'MareColiseuRules'),/defined exactly once/);
 assert.throws(()=>exportedModule(entry(rules,'<script async src="rules.js"></script>'),'MareColiseuRules'),/ordered deferred execution/);
 assert.throws(()=>exportedModule(entry(rules,'<script defer async src="rules.js"></script>'),'MareColiseuRules'),/cannot race/);
});

test('the NativeHD arena fixture requests production modules without excluded review tools',()=>{
 const source=read('tests/coliseu-arena-browser.cjs');
 const tree=require('acorn').parse(source,{ecmaVersion:'latest',sourceType:'script'});
 const definition=tree.body.find(node=>node.type==='FunctionDeclaration'&&node.id.name==='html');
 assert(definition,'the arena fixture exposes its document builder');
 const html=require('node:vm').runInNewContext('('+source.slice(definition.start,definition.end)+')',{
  require,path,assert,sourceRoot:path.resolve(__dirname,'..'),nativeAppearance:true,fruitAppearance:false,
 });
 const markup=html({actors:[]}),scripts=[...markup.matchAll(/<script\b[^>]*\bsrc="\/?([^"?]+)(?:\?[^\"]*)?"/g)].map(match=>match[1]);
 for(const name of ['player-rework-native-hd.js','player-rework-base-hd.js','paper-doll-96-lobby.js']){
  assert(scripts.includes(name),`the fixture retains required production module ${name}`);
 }
 for(const name of ['player-rework-test.js','player-rework-weapons.js','player-rework-accessory-pilot.js','player-rework-accessory-test.js']){
  assert(!scripts.includes(name),`normal publication excludes review tool ${name}`);
 }
});
