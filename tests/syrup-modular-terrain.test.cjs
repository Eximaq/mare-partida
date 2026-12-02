'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const source=require('../syrup-map-data.js').source;
let terrain=null;
try{terrain=require('../syrup-modular-terrain.js');}catch(error){if(error.code!=='MODULE_NOT_FOUND')throw error;}

function materials(){
  const c=createCanvas(1536,1024),ctx=c.getContext('2d');
  ['#789852','#93ad67','#bd9c68','#dec79b','#267f92','#a3967e'].forEach((color,i)=>{
    ctx.fillStyle=color;ctx.fillRect(i%3*512,Math.floor(i/3)*512,512,512);
  });return c;
}

test('Syrup terrain keeps the pier, arrival, mansion court and every traversable cell out of the ocean',()=>{
  assert.ok(terrain,'modular Syrup terrain must exist');
  const g=terrain.geometry(source);
  for(const [x,y]of [[1504,1952],[1504,2112],[1693,522],[1536,1506],[700,1700],[2300,1690]]){
    assert.equal(g.waterAt(x,y),false,'dry surface or cliff at '+x+','+y);
  }
  for(const [x,y]of [[200,2150],[2700,2130],[1504,2250]])assert.equal(g.waterAt(x,y),true,'sea at '+x+','+y);
  for(let y=0;y<source.rows.length;y++)for(let x=0;x<source.rows[y].length;x++){
    if(source.rows[y][x]==='g')assert.equal(g.waterAt(x*16+8,y*16+8),false,'walkable floor cannot be water at '+x+','+y);
  }
  assert.equal(g.waterAt(-1,2150),false,'off-map particles stay off');
});

test('Syrup coastal normals face the sea and do not put foam on the pier',()=>{
  assert.ok(terrain,'modular Syrup terrain must exist');
  const g=terrain.geometry(source);
  assert.ok(g.shore.length>20,'coast is sampled for local waves');
  for(const s of g.shore){
    assert.ok(Math.abs(Math.hypot(s.nx,s.ny)-1)<1e-6);
    const x=(s.ax+s.bx)/2,y=(s.ay+s.by)/2;
    assert.equal(g.waterAt(x+s.nx*12,y+s.ny*12),true,'normal points to sea');
    assert.equal(g.waterAt(x-s.nx*12,y-s.ny*12),false,'back of wave lies toward shore');
  }
});

test('Syrup material terrain renders at world resolution without rewriting source geometry',()=>{
  assert.ok(terrain,'modular Syrup terrain must exist');
  const before=JSON.stringify(source),surface=terrain.build(source,{materials:materials()},createCanvas);
  assert.deepEqual([surface.ground.width,surface.ground.height],[3072,2304]);
  assert.equal(JSON.stringify(source),before,'presentation cannot change navigation or persistent ids');
  const ctx=surface.ground.getContext('2d'),pixel=(x,y)=>Array.from(ctx.getImageData(x,y,1,1).data);
  const sea=pixel(100,2200),cliff=pixel(700,1700),road=pixel(1536,1506),dock=pixel(1504,2112);
  for(const p of [sea,cliff,road,dock])assert.equal(p[3],255,'every surface is fully drawn');
  assert.ok(sea[2]>sea[0]&&sea[1]>sea[0],'open sea uses the water material');
  assert.ok(cliff[0]>cliff[2]&&road[0]>road[2]&&dock[0]>dock[2],'stone, sand and boards cannot contain ocean material');
  for(const z of surface.sandZones)for(const [x,y]of [[z.x,z.y],[z.x+z.w,z.y+z.h]]){
    assert.equal(surface.waterAt(x,y),false,'sand zones remain over dry ground');
  }
});
