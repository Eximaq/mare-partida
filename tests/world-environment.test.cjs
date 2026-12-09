'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {createCanvas}=require('@napi-rs/canvas');
const implementation=require.resolve('../world-ambient-motion.js').replace('world-ambient-motion.js','world-environment.js');
const environment=fs.existsSync(implementation)?require(implementation):{};
const makeMap=(id='dawn',extra={})=>({id,width:960,height:720,spawn:{x:260,y:330},terrainWalkable:()=>true,colliders:[],...extra});
function instance(options={}){assert.equal(typeof environment.create,'function','shared world lighting is available');return environment.create({createCanvas,...options});}
function frame(e,map,camera={x:0,y:0},width=320,height=220){
  const c=createCanvas(width,height),ctx=c.getContext('2d');ctx.translate(-camera.x,-camera.y);
  e.ground(ctx,map,camera,width,height);e.lighting(ctx,map,camera,width,height);e.foreground(ctx,map,camera,width,height);return c;
}
const pixels=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;

// Catches missing family coverage or outdoor effects leaking into sealed rooms.
test('every current destination has an explicit environment and interiors exclude sunlight and weather',()=>{
  const e=instance(),catalog=require('../world-catalog.cjs').load();
  for(const map of [...Object.values(catalog.maps),makeMap('dressrosa-colosseum'),makeMap('kingdom-war-bastion')]){
    e.update(map,.016,{seconds:0});assert.notEqual(e.snapshot().profile,'unknown',map.id);
  }
  for(const id of ['impel-down','quest-dungeons']){
    const map=makeMap(id);e.update(map,.016,{seconds:0});
    assert.equal(e.conditions().cloud,0,id);assert.equal(e.conditions().rain,0,id);
    assert.equal(e.conditions().skyAt(200,200),false,id);
  }
});

// Catches moving optional texture work back onto the first visible frame.
test('optional masks wait for a visible frame and are reused across updates and map changes',()=>{
  let allocations=0;const e=instance({createCanvas:(w,h)=>{allocations++;return createCanvas(w,h);}}),map=makeMap();
  e.update(map,.016,{seconds:0});frame(e,map);assert.equal(allocations,0,'first frame owns no optional texture allocation');
  e.update(map,.016,{seconds:.016});frame(e,map);assert.ok(allocations>0&&allocations<=4);
  const prepared=allocations;for(let i=0;i<20;i++){e.update(map,.016,{seconds:.032+i*.016});frame(e,map);}
  e.update(makeMap('orange'),.016,{seconds:1});frame(e,makeMap('orange'));
  assert.equal(allocations,prepared,'textures must be shared across maps');assert.ok(e.snapshot().cachePixels<=131072);
});

// Catches optional graphics allocation preventing the playable scene from drawing.
test('a rejected optional canvas allocation degrades to tint without blocking the map',()=>{
  const e=instance({createCanvas:()=>{throw Error('canvas allocation unavailable');}}),map=makeMap();
  e.update(map,.016,{seconds:0});frame(e,map);e.update(map,.016,{seconds:.016});
  assert.doesNotThrow(()=>frame(e,map));assert.equal(e.snapshot().prepared,false);assert.equal(e.snapshot().cachePixels,0);
});

// Catches using screen coordinates or viewport dimensions for environmental motion.
test('cloud and light pixels remain anchored to the world when the camera moves',()=>{
  const e=instance(),map=makeMap();e.update(map,.016,{seconds:0});frame(e,map);e.update(map,.016,{seconds:.016});
  const a=frame(e,map,{x:0,y:0},420,240),b=frame(e,map,{x:100,y:0},320,240);
  assert.deepEqual(a.getContext('2d').getImageData(100,0,320,240).data,pixels(b));
  assert.ok(pixels(a).some((v,i)=>i%4===3&&v>0),'outdoors must receive visible lighting');
});

// Catches applying global sun/cloud passes through an indoor cutaway.
test('covered areas remain clear of outdoor lighting, including overlapping covers',()=>{
  const map=makeMap('dawn',{environment:{coveredAreas:[{x:40,y:40,w:130,h:110},{x:120,y:70,w:130,h:110}]}}),e=instance();
  e.update(map,.016,{seconds:0});frame(e,map);e.update(map,.016,{seconds:.016});
  const c=frame(e,map);for(const [x,y]of [[70,70],[140,90],[220,120]])assert.equal(c.getContext('2d').getImageData(x,y,1,1).data[3],0);
  assert.ok(pixels(c).some((v,i)=>i%4===3&&v>0));assert.equal(e.conditions().skyAt(140,90),false);
});

// Catches substituting approximate rectangles for Baratie's authored rooms.
test('Baratie uses its real dining and galley polygons while the foredeck stays outdoors',()=>{
  require('../baratie-map-data.js');const map=makeMap('baratie',{width:3072,height:2304}),e=instance();e.update(map,.016,{seconds:0});
  assert.equal(e.conditions().skyAt(2065,870),false,'galley');
  assert.equal(e.conditions().skyAt(1086,878),false,'dining room');
  assert.equal(e.conditions().skyAt(2662,1277),true,'open fighting deck');
});

// Catches a safe loading fallback becoming permanent after an optional module arrives.
test('Baratie starts sheltered and adopts its real covers when the layout becomes available',()=>{
  require('../baratie-map-data.js');const layout=global.MareBaratieLayout,exports=global.MareMapExportData;
  const map=makeMap('baratie',{width:3072,height:2304}),e=instance();
  try{
    global.MareBaratieLayout=null;global.MareMapExportData=null;e.update(map,0,{seconds:0});
    assert.equal(e.conditions().skyAt(2662,1277),false,'missing layout stays safe');
    global.MareBaratieLayout=layout;global.MareMapExportData=exports;e.update(map,.016,{seconds:.016});
    assert.equal(e.conditions().skyAt(2662,1277),true,'open deck becomes available');
    assert.equal(e.conditions().skyAt(2065,870),false,'galley remains sheltered');
  }finally{global.MareBaratieLayout=layout;global.MareMapExportData=exports;}
});

// Catches wind permanently carrying every cloud out of the world during a long idle session.
test('cloud coverage keeps circulating through the world after hours of idle play',()=>{
  const e=instance(),map=makeMap();e.update(map,0,{seconds:0});frame(e,map);frame(e,map);
  for(let i=1;i<=72000;i++)e.update(map,.1,{seconds:i*.1});
  frame(e,map,{x:-100,y:-100},1160,920);assert.ok(e.snapshot().cloudDraws>0,'clouds remain in the world after two hours');
});

// Catches treating every blocked cell, pier or inland void as a fish habitat.
test('water queries use authored coast geometry and reject piers and unknown terrain',()=>{
  require('../prototypes/maps/dawn/map-data.js');const e=instance(),map=makeMap('dawn',{width:3072,height:2304});e.update(map,.016,{seconds:0});
  assert.equal(typeof e.conditions().waterAt,'function');
  assert.equal(e.conditions().waterAt(2400,2200),true,'sea east of the pier');
  assert.equal(e.conditions().waterAt(1500,2000),false,'wooden pier');
  assert.equal(e.conditions().waterAt(1000,1000),false,'village');
  assert.equal(e.conditions().waterAt(-1,2000),false,'outside world');
  e.update(makeMap('alabasta',{terrainWalkable:()=>false}),.016,{seconds:.016});assert.equal(e.conditions().waterAt(400,400),false,'blocked desert is not water');
});

// Catches hidden/reduced motion advancing the cycle or catching up after resume.
test('pause, hidden tabs and reduced motion freeze the environment without a resume jump',()=>{
  for(const flag of ['paused','hidden','reduced']){
    const map=makeMap(),e=instance();e.update(map,.016,{seconds:10});frame(e,map);e.update(map,.016,{seconds:10.016});
    const before=pixels(frame(e,map)),time=e.conditions().time;
    e.update(map,30,{seconds:40,[flag]:true});assert.equal(e.conditions().time,time);assert.deepEqual(pixels(frame(e,map)),before,flag);
    e.update(map,.016,{seconds:40.016});assert.equal(e.conditions().time,time,'resume preserves the pose');
    e.update(map,.016,{seconds:40.032});assert.ok(e.conditions().time>time&&e.conditions().time-time<.02);
  }
});

// Catches runaway decorative density under online load or persistence mutations.
test('crowds and sustained slow frames lower a bounded budget without mutating the map',()=>{
  const map=makeMap(),saved=JSON.stringify(map),e=instance();e.update(map,.016,{seconds:0});const conditions=e.conditions(),full=conditions.density;
  for(let i=0;i<70;i++)e.update(map,.04,{seconds:i*.04,frameMs:40,actorCount:90,combat:true});
  assert.equal(e.conditions(),conditions,'consumers share a persistent object');assert.ok(conditions.density<full&&conditions.density>=.15);
  frame(e,map);assert.ok(e.snapshot().cloudDraws<=3&&e.snapshot().lightDraws<=6&&e.snapshot().splashDraws<=8);
  assert.equal(JSON.stringify(map),saved);
});

// Catches static grading, overly dark nights and lore-incompatible weather in Enies.
test('daylight changes gradually while readable nights and Enies permanent daylight remain bounded',()=>{
  const day=instance(),night=instance(),enies=instance();day.update(makeMap(),0,{seconds:0});night.update(makeMap(),0,{seconds:720});
  assert.ok(day.conditions().daylight>night.conditions().daylight);assert.ok(night.conditions().daylight>=.35);
  enies.update(makeMap('enies-lobby-03'),0,{seconds:720});assert.ok(enies.conditions().daylight>.9);assert.equal(enies.conditions().rain,0);
  const old=day.conditions().daylight;day.update(makeMap(),.016,{seconds:.016});assert.ok(Math.abs(day.conditions().daylight-old)<.001);
});

// Catches NaN pollution entering canvas calls from a restored or changing viewport.
test('invalid timing and viewports cannot poison persistent environmental state',()=>{
  const e=instance(),map=makeMap();e.update(map,NaN,{seconds:Infinity,frameMs:NaN,width:0,height:Infinity});
  for(const key of ['time','windX','windY','windStrength','daylight','density','rain','cloud'])assert.ok(Number.isFinite(e.conditions()[key]),key);
  const c=createCanvas(80,80),ctx=c.getContext('2d');assert.doesNotThrow(()=>e.lighting(ctx,map,{x:NaN,y:0},80,80));assert.ok(pixels(c).every(v=>v===0));
});
