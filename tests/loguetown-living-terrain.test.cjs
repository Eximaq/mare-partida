'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {createCanvas}=require('@napi-rs/canvas');
const entry=path.join(__dirname,'..','loguetown-living-terrain.js');
const source=require('../loguetown-map-data.js');
const scale=4096/1448;
const point=(x,y)=>({x:x*scale,y:y*scale});
const colors=['#48596a','#d8d5bb','#4b555f','#95633d','#698444','#205663','#c1a365','#727467','#cfc09b'];
function api(){
  assert(fs.existsSync(entry),'Loguetown needs an independent modular terrain renderer');
  return require(entry);
}
function materials(){
  const image=createCanvas(300,300),ctx=image.getContext('2d');
  colors.forEach((color,i)=>{ctx.fillStyle=color;ctx.fillRect(i%3*100,Math.floor(i/3)*100,100,100);});
  return image;
}
function sample(terrain,x,y){
  const c=createCanvas(1,1),ctx=c.getContext('2d');
  ctx.translate(-Math.floor(x),-Math.floor(y));terrain.draw(ctx,{x:Math.floor(x),y:Math.floor(y)},1,1);
  return Array.from(ctx.getImageData(0,0,1,1).data);
}
function rgb(hex){return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));}

test('water classification keeps all arrivals, landmarks and narrow side piers dry',()=>{
  const terrain=api().create({materials:materials()},createCanvas);
  for(const p of [source.source.spawn,source.source.returnPoint,...source.source.goals,...Object.values(source.source.slots)])
    assert.equal(terrain.isWater(p.x,p.y),false,'dry approach '+(p.id||JSON.stringify(p)));
  for(const p of [point(50,1000),point(1000,1030),point(400,980),point(1430,600)])
    assert.equal(terrain.isWater(p.x,p.y),true,'open sea '+JSON.stringify(p));
  for(const [x,y]of [[-1,0],[4096,100],[100,3072]])assert.equal(terrain.isWater(x,y),false,'outside world');
});

test('material slots draw distinct stone streets, plaza, dock and ocean from only the new atlas',()=>{
  const terrain=api().create({materials:materials()},createCanvas);
  for(const [name,p,color]of [
    ['avenue',point(720,610),colors[0]],['execution plaza',point(700,300),colors[1]],
    ['dock',point(720,975),colors[3]],['sea',point(1000,1030),colors[5]],
    ['garden',point(1100,450),colors[4]]
  ])assert.deepEqual(sample(terrain,p.x,p.y).slice(0,3),rgb(color),name+' uses its own material');
});

test('water clipping prevents foam from being drawn on the avenue and central pier',()=>{
  const terrain=api().create({materials:materials()},createCanvas),c=createCanvas(4096,3072),ctx=c.getContext('2d');
  ctx.save();terrain.clipWater(ctx);ctx.fillStyle='#ff00ff';ctx.fillRect(0,0,4096,3072);ctx.restore();
  for(const p of [point(720,610),point(720,975),point(275,985),point(1187,985)])
    assert.equal(ctx.getImageData(Math.floor(p.x),Math.floor(p.y),1,1).data[3],0,'water effect excluded from floor');
  const sea=point(1000,1030);assert.equal(ctx.getImageData(Math.floor(sea.x),Math.floor(sea.y),1,1).data[3],255);
});

test('every authoritative floor cell remains visually dry at the waterfront transitions',()=>{
  const terrain=api();
  for(let y=0;y<source.source.rows.length;y++)for(let x=0;x<source.source.rows[y].length;x++){
    if(source.source.rows[y][x]==='g')assert.equal(terrain.isWater(x*16+8,y*16+8),false,'floor cell '+x+','+y);
  }
});

test('native ground is cached by visible chunks and reused between animation frames',()=>{
  const terrain=api().create({materials:materials()},createCanvas),c=createCanvas(700,500),ctx=c.getContext('2d');
  terrain.draw(ctx,{x:0,y:0},700,500);
  assert(terrain.stats.builtChunks>0&&terrain.stats.builtChunks<=4,'first view does not allocate the whole world');
  const built=terrain.stats.builtChunks;
  terrain.draw(ctx,{x:0,y:0},700,500);assert.equal(terrain.stats.builtChunks,built,'animation frames reuse terrain');
  terrain.draw(ctx,{x:3300,y:2500},700,500);assert(terrain.stats.builtChunks<=built+6,'distant view renders only its visible chunks');
  for(let y=0;y<3072;y+=500)for(let x=0;x<4096;x+=500)terrain.draw(ctx,{x,y},500,500);
  assert(terrain.stats.cachedChunks<=24,'terrain cache has a bounded memory budget');
});

test('clipped camera rendering matches whole-world texture coordinates across chunk joins',()=>{
  const terrain=api().create({materials:materials()},createCanvas),a=createCanvas(600,300),b=createCanvas(600,300);
  const x=1900,y=2300;const ca=a.getContext('2d'),cb=b.getContext('2d');
  ca.translate(-x,-y);terrain.draw(ca,{x,y},600,300);
  cb.translate(-x,-y);terrain.draw(cb,{x,y},300,300);terrain.draw(cb,{x:x+300,y},300,300);
  assert.deepEqual(a.toBuffer('image/png'),b.toBuffer('image/png'),'camera crop never repositions the material pattern');
});

test('terrain construction and rendering do not mutate the authoritative map source',()=>{
  const before=JSON.stringify(source),terrain=api().create({materials:materials()},createCanvas);
  const c=createCanvas(400,400);terrain.draw(c.getContext('2d'),{x:0,y:0},400,400);
  assert.equal(JSON.stringify(source),before,'presentation does not change navigation, feet, slots, or saved IDs');
});
