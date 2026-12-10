'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {spawnSync}=require('node:child_process');
const {navigationSignature}=require('./helpers/navigation-contract.cjs');
const root=path.resolve(__dirname,'..'),read=file=>fs.readFileSync(path.join(root,file),'utf8');
const scripts=['alubarna-living-data.js','alubarna-living-terrain.js','alubarna-living-world.js'];
const specs=[['alubarna-01',50,55,'puppu',53],['alubarna-02',55,60,'valentine',58],
  ['alubarna-03',60,65,'merry',63],['alubarna-04',65,70,'doublefinger',68],['alubarna-05',70,75,'mr1',75]];

test('Alubarna keeps its authoritative navigation signature and accepts the preceding combat release',()=>{
  // Recorded from the approved navigation at 7eca6cc, before East Blue changed.
  // A change to another island must not invalidate this region's regression.
  const expectedNavigation={
    'alubarna-01':'3b0107e87689a63ae08e325126bf8f25a29c2f2787dba136b519ac180c8ca8f0',
    'alubarna-02':'c140fd6b8851435a6954638d643bca983a62ad886643413503abf0b36f29adfb',
    'alubarna-03':'c5f2c3baa0d51ccbdf5f319bf7d452d0ccdc18f61589263a2bc8fa142166d73f',
    'alubarna-04':'72b13123a296533cda7200417de98ebb0131594be4ed7df3d3acd3d48c73d4fa',
    'alubarna-05':'683197fb86d0f104ea19b2493d376be06c3b521f48209d94a53d1dbd61bcce32'
  };
  const catalog=require('../world-catalog.cjs').load();
  for(const [id,signature]of Object.entries(expectedNavigation))
    assert.equal(navigationSignature(catalog.maps[id]),signature,id+' retains its authoritative floor, colliders and anchors');
  const battle=require('../world-battle.cjs');
  const saved={area:'alubarna-01',rulesHash:'32369c4e9fa8c20614816be05d8f9f95a7f17d896b565691a82699389b85b318',mobs:[],cooldowns:[3.5,8.25]};
  const expected={...structuredClone(saved),rulesHash:battle.rulesHash};
  battle.upgradeBalance(saved);
  assert.deepEqual(saved,expected);
});

test('all five destinations retain their access, fifty stable encounters and reachable arrival/return',()=>{
  const W=require('../world-catalog.cjs').load(),A=require('../archipelago.js');
  const H=require('../hunt-system.js'),B=require('../monster-behavior.js'),E=require('../world-map-exports.js');
  const sectors=['entrada','mercado','praca','bairro','palacio'],ids=new Set();
  for(const [id,min,max,type,level]of specs){
    const map=W.maps[id],source=E.get(id),nav=W.navigation(id);
    assert.deepEqual([map.width,map.height,map.navigationCell],[3072,2304,16]);
    assert.deepEqual([map.spawn.x,map.spawn.y,map.returnPoint.x,map.returnPoint.y,map.returnPoint.radius],[1536,1536,1536,2112,48]);
    assert(A.canTravel(id,min));assert.equal(A.canTravel(id,min-1),false);assert.deepEqual(A.get(id).recommended,[min,max]);
    assert.deepEqual(H.get(id).sectors.map(s=>s.id),sectors);
    const slots=B.slots(id);
    assert.equal(slots.length,10);
    assert.deepEqual(slots.map(s=>s.id),sectors.flatMap((sector,i)=>[`${id}-${sector}-${i*2}`,`${id}-${sector}-${i*2+1}`]));
    for(const slot of slots){ids.add(slot.id);assert.equal(slot.type,type);assert.equal(H.profile(id,slot.sector,type,.5).level,level);}
    for(const goal of [map.returnPoint,...source.districts,...slots]){
      assert(nav.walkable(goal.x,goal.y),id+' '+goal.id+' remains on floor');
      assert(nav.path(map.spawn,goal).length,id+' '+goal.id+' remains connected');
    }
  }
  assert.equal(ids.size,50);
});

test('both browser entries load the living renderer after its dependencies and publish its modules',()=>{
  for(const entry of ['index.html','ui-preview.html']){
    const sources=[...read(entry).matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/g)].map(m=>m[1].split('?')[0]);
    for(const file of scripts)assert.equal(sources.filter(s=>s===file).length,1,entry+' must load '+file+' once');
    const order=['alubarna-city-map-data.js','world-ambient-motion.js',...scripts,'game.js'];
    for(let i=1;i<order.length;i++)assert(sources.indexOf(order[i])>sources.indexOf(order[i-1]),entry+' dependency order: '+order[i]);
  }
  // Evaluate the build's literal module lists without running destructive dist setup.
  const python=spawnSync('python',['-c',
    'import ast,json,sys\nt=ast.parse(open(sys.argv[1],encoding="utf-8").read()); out=[]\nfor n in t.body:\n if isinstance(n,ast.Assign) and any(isinstance(x,ast.Name) and x.id=="web_files" for x in n.targets): out=ast.literal_eval(n.value)\n elif isinstance(n,ast.AugAssign) and isinstance(n.target,ast.Name) and n.target.id=="web_files" and isinstance(n.value,ast.List): out+=[v.value for v in n.value.elts if isinstance(v,ast.Constant)]\nprint(json.dumps(out))',
    path.join(root,'tools/build_pages.py')],{encoding:'utf8'});
  assert.equal(python.status,0,python.stderr);
  const published=JSON.parse(python.stdout);for(const file of scripts)assert(published.includes(file),'Pages must copy '+file);
});

// Execute the real dispatch functions, with only the Canvas/renderer boundary isolated.
// This catches routing to the old painted scene, missing depth objects, or lost clocks.
function gameFunction(name){
  const source=read('game.js'),start=source.indexOf('  function '+name+'(');
  assert(start>=0,'game function '+name+' exists');
  const tail=source.slice(start),end=tail.search(/\n  }(?=\r?\n)/);
  assert(end>=0,'game function '+name+' has a complete body');
  return tail.slice(0,end+4).trim();
}
function invoke(name,scope,args=[]){return vm.runInNewContext('('+gameFunction(name)+')',scope,{filename:'game.js:'+name})(...args);}
function fixture(id){
  require('../world-system.js');
  const trace=[],ctx={save(){},restore(){},fillRect(){},drawImage(){}},camera={x:50,y:60,begin(){}};
  const objects=[{id:'near',x:0,y:210,w:100,h:100,base:300},{id:'far',x:0,y:10,w:100,h:100,base:100}];
  const living={prepare(){trace.push(['prepare']);return Promise.resolve();},state(){return 'ready';},props(){return objects;},
    ground(c,view,w,h,t,reduced){trace.push(['ground',c===ctx,view===camera,w,h,t,reduced]);return true;},
    prop(c,p,t,reduced){trace.push(['prop',p.id,t,reduced]);return true;},
    foreground(c,view,w,h,t,reduced){trace.push(['foreground',c===ctx,view===camera,w,h,t,reduced]);return true;}};
  const no=()=>{},off={has:()=>false};
  const scope={ctx,camera,W:1000,H:700,world:{time:12.5,hero:{x:50,y:200},mobs:[],food:[],projectiles:[],fx:[]},
    game:{level:100},session:{respawn:0},scene:'audit',activeMap:()=>({id}),mapKey:()=>id,ambientReduced:()=>true,
    // Pet projection is covered by pet-game-integration; this scene has no equipped pets.
    document:{hidden:false},petScene:{actors:()=>[],draw:no},worldPetOwners:()=>[],
    MareAlubarnaLiving:living,MareMapExports:{get:()=>({}),ground(){trace.push(['old-ground']);},prepare(){trace.push(['old-prepare']);return {complete:true,naturalWidth:1448};}},
    MareWorldDepth:{regions:()=>[],state:()=> 'ready',draw:no,silhouette(){trace.push(['old-silhouette']);}},
    MareAlubarnaCity:{state:()=> 'ready'},MareAlubarna:{worlds:{}},MareLateArchipelago:off,MareEniesLobby:off,MareSkypiea:off,MareChroniclesWorld:require('../chronicles-world.js'),
    zones:Object.fromEntries(specs.map(([key,min])=>[key,{min}])),MareWorld:{sortDepth:globalThis.MareWorld.sortDepth,occluded:()=>true},
    combatVisualHeight:()=>96,combatActorHeight:()=>96,hoyaActive:()=>false,dungeonRun:null,ONLINE_GAME:null,
    drawHeroLayer(){trace.push(['hero']);},drawLobbyHarborSilhouette(renderer,regions){trace.push(['silhouette',renderer===living,regions.length]);},
    playerMapHudBox:()=>({nameY:0}),getDerived:()=>({maxHP:100,maxEnergy:100}),MareMapPlayerHud:{draw:no,beginFrame:no,flush:no},livingWorld:{conditions:()=>null,actors:()=>[],ground:no,lighting:no,foreground:no},mapPlayerIdentity:no,crewIdentity:null,
    sharedLobbyPlayers:()=>[],drawBackground:no,drawMapTravelMarkers:no,drawHuntWarnings:no,drawTalentFields:no,
    isGodValleyCombat:()=>false,drawCombatVfx:no,drawEntityLayer:no,drawDungeonChestLabel:no,drawRankB:no,drawExpansion:no,drawJiki:no,drawForegroundLayer:no,
    ambientWeather:{draw:no},npcs:[]};
  scope.drawSharedFruitEffects=vm.runInNewContext('('+gameFunction('drawSharedFruitEffects')+')',scope);
  return {scope,trace,living};
}

test('entry and ground rendering select the new presentation for every Alubarna destination',()=>{
  for(const [id]of specs){
    const {scope,trace}=fixture(id);
    invoke('prepareRegion',scope,[id]);assert(trace.some(e=>e[0]==='prepare'),id+' preloads the living scene');
    assert.equal(trace.some(e=>e[0]==='old-prepare'),false,id+' does not require the old painting');
    trace.length=0;invoke('drawBackground',scope);
    assert.deepEqual(trace,[['ground',true,true,1000,700,12.5,true]],id+' draws modular ground with seconds and motion preference');
  }
});

test('loading waits for all living layers and reports their failure instead of ready legacy art',()=>{
  for(const [id]of specs)for(const expected of ['loading','failed','ready']){
    const {scope,living}=fixture(id);living.state=()=>expected;
    assert.equal(invoke('mapImageState',scope),expected,id+' '+expected);
  }
});

test('objects render on both sides of the hero and the hero silhouette uses the new scene',()=>{
  for(const [id]of specs){
    const {scope,trace}=fixture(id);invoke('drawEntityLayer',scope,[[]]);
    assert.deepEqual(trace,[['prop','far',12.5,true],['hero'],['prop','near',12.5,true]],id+' respects foot depth');
    trace.length=0;invoke('drawForegroundLayer',scope,[[]]);
    assert.deepEqual(trace,[['silhouette',true,2]],id+' uses living silhouettes');
  }
});

test('the world frame draws ambient foreground after the scene with the same clock and preference',()=>{
  for(const [id]of specs){const {scope,trace}=fixture(id);invoke('drawWorld',scope);
    assert.deepEqual(trace,[['foreground',true,true,1000,700,12.5,true]],id+' draws ambient foreground');}
});
