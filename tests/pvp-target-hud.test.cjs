'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const Hud=require('../map-player-hud.js');

function render(identity,deferred=false){
 const canvas=createCanvas(300,200),ctx=canvas.getContext('2d');
 if(deferred)Hud.beginFrame(ctx);
 Hud.draw(ctx,150,120,'Rival dos Mares',{hp:100,maxHP:100,energy:50,maxEnergy:100},{level:50,...identity});
 if(deferred)Hud.flush(ctx);
 return ctx;
}
function redPixels(ctx){
 const data=ctx.getImageData(130,35,40,55).data;let total=0;
 for(let i=0;i<data.length;i+=4)if(data[i+3]>100&&data[i]>180&&data[i]>data[i+1]*1.5&&data[i]>data[i+2]*1.25)total++;
 return total;
}
for(const deferred of [false,true])test('only the selected living PvP peer receives a red reticle above its name '+deferred,()=>{
 const selected=render({targeted:true},deferred),idle=render({targeted:false},deferred);
 assert.ok(redPixels(selected)>40,'a visible red target marks the selected player');
 assert.equal(redPixels(idle),0,'other player names do not acquire a red target');
 assert.deepEqual(selected.getImageData(100,105,100,65).data,idle.getImageData(100,105,100,65).data,'the reticle preserves the name, level and resources');
});
test('a PvP reticle sits above an existing title instead of covering it',()=>{
 const marked=render({targeted:true,title:'Almirante',titleColor:'#83d7f0'}),idle=render({title:'Almirante',titleColor:'#83d7f0'});
 assert.ok(redPixels(marked)>40);
 assert.deepEqual(marked.getImageData(80,75,140,30).data,idle.getImageData(80,75,140,30).data);
});
