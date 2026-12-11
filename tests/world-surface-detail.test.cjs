'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {createCanvas}=require('@napi-rs/canvas');
const file=require('node:path').join(__dirname,'../world-surface-detail.js');
const surface=fs.existsSync(file)?require(file):{};
const fixture=()=>({id:'rare',width:640,height:480,spawn:{x:80,y:160},returnPoint:{x:80,y:400},interactions:[{x:440,y:360,radius:24}],colliders:[{x:300,y:220,w:90,h:70}],terrainWalkable:(x,y,r=0)=>x-r>=64&&x+r<580&&y-r>=96&&y+r<440});
const pixels=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;

test('surface details only occupy clear floor and leave service approaches open',()=>{
  assert.equal(typeof surface.create,'function');
  const map=fixture(),before=JSON.stringify(map),renderer=surface.create(),entries=renderer.details(map);
  assert.ok(entries.length>3,'the floor receives real detail');
  assert.equal(JSON.stringify(map),before,'presentation does not mutate map contracts');
  const c=createCanvas(640,480);renderer.draw(c.getContext('2d'),map,{x:0,y:0},640,480);
  const data=pixels(c);let painted=0;
  for(let y=0;y<480;y++)for(let x=0;x<640;x++)if(data[(y*640+x)*4+3]){
    painted++;assert.ok(map.terrainWalkable(x,y),'nothing drawn over water');
    assert.ok(!(x>=300&&x<390&&y>=220&&y<290),'nothing drawn over a solid object');
    assert.ok(Math.hypot(x-440,y-360)>42,'service marker remains readable');
  }
  assert.ok(painted>100,'detail is visible');
});

test('floor texture is deterministic and never swims as frames or cameras advance',()=>{
  assert.equal(typeof surface.create,'function');
  const map=fixture(),a=surface.create(),b=surface.create();
  const render=(r,camera)=>{const c=createCanvas(640,480),ctx=c.getContext('2d');ctx.translate(-camera.x,-camera.y);r.draw(ctx,map,camera,640,480);return c;};
  const first=render(a,{x:0,y:0});
  assert.deepEqual(pixels(first),pixels(render(a,{x:0,y:0})));
  assert.deepEqual(pixels(first),pixels(render(b,{x:0,y:0})));
  const shifted=render(a,{x:64,y:48});
  assert.deepEqual(first.getContext('2d').getImageData(64,48,500,360).data,shifted.getContext('2d').getImageData(0,0,500,360).data);
});

test('surface culling and Canvas isolation preserve the actor drawing pass',()=>{
  assert.equal(typeof surface.create,'function');
  const renderer=surface.create(),c=createCanvas(640,480),ctx=c.getContext('2d');
  ctx.globalAlpha=.7;ctx.lineWidth=4;ctx.fillStyle='#123456';
  assert.equal(renderer.draw(ctx,fixture(),{x:2000,y:2000},640,480),0);
  renderer.draw(ctx,fixture(),{x:0,y:0},640,480);
  assert.ok(Math.abs(ctx.globalAlpha-.7)<.01);assert.equal(ctx.lineWidth,4);
  // Native Canvas's fillStyle getter caches assignments across restore().
  // The pixels from the next actor pass are the rendering contract.
  ctx.fillRect(620,460,2,2);const color=ctx.getImageData(620,460,1,1).data;
  for(const [i,want] of [18,52,86].entries())assert.ok(Math.abs(color[i]-want)<=1);
  assert.equal(renderer.draw(ctx,{id:'not-a-map',width:640,height:480},{x:0,y:0},640,480),0);
});

test('all 43 profiled scenes gain material detail without changing navigation or saves',()=>{
  assert.equal(typeof surface.create,'function');
  const catalog=require('../world-catalog.cjs').load(),renderer=surface.create();
  assert.ok(catalog.maps['good-valley']);
  // Good Valley composes its own material atlas in good-valley-terrain.js.
  assert.equal(renderer.details(catalog.maps['good-valley']).length,0);
  const ids=Object.keys(catalog.maps).filter(id=>!['hunt','embers','good-valley'].includes(id));
  assert.ok(ids.includes('santuario-poneglyphs'));assert.equal(ids.length,43);
  for(const id of ids){
    const map=catalog.maps[id],before=JSON.stringify(map),entries=renderer.details(map);
    assert.ok(entries.length>0,id+' has material detail');
    assert.ok(entries.length<=surface.MAX_DETAILS,id+' has a bounded budget');
    assert.equal(JSON.stringify(map),before,id+' keeps its map contract');
    for(const p of entries)assert.ok(map.terrainWalkable(p.x,p.y,12),id+' detail must remain on dry floor');
  }
});
