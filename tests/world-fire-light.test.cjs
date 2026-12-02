'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const motion=require('../world-ambient-motion.js');

const emitter={x:160,y:170,w:24,h:44,seed:'courtyard-brazier'};
function render(seconds,options={},reduced=false){
  const canvas=createCanvas(320,320),ctx=canvas.getContext('2d');
  motion.fire(ctx,{...emitter,...options},seconds,reduced);
  return ctx;
}
const pixel=(ctx,x,y)=>Array.from(ctx.getImageData(x,y,1,1).data);

test('a brazier warms nearby floor and masonry without tinting distant scenery',()=>{
  const ctx=render(2);
  for(const [x,y] of [[216,158],[160,205]]){
    const [r,g,b,a]=pixel(ctx,x,y);
    assert.ok(a>0&&a<55,`subtle local light reaches ${x},${y}`);
    assert.ok(r>g&&g>b,'local light stays warm');
  }
  assert.deepEqual(pixel(ctx,160,310),[0,0,0,0]);
  assert.deepEqual(pixel(ctx,10,158),[0,0,0,0]);
  const large=render(2,{w:100,h:100});
  assert.deepEqual(pixel(large,8,142),[0,0,0,0],'large flames still have a bounded light radius');
});

test('a few embers rise near the flame instead of filling the surrounding scene',()=>{
  let brightAbove=0;
  for(const seconds of [0,.5,1,1.5,2,2.5,3]){
    const data=render(seconds).getImageData(0,0,320,126).data;
    for(let y=0;y<126;y++)for(let x=0;x<320;x++)if(data[(y*320+x)*4+3]>65){
      brightAbove++;
      assert.ok(x>=148&&x<=172&&y>=102,'embers stay near their authored emitter');
    }
  }
  assert.ok(brightAbove>0,'visible embers rise just above the flame');
  assert.ok(brightAbove<100,'only a few small embers are drawn');
});

test('lighting and embers keep pause deterministic and respect disabled glow',()=>{
  const full=ctx=>ctx.getImageData(0,0,320,320).data;
  assert.deepEqual(full(render(3)),full(render(3)),'same ambient time holds the exact pose');
  assert.deepEqual(full(render(1,{},true)),full(render(120,{},true)),'reduced motion is stable');
  const unlit=full(render(2,{glow:false}));
  for(let y=0;y<320;y++)for(let x=0;x<320;x++)if(unlit[(y*320+x)*4+3]){
    assert.ok(x>=148&&x<=172&&y>=126&&y<=170,'unlit furnace stays clipped to the opening');
  }
});
