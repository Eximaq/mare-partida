'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Art=require('../chronicles-art.js');
const atlas=require('../assets/regional-bosses-hd/benn-beckman.json');

test('selected guardian alone loads its approved base atlas and six-frame walk, once',async()=>{
  const fetched=[],images=[];
  const loader=Art.createLoader({fetchJson:async path=>{fetched.push(path);return atlas;},loadImage:async path=>{images.push(path);return {path};}});
  assert.equal(fetched.length,0);
  const [a,b]=await Promise.all([loader.prepare('benn-beckman'),loader.prepare('benn-beckman')]);
  assert.equal(a,b);assert.equal(fetched.length,1);assert.equal(images.length,2);
  assert.deepEqual(images,['assets/regional-bosses-hd/benn-beckman.webp','assets/regional-bosses-hd/benn-beckman-walk.webp']);
  await loader.prepare('benn-beckman');assert.equal(fetched.length,1);
  await assert.rejects(loader.prepare('../../other'),/guardião/i);
});

test('real feet anchors and separate walk ratios keep the guardian grounded',()=>{
  const idle=Art.frame(atlas,{direction:'front'},0);
  assert.equal(idle.sheet,'base');assert.equal(idle.rect.px,80);assert.equal(idle.rect.py,201);
  const walk=Art.frame(atlas,{direction:'front',walking:true},.31);
  assert.equal(walk.sheet,'walk');assert.equal(walk.row,2);
  assert.equal(walk.ratio,.520325);
  const west=Art.frame(atlas,{direction:'left',walking:true},.89);
  assert.equal(west.column,3);assert.equal(west.row,5);
  assert.equal(Art.frame(atlas,{direction:'back',walking:true},.91).row,0);
});

test('telegraph preparation and server impact select the correct authored poses',()=>{
  assert.equal(Art.frame(atlas,{telegraph:{remaining:.6,total:1}},0).row,1);
  assert.equal(Art.frame(atlas,{chroniclesAction:{kind:'basic',phase:'impact'}},0).row,4);
  assert.equal(Art.frame(atlas,{chroniclesAction:{kind:'special',phase:'impact'}},0).row,6);
  assert.equal(Art.frame(atlas,{hit:.1},0).row,5);
});

test('server telegraphs preserve the safe center of a ring, line width and cone opening',()=>{
  const {createCanvas}=require('@napi-rs/canvas');
  const canvas=createCanvas(100,100),ctx=canvas.getContext('2d');
  const alpha=(x,y)=>ctx.getImageData(x,y,1,1).data[3];
  const warning=shape=>{ctx.clearRect(0,0,100,100);Art.ground(ctx,{telegraph:{shapes:[shape],remaining:.5,total:1}});};
  warning({shape:'ring',center:{x:50,y:50},radius:35,innerRadius:15});
  assert.equal(alpha(50,50),0);assert.ok(alpha(75,50)>0);assert.equal(alpha(93,50),0);
  warning({shape:'line',origin:{x:10,y:50},angle:0,range:70,width:10});
  assert.ok(alpha(60,50)>0);assert.equal(alpha(60,63),0);assert.equal(alpha(90,50),0);
  warning({shape:'cone',origin:{x:10,y:50},angle:0,range:70,spread:Math.PI/2});
  assert.ok(alpha(55,50)>0);assert.equal(alpha(15,20),0);
});

test('pressure countdown follows the server phase and never activates damage or a new phase locally',()=>{
  const warning={phase:'warning',startsAt:55000,multiplier:2};
  assert.equal(Art.pressureLabel(warning,50000),'Pressão em 5s');
  assert.equal(Art.pressureLabel(warning,54001),'Pressão em 1s');
  assert.equal(Art.pressureLabel(warning,55100),'Pressão iminente');
  assert.equal(Art.pressureLabel({...warning,phase:'active'},55100),'Pressão do Guardião');
  assert.equal(Art.pressureLabel(null,55100),'');assert.equal(warning.phase,'warning');
});

test('visual emissions include each confirmed fan ray and exclude future or expired pulses',()=>{
  const shapes=[-.45,0,.45].map(angle=>({shape:'line',origin:{x:768,y:480},angle,range:440,width:36}));
  const actor={chroniclesAction:{phase:'impact',startedAt:0,impactAt:1000},action:{pulses:[{at:1000,impacted:true,shapes},{at:1300,impacted:false,shapes}]}};
  const visible=Art.emissions(actor,1100);
  assert.equal(visible.length,3);assert.deepEqual(visible.map(e=>e.shape.angle),[-.45,0,.45]);
  assert.equal(Art.emissions(actor,1600).length,0);
  assert.equal(actor.action.pulses[1].impacted,false);
});
