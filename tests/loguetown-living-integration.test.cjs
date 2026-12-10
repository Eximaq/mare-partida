'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {execFileSync}=require('node:child_process');
const {createCanvas}=require('@napi-rs/canvas');
const ROOT=path.resolve(__dirname,'..');
const depthSource=fs.readFileSync(path.join(ROOT,'world-depth.js'),'utf8');
const gameSource=fs.readFileSync(path.join(ROOT,'game.js'),'utf8');
function gameFunction(name,scope){
  scope.MareChroniclesWorld = require('../chronicles-world.js');
  if (name === 'drawWorld') {
    // Preview has no online encounter, floating player labels or ambient actors.
    scope.ONLINE_GAME = null;
    scope.MareMapPlayerHud = {beginFrame(){},flush(){}};
    scope.livingWorld = {ground(){},lighting(){},foreground(){}};
  }
  const start=gameSource.indexOf('  function '+name+'(');
  assert(start>=0,name+' is available in the real game');
  const end=gameSource.indexOf('\n  }',start)+4;
  return vm.runInNewContext('('+gameSource.slice(start,end)+')',scope);
}
function depthContext(){
  const original={spriteMode:'painted',props:[{id:'old',x:0,y:0,w:20,h:30,base:30}]};
  const objects=[{id:'facade',kind:'shop',type:'loguetown-living',mapId:'loguetown',x:20,y:20,w:20,h:30,base:50,tall:true}];
  let visualState='loading';
  const context=vm.createContext({
    MareMapExports:{get:()=>original},
    MareWorld:{occluded:(actor,props)=>props[0].id==='front'},
    MareLoguetown:{drawProp(){throw new Error('legacy painting must not draw');}},
    MareArlong:{drawProp(ctx,p){ctx.fillStyle='#dc521d';ctx.fillRect(p.x,p.y,p.w,p.h);return true;}},
    MareLoguetownLiving:{props:()=>objects,state:()=>visualState,drawProp(ctx,p){ctx.fillStyle='#53917b';ctx.fillRect(p.x,p.y,p.w,p.h);return true;}},
    document:{createElement:()=>createCanvas(1,1)}
  });
  vm.runInContext(depthSource,context);
  return {context,depth:context.MareWorldDepth,original,objects,setState:s=>visualState=s};
}
test('Loguetown draws independent objects even with no nearby actor and leaves the physics source untouched',()=>{
  const {depth,original}=depthContext(),before=JSON.stringify(original);
  const props=depth.regions('loguetown');assert.equal(props.length,1);assert.equal(props[0].id,'facade');
  const ctx=createCanvas(80,80).getContext('2d');
  assert.equal(depth.draw(ctx,props[0],[]),true);
  assert.equal(ctx.getImageData(30,30,1,1).data[3],255);
  assert.equal(JSON.stringify(original),before);
});
test('other painted maps preserve their actor-dependent overlay behavior',()=>{
  const {depth}=depthContext(),p=depth.regions('arlong')[0],ctx=createCanvas(80,80).getContext('2d');
  assert.equal(p.type,'arlong');
  assert.equal(depth.draw(ctx,p,[]),false);
  assert.equal(ctx.getImageData(10,10,1,1).data[3],0);
  p.id='front';assert.equal(depth.draw(ctx,p,[{x:10,y:5}]),true);
  assert.equal(ctx.getImageData(10,10,1,1).data[3],255);
});
test('depth readiness follows the original atlas loading state rather than a vacuous empty image cache',()=>{
  const {depth,setState}=depthContext();
  assert.equal(depth.state('loguetown'),'loading');
  setState('failed');assert.equal(depth.state('loguetown'),'failed');
  setState('ready');assert.equal(depth.state('loguetown'),'ready');
});
test('the silhouette cover includes only modular objects actually in front of the player',()=>{
  const {depth}=depthContext(),ctx=createCanvas(100,100).getContext('2d');
  const props=[
    {id:'rear',type:'loguetown-living',x:35,y:30,w:10,h:35,base:20},
    {id:'front',type:'loguetown-living',x:55,y:30,w:10,h:35,base:80}
  ];
  depth.silhouette(ctx,{x:50,y:65},c=>{c.fillStyle='#d84d2b';c.fillRect(32,30,36,35);},{height:40,width:60,alpha:1,occluders:props});
  assert.equal(ctx.getImageData(38,40,1,1).data[3],0,'a rear building does not generate a foreground silhouette');
  assert.equal(ctx.getImageData(58,40,1,1).data[3],255);
});
test('the game prepares and gates Loguetown exclusively on its original modular atlases',()=>{
  let state='loading',prepared=0;
  const scope={mapKey:()=> 'loguetown',MareLoguetownLiving:{prepare(){prepared++;},state:()=>state},
    MareMapExports:{get:()=>({}),prepare(){throw new Error('old painting requested');}}};
  const read=gameFunction('mapImageState',scope);
  assert.equal(read(),'loading');state='failed';assert.equal(read(),'failed');state='ready';assert.equal(read(),'ready');
  assert.equal(prepared,3);
});
test('region preloading preserves guards but does not preload the retired Loguetown painting',()=>{
  const monsters=[];let loaded=false;
  const scope={zones:{loguetown:{min:36}},game:{level:40},MareLoguetownLiving:{prepare(){loaded=true;}},
    MareLateArchipelago:{has:()=>false},MareEniesLobby:{has:()=>false},MareSkypiea:{has:()=>false},
    MareMapExports:{get:()=>({}),prepare(){throw new Error('old painting requested');}},
    MareNewIslandArt:{prepare:type=>monsters.push(type)},MareWorldDepth:{regions(){}}};
  gameFunction('prepareRegion',scope)('loguetown');
  assert.equal(loaded,true);assert.deepEqual(monsters,['marinheiro']);
});
test('the game draws new ground before legacy dispatch and supplies its shared clock and motion preference',()=>{
  const canvas=createCanvas(60,60),ctx=canvas.getContext('2d'),camera={x:0,y:0};
  const scope={ctx,camera,W:60,H:60,world:{time:12},activeMap:()=>({id:'loguetown'}),ambientReduced:()=>true,
    MareLoguetownLiving:{ground(c,cam,w,h,t,paused){assert.equal(c,ctx);assert.equal(cam,camera);assert.equal(t,12);assert.equal(paused,true);c.fillStyle='#67837b';c.fillRect(0,0,w,h);}},
    MareMapExports:{get:()=>({}),ground(){throw new Error('legacy ground rendered');}}};
  gameFunction('drawBackground',scope)();
  assert.equal(ctx.getImageData(30,30,1,1).data[3],255);
});

test('Loguetown foreground runs after world entities with the same frame time and pause preference',()=>{
  const ctx=createCanvas(80,80).getContext('2d');
  const scope={ctx,W:80,H:80,game:{},scene:'preview',session:{},world:{time:27,hero:{},mobs:[],food:[],projectiles:[],fx:[]},
    camera:{x:0,y:0,begin:c=>c.save()},activeMap:()=>({id:'loguetown'}),sharedLobbyPlayers:()=>[],
    MareSkypiea:{has:()=>false},ambientReduced:()=>true,ambientWeather:{draw(){}},
    drawEntityLayer(){ctx.fillStyle='#cc2233';ctx.fillRect(20,20,10,10);},
    MareLoguetownLiving:{foreground(c,cam,w,h,time,paused){
      assert.equal(time,27);assert.equal(paused,true);assert.equal(w,80);assert.equal(h,80);
      c.fillStyle='#339966';c.fillRect(20,20,10,10);
    }}
  };
  for(const name of ['drawBackground','drawMapTravelMarkers','drawHuntWarnings','drawTalentFields','isGodValleyCombat','drawCombatVfx',
    'drawDungeonChestLabel','drawRankB','drawExpansion','drawJiki','drawForegroundLayer'])scope[name]=()=>{};
  scope.drawSharedFruitEffects=gameFunction('drawSharedFruitEffects',scope);
  gameFunction('drawWorld',scope)();
  assert.deepEqual(Array.from(ctx.getImageData(25,25,1,1).data),[51,153,102,255]);
});

test('both page entry points execute the Loguetown dependencies before creating the live runtime',()=>{
  const dependencies=new Set(['world-map-exports-data.js','loguetown-map-data.js','world-ambient-motion.js',
    'loguetown-living-data.js','loguetown-living-objects.js','loguetown-living-terrain.js','loguetown-living-world.js']);
  for(const page of ['index.html','ui-preview.html']){
    const html=fs.readFileSync(path.join(ROOT,page),'utf8');
    const scripts=[...html.matchAll(/<script\b[^>]*src="([^"]+)"[^>]*>/g)].map(m=>m[1].split('?')[0]).filter(s=>dependencies.has(s));
    const context=vm.createContext({Image:class{constructor(){this.complete=true;this.naturalWidth=1536;this.naturalHeight=1536;}},URL});
    for(const script of scripts)vm.runInContext(fs.readFileSync(path.join(ROOT,script),'utf8'),context,{filename:script});
    assert.equal(context.MareLoguetownLiving?.state(),'ready',page+' must load all runtime dependencies in working order');
    assert(context.MareLoguetownLiving.props().length>20);
  }
});

test('the Pages builder exports all live modules used by each game entry point',()=>{
  // Execute the actual builder list declarations without triggering its full release materialization.
  const script=`import ast,json\np=ast.parse(open('tools/build_pages.py',encoding='utf8').read())\nnodes=[n for n in p.body if isinstance(n,(ast.Assign,ast.AugAssign)) and any(isinstance(x,ast.Name) and x.id in ('web_files','living_world_modules') for x in (n.targets if isinstance(n,ast.Assign) else [n.target]))]\nscope={}\nexec(compile(ast.Module(body=nodes,type_ignores=[]),'builder-exports','exec'),scope)\nprint(json.dumps(scope['web_files']))`;
  const exports=JSON.parse(execFileSync('python',['-c',script],{cwd:ROOT,encoding:'utf8'}));
  const liveModules=['loguetown-living-data.js','loguetown-living-objects.js','loguetown-living-terrain.js','loguetown-living-world.js'];
  for(const name of liveModules){assert(exports.includes(name),name+' must be copied and versioned by the builder');assert(fs.statSync(path.join(ROOT,name)).isFile());}
});
