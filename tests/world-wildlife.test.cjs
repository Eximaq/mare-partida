'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const file=path.join(__dirname,'../world-wildlife.js');
const wildlife=fs.existsSync(file)?require(file):{};
const catalog=require('../world-catalog.cjs').load();
const image=loadImage(path.join(__dirname,'../prototypes/maps/rare/assets/rare-fauna-v1.png'));
function instance(options={}){assert.equal(typeof wildlife.create,'function','wildlife renderer must exist');return wildlife.create({createCanvas,...options});}
const pixels=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;

test('flying birds belong to exterior scenes, animate and freeze without catching up paused time',()=>{
  const w=instance(),map={id:'dawn',width:640,height:480},camera={x:0,y:0};
  function render(t,paused=false){const c=createCanvas(640,480),count=w.foreground(c.getContext('2d'),map,camera,640,480,t,paused);return{count,data:pixels(c)};}
  const first=render(1),second=render(2);
  assert.ok(first.count>0&&first.count<=12);
  assert.notDeepEqual(first.data,second.data);
  assert.deepEqual(render(80,true).data,second.data);
  assert.deepEqual(render(81,false).data,second.data);
  assert.notDeepEqual(render(82,false).data,second.data);
  const c=createCanvas(640,480);
  for(const id of ['impel-down','quest-dungeons','unknown'])assert.equal(w.foreground(c.getContext('2d'),{...map,id},camera,640,480,83),0);
  assert.ok(pixels(c).every(v=>v===0));
  assert.equal(w.foreground(c.getContext('2d'),map,{x:10000,y:10000},640,480,84),0);
});

test('rare-island fauna uses safe clearings outside combat zones and leaves map physics untouched',async()=>{
  const map=catalog.maps.rare,before=JSON.stringify(map),w=instance({image:await image});
  await w.prepare(map);const actors=w.actors(map,1);
  assert.ok(actors.length>=3&&actors.length<=8);
  assert.equal(JSON.stringify(map),before);
  for(const actor of actors){
    assert.notEqual(actor.species,'foxRooster');
    assert.equal(actor.isSolid,false);
    assert.equal(actor.blocksMovement,false);
    assert.equal(actor.blocksProjectiles,false);
    assert.ok(actor.base===actor.y+actor.h);
    assert.ok(Math.hypot(actor.cx-map.spawn.x,actor.base-map.spawn.y)>180);
    for(const zone of map.spawnZones)assert.ok(actor.cx<zone.x-80||actor.cx>zone.x+zone.w+80||actor.base<zone.y-80||actor.base>zone.y+zone.h+80);
    for(const [dx,dy]of [[0,0],[-52,0],[52,0],[0,-32],[0,24],[-52,-32],[52,24]])assert.ok(map.terrainWalkable(actor.cx+dx,actor.base+dy,12));
  }
  assert.deepEqual(w.actors(catalog.maps.dawn,1),[]);
  assert.deepEqual(w.actors({...map,terrainWalkable:()=>false},1),[]);
});

test('feeding moves a separate head and keeps the feet and body planted',async()=>{
  const w=instance({image:await image}),map=catalog.maps.rare;
  await w.prepare(map);
  function render(time,paused=false){
    const a=w.actors(map,time,paused).find(a=>a.species==='rabbitKangaroo');assert.ok(a);
    const c=createCanvas(180,170),ctx=c.getContext('2d');ctx.translate(45-a.x,30-a.y);assert.equal(w.drawActor(ctx,a),true);
    return{a,data:pixels(c),feet:ctx.getImageData(30,Math.floor(30+a.h-8),130,12).data};
  }
  const first=render(1),second=render(3);
  assert.notDeepEqual(first.data,second.data,'chewing must change visible pixels');
  assert.deepEqual(first.feet,second.feet,'feet must not bob with the head');
  assert.deepEqual(render(100,true).data,second.data);
  assert.deepEqual(render(101,false).data,second.data);
});

test('only rare islands request the existing fauna atlas, and failed loading is harmless',async()=>{
  let requests=0;
  class FailedImage{set src(value){requests++;queueMicrotask(()=>this.onerror());}}
  const w=instance({Image:FailedImage});
  await w.prepare(catalog.maps.lobby);assert.equal(requests,0);
  await w.prepare(catalog.maps.rare);assert.equal(requests,1);
  assert.deepEqual(w.actors(catalog.maps.rare,2),[]);
  await w.prepare(catalog.maps.rare);assert.equal(requests,1);
});

test('offscreen animals do no draw work while the viewport remains optional',async()=>{
  const w=instance({image:await image}),map=catalog.maps.rare;await w.prepare(map);
  const actor=w.actors(map,1)[0],c=createCanvas(200,150),ctx=c.getContext('2d');
  assert.equal(w.drawActor(ctx,actor,{x:10000,y:10000},200,150),false);
  assert.ok(pixels(c).every(v=>v===0));
  ctx.translate(40-actor.x,20-actor.y);
  assert.equal(w.drawActor(ctx,actor,{x:actor.x-40,y:actor.y-20},200,150),true);
  assert.ok(pixels(c).some(v=>v>0));
});

test('the original opaque neck remains connected during feeding rotation',async()=>{
  const atlas=await image,w=instance({image:atlas}),map=catalog.maps.rare;await w.prepare(map);
  const specimens={rabbitKangaroo:{rect:[536,15,437,477],pivot:[.39,.54]},duckCrocodile:{rect:[1042,84,475,385],pivot:[.35,.51]}};
  for(const time of [0,1,2,3,4,5,6])for(const original of w.actors(map,time)){
    const specimen=specimens[original.species];if(!specimen)continue;
    const a={...original,flip:false,x:20,y:20,cx:20+original.w/2,base:20+original.h},c=createCanvas(150,150),still=createCanvas(150,150);
    w.drawActor(c.getContext('2d'),a);still.getContext('2d').drawImage(atlas,...specimen.rect,20,20,a.w,a.h);
    const animated=pixels(c),source=pixels(still),px=20+specimen.pivot[0]*a.w,py=20+specimen.pivot[1]*a.h;
    for(let y=Math.floor(py-5);y<=py+5;y++)for(let x=Math.floor(px-5);x<=px+5;x++){
      if(Math.hypot(x-px,y-py)>4.5)continue;const alpha=(y*150+x)*4+3;
      if(source[alpha]>220)assert.ok(animated[alpha]>=80,`${a.species}: open neck at ${x},${y}, t=${time}`);
    }
  }
});

// Removing the proximity branch would keep chewing in front of a nearby player.
test('rare fauna notices a nearby player while its body, feet and collision ownership stay fixed',async()=>{
  const w=instance({image:await image}),map=catalog.maps.rare;await w.prepare(map);
  const resting=w.actors(map,4,false),target=resting.find(a=>a.species==='rabbitKangaroo');assert.ok(target);
  const nearby=w.actors(map,4,false,{hero:{x:target.cx+40,y:target.base+20}}).find(a=>a.id===target.id);
  assert.equal(nearby.pose.alert,true);
  assert.equal(nearby.pose.chew,0);
  assert.notEqual(nearby.pose.head,target.pose.head);
  for(const field of ['x','y','cx','base','w','h','blocksMovement','blocksProjectiles'])assert.equal(nearby[field],target[field]);
  const quiet=w.actors(map,4,true,{hero:{x:target.cx+40,y:target.base+20}}).find(a=>a.id===target.id);
  assert.notEqual(quiet.pose.alert,true,'reduced motion must not trigger a new head reaction');
});

// Offscreen fauna must not allocate animated poses, and quality-zero suppresses it.
test('rare fauna is budgeted by the supplied viewport without changing the cached placements',async()=>{
  const w=instance({image:await image}),map=catalog.maps.rare;await w.prepare(map);
  const all=w.actors(map,1),first=all[0];
  assert.deepEqual(w.actors(map,2,false,{camera:{x:10000,y:10000},width:200,height:150}),[]);
  assert.deepEqual(w.actors(map,2,false,{density:0}),[]);
  const close=w.actors(map,2,false,{camera:{x:first.x-20,y:first.y-20},width:first.w+40,height:first.h+40,density:.4});
  assert.equal(close.length,1);assert.equal(close[0].id,first.id);
  assert.equal(w.actors(map,2).length,all.length,'the viewport must not delete fauna from its map');
});
