'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');
const {auditPresentations, loadedCombatRegistry, validateAtlas, validateNativeRecord, locateDependency, csv} = require('../tools/audit-online-animation-inventory.cjs');

const atlas = () => ({sources:{a:{file:'a.png',size:[32,16]}},clips:{attack:{directions:{north:{source:'a'}},frames:{north:[{rect:[0,0,16,16],anchor:[8,15]},{rect:[16,0,16,16],anchor:[8,15]}]}}}});

test('atlas auditor rejects a frame extending past its declared source width', () => {
 const data=atlas();data.clips.attack.frames.north[1].rect[0]=17;
 assert.deepEqual(validateAtlas(data).map(x=>x.code),['frame-out-of-bounds']);
});
test('atlas auditor rejects a clip whose directional source is absent', () => {
 const data=atlas();delete data.sources.a;
 assert.deepEqual(validateAtlas(data).map(x=>x.code),['missing-atlas-source']);
});
test('atlas auditor accepts literal in-bounds geometry and an external finite pivot', () => {
 const data=atlas();data.clips.attack.frames.north[0].anchor=[8,20];
 assert.deepEqual(validateAtlas(data),[]);
});
test('native auditor rejects timeline references to a missing state without rejecting authored holds', () => {
 const row={id:'north',timeline:['0','0','1','0'],fps:24,states:[{state:'0',layers:[]}]};
 assert.deepEqual(validateNativeRecord(row).map(x=>x.code),['missing-timeline-state']);
 row.states.push({state:'1',layers:[]});
 assert.deepEqual(validateNativeRecord(row),[]);
});
test('dependency inventory distinguishes a Git-backed archive from a genuinely absent reference', () => {
 const archived=new Map([['a'.repeat(64),[{file:'assets/archive.zip',member:'a.png'}]]]);
 const options={tracked:new Set(['assets/archive.zip']),exists:()=>false,archives:archived};
 assert.deepEqual(locateDependency('sha:'+ 'a'.repeat(64), options),{
  reference:'sha:'+ 'a'.repeat(64),repositoryPresent:true,locallyPresent:false,
  locations:[{file:'assets/archive.zip',member:'a.png',tracked:true,local:false}],integrity:'not-executed'
 });
 const absent=locateDependency('path:assets/missing.png', options);
 assert.equal(absent.repositoryPresent,false);assert.equal(absent.locallyPresent,false);
});
test('CSV quotes embedded commas and newlines without changing field content', () => {
 assert.equal(csv([{id:'x',name:'A, B\nC'}],['id','name']), 'id,name\nx,"A, B\nC"\n');
});

test('presentation audit executes skin eligibility and current Zoan routing without treating art flags as runtime approval',()=>{
 const result=auditPresentations();
 const zoro=result.skins.find(s=>s.id==='visual_completo_zoro');
 assert.deepEqual(zoro?.eligibleClasses,['sword']);
 const luffy=result.skins.find(s=>s.id==='visual_completo_luffy');
 assert.equal(luffy?.catalogApproved,false);
 assert.equal(luffy?.catalogProductionEnabled,false);
 assert.equal(luffy?.eligibleClasses.length,7,'equipped runtime eligibility and art flags are distinct facts');
 assert.equal(result.transformations.length,9);
 assert.ok(result.transformations.every(t=>t.catalogFamily==='zoan'&&t.runtimeActor));
 assert.ok(result.rows.length>1000,'exercise real compatible weapon variants and cardinal poses');
 assert.ok(result.rows.every(r=>r.selected&&r.image.startsWith('assets/')&&r.frameIndices.every(i=>Number.isInteger(i)&&i>=0&&i<r.frameCount)));
 const phoenix=result.rows.find(r=>r.id==='akuma_tori_phoenix'&&r.requestedAction==='idle');
 assert.equal(phoenix.resolvedAction,'walk','Phoenix idle must use its authored wing cycle');
 assert.ok(result.rows.filter(r=>r.kind==='zoan').every(r=>r.image.startsWith('assets/sprites-combat-v2/')),'retired Zoan actor sheets cannot be counted as current selected sprites');
});

test('resource inventory includes the Phoenix hurt clip installed by the shipped runtime',()=>{
 const result=loadedCombatRegistry(path.resolve(__dirname,'..'),['sprite-combat-v2-data.js']);
 assert.deepEqual(result.issues,[]);
 const hurt=result.registry.phoenix.clips.hurt?.south;
 assert.equal(hurt?.image,'assets/sprites-combat-v2/phoenix/hurt-south.png',
  'a static data-only registry omits the live installed hurt source');
 assert.equal(hurt.frames,4);
 assert.deepEqual(result.runtimeRegistrations,[{actor:'phoenix',action:'hurt',direction:'south',metadata:'sprite-combat-v2.js#install'}]);
});
