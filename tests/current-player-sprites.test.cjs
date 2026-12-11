'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const registry=require('../combat-registry.js');
const {fixture}=require('./helpers/player-v6-fixture.cjs');
test('old query flags never relinquish current player ownership',async()=>{
 const f=fixture();for(const search of ['', '?paperDoll96=0','?dev=1','?dev=1&paperDollReview=complete']){
  const current=f.createCore({search});assert.equal(await current.ready,true);
  assert.equal(current.snapshot().renderer,'player-v6',search);
 }
});
test('logical combat metadata does not load or draw old class sheets',()=>{let loads=0,draws=0;const meta={production_approved:true,class_id:'sword',faction:'pirate',animations:{attack:{frames:8,fps:12,impact_frame:3}},basic_sequence:['attack']};const r=registry.create({loadVisuals:false,sprites:{assets:{old:{meta}},ensure(){loads++},draw(){draws++}},animation:{create:clips=>({clips})}});const p={classId:'sword',factionId:'pirate'};assert.equal(r.asset(p).meta,meta);assert.deepEqual(r.controller(p,{}, {inHunt:true}).clips.attack,meta.animations.attack);assert.equal(r.draw({},p,0,0),false);assert.equal(loads,0);assert.equal(draws,0);});
function context(){const urls=[],draws=[];const c=vm.createContext({console,Image:class{addEventListener(){}set src(v){this.url=v;urls.push(v);this.complete=v.includes('/idle-');this.naturalWidth=this.complete?1000:0;}},Event:class{}});for(const f of ['wolf-data.js','wolf-system.js','sprite-combat-v2-data.js','sprite-combat-v2.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',f),'utf8'),c,{filename:f});return {c,urls,draws};}
test('current transformation preloads effects without old actor sheets',()=>{const {c,urls}=context(),old=new Set(Object.values(c.MareWolf.clips).flatMap(ds=>Object.values(ds).map(cl=>cl.image)));c.MareWolf.preload();assert(urls.some(u=>u.includes('sprites-combat-v2/wolf/')));assert(!urls.some(u=>old.has(u)),'old actor sheets must not load');for(const fx of Object.values(c.MareWolf.effects))assert(urls.includes(fx.image),'keep the legitimate effect '+fx.image);});
test('a loading current attack never substitutes an idle frame',()=>{const {c,draws}=context();const ctx={save(){},restore(){},drawImage(...v){draws.push(v)}};assert.equal(c.MareSpriteCombatV2.draw(ctx,'wolf',0,0,{action:'attack',direction:'south'}),false);assert.equal(draws.length,0);});

test('missing current transformation metadata cannot reactivate its old actor',()=>{const {c,urls}=context();const old=new Set(Object.values(c.MareWolf.clips).flatMap(ds=>Object.values(ds).map(cl=>cl.image)));delete c.MareSpriteCombatV2Data.wolf;assert.equal(c.MareWolf.drawActor({save(){},restore(){},drawImage(){}},0,0,{action:'attack'}),false);assert(!urls.some(u=>old.has(u)),'missing metadata must not request old art');});

test('unmapped garments do not restore a previous default outfit',async()=>{
 const f=fixture(),r=f.createRuntime();await r.ready;
 const player={equipment:{coat:{def:999},legs:{def:998}}};
 assert.equal(await r.prepare(player),false);assert.match(r.snapshot().error,/coat.*999/);
 assert.equal(r.canDraw(player),false);
});

test('missing current transformation status never requests old art',()=>{const {c,urls}=context();delete c.MareSpriteCombatV2Data.wolf;assert.equal(c.MareWolf.status('attack','south'),'missing');assert.equal(urls.length,0);});
test('missing or mismatched current transform clip stays transparent',()=>{const {c,draws}=context(),ctx={save(){},restore(){},drawImage(...v){draws.push(v)}};delete c.MareSpriteCombatV2Data.wolf.clips.attack.south;assert.equal(c.MareSpriteCombatV2.draw(ctx,'wolf',0,0,{action:'attack',direction:'south'}),false);assert.equal(c.MareSpriteCombatV2.draw(ctx,'wolf',0,0,{action:'idle',direction:'south'}),false);assert.equal(draws.length,0);assert(c.MareSpriteCombatV2.diagnostics().length>=2);});

test('a current transformation never accepts an obsolete image path',()=>{const {c,urls}=context();c.MareSpriteCombatV2Data.wolf.clips.attack.south.image='assets/wolf/attack.png';assert.equal(c.MareSpriteCombatV2.draw({},'wolf',0,0,{action:'attack',direction:'south'}),false);assert.deepEqual(urls,[]);assert(c.MareSpriteCombatV2.diagnostics().some(d=>d.code==='invalid-current-path'));});

test('logical timing remains available when a current Zoan resource is absent, without loading old pixels',()=>{const urls=[],c=vm.createContext({console,Image:class{addEventListener(){}set src(v){urls.push(v)}},Event:class{}});for(const f of ['zoan-art.js','sprite-combat-v2-data.js','sprite-combat-v2.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',f),'utf8'),c,{filename:f});for(const [id,key]of Object.entries(c.MareSpriteCombatV2.fruits).filter(([id,key])=>['tori','uma','inu'].includes(key))){delete c.MareSpriteCombatV2Data[key];for(const direction of ['south','north','east','west'])assert.deepEqual(JSON.parse(JSON.stringify(c.MareZoanArt.attackTiming(id,direction))),{frames:9,fps:12,impact_frame:4,loop:false});}assert.deepEqual(urls,[]);});
