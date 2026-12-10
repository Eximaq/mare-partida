'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const api=require('../world-detail-loader.js');
test('a living scene cannot start optional downloads before the first playable presentation',async()=>{
 assert.equal(typeof api.createScene,'function');
 const tasks=[],downloads=[],scope={},scene=api.createScene({root:scope,loaderOptions:{schedule:fn=>tasks.push(fn),loadScript:async url=>downloads.push(url)}}),map={id:'dawn',width:100,height:100};
 scene.update(map,.1,{seconds:0});assert.equal(tasks.length,0);assert.deepEqual(scene.actors(),[]);
 scene.presented();scene.presented();assert.equal(tasks.length,1);assert.equal(downloads.length,0);
 await tasks[0]();assert.equal(scene.snapshot().loading.state,'ready');assert.equal(downloads.length,8);
});
test('action contacts feed bounded reactions once, in world depth, after the scene has been prepared',()=>{
 const order=[],effect={kind:'reaction',base:80},worker={kind:'worker',base:90},map={id:'dawn',width:200,height:200};
 const scope={MareWorldReactions:{create:()=>({update:()=>order.push('reactions-update'),emit:e=>order.push(e.kind),effects:()=>[effect],ground:()=>order.push('reaction-ground'),draw:()=>order.push('reaction-draw'),lighting:()=>order.push('reaction-light'),dispose:()=>order.push('reaction-dispose')})},
  MareAmbientActors:{create:opts=>({update:()=>{order.push('actors-update');opts.onEvent({kind:'hammer',action:'smith'});opts.onEvent({kind:'fish-splash'});},actors:()=>[worker],draw:()=>order.push('actor-draw'),dispose:()=>order.push('actor-dispose')})},
  MareWorldAmbientAudio:{create:()=>({update:()=>{},cue:e=>order.push('audio-'+e.kind),dispose:()=>{}})}};
 const scene=api.createScene({root:scope,loaderOptions:{schedule:()=>{},loadScript:async()=>{}}});
 scene.presented();scene.update(map,.016,{seconds:1});
 assert(order.indexOf('reactions-update')<order.indexOf('actors-update'));
 assert.equal(order.filter(x=>x==='hammer').length,1);assert(!order.includes('fish-splash'),'legacy fish already own their ripple');
 assert(order.includes('audio-splash'));assert(scene.actors().includes(effect));assert(scene.actors().includes(worker));
 scene.ground({},map,{},200,200);scene.drawActor({},effect,{},200,200);scene.drawActor({},worker,{},200,200);scene.lighting({},map,{},200,200);
 assert(order.includes('reaction-ground'));assert(order.includes('reaction-draw'));assert(order.includes('actor-draw'));assert(order.includes('reaction-light'));
 scene.dispose();assert(order.includes('actor-dispose'));assert(order.includes('reaction-dispose'));
});
test('PvP scenes do not instantiate occupational actors or their reactions',()=>{
 let created=0;const create=()=>{created++;return{};};
 const scene=api.createScene({root:{MareWorldReactions:{create},MareAmbientActors:{create}},actors:false,audio:false,loaderOptions:{schedule:()=>{},loadScript:async()=>{}}});
 scene.presented();scene.update({id:'arena',width:100,height:100},.016,{});assert.equal(created,0);assert.deepEqual(scene.actors(),[]);
});
test('late modules attach once and receive the same world state without changing readiness',async()=>{
 assert.equal(typeof api.createScene,'function');const calls=[],scope={};
 const conditions={density:.6,windStrength:1},npc={id:'nami'},mob={x:30,y:20};let expressions=0,events;
 const scene=api.createScene({root:scope,loaderOptions:{schedule:fn=>{},loadScript:async()=>{}}}),map={id:'baratie',width:100,height:100};
 scene.presented();
 scope.MareWorldEnvironment={create:()=>({update:(...a)=>calls.push(a),conditions:()=>conditions,ground:()=>calls.push('ground'),lighting:()=>calls.push('lighting'),foreground:()=>{}})};
 scope.MareAmbientActors={create:opts=>{events=opts;return{update:(m,d,o)=>assert.equal(o.environment,conditions),actors:()=>[npc],drawNPC:()=>true,draw:()=>{}};}};
 scope.MareWorldActorExpression={create:()=>{expressions++;return{draw:(c,m,t,draw)=>draw(m)};}};
 scene.update(map,.1,{seconds:7,hero:{x:10,y:20}});scene.update(map,.1,{seconds:8});
 assert.equal(expressions,1);assert.equal(scene.conditions(),conditions);assert.equal(scene.actors()[0],npc);
 assert.equal(scene.drawNPC({},npc,{},{}),true);assert.equal(scene.drawMonster({},mob,8,m=>m),mob);
 assert.equal(calls[0][0],map);assert.equal(calls[0][2].seconds,7);assert.equal(typeof events.onEvent,'function');
});
test('missing optional modules preserve existing character and NPC rendering',()=>{
 assert.equal(typeof api.createScene,'function');const scene=api.createScene({root:{}}),mob={id:'bandit'};let draws=0;
 assert.equal(scene.drawNPC({}, {}, {}, {}),false);
 assert.equal(scene.drawMonster({},mob,0,m=>{assert.equal(m,mob);draws++;return true;}),true);assert.equal(draws,1);
 assert.doesNotThrow(()=>scene.dispose());
});
