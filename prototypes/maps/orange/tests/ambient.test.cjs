'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createCanvas} = require('@napi-rs/canvas');
const file = path.resolve(__dirname, '../ambient.js');
const A = fs.existsSync(file) ? require(file) : null;
const camera = {x:0,y:0,width:640,height:480};
const object = {id:'test-brazier-flag',kind:'campBrazier',x:100,y:130,w:160,h:180,base:310,feet:[{x:150,y:294,w:25,h:16}],flag:{x:.45,y:.15,width:88,height:49,pole:100},fire:{x:.5,y:.35,width:28,height:48},smoke:{x:.5,y:.1,width:25,height:95},lantern:{x:.1,y:.45,radius:18},bunting:{from:[.1,.62],to:[.9,.62],sag:12,count:5}};
const pixels = canvas => Buffer.from(canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data);
function renderObject(time,enabled) { assert(A,'OrangeAmbient implementation is present');const c=createCanvas(640,480);A.drawObject(c.getContext('2d'),object,100,130,time,enabled,camera);return pixels(c); }

test('ambient off freezes cloth, pennants, fire, smoke and lamps while retaining their artwork',()=>{
  const a=renderObject(100,false),b=renderObject(9840,false);
  assert.deepEqual(a,b,'reduced motion must freeze all object effects');
  assert(a.some((v,i)=>i%4===3&&v>0),'static flags and fire remain visible');
});

test('flag remains attached to its pole while its free edge moves',()=>{
  assert(A,'OrangeAmbient implementation is present');
  const a=A.flagProfile(88,49,100,true,2),b=A.flagProfile(88,49,1640,true,2);
  assert.deepEqual(a[0],{x:0,y:0},'cloth starts exactly at the fixed pole');
  assert.deepEqual(b[0],{x:0,y:0},'the anchor never oscillates');
  assert.notEqual(a[a.length-1].y,b[b.length-1].y,'wind reaches the free edge');
  for(const p of [...a,...b])assert(Math.abs(p.y)<=15,'cloth displacement stays gentle');
});

test('object effects animate deterministically without moving collision feet',()=>{
  const original=JSON.stringify(object),a=renderObject(100,true),b=renderObject(1640,true),repeat=renderObject(100,true);
  assert.notDeepEqual(a,b,'active effects produce different rendered frames');
  assert.deepEqual(a,repeat,'phase depends only on time, not accumulated state');
  assert.equal(JSON.stringify(object),original,'visual motion never edits object positions or feet');
});

test('declarative character breathing fixes the soles in place and remains still with ambient disabled',()=>{
  assert(A,'OrangeAmbient implementation is present');
  const sprite=createCanvas(40,100),s=sprite.getContext('2d');s.fillStyle='#ffffff';s.fillRect(10,0,20,100);s.fillStyle='#0000ff';s.fillRect(10,95,20,5);
  const character={id:'buggy-a',kind:'buggy',breathing:{amplitude:.006,speed:1.75,fixedFootFraction:.12},x:100,y:100,w:40,h:100,base:200,feet:[]};
  function draw(t,on){const c=createCanvas(250,250);assert.equal(A.drawSprite(c.getContext('2d'),sprite,character,100,100,t,on),true);return c;}
  const a=draw(200,true),b=draw(2800,true),offA=draw(200,false),offB=draw(2800,false);
  assert.deepEqual(pixels(offA),pixels(offB));
  assert.notDeepEqual(pixels(a),pixels(b),'upper body breathes');
  const region=c=>Buffer.from(c.getContext('2d').getImageData(95,195,50,10).data);
  assert.deepEqual(region(a),region(b),'the bottom 5 pixels stay fixed');
});

test('ambient weather is masked to authored zones and culled outside the camera',()=>{
  assert(A,'OrangeAmbient implementation is present');
  const map={width:3072,height:2304,inside:()=>true,land:[[0,0],[3072,0],[3072,2304],[0,2304]],ambient:{dust:[{x:300,y:260,rx:160,ry:50}],butterflies:[{x:150,y:230,rx:35,ry:30}],gulls:[{x:400,y:80,rx:150,ry:40}]} };
  const visible=createCanvas(640,480),offscreen=createCanvas(640,480),reduced=createCanvas(640,480);
  A.drawAtmosphere(visible.getContext('2d'),map,3000,camera,true);
  A.drawAtmosphere(offscreen.getContext('2d'),map,3000,{x:2000,y:1800,width:640,height:480},true);
  A.drawAtmosphere(reduced.getContext('2d'),map,3000,camera,false);
  assert(pixels(visible).some((v,i)=>i%4===3&&v>0));
  assert(!pixels(offscreen).some((v,i)=>i%4===3&&v>0),'offscreen zones draw no particles');
  assert(!pixels(reduced).some((v,i)=>i%4===3&&v>0),'reduced motion omits floating weather');
});

test('baked flag cloth moves without redrawing its original silhouette or moving its pole',()=>{
  assert(A,'OrangeAmbient implementation is present');
  const sprite=createCanvas(100,100),s=sprite.getContext('2d');
  s.fillStyle='#0000ff';s.fillRect(24,5,3,90);s.fillStyle='#ffffff';s.fillRect(29,10,60,28);
  const p={id:'test-painted-flag',kind:'piratePavilion',w:100,h:100,x:20,y:20,base:120,clothRegions:[{x:.28,y:.08,w:.64,h:.34}]};
  function draw(t,on){const c=createCanvas(160,160);assert.equal(A.drawSprite(c.getContext('2d'),sprite,p,20,20,t,on),true);return c;}
  const a=draw(100,true),b=draw(1900,true),stillA=draw(100,false),stillB=draw(1900,false);
  assert.notDeepEqual(pixels(a),pixels(b),'painted cloth moves');
  assert.deepEqual(pixels(stillA),pixels(stillB));
  const pole=c=>Buffer.from(c.getContext('2d').getImageData(44,25,3,90).data);
  assert.deepEqual(pole(a),pole(b),'painted mast stays fixed');
  const whiteArea=c=>{const d=pixels(c);let area=0;for(let i=0;i<d.length;i+=4)if(d[i]>180&&d[i+1]>180&&d[i+2]>180)area+=d[i+3]/255;return area;};
  assert(Math.abs(whiteArea(a)-1680)<45,'moving cloth replaces original, without duplicate silhouette');
  assert(Math.abs(whiteArea(b)-1680)<45);
});


test('fountain water stays inside its authored basin and freezes with reduced motion',()=>{
  assert(A,'OrangeAmbient implementation is present');
  const fountain={id:'orange-fountain',kind:'fountain',x:50,y:50,w:240,h:220,base:270,fountain:{x:.5,y:.72,rx:.30,ry:.10,occluders:[[[.4,.4],[.6,.4],[.6,.8],[.4,.8]]]}};
  function draw(t,on){const c=createCanvas(360,330);A.drawObject(c.getContext('2d'),fountain,50,50,t,on,{x:0,y:0,width:360,height:330});return c;}
  const a=draw(400,true),b=draw(2300,true),offA=draw(400,false),offB=draw(2300,false);
  assert.notDeepEqual(pixels(a),pixels(b),'the basin ripples and highlights animate');
  assert.deepEqual(pixels(offA),pixels(offB),'paused fountain retains a still water surface');
  const d=a.getContext('2d').getImageData(0,0,360,330).data;let wet=0;
  for(let y=0;y<330;y++)for(let x=0;x<360;x++){const alpha=d[(y*360+x)*4+3];if(alpha<2)continue;wet++;const ellipse=(x+.5-170)**2/72**2+(y+.5-208.4)**2/22**2;assert(ellipse<1.08,'water remains inside stone rim');}
  assert(wet>100,'fountain displays a water surface');
  assert.equal(a.getContext('2d').getImageData(170,208,1,1).data[3],0,'the central stone pedestal is never overpainted');
});


test('awning flutter leaves its attachment edge fixed',()=>{
  const sprite=createCanvas(100,100),ctx=sprite.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(10,20,80,30);ctx.fillStyle='#ff0000';ctx.fillRect(10,20,80,4);
  const p={id:'orange-awning',kind:'marketStall',w:100,h:100,clothRegions:[{x:.1,y:.2,w:.8,h:.3,anchor:'top',amplitude:3}]};
  function draw(t){const c=createCanvas(140,140);A.drawSprite(c.getContext('2d'),sprite,p,20,20,t,true);return c;}
  const a=draw(100),b=draw(1600);
  assert.notDeepEqual(pixels(a),pixels(b));
  const attachment=c=>Buffer.from(c.getContext('2d').getImageData(31,40,78,2).data);
  assert.deepEqual(attachment(a),attachment(b),'awning remains joined to its top rail');
});
