'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {execFileSync}=require('node:child_process');
const {navigationSignature}=require('./helpers/navigation-contract.cjs');
const canvasModule=process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES?path.join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES,'@napi-rs/canvas'):'@napi-rs/canvas';
const {createCanvas}=require(canvasModule);
const ROOT=path.resolve(__dirname,'..');
const gameSource=fs.readFileSync(path.join(ROOT,'game.js'),'utf8');
const depthSource=fs.readFileSync(path.join(ROOT,'world-depth.js'),'utf8');
const files=['thriller-living-data.js','thriller-living-objects.js','thriller-living-terrain.js','thriller-living-world.js'];
const cases=[['thriller-bark-01',114,117,'absalom'],['thriller-bark-02',118,121,'perona'],['thriller-bark-03',122,126,'ryuma'],['thriller-bark-04',127,130,'oars']];
const coordinates=[[1889,3198],[1889,2852],[1896,1798],[2951,2281],[932,3279],[1163,2085]];
const supports=id=>id==='thriller-bark'||cases.some(([key])=>id===key);
function gameFunction(name,scope){
  scope.MareChroniclesWorld = require('../chronicles-world.js');
  if (name === 'drawWorld') {
    // Preview has no online encounter, floating player labels or ambient actors.
    scope.ONLINE_GAME = null;
    scope.MareMapPlayerHud = {beginFrame(){},flush(){}};
    scope.livingWorld = {ground(){},lighting(){},foreground(){}};
  }
  const start=gameSource.indexOf('  function '+name+'(');assert(start>=0,name+' must be available in the actual game');
  const end=gameSource.indexOf('\n  }',start)+4;
  return vm.runInNewContext('('+gameSource.slice(start,end)+')',scope);
}
function physics(){
  const context=vm.createContext({Math});
  vm.runInContext(fs.readFileSync(path.join(ROOT,'world-system.js'),'utf8'),context);
  return context.MareWorld;
}
function depthContext(){
  const old={spriteMode:'painted',props:[{id:'old',x:0,y:0,w:20,h:30,base:30,tall:true}]};
  const objects=[{id:'new-mansion',type:'thriller-living',mapId:'thriller-bark',x:20,y:20,w:20,h:30,base:50,tall:true}];
  let visualState='loading';
  const context=vm.createContext({
    MareMapExports:{get:()=>old,prepare(){throw Error('historical map requested by the visual dispatcher');}},
    MareWorld:physics(),
    MareNewIslands:{images:{}},
    MareThrillerLiving:{has:supports,props:()=>objects,state:()=>visualState,drawProp(ctx,p){ctx.fillStyle='#5f718a';ctx.fillRect(p.x,p.y,p.w,p.h);return true;}},
    MareArlong:{drawProp(ctx,p){ctx.fillStyle='#d06a37';ctx.fillRect(p.x,p.y,p.w,p.h);return true;}},
    document:{createElement:()=>createCanvas(1,1)}
  });
  vm.runInContext(depthSource,context);
  return {depth:context.MareWorldDepth,old,setState:value=>visualState=value};
}

test('the four persisted hunts keep their navigation contract, arrival, 24 encounters and traversable routes',()=>{
  const catalog=require('../world-catalog.cjs').load(),late=require('../late-archipelago-world.js'),voyages=require('../archipelago.js');
  // Approved navigation at 7eca6cc. Renderer changes or new East Blue geometry
  // may change the global catalog hash without moving these persisted hunts.
  const expectedNavigation={
    'thriller-bark-01':'5109e24f321ec0a0003da25168d898c939ddd64612c9aabe110231bc3974e42e',
    'thriller-bark-02':'7bd93294097d369ed606238640263ed92579afb450780ab8c49fc1fde4e1826b',
    'thriller-bark-03':'c2162e7c9174c8ffc3366c1a36bdf19792c04c861986ada3108b9592f077c4e2',
    'thriller-bark-04':'19e51ec6c602566e07a93a021950c637f38b69cd4fafc829197e0d2790f57590'
  };
  assert.equal(voyages.list('thriller-bark').length,4);
  for(const [id,min,max,type]of cases){
    const world=late.worlds[id],map=catalog.maps[id],nav=catalog.navigation(id);
    assert.equal(navigationSignature(map),expectedNavigation[id],id+' retains its authoritative floor, colliders and anchors');
    assert.deepEqual([map.width,map.height,map.navigationCell],[3840,4992,16]);
    assert.deepEqual(JSON.parse(JSON.stringify(map.spawn)),{x:1896,y:4822});
    assert.deepEqual(JSON.parse(JSON.stringify(map.returnPoint)),{id:'return',x:1896,y:4822,radius:40});
    assert.deepEqual(JSON.parse(JSON.stringify(map.safeZones)),[{x:1896,y:4822,radius:48}]);
    assert.equal(map.colliders.length,124);assert.equal(map.navigationGoals.length,11);
    assert.deepEqual([world.spec.min,world.spec.max,world.spec.level,world.spec.type],[min,max,min,type]);
    assert.deepEqual(world.slots.map(p=>[p.x,p.y]),coordinates);
    assert.deepEqual(world.slots.map(p=>p.id),[0,1,2,3,4,5].map(n=>id+'-'+n));
    assert(world.slots.every(p=>p.type===type));assert(!voyages.canTravel(id,min-1));assert(voyages.canTravel(id,min));assert(voyages.canTravel(id,max+1),'recommended upper levels do not lock travel');
    assert(nav.walkable(1896,4822));assert(!nav.walkable(32,32),'sea remains blocked');
    for(const goal of [...map.navigationGoals,...world.slots,map.returnPoint]){
      assert(nav.walkable(goal.x,goal.y),id+' '+(goal.id||'goal')+' retains an accessible foot position');
      const route=nav.path(map.spawn,goal);assert(route.length,id+' '+goal.id+' is reachable');
      let from=map.spawn;for(const point of route){assert(nav.clear(from,point),'route does not cut through a blocker');from=point;}
    }
  }
});

test('loading the visual modules leaves the original source geometry and live hunt contracts untouched',()=>{
  const exports=require('../world-map-exports.js'),late=require('../late-archipelago-world.js');
  const before=JSON.stringify({source:exports.get('thriller-bark'),specs:late.specs,worlds:late.worlds});
  require('../world-ambient-motion.js');
  for(const file of files){assert(fs.existsSync(path.join(ROOT,file)),file+' implements the requested live scene');require(path.join(ROOT,file));}
  assert.equal(typeof globalThis.MareThrillerLiving?.has,'function');
  for(const [id]of cases)assert(globalThis.MareThrillerLiving.has(id),id+' selects the new presentation');
  assert.equal(JSON.stringify({source:exports.get('thriller-bark'),specs:late.specs,worlds:late.worlds}),before);
});

test('all four maps draw independent scenery without requiring a nearby actor or modifying physics props',()=>{
  const {depth,old}=depthContext(),before=JSON.stringify(old);
  for(const [id]of cases){
    const props=depth.regions(id);assert.equal(props.length,1);assert.equal(props[0].id,'new-mansion');
    const ctx=createCanvas(80,80).getContext('2d');assert.equal(depth.draw(ctx,props[0],[]),true);
    assert.equal(ctx.getImageData(30,30,1,1).data[3],255,'standalone objects remain visible before an actor approaches');
  }
  assert.equal(JSON.stringify(old),before);
});

test('unrelated painted scenes retain their actor-dependent occlusion overlays',()=>{
  const {depth}=depthContext(),prop=depth.regions('arlong')[0],ctx=createCanvas(80,80).getContext('2d');
  assert.equal(prop.type,'arlong');assert.equal(depth.draw(ctx,prop,[]),false);
  assert.equal(ctx.getImageData(10,10,1,1).data[3],0);
  assert.equal(depth.draw(ctx,prop,[{x:10,y:20,visualHeight:30,visualWidth:20}]),true);
  assert.equal(ctx.getImageData(10,10,1,1).data[3],255);
});

test('depth readiness propagates loading, failed and ready for every Thriller Bark instance',()=>{
  const {depth,setState}=depthContext();
  for(const state of ['loading','failed','ready']){setState(state);for(const [id]of cases)assert.equal(depth.state(id),state,id);}
});

test('a rear Thriller prop cannot produce a foreground player silhouette',()=>{
  const {depth}=depthContext(),ctx=createCanvas(100,100).getContext('2d');
  const props=[{id:'rear',type:'thriller-living',x:35,y:30,w:10,h:35,base:20,tall:true},{id:'front',type:'thriller-living',x:55,y:30,w:10,h:50,base:80,tall:true}];
  depth.silhouette(ctx,{x:50,y:65},c=>{c.fillStyle='#bc7247';c.fillRect(32,30,36,35);},{height:40,width:60,alpha:1,occluders:props});
  assert.equal(ctx.getImageData(38,40,1,1).data[3],0,'rear scenery does not generate a cutout');
  assert.equal(ctx.getImageData(58,40,1,1).data[3],255,'front scenery still reveals the covered player');
});

test('the game gates all four instances on the new atlases and never requests the historical map',()=>{
  for(const [id]of cases){
    let state='loading',prepared=0;
    const scope={mapKey:()=>id,MareThrillerLiving:{has:supports,prepare(){prepared++;},state:()=>state},MareMapExports:{get:()=>({}),prepare(){throw Error('historical painting requested');}}};
    const read=gameFunction('mapImageState',scope);
    assert.equal(read(),'loading');state='failed';assert.equal(read(),'failed');state='ready';assert.equal(read(),'ready');assert.equal(prepared,3);
  }
});

test('travel preloading retains level guards and monster sprites while excluding retired map resources',()=>{
  for(const [id,min,,type]of cases){
    const monsters=[];let loads=0;
    const scope={zones:{[id]:{min}},game:{level:min-1},MareThrillerLiving:{has:supports,prepare(){loads++;}},
      MareLateArchipelago:{has:supports,worlds:{[id]:{spec:{type}}},prepare(){throw Error('old late-archipelago painting requested');}},
      MareSpriteCombatV2:{preload:value=>monsters.push(value)},MareEniesLobby:{has:()=>false},MareSkypiea:{has:()=>false},
      MareMapExports:{get:()=>({}),prepare(){throw Error('old exported painting requested');}},MareNewIslandArt:{prepare(){}},MareWorldDepth:{regions(){}}};
    const preload=gameFunction('prepareRegion',scope);preload(id);assert.equal(loads,0);assert.deepEqual(monsters,[]);
    scope.game.level=min;preload(id);assert(loads>0);assert.deepEqual(monsters,[type]);
  }
});

test('the new ground renders before export dispatch with the actual world clock and pause preference',()=>{
  for(const [id]of cases){
    const ctx=createCanvas(60,60).getContext('2d'),camera={x:10,y:20};
    const scope={ctx,camera,W:60,H:60,world:{time:12},activeMap:()=>({id}),ambientReduced:()=>true,
      MareThrillerLiving:{has:supports,ground(c,cam,w,h,t,paused){assert.equal(c,ctx);assert.equal(cam,camera);assert.equal(t,12);assert.equal(paused,true);c.fillStyle='#547a8c';c.fillRect(0,0,w,h);}},
      MareMapExports:{get:()=>({}),ground(){throw Error('historical ground rendered');}}};
    gameFunction('drawBackground',scope)();assert.deepEqual(Array.from(ctx.getImageData(30,30,1,1).data),[84,122,140,255]);
  }
});

test('the live foreground follows entities with the same frame clock and reduced-motion setting',()=>{
  for(const [id]of cases){
    const ctx=createCanvas(80,80).getContext('2d');
    const scope={ctx,W:80,H:80,game:{},scene:'preview',session:{},world:{time:27,hero:{},mobs:[],food:[],projectiles:[],fx:[]},
      camera:{x:0,y:0,begin:c=>c.save()},activeMap:()=>({id}),sharedLobbyPlayers:()=>[],MareSkypiea:{has:()=>false},ambientReduced:()=>true,ambientWeather:{draw(){}},
      drawEntityLayer(){ctx.fillStyle='#cc2233';ctx.fillRect(20,20,10,10);},
      MareThrillerLiving:{has:supports,foreground(c,cam,w,h,time,paused){assert.equal(time,27);assert.equal(paused,true);assert.equal(w,80);assert.equal(h,80);c.fillStyle='#669c98';c.fillRect(20,20,10,10);}}};
    for(const name of ['drawBackground','drawMapTravelMarkers','drawHuntWarnings','drawTalentFields','isGodValleyCombat','drawCombatVfx','drawDungeonChestLabel','drawRankB','drawExpansion','drawJiki','drawForegroundLayer'])scope[name]=()=>{};
    scope.drawSharedFruitEffects=gameFunction('drawSharedFruitEffects',scope);
    gameFunction('drawWorld',scope)();assert.deepEqual(Array.from(ctx.getImageData(25,25,1,1).data),[102,156,152,255]);
  }
});

test('both HTML entry points execute a complete live scene dependency chain for all four map IDs',()=>{
  const dependencies=new Set(['world-map-exports-data.js','marineford-map-data.js','late-archipelago-map-data.js','world-map-exports.js','late-archipelago-world.js','world-ambient-motion.js',...files]);
  for(const page of ['index.html','ui-preview.html']){
    const html=fs.readFileSync(path.join(ROOT,page),'utf8'),scripts=[...html.matchAll(/<script\b[^>]*src="([^"]+)"[^>]*>/g)].map(m=>m[1].split('?')[0]).filter(s=>dependencies.has(s));
    const context=vm.createContext({Image:class{constructor(){this.complete=true;this.naturalWidth=2048;this.naturalHeight=2048;}},URL});
    for(const script of scripts)vm.runInContext(fs.readFileSync(path.join(ROOT,script),'utf8'),context,{filename:script});
    assert.equal(context.MareThrillerLiving?.state(),'ready',page+' must initialize the new renderer');
    for(const [id]of cases)assert(context.MareThrillerLiving.has(id));
    assert(context.MareThrillerLiving.props().length>0,'objects are wired to the live renderer');
  }
});

test('the actual Pages builder exports every script required by the live scene',()=>{
  const program="import ast,json\np=ast.parse(open('tools/build_pages.py',encoding='utf8').read())\nnodes=[n for n in p.body if isinstance(n,(ast.Assign,ast.AugAssign)) and any(isinstance(x,ast.Name) and x.id in ('web_files','living_world_modules') for x in (n.targets if isinstance(n,ast.Assign) else [n.target]))]\nscope={}\nexec(compile(ast.Module(body=nodes,type_ignores=[]),'builder-exports','exec'),scope)\nprint(json.dumps(scope['web_files']))";
  const exported=JSON.parse(execFileSync(process.platform==='win32'?'python':'python3',['-c',program],{cwd:ROOT,encoding:'utf8'}));
  for(const file of files){assert(exported.includes(file),file+' must be packaged');assert(fs.statSync(path.join(ROOT,file)).isFile());}
});
