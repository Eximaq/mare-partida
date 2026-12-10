'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path'),{createCanvas,loadImage}=require('@napi-rs/canvas');
const {layout,navigation}=require('../crew-expedition-map.js');
const atlas=require('../assets/monsters/sea-king/atlas.json');

test('the full approved Sea King stays visible in every idle frame',async()=>{
 const image=await loadImage(path.join(__dirname,'../assets/monsters/sea-king/idle.webp'));
 const {width,height,pivot}=atlas.cell,canvas=createCanvas(width,height),ctx=canvas.getContext('2d');
 for(let frame=0;frame<atlas.idle.frames;frame++){
  ctx.clearRect(0,0,width,height);ctx.drawImage(image,(frame%atlas.idle.columns)*width,Math.floor(frame/atlas.idle.columns)*height,width,height,0,0,width,height);
  const pixels=ctx.getImageData(0,0,width,height).data;
  let left=width,right=0,top=height,bottom=0;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(pixels[(y*width+x)*4+3]>20){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
  assert(layout.bossAnchor.x-pivot.x+left>=0,'frame '+frame+' has no cropped body on the left');
  assert(layout.bossAnchor.x-pivot.x+right<layout.width,'frame '+frame+' fits on the right');
  assert(layout.bossAnchor.y-pivot.y+top>=0,'frame '+frame+' keeps the head visible');
  assert(layout.bossAnchor.y-pivot.y+bottom<layout.height,'frame '+frame+' keeps its waterline visible');
 }
});

test('the boss remains in the sea while melee attackers can approach its contact point',()=>{
 const nav=navigation();
 assert.equal(nav.walkable(layout.bossAnchor.x,layout.bossAnchor.y),false);
 const approach=nav.path(layout.spawn,layout.hitPoint).at(-1);
 assert.equal(nav.walkable(approach.x,approach.y),true);
 assert(Math.hypot(approach.x-layout.hitPoint.x,approach.y-layout.hitPoint.y)<=20);
});
