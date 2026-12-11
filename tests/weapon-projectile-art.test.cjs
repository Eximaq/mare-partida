'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createCanvas}=require('@napi-rs/canvas');
const engine=require('../skill-remake-runtime.js');
const ROOT=path.resolve(__dirname,'..');
const groups={
 gunner:['wind-shot','corsair-shot','horizon-shot','celestial-shot'],
 cyborg:['iron-impact','pacifista-shot','hydraulic-impact','seraphim-shot'],
 mage:['monsoon-shot','thunder-shot','crimson-shot','calamity-shot'],
 healer:['drum-shot','sakura-shot','tides-shot','miracle-shot']
};
function fixture(){
 const data={version:1,clips:{},bindings:{},styles:{}},images=new Map();
 for(const [kind,styles]of Object.entries(groups))for(const style of styles){
  const id='weapon-'+style+'-32',image='assets/effects/weapon-projectiles-v1/'+style+'.webp';
  const sheet=createCanvas(128,4),c=sheet.getContext('2d');
  for(let i=0;i<32;i++){c.fillStyle=i===0?'#e70797':i===1?'#19cb41':`rgb(${40+i*3},${180-i*2},${50+i*4})`;c.fillRect(i*4,0,4,4);}
  images.set(image,sheet);
  data.styles[style]={kind,mode:kind==='cyborg'?'beam':'projectile',width:40,height:kind==='cyborg'?12:40};
  data.clips[id]={image,sheet:[128,4],canvas:[4,4],anchor:kind==='cyborg'?[0,2]:[2,2],frames:Array.from({length:32},(_,i)=>({x:i*4,y:0,w:4,h:4,offsetX:0,offsetY:0,durationMs:40})),phases:{sustain:{start:0,end:32}}};
  data.bindings['weapon:'+style]=id;
 }
 return {data,images};
}
function boot(options={}){
 const f=fixture(),requests=[],loads=[];
 const renderer=engine.createRenderer({manifest:f.data,maxDecodedBytes:options.maxDecodedBytes??65536,loadImage:options.loadImage||(async file=>{loads.push(file);return f.images.get(file);})});
 const env=vm.createContext({MareWeaponProjectileData:f.data,MareSkillRemake:renderer,Image:class{constructor(){this.complete=false;this.naturalWidth=0;}set src(value){requests.push(value);}},document:{createElement:()=>createCanvas(1,1)},setTimeout,clearTimeout,console});
 for(const file of ['combat-vfx-data.js','combat-vfx.js','weapon-projectile-art.js','class-weapon-vfx.js'])if(fs.existsSync(path.join(ROOT,file)))vm.runInContext(fs.readFileSync(path.join(ROOT,file),'utf8'),env,{filename:file});
 return {...f,env,renderer,requests,loads,ctx:createCanvas(240,160).getContext('2d')};
}
const color=(ctx,x,y)=>Array.from(ctx.getImageData(x,y,1,1).data);
const opaque=ctx=>ctx.getImageData(0,0,ctx.canvas.width,ctx.canvas.height).data.some((v,i)=>i%4===3&&v>0);
function shot(kind,weaponStyle,more={}){return {kind,weaponStyle,mode:kind==='cyborg'?'beam':'projectile',phase:'flight',x:180,y:80,origin:{x:40,y:80},angle:0,age:0,elapsed:0,targetId:'enemy',attackSeq:9,...more};}

test('opening the game does not download all eight old weapon PNGs',()=>{
 const b=boot();assert.deepEqual(b.requests,[]);assert.deepEqual(b.loads,[]);b.renderer.dispose();
});

test('the first magic shot remains visible while its atlas is decoding',()=>{
 const b=boot({loadImage:()=>new Promise(()=>{})}),p=Object.freeze(shot('mage','monsoon-shot'));
 assert.equal(b.env.MareClassWeaponVfx.projectile(b.ctx,p),true);
 assert.equal(opaque(b.ctx),true,'The pending shot must not disappear.');
 assert.deepEqual(b.requests,[],'A pending WebP must not start a parallel legacy PNG download.');b.renderer.dispose();
});

test('all sixteen weapon flights consume their own animated atlas instead of the old drawing',async()=>{
 const b=boot();await b.renderer.preload(Object.keys(b.data.bindings));
 for(const[kind,styles]of Object.entries(groups))for(const style of styles){
  b.ctx.clearRect(0,0,240,160);const p=shot(kind,style),before=JSON.stringify(p);
  assert.equal(b.env.MareClassWeaponVfx.projectile(b.ctx,p),true,style);
  assert.deepEqual(color(b.ctx,kind==='cyborg'?110:180,80),[231,7,151,255],style+' first atlas frame');
  b.ctx.clearRect(0,0,240,160);p.age=.04;
  assert.equal(b.env.MareClassWeaponVfx.projectile(b.ctx,p),true);
  assert.deepEqual(color(b.ctx,kind==='cyborg'?110:180,80),[25,203,65,255],style+' second atlas frame');
  p.age=0;assert.equal(JSON.stringify(p),before,'Rendering cannot mutate the projectile.');
 }
 assert.deepEqual(b.requests,[]);b.renderer.dispose();
});

test('a weapon style from another class or a fixed-palette skill falls through unchanged',async()=>{
 const b=boot();await b.renderer.preload(Object.keys(b.data.bindings));
 for(const p of [shot('healer','monsoon-shot'),shot('mage','drum-shot'),shot('gunner','pacifista-shot'),shot('cyborg','corsair-shot'),shot('disparoPreciso','wind-shot'),shot('chamaConcentrada','monsoon-shot'),shot('gunner','not-a-weapon')]){
  b.ctx.clearRect(0,0,240,160);assert.equal(b.env.MareClassWeaponVfx.projectile(b.ctx,p),false,p.kind+' '+p.weaponStyle);assert.equal(opaque(b.ctx),false);
 }
 b.renderer.dispose();
});

test('beam textures span the live origin and target in all four directions',async()=>{
 const b=boot();await b.renderer.preload(['weapon:pacifista-shot']);
 const cases=[{origin:{x:40,y:80},x:180,y:80,inside:[110,80],outside:[30,80]},
  {origin:{x:180,y:80},x:40,y:80,inside:[110,80],outside:[190,80]},
  {origin:{x:120,y:20},x:120,y:140,inside:[120,80],outside:[120,10]},
  {origin:{x:120,y:140},x:120,y:20,inside:[120,80],outside:[120,150]}];
 for(const spec of cases){
  b.ctx.clearRect(0,0,240,160);const p=shot('cyborg','pacifista-shot',{x:spec.x,y:spec.y,origin:{x:0,y:0}}),before=JSON.stringify(p);
  assert.equal(b.env.MareClassWeaponVfx.projectile(b.ctx,p,{origin:spec.origin}),true);
  assert.deepEqual(color(b.ctx,...spec.inside),[231,7,151,255]);assert.equal(color(b.ctx,...spec.outside)[3],0);assert.equal(JSON.stringify(p),before);
 }
 b.renderer.dispose();
});

test('projectile rotation keeps the same contact anchor and does not change flight state',async()=>{
 const b=boot();await b.renderer.preload(['weapon:wind-shot']);
 for(const angle of [0,Math.PI/2,Math.PI,-Math.PI/2]){
  b.ctx.clearRect(0,0,240,160);const p=Object.freeze(shot('gunner','wind-shot',{angle}));
  assert.equal(b.env.MareClassWeaponVfx.projectile(b.ctx,p),true);assert.deepEqual(color(b.ctx,180,80),[231,7,151,255]);
 }
 b.renderer.dispose();
});

test('waiting uses the existing age while impact and done never request a flight atlas',async()=>{
 const b=boot();await b.renderer.preload(['weapon:wind-shot']);
 const waiting=Object.freeze(shot('gunner','wind-shot',{phase:'waiting',age:.04,elapsed:0}));
 assert.equal(b.env.MareClassWeaponVfx.projectile(b.ctx,waiting),true);assert.deepEqual(color(b.ctx,180,80),[25,203,65,255]);
 const n=b.loads.length;
 for(const phase of ['impact','done']){b.ctx.clearRect(0,0,240,160);const p=Object.freeze(shot('mage','monsoon-shot',{phase}));b.env.MareClassWeaponVfx.projectile(b.ctx,p);}
 assert.equal(b.loads.length,n);b.renderer.dispose();
});

test('missing WebP falls back visibly and requests the original PNG only on demand',async()=>{
 const b=boot({loadImage:async()=>{throw Error('missing');}}),p=Object.freeze(shot('mage','monsoon-shot'));
 b.env.MareClassWeaponVfx.projectile(b.ctx,p);await b.renderer.preload(['weapon:monsoon-shot']);
 b.ctx.clearRect(0,0,240,160);assert.equal(b.env.MareClassWeaponVfx.projectile(b.ctx,p),true);assert.equal(opaque(b.ctx),true);
 assert.deepEqual(b.requests,['assets/effects/class-weapons/projectile-121.png']);
 for(let i=0;i<5;i++)b.env.MareClassWeaponVfx.projectile(b.ctx,p);
 assert.equal(b.requests.length,1,'The same missing image must not create requests each frame.');b.renderer.dispose();
});

test('weapon draws share the existing atlas cache and evict within its byte budget',async()=>{
 const b=boot({maxDecodedBytes:2048});
 await b.renderer.preload(['weapon:wind-shot']);b.env.MareClassWeaponVfx.projectile(b.ctx,shot('gunner','wind-shot'));
 b.renderer.beginFrame();await b.renderer.preload(['weapon:corsair-shot']);b.env.MareClassWeaponVfx.projectile(b.ctx,shot('gunner','corsair-shot'));
 assert.equal(b.renderer.ready('weapon:wind-shot'),false);assert.equal(b.renderer.ready('weapon:corsair-shot'),true);
 const stats=b.renderer.stats();assert.equal(stats.cachedImages,1);assert.equal(stats.evictions,1);assert.ok(stats.decodedBytes+stats.reservedBytes<=stats.maxDecodedBytes);
 for(let i=0;i<12;i++)b.env.MareClassWeaponVfx.projectile(b.ctx,shot('gunner','corsair-shot',{age:i*.04}));
 assert.equal(b.loads.length,2,'Repeated frames reuse the loaded atlas.');b.renderer.dispose();
});

test('pending weapon atlases obey the shared three-decode limit',async()=>{
 const pending=[],f=fixture(),b=boot({loadImage:file=>new Promise(resolve=>pending.push(()=>resolve(f.images.get(file))))});
 for(const style of groups.gunner)b.env.MareClassWeaponVfx.projectile(b.ctx,shot('gunner',style));
 await Promise.resolve();assert.equal(pending.length,3);assert.equal(b.renderer.stats().activeDecodes,3);
 const completion=b.renderer.preload(groups.gunner.map(style=>'weapon:'+style));
 pending.shift()();await new Promise(resolve=>setImmediate(resolve));assert.equal(pending.length,3,'The fourth decode starts only after one completes.');
 for(const done of pending.splice(0))done();await completion;assert.equal(b.renderer.stats().activeDecodes,0);assert.ok(b.renderer.stats().decodedBytes<=b.renderer.stats().maxDecodedBytes);b.renderer.dispose();
});

test('loadout warmup requests only current visible weapon styles and deduplicates repeated calls',async()=>{
 const b=boot(),source=fs.readFileSync(path.join(ROOT,'game.js'),'utf8');
 const body=source.slice(source.indexOf('  function warmCombatImpactArt('),source.indexOf('\n  function syncFruitVfx('));
 const declaration=source.match(/^  let warmedWeaponProjectile[^\n]*;/m)?.[0]||'';
 const calls=[],pending=[],art=b.env.MareWeaponProjectileArt;
 Object.assign(b.env,{game:{classId:'gunner',equipment:{weapon:{def:0}}},session:{},world:{hero:{direction:'south'}},itemDefs:[{weaponVisual:'wind-shot'},{weaponVisual:'monsoon-shot'},{weaponVisual:'pacifista-shot'},{weaponVisual:'horizon-shot'}],sharedLobbyFrame:{players:[]},MareAkuma:{itemData:()=>null,activeSkills:()=>[]},MareSpriteCombatV2:{fruits:{},preload:()=>{}},MareRankA:{has:()=>false},MarePeerFruitArt:{preload:()=>{}},preloadLegacyClassSkill:()=>{},preloadLegacyTide:()=>{}});
 b.env.MareCombatVfx.preload=()=>{};
 b.env.MareWeaponProjectileArt={...art,preload:styles=>{calls.push(Array.from(styles));const task=art.preload(styles);pending.push(task);return task;}};
 vm.runInContext(declaration+'\n'+body,b.env);
 const peers=[{classId:'strategist',equipment:{weapon:{def:1}}},{classId:'gunner',equipment:{weapon:{def:0}}},{classId:'cyborg',zoanTransformed:true,equipment:{weapon:{def:2}}}];
 b.env.warmCombatImpactArt(peers);await Promise.all(pending);
 assert.deepEqual(calls,[['monsoon-shot','wind-shot']]);assert.equal(b.loads.length,2);
 for(let i=0;i<20;i++)b.env.warmCombatImpactArt(peers.slice().reverse());
 assert.equal(calls.length,1,'An unchanged loadout must not create another preload Promise every warmup.');
 b.env.game.equipment.weapon.def=3;b.env.warmCombatImpactArt(peers);await Promise.all(pending);
 assert.deepEqual(calls[1],['horizon-shot','monsoon-shot','wind-shot']);assert.equal(b.loads.length,3);
 assert.ok(!b.loads.some(file=>file.includes('pacifista')),'A transformed actor does not use its hidden weapon.');b.renderer.dispose();
});
