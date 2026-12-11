'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas'),remake=require('../skill-remake-runtime.js');
let scene;try{scene=require('../skill-remake-scene.js');}catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e;}
function fixture(){
 const clip={image:'fire.webp',sheet:[2,2],canvas:[2,2],anchor:[1,1],frames:[{x:0,y:0,w:2,h:2,durationMs:100}],light:{color:'#ff6600',radius:28,intensity:.8,priority:10}};
 const renderer=remake.createRenderer({manifest:{version:1,clips:{fire:clip},bindings:{'rank-s:pillar':'fire','rank-s:fireFist':'fire','combat:mage':'fire'}},loadImage:()=>{throw Error('Light prepass must not decode');},createCanvas});
 assert.equal(typeof scene?.createCollector,'function');return {renderer,collector:scene.createCollector(renderer)};
}
function surface(){const ctx=createCanvas(300,200).getContext('2d');ctx.fillStyle='#101010';ctx.fillRect(0,0,300,200);return ctx;}
const red=(c,x,y)=>c.getImageData(x,y,1,1).data[0];
function freeze(v){if(v&&typeof v==='object'){Object.freeze(v);for(const x of Object.values(v))freeze(x);}return v;}

test('fruit light follows the confirmed moving tornado, without changing its cast or targets',()=>{
 const {renderer,collector}=fixture(),state=freeze({rankS:{jobs:[{id:'one',kind:'pillar',started:0,duration:7,x:210,y:120,origin:{x:40,y:120}}],burns:[]}}),hero=freeze({x:40,y:120}),targets=freeze([{id:'t',x:230,y:120,hp:100}]);
 const before=JSON.stringify({state,hero,targets}),ctx=surface();collector.begin({viewport:{x:0,y:0,width:300,height:200}});collector.advanced(state,1,hero,targets,'self');collector.draw(ctx,[]);
 assert.equal(red(ctx,40,120),16);assert.ok(red(ctx,210,120)>16);assert.equal(JSON.stringify({state,hero,targets}),before);assert.equal(renderer.stats().activeDecodes,0);renderer.dispose();
});

test('a paused or rewound scene samples the supplied clock, and expired casts leave no stale light',()=>{
 const {renderer,collector}=fixture(),state=freeze({rankS:{jobs:[{id:'one',kind:'pillar',started:2,duration:7,x:150,y:100,origin:{x:40,y:120}}]}});
 function render(now){const c=surface();collector.begin({viewport:{x:0,y:0,width:300,height:200}});collector.advanced(state,now,{x:40,y:120},[],'self');collector.draw(c,[]);return Buffer.from(c.getImageData(0,0,300,200).data);}
 assert.deepEqual(render(3),render(3));const lit=render(3);assert.notDeepEqual(lit,render(9.1));assert.deepEqual(render(1),render(9.1));assert.deepEqual(render(3),lit);renderer.dispose();
});

test('the same collector enforces mobile and economy light budgets for many visible peers',()=>{
 const {renderer,collector}=fixture();const actors=freeze(Array.from({length:12},(_,i)=>({id:'peer'+i,hp:100,hero:{x:20+i*23,y:100},sampledFruit:{now:1,advanced:{rankS:{jobs:[{id:i,kind:'pillar',started:0,duration:7,x:20+i*23,y:100,origin:{x:0,y:0}}]}}}})));
 for(const [quality,count]of [['desktop',8],['mobile',4],['economico',2]]){const c=surface();collector.begin({quality,viewport:{x:0,y:0,width:300,height:200}});collector.actors(actors,1);collector.draw(c,actors.map(a=>({...a.hero,id:a.id})));assert.equal(renderer.stats().lighting.selected,count);}
 renderer.dispose();
});

test('war presentation composes skill light after terrain and before bodies',()=>{
 const {renderer,collector}=fixture(),order=[];global.MareSkillRemakeScene={...collector,draw(c,actors,view){order.push('light');collector.draw(c,actors,view);}};
 const P=require('../kingdom-war-presentation.js'),stage={map:{width:300,height:200},state:()=> 'ready',ground(c){order.push('ground');c.fillStyle='#101010';c.fillRect(0,0,300,200);},props:[]};
 const p=P.create({getStage:()=>stage}),c=createCanvas(300,200).getContext('2d');
 const actors=[{id:'one',hp:100,hero:{x:150,y:100},sampledFruit:{now:1,advanced:{rankS:{jobs:[{id:1,kind:'pillar',started:0,duration:7,x:150,y:100,origin:{x:0,y:0}}]}}}}];
 p.draw(c,{mapId:'test',actors},1,{drawActor(){order.push('body');}});
 assert.deepEqual(order,['ground','light','body']);assert.equal(renderer.stats().lighting.selected,1);p.dispose();renderer.dispose();delete global.MareSkillRemakeScene;
});

test('Coliseu replay uses its sampled clock for the same ground light prepass',async()=>{
 const {renderer,collector}=fixture(),order=[];global.MareSkillRemakeScene={...collector,draw(c,actors,view){order.push('light');collector.draw(c,actors,view);}};
 global.MareRankA={has:()=>true,preload:async()=>true,draw(){}};
 const A=require('../coliseu-arena.js'),canvas=createCanvas(300,200),stage={prepare:async()=>true,ground(){order.push('ground');},props:()=>[]};
 const actor=(id,x)=>({id,hp:100,maxHP:100,fruitId:'akuma_mera_mera',hero:{x,y:100},fruitVisual:{advanced:{rankS:{jobs:[{id:1,kind:'pillar',started:0,duration:7,x,y:100,origin:{x:0,y:0}}],burns:[]}}}});
 const replay={id:'replay',mapId:'dressrosa-colosseum',durationMs:2000,actors:[{id:'a'},{id:'b'}],frames:[{atMs:0,actors:[actor('a',100),actor('b',200)]},{atMs:2000,actors:[actor('a',100),actor('b',200)]}]};
 const p=A.create({canvas,document:{hidden:false},loadMap:async()=>({layout:{width:300,height:200},createRenderer:()=>stage}),drawActor(){order.push('body');return true;}});
 await p.load(replay);order.length=0;p.seek(1000);assert.deepEqual(order,['ground','light','body','body']);assert.equal(renderer.stats().lighting.selected,2);p.dispose();renderer.dispose();delete global.MareSkillRemakeScene;
});

test('duel light collection cannot consume or restart a confirmed effect on its buffered clock',()=>{
 const {create}=require('../duel-peer-combat.js'),p=create(),peer={id:'peer',instanceId:'one',classId:'sword',x:80,y:100,hp:100,world:{serverNow:new Date(1400).toISOString()},combatEvents:[{seq:1,type:'damage',at:1300,attackSeq:1,id:'target',source:'class',skillIndex:0,amount:100}]};
 const target={id:'target',x:160,y:100,hp:100},lookup=id=>id==='target'?target:null;p.update(peer,100);
 assert.equal(typeof p.collectLights,'function');const before=JSON.stringify({peer,target});
 p.collectLights(peer,9000,lookup);const visible=p.sampleEffects(peer,1350,lookup);assert.equal(visible.length,1,'A future lighting probe must not age or remove an effect.');
 assert.equal(visible[0].kind,'corteMare');assert.equal(JSON.stringify({peer,target}),before);
});

test('offline fruit lights respect epoch buffs and simulation impacts without advancing either clock',()=>{
 const {renderer,collector}=fixture();renderer.registerManifest({version:1,bindings:{'wolf:aura':'fire','jiki:blast:once':'fire'}});
 const world=freeze({time:.3,hero:{x:210,y:120,hp:100},mobs:[],fx:[]}),session=freeze({wolfAuraStartedAt:4000,wolfAuraUntil:10000,jikiFx:[{kind:'blast',x:70,y:100,started:.1}]});
 const before=JSON.stringify({world,session}),ctx=surface();collector.begin({viewport:{x:0,y:0,width:300,height:200}});
 assert.equal(typeof collector.local,'function');collector.local(world,session,5000,'self');collector.draw(ctx,[]);
 assert.ok(red(ctx,210,120)>16,'Epoch-timed wolf aura must not use world.time.');assert.ok(red(ctx,70,100)>16,'An impact must use the unchanged simulation clock.');
 assert.equal(JSON.stringify({world,session}),before);assert.equal(renderer.stats().activeDecodes,0);
 const ended=surface();collector.begin({viewport:{x:0,y:0,width:300,height:200}});collector.local({...world,time:2},session,10001,'self');collector.draw(ended,[]);assert.equal(red(ended,210,120),16);assert.equal(red(ended,70,100),16);renderer.dispose();
});

test('Coliseu paints lower-fruit remakes on the paused replay clock as well as advanced fruits',async()=>{
 const image=createCanvas(2,2),p=image.getContext('2d');p.fillStyle='#32508c';p.fillRect(0,0,2,2);
 const clip={image:'supa.webp',sheet:[2,2],canvas:[2,2],anchor:[1,1],frames:[{x:0,y:0,w:2,h:2,durationMs:100}]};
 const renderer=remake.createRenderer({manifest:{version:1,clips:{clip},bindings:{'supa:shield':'clip','supa:slash':'clip'}},loadImage:async()=>image});global.MareSkillRemake=renderer;
 global.MareSupaArt=require('../supa-art.js');global.MarePeerFruitArt=require('../peer-fruit-art.js');global.Image=class{set src(path){throw Error('The known remake must not request a legacy PNG: '+path);}};
 const actor=(id,x)=>({id,hp:100,maxHP:100,fruitId:'akuma_supa_supa',hero:{x,y:120},...(id==='a'?{fruitVisual:{effects:{buffs:[{kind:'supa',started:0,until:2}]}}}:{})});
 const replay={id:'lower',mapId:'dressrosa-colosseum',durationMs:3000,actors:[{id:'a'},{id:'b'}],frames:[{atMs:0,actors:[actor('a',80),actor('b',220)]},{atMs:3000,actors:[actor('a',80),actor('b',220)]}]},before=JSON.stringify(replay);
 const canvas=createCanvas(300,200),stage={prepare:async()=>true,ground(){},props:()=>[]},art=require('../coliseu-arena.js').create({canvas,document:{hidden:false},loadMap:async()=>({layout:{width:300,height:200},createRenderer:()=>stage}),drawActor:()=>true});
 await art.load(replay);art.seek(1000);const pixels=canvas.getContext('2d').getImageData(0,0,300,200).data;
 const colorCount=data=>{let total=0;for(let i=0;i<data.length;i+=4)if(data[i]===50&&data[i+1]===80&&data[i+2]===140)total++;return total;};
 assert.ok(colorCount(pixels)>0);art.seek(2500);assert.equal(colorCount(canvas.getContext('2d').getImageData(0,0,300,200).data),0);assert.equal(JSON.stringify(replay),before);
 art.dispose();renderer.dispose();delete global.MarePeerFruitArt;delete global.Image;
});
