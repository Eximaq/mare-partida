'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const weather=require('../ambient-weather.js');
const view={width:320,height:220};
function pixels(w,camera={x:0,y:0},width=320,height=220){
  const canvas=createCanvas(380,280),ctx=canvas.getContext('2d');
  w.draw(ctx,camera,width,height);return ctx.getImageData(0,0,380,280).data;
}
const visible=data=>data.some((v,i)=>i%4===3&&v>0);

test('outdoor families render contextual weather while interiors retain their local effects',()=>{
  const w=weather.create();
  const cases=[['dawn','leaves'],['rare','leaves'],['syrup','leaves'],['conchas','sea'],['orange','sea'],['baratie','sea'],['arlong','sea'],['enies-lobby-05','sea'],['marineford-06','sea'],['marineford','sea'],['arena-espadachins','sea'],['loguetown','rain'],['thriller-bark-04','rain'],['sabaody-04','resin'],['alabasta','dust'],['alubarna-05','dust'],['skypiea-04','sky']];
  for(const [id,mode]of cases){
    w.update(id,.016,view);assert.equal(w.stats().mode,mode,id);
    assert(visible(pixels(w)),`${id} has visible ambient detail`);
    assert(w.stats().count>0&&w.stats().count<=64,id);
  }
  for(const id of ['impel-down','quest-dungeons','lobby','unknown']){
    w.update(id,.016,view);assert.equal(w.stats().count,0,id);assert(!visible(pixels(w)),id);
  }
});

test('rain advances smoothly, explicit pause retains its pose, and reduced or hidden suppresses it',()=>{
  const w=weather.create();w.update('loguetown',.016,view);
  const first=pixels(w);assert(visible(first));
  w.update('loguetown',.05,view);const moving=pixels(w);assert.notDeepEqual(first,moving);
  const time=w.stats().time;w.update('loguetown',10,{...view,paused:true});
  assert.equal(w.stats().time,time);assert.deepEqual(pixels(w),moving);
  w.update('loguetown',.016,{...view,reduced:true});assert.equal(w.stats().count,0);assert(!visible(pixels(w)));
  w.update('loguetown',.016,{...view,hidden:true});assert.equal(w.stats().time,time);assert(!visible(pixels(w)));
  w.update('loguetown',.016,view);assert(w.stats().time-time<=.017);assert(visible(pixels(w)));
});

test('returning to a region resets the pool instead of carrying particles across maps',()=>{
  const w=weather.create();w.update('loguetown',.016,view);
  const fresh=pixels(w);assert(visible(fresh));
  for(let i=0;i<30;i++)w.update('loguetown',.03,view);
  w.update('thriller-bark-01',.016,view);w.update('loguetown',.016,view);
  assert.deepEqual(pixels(w),fresh);
});

test('weather clips to the viewport and restores the caller canvas state',()=>{
  const w=weather.create();w.update('loguetown',.016,{width:100,height:80});
  const c=createCanvas(180,160),ctx=c.getContext('2d');ctx.globalAlpha=.7;ctx.lineWidth=3;const alpha=ctx.globalAlpha;
  w.draw(ctx,{x:35,y:29},100,80);
  assert.equal(ctx.globalAlpha,alpha);assert.equal(ctx.lineWidth,3);
  const data=ctx.getImageData(0,0,180,160).data;let drawn=0;
  for(let y=0;y<160;y++)for(let x=0;x<180;x++)if(data[(y*180+x)*4+3]){
    drawn++;assert(x>=35&&x<135&&y>=29&&y<109,`weather outside view at ${x},${y}`);
  }
  assert(drawn>0);
});

test('invalid frame data cannot poison the clock or send non-finite coordinates to canvas',()=>{
  const w=weather.create();assert.doesNotThrow(()=>w.update(null,NaN,{width:NaN,height:Infinity}));
  w.update('loguetown',.016,view);const before=w.stats().time;
  w.update('loguetown',NaN,{width:NaN,height:Infinity,frameMs:NaN});assert.equal(w.stats().time,before);
  assert(!visible(pixels(w,{x:NaN,y:0})));
  assert(!visible(pixels(w,{x:0,y:0},Infinity,200)));
  w.update('loguetown',.016,view);assert(visible(pixels(w)));assert(Number.isFinite(w.stats().time));
});

test('sustained slow frames reduce weather work and recovery stays within the fixed pool',()=>{
  const w=weather.create();w.update('loguetown',.016,view);const full=w.stats().count;
  for(let i=0;i<100;i++)w.update('loguetown',.04,{...view,frameMs:40});
  assert(w.stats().count<full);assert(w.stats().density>=.25);assert.equal(w.stats().capacity,64);
  for(let i=0;i<400;i++)w.update('loguetown',.016,{...view,frameMs:16});
  assert(w.stats().count>0&&w.stats().count<=64);
});
