'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createCanvas}=require('@napi-rs/canvas');
const file=path.join(__dirname,'../world-ambient-motion.js');
const motion=fs.existsSync(file)?require(file):{};
const api=name=>assert.equal(typeof motion[name],'function',`${name} ambient behavior is implemented`);

test('the lower trunk stays rooted while the canopy responds to the breeze',()=>{
  api('foliageOffset');
  const tree={id:'tree-by-forge',x:200,y:40,w:180,h:240,base:280};
  const canopy=[];
  for(let t=0;t<30;t+=.125){
    assert.equal(motion.foliageOffset(tree,.9,t),0);
    assert.equal(motion.foliageOffset(tree,1,t),0);
    const dx=motion.foliageOffset(tree,0,t);canopy.push(dx);
    assert.ok(Math.abs(dx)<=9);
  }
  assert.ok(Math.max(...canopy)-Math.min(...canopy)>2);
  const plant={...tree,id:'fern',h:30,vegetation:true};
  for(let t=0;t<10;t+=.1)assert.ok(Math.abs(motion.foliageOffset(plant,0,t))<=1.8);
});

test('the sprite renderer preserves rooted pixels and animates only the canopy',()=>{
  api('foliage');
  const source=createCanvas(40,100),sc=source.getContext('2d');
  sc.fillStyle='#815226';sc.fillRect(18,30,4,70);
  sc.fillStyle='#42a245';sc.beginPath();sc.ellipse(20,32,17,28,0,0,Math.PI*2);sc.fill();
  const object={id:'test-tree',x:60,y:20,w:40,h:100,base:120};
  const frames=[0,2].map(t=>{const c=createCanvas(160,160);motion.foliage(c.getContext('2d'),source,[0,0,40,100],object,t);return c.getContext('2d');});
  assert.deepEqual(frames[0].getImageData(60,107,40,13).data,frames[1].getImageData(60,107,40,13).data);
  assert.notDeepEqual(frames[0].getImageData(45,20,70,70).data,frames[1].getImageData(45,20,70,70).data);
});

test('cloth retains its attachment edge while the loose edge changes shape',()=>{
  api('clothOffset');api('cloth');
  assert.deepEqual(motion.clothOffset(0,.5,2,'flag',4,'left'),{x:0,y:0});
  assert.deepEqual(motion.clothOffset(.5,0,2,'sail',4,'top'),{x:0,y:0});
  assert.notDeepEqual(motion.clothOffset(1,.5,1,'flag',4,'left'),motion.clothOffset(1,.5,2,'flag',4,'left'));
  const src=createCanvas(60,36),s=src.getContext('2d');s.fillStyle='#cf4c33';s.fillRect(0,0,60,36);
  const c=createCanvas(120,80),ctx=c.getContext('2d');
  motion.cloth(ctx,src,[0,0,60,36],{x:20,y:20,w:60,h:36},1,{id:'flag',amplitude:4,anchor:'left'});
  assert.equal(ctx.getImageData(20,32,1,1).data[3],255);
  assert.equal(ctx.getImageData(10,32,1,1).data[3],0);
});

test('pausing and resuming the ambient clock never catches up the paused interval',()=>{
  api('createClock');const clock=motion.createClock();
  assert.equal(clock.sample(100,false),100);
  assert.equal(clock.sample(101,false),101);
  assert.equal(clock.sample(150,true),101);
  assert.equal(clock.sample(151,true),101);
  assert.equal(clock.sample(152,false),101);
  assert.equal(clock.sample(153,false),102);
  assert.equal(clock.sample(3,false),102);
});

test('boats have bounded slow motion without accumulating drift or tipping the mast',()=>{
  api('shipPose');
  for(let t=0;t<120;t+=.2){
    const p=motion.shipPose(t,'ship-one');
    assert.ok(Math.abs(p.x)<=1&&Math.abs(p.y)<=2&&Math.abs(p.rotation)<Math.PI/180);
    const next=motion.shipPose(t+.016,'ship-one');
    assert.ok(Math.abs(p.y-next.y)<.1);
  }
  assert.deepEqual(motion.shipPose(5,'ship-one',true),motion.shipPose(500,'ship-one',true));
  assert.deepEqual(motion.shipPose(5,'ship-one'),motion.shipPose(5,'ship-one'));
});

test('sand gusts stay inside authored zones and disappear with reduced motion',()=>{
  api('sandParticles');api('sand');
  const zone={id:'beach',x:10,y:20,w:120,h:60,count:8};
  for(let t=0;t<15;t+=.3)for(const p of motion.sandParticles(zone,t)){
    assert.ok(p.x>=10&&p.x+p.length<=130&&p.y>=20&&p.y<=80);
    assert.ok(p.alpha>=0&&p.alpha<=.18);
  }
  assert.deepEqual(motion.sandParticles(zone,2,true),[]);
  const c=createCanvas(160,100);
  assert.equal(motion.sand(c.getContext('2d'),[zone],2,{x:300,y:300,width:100,height:100}),0);
  assert.equal(motion.sandParticles(zone,5).length,8,'a visible gust must contain grains');
  assert.equal(motion.sand(c.getContext('2d'),Array.from({length:30},()=>({...zone,count:7})),5,null),80,'overlapping zones must share the frame particle budget');
});

test('furnace flames remain in their opening and retain a steady readable reduced-motion shape',()=>{
  api('fire');api('smoke');
  const emitter={x:50,y:75,w:36,h:52,seed:'forge',glow:false,smoke:false};
  function render(t,reduced){const c=createCanvas(100,100);motion.fire(c.getContext('2d'),emitter,t,reduced);return c.getContext('2d').getImageData(0,0,100,100).data;}
  const first=render(1,false),second=render(2,false);let pixels=0;
  for(let y=0;y<100;y++)for(let x=0;x<100;x++){const alpha=first[(y*100+x)*4+3];if(alpha){pixels++;assert.ok(x>=32&&x<=68&&y>=23&&y<=75,`flame spilled at ${x},${y}`);}}
  assert.ok(pixels>150);assert.notDeepEqual(first,second);
  assert.deepEqual(render(1,true),render(50,true));
});

test('shore foam travels on the sea side and offscreen segments cost no draw work',()=>{
  api('sea');const c=createCanvas(140,100),ctx=c.getContext('2d');
  const shore={segments:[{ax:50,ay:15,bx:50,by:85,nx:1,ny:0}]};
  assert.ok(motion.sea(ctx,shore,2,{x:0,y:0,width:140,height:100})>0);
  const data=ctx.getImageData(0,0,140,100).data;let pixels=0;
  for(let y=0;y<100;y++)for(let x=0;x<140;x++)if(data[(y*140+x)*4+3]){pixels++;assert.ok(x>=50);}
  assert.ok(pixels>20);
  assert.equal(motion.sea(ctx,shore,2,{x:500,y:500,width:100,height:100}),0);
  assert.equal(motion.sea(ctx,shore,2,null,true),0);
});
