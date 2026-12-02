'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');

// UI/input contract only. The map, route finder, camera and admiral presentation
// are real modules; DOM/Canvas are small boundaries, not a browser substitute.
async function fixture(){
  const handlers={},elements=new Map(),draws=[],grounds=[];let frame,now=0;
  const context=new Proxy({drawImage(image,...args){draws.push({src:image.src,args});}}, {get:(o,key)=>key in o?o[key]:(()=>{})});
  const element=id=>{
    if(!elements.has(id))elements.set(id,{id,tagName:id==='destination'||id==='admiral'?'SELECT':'BUTTON',value:id==='destination'?'marineford-01':id==='admiral'?'akainu':'',hidden:false,textContent:'',
      classList:{add(){},remove(){}},setAttribute(){},addEventListener(name,fn){handlers[id+':'+name]=fn;},querySelector:()=>element('loading-title'),getContext:()=>context,focus(){}});
    return elements.get(id);
  };
  class ImageBoundary{constructor(){this.complete=true;this.naturalWidth=2048;}set src(value){this._src=value;queueMicrotask(()=>this.onload?.());}get src(){return this._src;}}
  const box={console,Promise,Image:ImageBoundary,URL,innerWidth:1366,innerHeight:768,devicePixelRatio:1,
    document:{hidden:false,currentScript:{src:'http://localhost/world-map-exports.js'},getElementById:element,addEventListener(name,fn){handlers['document:'+name]=fn;}},
    performance:{now:()=>now},matchMedia:()=>({matches:false,addEventListener(){}}),
    addEventListener(name,fn){handlers[name]=fn;},requestAnimationFrame(fn){frame=fn;},
    MareMarinefordLiving:{prepare:()=>Promise.resolve(),state:()=> 'ready',has:id=>/^marineford(?:-0[1-6])?$/.test(id),props:()=>[],ground(...args){grounds.push(args);},prop(){},foreground(){},snapshot:()=>({state:'ready'})}
  };
  vm.createContext(box);
  for(const file of ['world-map-exports-data.js','marineford-map-data.js','late-archipelago-map-data.js','world-map-exports.js','late-archipelago-world.js','world-system.js','weekly-admirals.js','weekly-admiral-art.js','prototypes/maps/dawn/assets/luffy/metadata.js','prototypes/maps/marineford/demo.js'])
    vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),box,{filename:file});
  await new Promise(resolve=>setImmediate(resolve));
  return {box,element,handlers,draws,grounds,snapshot:()=>JSON.parse(JSON.stringify(box.MarinefordPreview.snapshot())),
    tick(ms=50){now+=ms;frame(now);},select(id){element('destination').value=id;element('destination').onchange();}};
}

test('the preview selects six actual hunt wrappers and the weekly arena with their distinct travel contracts',async()=>{
  const f=await fixture();assert.equal(f.snapshot().ready,true);
  for(let i=1;i<=6;i++){
    const id='marineford-0'+i;f.select(id);const s=f.snapshot();
    assert.equal(s.mapId,id);assert.equal(s.mode,'hunt');assert.deepEqual(s.encounterIds,Array.from({length:6},(_,n)=>id+'-'+n));
    assert.deepEqual(s.returnPoint,{id:'return',x:1536,y:2112,radius:40});
    assert.deepEqual(s.safeZones,[{x:1536,y:1824,radius:160}]);assert.equal(s.boss,null);
  }
  f.select('marineford');const weekly=f.snapshot();
  assert.equal(weekly.mode,'weekly');assert.equal(weekly.returnPoint,null);assert.deepEqual(weekly.safeZones,[]);assert.deepEqual(weekly.encounterIds,[]);
  assert.deepEqual([weekly.boss.x,weekly.boss.y],[1536,1280]);assert.equal(f.element('admiral-choice').hidden,false);
  for(const id of ['aokiji','akainu','kizaru']){
    f.element('admiral').value=id;f.element('admiral').onchange();f.tick();
    const boss=f.snapshot().boss;assert.equal(boss.id,id);assert.equal(boss.height,f.box.MareWeeklyAdmirals.roster[id].height);
    assert.ok(f.draws.some(p=>p.src==='assets/weekly-boss/admirals/'+id+'/south-idle.webp'&&p.args[2]===384&&p.args[6]===192),'approved '+id+' idle uses the shipped presentation scale');
  }
});

test('preview controls follow real paths, keep keyboard movement after a button and reset routes on mode changes',async()=>{
  const f=await fixture();f.tick();const start=f.snapshot().player;
  f.element('follow').onclick();f.handlers.keydown({key:'w',target:f.element('follow'),preventDefault(){}});
  for(let i=0;i<10;i++)f.tick();f.handlers.keyup({key:'w'});
  assert.ok(f.snapshot().player.y<start.y-100);assert.equal(f.snapshot().walkable,true);assert.equal(f.snapshot().camera.zoom,1);
  f.element('plaza').onclick();assert.ok(f.snapshot().pathLength>0);f.select('marineford');assert.equal(f.snapshot().pathLength,0);
  const weeklyStart=f.snapshot().player;f.element('plaza').onclick();assert.deepEqual(f.snapshot().player,weeklyStart,'path command does not teleport');
  for(let i=0;i<100;i++)f.tick();
  const end=f.snapshot();assert.equal(end.pathLength,0);assert.ok(Math.hypot(end.player.x-1536,end.player.y-1460)<2);assert.equal(end.walkable,true);
  f.element('ambient').onclick();f.tick();assert.equal(f.grounds.at(-1)[5],true,'ambient pause reaches the renderer');
  f.select('marineford-02');assert.equal(f.element('admiral-choice').hidden,true);
  f.box.innerWidth=393;f.box.innerHeight=852;f.handlers.resize();
  assert.deepEqual([f.snapshot().camera.width,f.snapshot().camera.height,f.snapshot().camera.zoom],[393,852,1]);
});
