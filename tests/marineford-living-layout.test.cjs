'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const source=require('../marineford-map-data.js').source;
let terrain=null,data=null;
try{terrain=require('../marineford-living-terrain.js');}catch(error){if(error.code!=='MODULE_NOT_FOUND')throw error;}
try{data=require('../marineford-living-data.js');}catch(error){if(error.code!=='MODULE_NOT_FOUND')throw error;}
const covers=(p,f)=>p.x<=f.x+.02&&p.y<=f.y+.02&&p.x+p.w>=f.x+f.w-.02&&p.y+p.h>=f.y+f.h-.02;

test('Marineford living terrain excludes all retained floor, execution stairs and quay from the sea',()=>{
  assert.ok(terrain,'Marineford living terrain must exist');
  const g=terrain.geometry(source);
  for(const [x,y]of [[1536,1824],[1536,1280],[1536,2112],[1536,602],[1536,755],[1536,853],[848,1145],[2223,1145]])
    assert.equal(g.waterAt(x,y),false,'retained floor at '+x+','+y);
  for(let y=0;y<source.rows.length;y++)for(let x=0;x<source.rows[y].length;x++)if(source.rows[y][x]==='g')
    assert.equal(g.waterAt(x*16+8,y*16+8),false,'navigable cell cannot become sea');
  for(const [x,y]of [[50,1400],[100,2200],[2850,2200],[2900,1500]])assert.equal(g.waterAt(x,y),true,'bay at '+x+','+y);
  for(const s of g.shore){const x=(s.ax+s.bx)/2,y=(s.ay+s.by)/2;
    assert.equal(g.waterAt(x+s.nx*14,y+s.ny*14),true,'foam normal points into the bay');
    assert.equal(g.waterAt(x-s.nx*14,y-s.ny*14),false,'foam back faces the wall');
  }
});

test('Marineford independent art covers every retained footing without closing the execution stair',()=>{
  assert.ok(data,'Marineford living object data must exist');
  const before=JSON.stringify(source),objects=data.objects(source);
  for(const p of source.props){
    const replacement=objects.find(o=>o.sourceId===p.id);assert.ok(replacement,p.id+' has visible art');
    assert.equal(replacement.base,p.base,'depth anchor remains at the physical base');
    assert.deepEqual(replacement.feet,p.feet,'physical feet are copied intact');
    for(const f of p.feet){assert.ok(covers(replacement,f),'visible bounds contain '+p.id+' footing');
      if(replacement.segments)assert.ok(replacement.segments.some(s=>covers(s,f)),'one visible section covers each separate footing');}
  }
  const platform=objects.filter(o=>o.sourceId?.includes('platform-'));
  for(const p of platform)assert.equal(p.x<1536&&p.x+p.w>1536&&p.y<852&&p.y+p.h>852,false,'platform art leaves the central stair visible');
  const headquarters=objects.find(o=>o.kind==='fortress');
  assert.ok(headquarters&&headquarters.x>=0&&headquarters.y>=0&&headquarters.x+headquarters.w<=3072);
  assert.ok(headquarters.y+headquarters.h<602,'fortress does not cover the headquarters approach');
  for(const p of objects.filter(o=>!o.sourceId)){
    assert.equal(p.x<2116&&p.x+p.w>956&&p.y<1660&&p.y+p.h>940,false,'new props leave the weekly combat centre clear');
  }
  assert.equal(JSON.stringify(source),before,'source is unchanged by presentation data');
});

test('Marineford terrain is a full-resolution material surface with a distinct execution deck and unchanged source',()=>{
  assert.ok(terrain,'Marineford living terrain must exist');
  const atlas=createCanvas(1536,1024),ctx=atlas.getContext('2d');
  ['#cad1c7','#b4bcb0','#286679','#738592','#a47c51','#b6ae94'].forEach((color,i)=>{
    ctx.fillStyle=color;ctx.fillRect(i%3*512,Math.floor(i/3)*512,512,512);
  });
  const before=JSON.stringify(source),surface=terrain.build(source,{materials:atlas},createCanvas),c=surface.ground.getContext('2d');
  assert.deepEqual([surface.ground.width,surface.ground.height],[3072,2304]);
  const p=(x,y)=>Array.from(c.getImageData(x,y,1,1).data),plaza=p(1536,1280),sea=p(100,2200),deck=p(1536,755),quay=p(1536,2112);
  for(const pixel of [plaza,sea,deck,quay])assert.equal(pixel[3],255,'every surface is opaque');
  assert.ok(sea[2]>sea[0]&&sea[1]>sea[0],'bay uses water material');
  assert.ok(deck[0]>deck[2],'execution deck uses timber material');
  assert.ok(plaza[0]>sea[0]+60&&quay[0]>sea[0]+60,'plaza and quay are pale stone');
  assert.equal(JSON.stringify(source),before);
  for(const zone of surface.dustZones)assert.equal(surface.waterAt(zone.x+zone.w/2,zone.y+zone.h/2),false);
});
