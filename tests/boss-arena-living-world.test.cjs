'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createCanvas,Image}=require('@napi-rs/canvas');
const motion=require('../world-ambient-motion.js');
const rendererFile=path.resolve(__dirname,'../boss-arena-living.js');
const pixels=c=>Buffer.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data);
function fixture(fail=false,embedded=false){
  assert(fs.existsSync(rendererFile),'Boss living renderer must be implemented');
  // Real image decode and Canvas drawing; controlled terrain isolates renderer masking.
  const atlas=createCanvas(128,128),a=atlas.getContext('2d');
  a.fillStyle='#7b6751';a.fillRect(0,0,128,128);a.fillStyle='#9e3731';a.fillRect(64,4,56,116);a.fillStyle='#c7bb90';a.fillRect(64,4,56,5);
  const source=atlas.toDataURL('image/png');
  const D={width:320,height:240,assets:{architecture:source,props:source,materials:fail?'/no-such-boss-arena-test-image.png':source},
    atlas:{brazier:{sheet:'props',rect:[0,0,64,128]},banner:{sheet:'props',rect:[64,0,64,128]}},
    walkableAreas:[[{x:80,y:60},{x:240,y:60},{x:240,y:220},{x:80,y:220}]],
    objects:[{id:'original-brazier',sourceId:'original-brazier',kind:'brazier',x:90,y:70,w:30,h:60,base:130,ground:{x:98,y:120,w:14,h:10},feet:[{x:98,y:120,w:14,h:10}],fire:{x:.5,y:.18,w:14,h:25}},
      {id:'banner',kind:'banner',x:145,y:66,w:30,h:64,base:130,feet:[],clothRegions:[{x:0,y:.08,w:1,h:.92,anchor:'top',amplitude:3}]},
      {id:'far-banner',kind:'banner',x:280,y:100,w:30,h:64,base:164,feet:[]}],
    dustZones:[{id:'rim-dust',x:90,y:190,w:140,h:20,count:4}],mistZones:[{id:'sea-mist',x:3,y:130,w:60,h:60}]};
  D.byId=Object.fromEntries(D.objects.map(p=>[p.id,p]));
  const embeddedAssets=embedded?Object.fromEntries(Object.keys(D.assets).map(key=>[key,source])):undefined;
  if(embedded)D.assets=Object.fromEntries(Object.keys(D.assets).map(key=>[key,'/unavailable-export-'+key+'.png']));
  let builds=0;
  const terrain={build(data,images,make){
    if(++builds>1)throw new Error('terrain rebuilt while rendering');
    const ground=make(data.width,data.height),g=ground.getContext('2d');g.fillStyle='#164e69';g.fillRect(0,0,320,240);g.fillStyle='#b79e76';g.fillRect(80,60,160,160);
    const water=make(320,240),w=water.getContext('2d');w.fillStyle='#165974';w.fillRect(0,0,320,240);w.clearRect(80,60,160,160);
    const waterMask=make(320,240),m=waterMask.getContext('2d');m.fillStyle='#fff';m.fillRect(0,0,320,240);m.clearRect(80,60,160,160);
    return{ground,water,waterMask,shore:{segments:[{ax:80,ay:60,bx:80,by:220,nx:-1,ny:0},{ax:240,ay:60,bx:240,by:220,nx:1,ny:0}]}};
  }};
  const document={hidden:false,currentScript:null,createElement:tag=>{assert.equal(tag,'canvas');return createCanvas(1,1);}};
  if(embedded)document.currentScript={src:'https://example.invalid/export/boss-arena-living.js'};
  const context=vm.createContext({console,Image,URL,document,BOSS_ARENA_EMBEDDED_ASSETS:embeddedAssets,MareAmbientMotion:motion,MareBossArenaLivingData:D,MareBossArenaLivingTerrain:terrain});
  vm.runInContext(fs.readFileSync(rendererFile,'utf8'),context,{filename:rendererFile});
  return{api:context.MareBossArenaLiving,D,document,builds:()=>builds};
}
function draw(api,t,paused=false){const c=createCanvas(320,240),ctx=c.getContext('2d'),camera={x:0,y:0,width:320,height:240};assert.equal(api.ground(ctx,camera,320,240,t,paused),true);for(const p of api.props())api.prop(ctx,p,t,paused);api.foreground(ctx,camera,320,240,t,paused);return pixels(c);}

test('prepare loads once and keeps authored physical data unchanged through real rendering',async()=>{
  const {api,D,builds}=fixture(),before=JSON.stringify(D.objects),p=api.prepare();
  assert.equal(api.prepare(),p,'one preparation promise');await p;assert.equal(api.state(),'ready');
  assert.equal(api.props().length,3);draw(api,2);draw(api,3);
  assert.equal(builds(),1,'cached terrain is reused by every frame');assert.equal(JSON.stringify(D.objects),before,'rendering never edits physical bases or original IDs');
});

test('one shared seconds clock freezes every layer and resumes without recovering the paused gap',async()=>{
  const {api,document}=fixture();await api.prepare();const a=draw(api,2),b=draw(api,4);
  assert.notDeepEqual(a,b,'fire, cloth and sea animate');
  assert.deepEqual(draw(api,40,true),b,'pause retains last pose');assert.deepEqual(draw(api,90,true),b);
  assert.deepEqual(draw(api,100,false),b,'resume does not jump');const c=draw(api,101,false);assert.notDeepEqual(c,b);
  document.hidden=true;assert.deepEqual(draw(api,130,false),c,'hidden document also pauses');
  document.hidden=false;assert.deepEqual(draw(api,160,false),c);assert.notDeepEqual(draw(api,161,false),c);
});

test('sea motion stays on water and visible objects are culled by the current camera',async()=>{
  const {api,D}=fixture();await api.prepare();
  function ground(t){const c=createCanvas(320,240);api.ground(c.getContext('2d'),{x:0,y:0,width:320,height:240},320,240,t,false);return c;}
  const a=ground(2),b=ground(4),floor=c=>Buffer.from(c.getContext('2d').getImageData(85,65,150,150).data);
  assert.deepEqual(floor(a),floor(b),'moving water never overwrites arena floor');assert.notDeepEqual(pixels(a),pixels(b),'sea really changes');
  const small=createCanvas(160,120);api.ground(small.getContext('2d'),{x:0,y:0,width:160,height:120},160,120,4,false);
  assert.equal(api.prop(small.getContext('2d'),D.objects[2],4,false),false,'offscreen banner is skipped');
});

test('failed assets reject preparation and never render a partial arena',async()=>{
  const {api}=fixture(true);await assert.rejects(api.prepare());assert.equal(api.state(),'failed');
  const c=createCanvas(160,120);assert.equal(api.ground(c.getContext('2d'),{x:0,y:0},160,120,0,false),false);assert(!pixels(c).some(Boolean));
});

test('standalone export decodes its embedded atlas without requesting runtime asset paths',async()=>{
  const {api}=fixture(false,true);await api.prepare();assert.equal(api.state(),'ready');
  assert(draw(api,3).some(Boolean),'the embedded export paints the same real renderer');
});

test('only the cloth moves while its rigid top attachment remains at the same pixels',async()=>{
  const {api,D}=fixture();await api.prepare();
  function banner(t){
    const c=createCanvas(320,240),ctx=c.getContext('2d');
    api.ground(ctx,{x:0,y:0,width:320,height:240},320,240,t,false);ctx.clearRect(0,0,320,240);api.prop(ctx,D.objects[1],t,false);return c;
  }
  const a=banner(2),b=banner(4),top=c=>Buffer.from(c.getContext('2d').getImageData(145,66,30,4).data);
  assert.deepEqual(top(a),top(b),'stationary gold attachment retains its position');
  assert.notDeepEqual(pixels(a),pixels(b),'the hanging fabric still deforms');
});
