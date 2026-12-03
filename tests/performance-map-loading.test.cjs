'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{loadMaps}=require('../tools/audit_maps.cjs');
const root=path.resolve(__dirname,'..');
test('distant full maps and monster actions wait for their own region',()=>{const c=loadMaps(),urls=[];c.Image=class{set src(v){urls.push(v)} };for(const f of ['alabasta-world.js','alubarna-world.js','new-islands.js','pixellab-world-maps.js','new-islands-art.js','sprite-combat-v2-data.js','sprite-combat-v2.js','world-depth.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),c);assert.deepEqual(urls,[],'module initialization must not fetch distant art');c.MareNewIslands.prepare('syrup');assert.deepEqual(urls,['assets/new-islands/syrup-map.png']);c.MareNewIslands.prepare('syrup');assert.equal(urls.length,1,'same map uses same image');c.MareNewIslandArt.prepare('sham');const sham=urls.filter(u=>u.includes('/sham/'));assert.equal(sham.length,Object.values(c.MareSpriteCombatV2Data.sham.clips).flatMap(Object.values).length);assert(sham.every(u=>u.startsWith('assets/sprites-combat-v2/')));assert(!urls.some(u=>u.includes('/buchi/')));c.MareAlabasta.prepare();assert(urls.includes('assets/alabasta/map.png'));c.MareAlubarna.prepare();assert(urls.includes('assets/alubarna/map.png'));c.MarePixelWorldMaps.prepare('orange');assert(urls.includes('assets/world-maps/orange.png'));assert(!urls.some(u=>u.includes('conchas/')));const before=urls.length,regions=c.MareWorldDepth.regions('lobby'),ids=new Set(regions.map(p=>p.assetId));const depth=urls.slice(before);assert(depth.length);assert(depth.every(u=>ids.has(path.basename(u,'.png'))));assert(c.MareWorldDepth.ready()===false);});

test('historical terrain benches keep explicit boot without eagerly decoding duplicate terrain',()=>{const c=loadMaps(),requests=[];c.Image=class{set src(v){requests.push(v)}};c.fetch=url=>{requests.push(url);return new Promise(()=>{})};for(const f of ['ember-renderer.js','orange-renderer.js','conchas-renderer.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),c);assert.deepEqual(requests,[]);const first=c.MareOrangeRenderer.boot;assert.equal(typeof first.then,'function');assert(requests.some(u=>u.includes('harbor-v2')));const count=requests.length;assert.equal(c.MareOrangeRenderer.boot,first);assert.equal(requests.length,count);});

test('Dawn can warm its shared Cesar animations without initializing Ember terrain',async()=>{const c=loadMaps(),urls=[],manifest=JSON.parse(fs.readFileSync(path.join(root,'assets/ruinas-brasas/manifest.json'),'utf8'));c.Image=class{set src(v){urls.push(v);this.complete=true;this.naturalWidth=96;Promise.resolve().then(()=>this.onload?.())}};c.fetch=async url=>({ok:true,json:async()=>manifest});vm.runInContext(fs.readFileSync(path.join(root,'ember-renderer.js'),'utf8'),c);assert.equal(typeof c.MareEmberRenderer.prepareMonsters,'function','separate actor warmup from terrain boot');await c.MareEmberRenderer.prepareMonsters(['cesar']);assert.equal(urls.length,3);assert(urls.every(u=>u.startsWith('assets/monsters/cesar-')));await c.MareEmberRenderer.prepareMonsters(['cesar']);assert.equal(urls.length,3,'share completed actor requests');});

test('interrupted optional monster metadata stays bounded and does not reject the game startup',async()=>{const c=loadMaps();let requests=0;c.fetch=async()=>{requests++;throw Error('interrupted')};vm.runInContext(fs.readFileSync(path.join(root,'ember-renderer.js'),'utf8'),c);await assert.doesNotReject(()=>c.MareEmberRenderer.prepareMonsters(['cesar']));await assert.doesNotReject(()=>c.MareEmberRenderer.prepareMonsters(['cesar']));assert.equal(requests,1);});

test('monster prefetch follows the installed current registry instead of loading legacy actor sheets',()=>{const c=loadMaps(),legacy=[],current=[];c.Image=class{set src(v){legacy.push(v)}};c.MareSpriteCombatV2Data={sham:{monster:true}};c.MareSpriteCombatV2={hasMonster:id=>id==='sham',preload:id=>current.push(id)};vm.runInContext(fs.readFileSync(path.join(root,'new-islands-art.js'),'utf8'),c);c.MareNewIslandArt.prepare('sham');assert.deepEqual(current,['sham']);assert.deepEqual(legacy,[]);});

test('Conchas uses one painted scene for the ground and depth without loading the retired foreground',()=>{
 const c=loadMaps(),urls=[];
 c.Image=class{set src(v){urls.push(v);this.complete=true;this.naturalWidth=3072;this.naturalHeight=2048;}};
 for(const file of ['conchas-marine-world.js','world-depth.js'])
  vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),c);
 const regions=c.MareWorldDepth.regions('conchas');
 assert(regions.length&&regions.every(p=>p.type==='conchas-marine'&&p.polygon.length>2));
 assert.deepEqual(urls,[],'depth metadata does not decode a second texture');
 const drawn=[];
 const ctx={save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},clip(){},drawImage(image){drawn.push(image);}};
 c.MareMapExports.ground(ctx,'conchas',{x:0,y:0},240,240);
 assert(c.MareConchasMarine.drawProp(ctx,regions[0]));
 assert.deepEqual(urls,[c.MareConchasMarineLayout.groundUrl]);
 assert(fs.existsSync(path.join(root,urls[0])));
 assert.deepEqual(drawn,[c.MareConchasMarine.image,c.MareConchasMarine.image]);
});
