'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const weather=require('../ambient-weather.js'),motion=require('../world-ambient-motion.js');
const pixels=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;

// Catches a weather overlay ignoring indoor masks, clear intervals or shared quality.
test('environment conditions confine weather to open sky and stop rain in a clear interval',()=>{
  const w=weather.create(),environment={rain:1,density:1,windX:1,windY:.2,windStrength:1,skyAt:(x,y)=>x<100};
  w.update('loguetown',.016,{width:240,height:160,environment});const c=createCanvas(240,160);w.draw(c.getContext('2d'),{x:0,y:0},240,160);
  assert.ok(pixels(c).some((v,i)=>i%4===3&&v>0));assert.ok(c.getContext('2d').getImageData(115,0,125,160).data.every(v=>v===0),'covered room has no rain');
  environment.rain=0;w.update('loguetown',.016,{width:240,height:160,environment});assert.equal(w.stats().count,0,'clear weather stops droplets');
  environment.rain=1;environment.density=.25;w.update('loguetown',.016,{width:240,height:160,environment});assert.ok(w.stats().count>0&&w.stats().count<=16);
});

// Catches shared wind not reaching plant/cloth consumers, and moving planted bases.
test('a common wind direction reaches foliage and cloth while attachment points stay fixed',()=>{
  assert.equal(typeof motion.setWind,'function','map wind reaches existing scenery');
  const plant={id:'breeze-fern',x:20,y:20,w:80,h:100,base:120,vegetation:true};
  try{
    motion.setWind({windX:1,windY:0,windStrength:1,time:2});const east=motion.foliageOffset(plant,0,2),clothEast=motion.clothOffset(1,.5,2,'flag',4,'left');
    motion.setWind({windX:-1,windY:0,windStrength:1,time:2});const west=motion.foliageOffset(plant,0,2),clothWest=motion.clothOffset(1,.5,2,'flag',4,'left');
    assert.ok(east>0&&west<0);assert.notDeepEqual(clothEast,clothWest);assert.equal(motion.foliageOffset(plant,.95,2),0);
    assert.deepEqual(motion.clothOffset(0,.5,2,'flag',4,'left'),{x:0,y:0});
  }finally{motion.setWind(null);}
});
