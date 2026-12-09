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
