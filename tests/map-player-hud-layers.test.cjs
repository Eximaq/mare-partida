'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createCanvas,GlobalFonts}=require('@napi-rs/canvas');
// Linux workers may have no system fonts. Rasterize a bundled face on every host.
assert(GlobalFonts.registerFromPath(require.resolve('../assets/ui/entry/fonts/Manrope.ttf'),'Segoe UI'));
const hud=require('../map-player-hud.js');

test('world nameplates are painted after lighting while preserving their original world transform',()=>{
 assert.equal(typeof hud.beginFrame,'function','nameplates need a deferred pass above environment lighting');
 const canvas=createCanvas(240,140),ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,240,140);ctx.translate(20,15);
 hud.beginFrame(ctx);hud.drawNPCName(ctx,100,60,'Nami');
 const before=ctx.getImageData(0,0,240,140).data;assert(before.every(value=>value===255),'drawing names must be deferred');
 ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#142736';ctx.fillRect(0,0,240,140);hud.flush(ctx);
 const reference=createCanvas(240,140),ref=reference.getContext('2d');ref.fillStyle='#142736';ref.fillRect(0,0,240,140);ref.translate(20,15);hud.drawNPCName(ref,100,60,'Nami');
 assert(ref.getImageData(0,0,240,140).data.some((v,i)=>i%4===0&&v!==0x14),'reference contains text');
 assert.deepEqual(ctx.getImageData(0,0,240,140).data,ref.getImageData(0,0,240,140).data);
 assert.equal(ctx.getTransform().e,0,'the nameplate pass must restore the caller transform');
});

test('separate canvases and a cancelled frame cannot leak nameplates into another map',()=>{
 assert.equal(typeof hud.beginFrame,'function');
 const a=createCanvas(160,90).getContext('2d'),b=createCanvas(160,90).getContext('2d');
 hud.beginFrame(a);hud.drawEnemy(a,80,30,'Pirata',{hp:50,maxHP:100,width:62});hud.beginFrame(b);hud.drawNPCName(b,80,30,'Nami');
 hud.cancelFrame(a);hud.flush(a);assert(a.getImageData(0,0,160,90).data.every(v=>v===0));
 hud.flush(b);assert(b.getImageData(0,0,160,90).data.some((v,i)=>i%4===3&&v>0));
});
