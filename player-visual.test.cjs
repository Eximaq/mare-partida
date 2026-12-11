'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {createCanvas}=require('@napi-rs/canvas');
const Appearance=require('./character-appearance.js');
const source=fs.existsSync(__dirname+'/player-visual.js')?fs.readFileSync(__dirname+'/player-visual.js','utf8'):'';
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return{promise,resolve};};

// The external raster loader can be delayed or fail. The facade owns whether
// those states may publish a character on a particular consumer's canvas.
function fixture(){
  const waits=new Map(),loaded=new Set();
  const key=p=>p.appearance96?.hairColor||'blue';
  const runtime={active:true,ready:Promise.resolve(true),
    async prepare(p){const id=key(p);if(waits.has(id))await waits.get(id).promise;loaded.add(id);return true;},
    draw(ctx,p,o){if(!loaded.has(key(p)))return false;ctx.fillStyle=key(p)==='green'?'#00ff00':'#0000ff';ctx.fillRect((o.x||0)-2,(o.y||0)-12,4,12);return true;},
    height:()=>105,snapshot:()=>({state:'ready'}),projectileOrigin:()=>null};
  const scope={console,URL,Map,Set,WeakMap,Promise,Date,performance,MareCharacterAppearance:Appearance,
    MarePlayerV6Runtime:{create:()=>runtime},location:{href:'https://game.test/'},
    MareVisualCompletoRenderer:{equipped:p=>p.equipment?.visual_completo?.def===187,skinId:()=> 'visual_completo_zoro',
      prepare:async()=>false,draw:()=>false,combatReady:()=>false,snapshot:()=>({})}};
  vm.runInNewContext(source,scope);
  return{Visual:scope.MarePlayerVisual,waits,runtime,scope};
}
const player=color=>({id:'one',classId:'sword',appearance96:{gender:'feminino',hairColor:color,hairStyle:'female-wavy'},equipment:{weapon:{def:0}}});
const alpha=ctx=>ctx.getImageData(0,0,32,32).data.filter((_,i)=>i%4===3).reduce((a,b)=>a+b,0);

test('initial combat readiness waits for drawable sources, then publishes all directions',async()=>{
  const {Visual,waits}=fixture();assert.equal(typeof Visual?.create,'function');
  const gate=deferred();waits.set('blue',gate);
  const p=player('blue'),view=Visual.create();await view.ready;
  const plan=view.primeWorldVisual(p,{direction:'south',actions:[{action:'attack',essential:true}]});
  assert.equal(view.combatVisualState(p),'loading');
  assert.equal(view.preparationFor(p).state,'loading');
  gate.resolve();await plan.promise;
  assert.equal(view.combatVisualState(p),'ready');
  assert.equal(view.preparationFor(p).state,'ready');
  for(const direction of ['south','north','east','west']){
    const c=createCanvas(32,32).getContext('2d');
    assert.equal(view.draw(c,p,{action:'death',direction,progress:1,x:16,y:28}),true);
    assert.ok(alpha(c)>0,direction);
  }
});

test('the visual retry button recovers initial manifest failure without reloading the page or changing the save',async()=>{
  const {Visual,scope}=fixture(),Runtime=require('./player-v6-runtime.js');
  let available=false,requests=0;
  scope.MarePlayerV6Runtime={create:options=>Runtime.create({...options,baseURL:'https://facade-manifest-retry.test/',
    profile:'economy',createCanvas,fetchJSON:async()=>{
      requests++;if(!available)throw Error('Temporary manifest outage');return require('./assets/player-v6/manifest.json');
    },loadImage:url=>require('@napi-rs/canvas').loadImage(fs.readFileSync(__dirname+new URL(url).pathname))})};
  const view=Visual.create(),p=player('blue'),saved=JSON.stringify(p);
  assert.equal(await view.ready,false);
  assert.equal(await view.prepareVisual(p),false);
  available=true;view.retryWorldVisual();
  assert.equal(await view.ready,true);
  assert.equal(await view.primeWorldVisual(p).promise,true);
  assert.equal(view.combatVisualState(p),'ready');
  assert.equal(view.snapshot().state,'ready');assert.equal(view.snapshot().message,'');
  const c=createCanvas(160,160).getContext('2d');
  assert.equal(view.draw(c,p,{x:80,y:145}),true);
  assert.equal(JSON.stringify(p),saved);assert.equal(requests,2);
});

test('a pending appearance holds only its own world actor and never leaks into a draft preview',async()=>{
  const {Visual,waits}=fixture();assert.equal(typeof Visual?.create,'function');
  const view=Visual.create(),p=player('blue'),next=player('green');await view.prepareVisual(p,{action:'idle',direction:'south'});
  const c=createCanvas(32,32).getContext('2d');
  assert.equal(view.draw(c,p,{x:16,y:28}),true);
  const gate=deferred();waits.set('green',gate);
  c.clearRect(0,0,32,32);assert.equal(view.draw(c,next,{x:16,y:28}),true);
  assert.equal(c.getImageData(16,20,1,1).data[2],255);
  c.clearRect(0,0,32,32);
  assert.equal(view.preview(c,next,{appearance:next.appearance96,consumer:'appearance-editor'}),false);
  assert.equal(alpha(c),0);
  gate.resolve();await view.prepareVisual(next,{action:'idle',direction:'south'});
  c.clearRect(0,0,32,32);assert.equal(view.draw(c,next,{x:16,y:28}),true);
  assert.equal(c.getImageData(16,20,1,1).data[1],255);
  assert.equal(p.appearance96.hairColor,'blue');
});

test('a pending complete skin keeps its identity in portraits and cannot fall through to a modular body',async()=>{
  const {Visual}=fixture();assert.equal(typeof Visual?.create,'function');
  const view=Visual.create(),p=player('blue');await view.prepareVisual(p,{});
  const skin={...p,equipment:{weapon:{def:0},visual_completo:{def:187}}};
  const portrait=Visual.portraitPlayer(skin);
  assert.equal(portrait.equipment.visual_completo.def,187);
  const c=createCanvas(32,32).getContext('2d');
  assert.equal(view.draw(c,skin,{x:16,y:28}),false);
  assert.equal(alpha(c),0);
  assert.equal(view.draw(c,{...p,zoanTransformed:true},{x:16,y:28}),false);
  assert.equal(alpha(c),0);
});

test('complete-skin warmup waits for every owned clip while portraits share the loader',async()=>{
  const {fixture:skinFixture}=require('./tests/helpers/full-skin-v6-fixture.cjs');
  for(const def of [246,251]){
    const {core,loads}=skinFixture(),p={...player('blue'),classId:'brawler',equipment:{weapon:{def:2},visual_completo:{def}}};
    await core.ready;
    const plan=core.primeWorldVisual(p),portrait=core.prepareVisual(p,{consumer:'portrait',action:'idle',direction:'north'});
    assert.equal(core.combatVisualState(p),'loading');
    assert.equal(await plan.promise,true,'all valid skin sources finish despite the bounded image loader: '+def);
    assert.equal(await portrait,true);
    assert.equal(core.combatVisualState(p),'ready');
    assert.equal(core.preparationFor(p).failed.length,0);
    assert.equal(loads.length,0,'preparing a full skin cannot load a substitute modular appearance');
  }
});

test('complete-skin warmup still fails when an actual attack source is unavailable',async()=>{
  const {fixture:skinFixture}=require('./tests/helpers/full-skin-v6-fixture.cjs');
  const {core}=skinFixture({assetState:source=>source.file.includes('/attack_brawler_gauntlets/')?'failed':'ready'});
  const p={...player('blue'),classId:'brawler',equipment:{weapon:{def:2},visual_completo:{def:246}}};
  await core.ready;
  assert.equal(await core.primeWorldVisual(p).promise,false);
  assert.equal(core.combatVisualState(p),'failed');
  const preparation=core.preparationFor(p);
  assert.ok(preparation.failed.some(item=>item.action==='attack'));
  assert.equal(preparation.failed.some(item=>item.action==='idle'),false,'unrelated valid clips remain prepared');
});

for(const consumer of ['duel','coliseum portraits'])test(consumer+' keeps foreground skin preparation pending until bounded image loading finishes',async()=>{
  const {fixture:skinFixture,settle}=require('./tests/helpers/full-skin-v6-fixture.cjs');
  let held=true;
  const f=skinFixture({assetState:()=>held?'pending':'ready'}),p={...player('blue'),classId:'brawler',instanceId:'duel',
    equipment:{weapon:{def:2},visual_completo:{def:246}}};
  await f.core.ready;
  if(consumer==='duel'){
    const game=fs.readFileSync(__dirname+'/game.js','utf8'),start=game.indexOf('  function warmDuelPeerClips('),end=game.indexOf('\n  function duelPeerTargets(',start);
    assert.ok(start>=0&&end>start);
    const scope={lobby96:f.core,MarePlayerVisual:f.Visual,MareVisualCompletoRenderer:f.renderer,
      isDuelCombat:()=>true,ONLINE_GAME:{data:{online:{battle:{duelInstanceId:'duel'}}}}};
    vm.runInNewContext(game.slice(start,end)+';globalThis.warm=warmDuelPeerClips;',scope);scope.warm(p);
  }else{
    const source=fs.readFileSync(__dirname+'/coliseu-ui.js','utf8'),start=source.indexOf('    function paintPortraits('),end=source.indexOf('\n    function setTab(',start);
    assert.ok(start>=0&&end>start);
    const actors=[['sword',0],['brawler',2],['gunner',4],['rogue',3],['cyborg',15],['strategist',17],['healer',32]]
      .map(([classId,def])=>({...p,id:classId,classId,equipment:{weapon:{def},visual_completo:{def:246}}}));
    const targets=actors.map(actor=>({dataset:{portraitKind:'ranking',coliseuPortrait:actor.id}}));
    const scope={root:{MarePlayerVisual:f.Visual,MareVisualCompletoRenderer:f.renderer,
      MareSocialUI:{createPortraits:()=>()=>{}},requestAnimationFrame:()=>1},dialog:{open:true},viewerPanel:{hidden:true},
      controller:{data:{ranking:actors}},content:{querySelectorAll:()=>targets},presentation:{},
      portraitRenderer:null,portraitPainter:null,portraitFrame:0,portraitReady:new Set(),portraitPending:new Set()};
    vm.runInNewContext(source.slice(start,end)+';globalThis.paint=paintPortraits;',scope);scope.paint();
  }
  await settle();
  const options={action:'idle',direction:'north',consumer:'world'},pending=f.core.prepareVisual(p,options);
  try{
    await settle();
    assert.equal(f.core.combatVisualState(p,options),'loading','queued artwork must not become a permanent source failure');
  }finally{held=false;for(const resume of f.imageWaiters)resume();}
  assert.equal(await pending,true);
  assert.equal(f.core.combatVisualState(p,options),'ready');
  assert.equal(f.core.snapshot().errors.length,0);
});

test('portrait fitting keeps long hair and headgear within the target without resizing its canvas',()=>{
  const {Visual}=fixture();assert.equal(typeof Visual?.fitInventoryAvatar,'function');
  const raster=createCanvas(120,200),r=raster.getContext('2d');r.fillStyle='#0000ff';r.fillRect(5,3,100,190);
  const canvas=createCanvas(80,90),c=canvas.getContext('2d');
  const fit=Visual.fitInventoryAvatar(c,raster,1,{zoom:null,footAnchor:{x:55,y:193}});
  assert.ok(fit);
  assert.equal(canvas.width,80);assert.equal(canvas.height,90);
  assert.deepEqual([...c.getImageData(0,0,80,1).data].filter((_,i)=>i%4===3),new Array(80).fill(0));
  const pixels=c.getImageData(0,0,80,90).data;
  assert.ok(pixels.some((a,i)=>i%4===3&&a>0));
  for(let y=0;y<90;y++){assert.equal(pixels[(y*80)*4+3],0);assert.equal(pixels[(y*80+79)*4+3],0);}
});

test('complete skin death holds a terminal frame in every direction and resets when the actor returns',async()=>{
  const {Visual,scope}=fixture();
  scope.MareVisualCompletoRenderer.prepare=async()=>true;
  scope.MareVisualCompletoRenderer.draw=(ctx,_p,o)=>{
    if(o.action==='death')return false;
    ctx.fillStyle='#ff0000';ctx.fillRect((o.x||0)-4,(o.y||0)-42,8,42);return true;
  };
  const view=Visual.create(),p={...player('blue'),hp:0,equipment:{visual_completo:{def:187}}};
  const c=createCanvas(128,128).getContext('2d');
  for(const direction of ['south','north','east','west']){
    c.clearRect(0,0,128,128);
    assert.equal(view.draw(c,p,{action:'death',direction,progress:1,time:9,x:64,y:96}),true);
    const terminal=c.getImageData(0,0,128,128).data.slice();
    let left=128,right=0,top=128,bottom=0;
    for(let y=0;y<128;y++)for(let x=0;x<128;x++)if(terminal[(y*128+x)*4+3]){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
    assert.ok(right-left>(bottom-top)*2,'a defeated skin is lying down: '+direction);
    c.clearRect(0,0,128,128);
    view.draw(c,p,{action:'death',direction,progress:9,time:30,x:64,y:96});
    assert.deepEqual(c.getImageData(0,0,128,128).data,terminal,'the final pose cannot loop');
    c.clearRect(0,0,128,128);view.draw(c,{...p,hp:100},{action:'idle',direction,time:31,x:64,y:96});
    assert.equal(c.getImageData(64,55,1,1).data[0],255,'the restored actor stands normally');
    c.clearRect(0,0,128,128);view.draw(c,p,{action:'death',direction,time:32,x:64,y:96});
    assert.equal(c.getImageData(64,55,1,1).data[0],255,'a later defeat begins a new motion');
  }
});

test('walking advances with actual distance and stops when navigation blocks the actor',()=>{
  const {Visual}=fixture(),actor={x:0,y:0};
  Visual.stepWalk(actor,0,false,{context:'map'});
  actor.x=20;const moving=Visual.stepWalk(actor,.1,true,{context:'map'});
  assert.equal(moving.moving,true);assert.equal(moving.phase,.25);
  const blocked=Visual.stepWalk(actor,.2,true,{context:'map'});
  assert.equal(blocked.moving,false);assert.equal(blocked.phase,.25);
  actor.x=500;const teleported=Visual.stepWalk(actor,.3,true,{context:'map'});
  assert.equal(teleported.moving,false);assert.equal(teleported.phase,.25);
});
