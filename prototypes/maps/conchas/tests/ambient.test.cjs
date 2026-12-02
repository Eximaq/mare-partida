'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createCanvas} = require('@napi-rs/canvas');
const file = path.resolve(__dirname, '../ambient.js');
const A = fs.existsSync(file) ? require(file) : null;
const camera = {x:0,y:0,width:640,height:480};
const object = {id:'test-brazier-flag',kind:'brazier',x:100,y:130,w:160,h:180,base:310,feet:[{x:150,y:294,w:25,h:16}],flag:{x:.45,y:.15,width:88,height:49,pole:100},fire:{x:.5,y:.35,width:28,height:48},smoke:{x:.5,y:.1,width:25,height:95}};
const pixels = canvas => Buffer.from(canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data);
function renderObject(time,enabled) { assert(A,'ConchasAmbient implementation is present');const c=createCanvas(640,480);A.drawObject(c.getContext('2d'),object,100,130,time,enabled,camera);return pixels(c); }

test('ambient off keeps flags, fire and smoke visually still while retaining their artwork',()=>{
  const a=renderObject(100,false),b=renderObject(9840,false);
  assert.deepEqual(a,b,'reduced motion must freeze all object effects');
  assert(a.some((v,i)=>i%4===3&&v>0),'static flags and fire remain visible');
});

test('flag remains attached to its pole while its free edge moves',()=>{
  assert(A,'ConchasAmbient implementation is present');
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

test('guard breathing fixes the soles in place and remains still with ambient disabled',()=>{
  assert(A,'ConchasAmbient implementation is present');
  const sprite=createCanvas(40,100),s=sprite.getContext('2d');s.fillStyle='#ffffff';s.fillRect(10,0,20,100);s.fillStyle='#0000ff';s.fillRect(10,95,20,5);
  const guard={id:'guard-a',kind:'guard',x:100,y:100,w:40,h:100,base:200,feet:[]};
  function draw(t,on){const c=createCanvas(250,250);assert.equal(A.drawSprite(c.getContext('2d'),sprite,guard,100,100,t,on),true);return c;}
  const a=draw(200,true),b=draw(2800,true),offA=draw(200,false),offB=draw(2800,false);
  assert.deepEqual(pixels(offA),pixels(offB));
  assert.notDeepEqual(pixels(a),pixels(b),'upper body breathes');
  const region=c=>Buffer.from(c.getContext('2d').getImageData(95,195,50,10).data);
  assert.deepEqual(region(a),region(b),'the bottom 5 pixels stay fixed');
});

test('ambient weather is masked to authored zones and culled outside the camera',()=>{
  assert(A,'ConchasAmbient implementation is present');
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
  assert(A,'ConchasAmbient implementation is present');
  const sprite=createCanvas(100,100),s=sprite.getContext('2d');
  s.fillStyle='#0000ff';s.fillRect(24,5,3,90);s.fillStyle='#ffffff';s.fillRect(29,10,60,28);
  const p={id:'test-painted-flag',kind:'marineHQ',w:100,h:100,x:20,y:20,base:120,clothRegions:[{x:.28,y:.08,w:.64,h:.34}]};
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
