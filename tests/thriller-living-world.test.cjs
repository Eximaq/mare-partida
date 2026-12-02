'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {createCanvas}=require('@napi-rs/canvas');
const ambient=require('../world-ambient-motion.js');
const file=path.join(__dirname,'../thriller-living-world.js');
const moduleUnderTest=fs.existsSync(file)?require(file):{};
function make(options={}){
  assert.equal(typeof moduleUnderTest.create,'function','the modular runtime must create independent renderers');
  return moduleUnderTest.create(options);
}
function fixture(){
  const sprite=createCanvas(80,100),s=sprite.getContext('2d');
  s.fillStyle='#5c4935';s.fillRect(18,35,4,65);
  s.fillStyle='#438c55';s.beginPath();s.ellipse(20,31,17,29,0,0,Math.PI*2);s.fill();
  s.fillStyle='#dbb18a';s.fillRect(45,15,30,85);
  return {
    images:{objects:sprite,materials:createCanvas(2,2)},ambient,createCanvas,
    data:{width:200,height:160,sheets:{materials:'exclusive-materials.png'},coastSegments:[{ax:100,ay:0,bx:100,by:160,nx:1,ny:0}]},
    objectData:{sheets:{objects:'exclusive-objects.png'},atlas:{tree:{sheet:'objects',rect:[0,0,40,100]},house:{sheet:'objects',rect:[40,0,40,100]}},objects:[
      {id:'house',kind:'house',x:50,y:15,w:40,h:100,base:115},
      {id:'tree',kind:'tree',x:10,y:10,w:40,h:100,base:110,animation:'foliage'}
    ]},
    // A tiny authored map fixture isolates the renderer boundary from production geography.
    terrainFactory:{create(){return {
      draw(ctx){ctx.fillStyle='#8a997c';ctx.fillRect(0,0,100,160);ctx.fillStyle='#216a79';ctx.fillRect(100,0,100,160);},
      clipWater(ctx){ctx.beginPath();ctx.rect(100,0,100,160);ctx.clip();},
      isWater(x,y){return x>=100&&x<200&&y>=0&&y<160;}
    };}}
  };
}
const camera={x:0,y:0,width:200,height:160};
function render(runtime,time,{ground=true,props=true}={}){
  const canvas=createCanvas(200,160),ctx=canvas.getContext('2d');
  if(ground)runtime.ground(ctx,camera,200,160,time);
  else runtime.beginFrame(time,camera);
  if(props)for(const p of runtime.props())runtime.drawProp(ctx,p);
  return ctx;
}

test('a missing original atlas blocks the scene instead of showing partial or reused art',()=>{
  const options=fixture();delete options.images;
  const loaded=[];options.Image=class{constructor(){this.complete=false;this.naturalWidth=0;loaded.push(this);}};
  const runtime=make(options),images=runtime.prepare();
  assert.equal(runtime.state(),'loading');
  const ctx=createCanvas(200,160).getContext('2d');
  assert.equal(runtime.ground(ctx,camera,200,160,0),false);
  assert.equal(ctx.getImageData(50,50,1,1).data[3],0);
  images.materials.complete=true;images.materials.naturalWidth=96;
  images.objects.complete=true;
  assert.equal(runtime.state(),'failed');
  assert.equal(runtime.drawProp(ctx,runtime.props()[0]),false);
  assert.equal(loaded.length,2,'prepare reuses each original atlas load');
});

test('independent objects are ordered by their foot height without changing their source data',()=>{
  const options=fixture(),source=JSON.stringify(options.objectData.objects),runtime=make(options);
  const props=runtime.props();
  assert.deepEqual(props.map(p=>p.id),['tree','house']);
  assert(props.every(p=>p.type==='thriller-living'&&p.mapId==='thriller-bark'));
  assert.equal(JSON.stringify(options.objectData.objects),source);
  assert.notEqual(props[0],options.objectData.objects[1]);
});

test('sea animation changes water pixels while dry paving remains stationary',()=>{
  const runtime=make(fixture());
  const a=render(runtime,0,{props:false}),b=render(runtime,2,{props:false});
  assert.deepEqual(a.getImageData(0,0,95,160).data,b.getImageData(0,0,95,160).data);
  assert.notDeepEqual(a.getImageData(102,0,90,160).data,b.getImageData(102,0,90,160).data);
});

test('foliage moves above its rooted trunk and solid facades never sway',()=>{
  const runtime=make(fixture());
  const a=render(runtime,0,{ground:false}),b=render(runtime,2,{ground:false});
  assert.notDeepEqual(a.getImageData(3,10,48,65).data,b.getImageData(3,10,48,65).data);
  assert.deepEqual(a.getImageData(10,100,40,10).data,b.getImageData(10,100,40,10).data);
  assert.deepEqual(a.getImageData(52,16,38,99).data,b.getImageData(52,16,38,99).data);
});

test('pause preserves the last complete pose and resume does not catch up elapsed time',()=>{
  const runtime=make(fixture());render(runtime,1);render(runtime,2);
  runtime.setPaused(true);
  const first=render(runtime,40),second=render(runtime,90);
  assert.deepEqual(first.getImageData(0,0,200,160).data,second.getImageData(0,0,200,160).data);
  assert.equal(runtime.time,2);
  runtime.setPaused(false);render(runtime,91);assert.equal(runtime.time,2);
  render(runtime,92);assert.equal(runtime.time,3);
});

test('hidden pages and reduced-motion preferences freeze environmental motion',()=>{
  const options=fixture(),doc={hidden:false},media={matches:false};
  options.document=doc;options.matchMedia=()=>media;
  const runtime=make(options);render(runtime,1);render(runtime,2);
  doc.hidden=true;render(runtime,15);assert.equal(runtime.time,2);
  doc.hidden=false;render(runtime,16);render(runtime,17);assert.equal(runtime.time,3);
  media.matches=true;render(runtime,30);assert.equal(runtime.time,3);
});

test('culled props draw no pixels and the shared canvas state is restored',()=>{
  const runtime=make(fixture()),ctx=createCanvas(200,160).getContext('2d');
  ctx.imageSmoothingEnabled=false;ctx.globalAlpha=.7;const previousAlpha=ctx.globalAlpha;
  runtime.beginFrame(1,{x:500,y:500,width:200,height:160});
  assert.equal(runtime.drawProp(ctx,runtime.props()[0]),false);
  assert.equal(ctx.getImageData(20,30,1,1).data[3],0);
  runtime.beginFrame(1,camera);assert.equal(runtime.drawProp(ctx,runtime.props()[0]),true);
  assert.equal(ctx.imageSmoothingEnabled,false);assert.equal(ctx.globalAlpha,previousAlpha);
});

test('mirroring a lantern sprite does not mirror its authored world-space flame emitter',()=>{
  const options=fixture();options.objectData.objects=[{id:'lamp',kind:'house',animation:'lantern',
    x:50,y:15,w:40,h:100,base:115,flip:true,glow:false,emitter:{x:130,y:130,w:20,h:30}}];
  const runtime=make(options),ctx=render(runtime,1,{ground:false});
  assert(ctx.getImageData(126,118,8,8).data.some((n,i)=>i%4===3&&n>0),'the flame stays in its world-space opening');
});
