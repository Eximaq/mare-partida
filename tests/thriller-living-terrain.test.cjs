'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {createCanvas}=require('@napi-rs/canvas');
require('../late-archipelago-map-data.js');
const source=globalThis.MareLateArchipelagoData['thriller-bark'];
const file=path.join(__dirname,'..','thriller-living-terrain.js');
const colors=['#211b36','#433a50','#49524a','#626774','#65616a','#493d4e','#3d3340','#514e63','#243f41'];
function api(){assert(fs.existsSync(file),'Thriller Bark needs its original modular terrain renderer');return require(file);}
function materials(){const c=createCanvas(300,300),ctx=c.getContext('2d');colors.forEach((v,i)=>{ctx.fillStyle=v;ctx.fillRect(i%3*100,Math.floor(i/3)*100,100,100);});return c;}
const make=()=>api().create({materials:materials()},createCanvas);
function render(terrain,camera,w=512,h=384){const c=createCanvas(w,h),ctx=c.getContext('2d');ctx.translate(-camera.x,-camera.y);terrain.draw(ctx,camera,w,h);return c;}
function rgb(hex){return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));}

test('every original floor cell, arrival, goal and object foot remains on dry ground',()=>{
  const terrain=api();
  for(let y=0;y<source.rows.length;y++)for(let x=0;x<source.rows[y].length;x++)if(source.rows[y][x]==='g')
    assert.equal(terrain.isWater(x*16+8,y*16+8),false,'walking floor '+x+','+y);
  for(const p of [source.spawn,source.returnPoint,...source.goals])assert.equal(terrain.isWater(p.x,p.y),false,p.id||'arrival');
  for(const p of source.props)for(const foot of p.feet||[p.ground])
    for(const [dx,dy]of [[1,1],[foot.w-1,1],[1,foot.h-1],[foot.w-1,foot.h-1]])
      assert.equal(terrain.isWater(foot.x+dx,foot.y+dy),false,p.id+' visible foot');
});

test('the narrow bridge crosses real water without making the moat floor',()=>{
  const terrain=api();
  for(const [x,y]of [[1883,4196],[1896,4822],[1896,4718],[1889,3198]])assert.equal(terrain.isWater(x,y),false,'dry route');
  for(const [x,y]of [[1600,4200],[2200,4200],[100,100],[3750,4800],[3500,4200]])assert.equal(terrain.isWater(x,y),true,'water '+x+','+y);
  for(const [x,y]of [[-1,100],[3840,100],[100,4992]])assert.equal(terrain.isWater(x,y),false,'outside world');
});

test('the original nine-cell atlas supplies wood, sea, courtyard, cemetery and garden materials',()=>{
  const terrain=make();
  for(const [label,x,y,index]of [['bridge',1883,4196,5],['sea',100,100,0],['courtyard',1889,3198,4],['cemetery',1090,3020,6],['garden',3000,2180,2],['moat',1600,4200,8]]){
    const pixel=Array.from(render(terrain,{x,y},1,1).getContext('2d').getImageData(0,0,1,1).data);
    assert.deepEqual(pixel.slice(0,3),rgb(colors[index]),label+' uses its own new material');
  }
});

test('water effects are clipped out of the mouth gate, bridge and all land routes',()=>{
  const terrain=make(),c=createCanvas(3840,4992),ctx=c.getContext('2d');
  ctx.save();terrain.clipWater(ctx);ctx.fillStyle='#ff00ff';ctx.fillRect(0,0,3840,4992);ctx.restore();
  for(const p of [source.spawn,...source.goals])assert.equal(ctx.getImageData(p.x,p.y,1,1).data[3],0,p.id||'arrival');
  for(const [x,y]of [[1600,4200],[2200,4200],[100,100]])assert.equal(ctx.getImageData(x,y,1,1).data[3],255,'water retains effects');
});

test('the moat fades into open sea continuously across native chunk borders',()=>{
  const terrain=make();
  for(const [a,b]of [[[1535,4200],[1536,4200]],[[1600,4095],[1600,4096]],[[2559,4200],[2560,4200]]]){
    const pixels=[a,b].map(([x,y])=>Array.from(render(terrain,{x,y},1,1).getContext('2d').getImageData(0,0,1,1).data));
    for(let i=0;i<3;i++)assert(Math.abs(pixels[0][i]-pixels[1][i])<=2,'water material cannot jump at '+a+' / '+b);
  }
  const intermediate=render(terrain,{x:1400,y:4200},1,1).getContext('2d').getImageData(0,0,1,1).data;
  assert(intermediate[1]>rgb(colors[0])[1]&&intermediate[1]<rgb(colors[8])[1],'open sea and algae mix gradually away from the bridge');
});

test('terrain builds only visible native chunks and has a bounded cache',()=>{
  const terrain=make();render(terrain,{x:1600,y:4096});
  assert(terrain.stats().builtChunks>0&&terrain.stats().builtChunks<=4,'one camera does not allocate the whole 3840×4992 map');
  const initial=terrain.stats().builtChunks;render(terrain,{x:1600,y:4096});assert.equal(terrain.stats().builtChunks,initial,'next animation frame reuses the same ground');
  for(let y=0;y<4992;y+=700)for(let x=0;x<3840;x+=700)render(terrain,{x,y},384,384);
  assert(terrain.stats().cacheSize<=24,'cache stays within its memory budget');
});

test('camera crops and chunk eviction never shift or animate the authored ground pattern',()=>{
  const terrain=make(),view={x:1530,y:2990},a=render(terrain,view,660,440);
  const b=createCanvas(660,440),ctx=b.getContext('2d');ctx.translate(-view.x,-view.y);
  terrain.draw(ctx,view,330,440);terrain.draw(ctx,{x:view.x+330,y:view.y},330,440);
  assert.deepEqual(a.toBuffer('image/png'),b.toBuffer('image/png'),'adjacent crops retain world texture coordinates');
  for(let y=0;y<4992;y+=1000)for(let x=0;x<3840;x+=800)render(terrain,{x,y},400,400);
  assert.deepEqual(a.toBuffer('image/png'),render(terrain,view,660,440).toBuffer('image/png'),'evicted terrain regenerates identical pixels');
});

test('presentation never changes authoritative rows, coverage, feet or saved destinations',()=>{
  const before=JSON.stringify(source),terrain=make();render(terrain,{x:1400,y:2900});
  assert.equal(JSON.stringify(source),before);
});
