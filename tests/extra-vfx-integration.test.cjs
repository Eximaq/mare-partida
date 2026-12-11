'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..'),read=file=>fs.readFileSync(path.join(root,file),'utf8');
const modules=['skill-remake-runtime.js','weapon-projectile-data.js','weapon-projectile-art.js','extra-combat-vfx-data.js','extra-combat-vfx.js'];

test('the entry point loads one shared renderer and both adapters before combat consumers',()=>{
 const html=read('index.html'),sources=[...html.matchAll(/<script\b[^>]*\bsrc="([^"?]+)(?:\?[^\"]*)?"/g)].map(match=>match[1]);
 for(const module of modules)assert.equal(sources.filter(file=>file===module).length,1,module+' must load exactly once');
 for(let i=1;i<modules.length;i++)assert.ok(sources.indexOf(modules[i])>sources.indexOf(modules[i-1]),modules[i]+' requires earlier dependencies');
 for(const consumer of ['class-weapon-vfx.js','weekly-admiral-art.js','game.js'])assert.ok(sources.indexOf(consumer)>sources.indexOf(modules.at(-1)),consumer+' must see registered bindings');
});

test('the publication file list includes all new runtime modules',()=>{
 const build=read('tools/build_pages.py');for(const module of modules)assert.ok(build.includes("'"+module+"'"),module+' must be copied by the public build');
});

function frameHook(env){
 const code=read('game.js'),start=code.indexOf('  function beginSkillVfxFrame('),end=code.indexOf('\n  function drawWorld(',start);
 assert.ok(start>=0&&end>start,'game rendering must advance the shared cache once per frame');
 vm.runInNewContext(code.slice(start,end)+'\nthis.run=beginSkillVfxFrame;',env);return env.run;
}

test('a game frame applies the desktop, mobile and reduced-effect cache budgets',()=>{
 const calls=[],env={MareSkillRemake:{beginFrame:value=>calls.push(value)},reducedFX:false,canvas:{clientWidth:1280},W:1280};
 const run=frameHook(env);run();env.canvas.clientWidth=390;run();env.reducedFX=true;run();
 assert.deepEqual(calls.map(value=>value.quality),['desktop','mobile','economico']);
 assert.equal((read('game.js').match(/beginSkillVfxFrame\(\);/g)||[]).length,1,'drawWorld must call the hook once');
});

test('the existing remake scene retains sole ownership of beginFrame when present',()=>{
 const calls=[],env={MareSkillRemake:{beginFrame:value=>calls.push(value)},MareSkillRemakeScene:{begin(){}},reducedFX:false,canvas:{clientWidth:1280},W:1280};
 frameHook(env)();assert.equal(calls.length,0,'do not reset light submissions or pins a second time');
});
