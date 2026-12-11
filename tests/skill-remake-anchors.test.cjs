'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const remake=require('../skill-remake-runtime.js');
const color=[61,91,157,255];
global.Image=class{constructor(){this.complete=false;this.naturalWidth=0;this.naturalHeight=0;}};
const hoya=require('../hoya-system.js');
const expansion=require('../rank-c-expansion.js');
const peer=require('../peer-fruit-art.js');

async function groundedRenderer(binding){
 const image=createCanvas(8,8),paint=image.getContext('2d');
 paint.fillStyle='rgb(61,91,157)';paint.fillRect(0,0,8,8);
 const clip={image:'grounded.webp',sheet:[8,8],canvas:[8,8],anchor:[4,8],frames:[{x:0,y:0,w:8,h:8,durationMs:1000}]};
 const renderer=remake.createRenderer({manifest:{version:1,clips:{clip},bindings:{[binding]:'clip'}},loadImage:async()=>image});
 global.MareSkillRemake=renderer;await renderer.preload([binding]);return renderer;
}
const pixel=(ctx,x,y)=>Array.from(ctx.getImageData(x,y,1,1).data);
function assertFoot(ctx,x,y){
 assert.deepEqual(pixel(ctx,x,y-1),color,'The atlas must reach the confirmed foot position.');
 assert.notDeepEqual(pixel(ctx,x,y),color,'The atlas must stop at the foot position.');
}

for(const [kind,x,legacyY,feetY,width,height]of [
 ['summoner',200,262,300,128,128],
 ['buff',200,236,300,128,128],
 ['buff',200,272,400,256,256]
])test(`Hoya ${kind} at ${height}px restores its grounded pivot from the legacy effect center`,async()=>{
 const renderer=await groundedRenderer('hoya:'+kind),ctx=createCanvas(500,500).getContext('2d');
 try{assert.equal(hoya.drawEffect(ctx,kind,x,legacyY,200,{width,height}),true);assertFoot(ctx,x,feetY);}
 finally{renderer.dispose();}
});

for(const [kind,mode]of [['revolution','loop'],['deposition','hold']])test(`Kobu ${kind} plants its authored flag pivot at the confirmed floor point`,async()=>{
 const renderer=await groundedRenderer('rank-c-expansion:'+kind),ctx=createCanvas(500,500).getContext('2d');
 try{assert.equal(expansion.drawEffect(ctx,kind,200,268,2000,{width:64,mode}),true);assertFoot(ctx,200,300);}
 finally{renderer.dispose();}
});

test('peer Hoya keeps the buff under its scaled genie without changing confirmed state',async()=>{
 const renderer=await groundedRenderer('hoya:buff'),ctx=createCanvas(500,500).getContext('2d');
 const visual={now:.2,effects:{genie:{started:0,until:2,at:0,buffUntil:2,x:200,y:400,direction:'south',scale:2}}},hero={x:300,y:400,hp:100};
 const before=JSON.stringify({visual,hero});
 try{assert.equal(peer.draw(ctx,visual,hero,[],'front'),true);assertFoot(ctx,200,400);assert.equal(JSON.stringify({visual,hero}),before);}
 finally{renderer.dispose();}
});

test('peer Kobu uses the same grounded pivot as the local flag and preserves confirmed state',async()=>{
 const renderer=await groundedRenderer('rank-c-expansion:revolution'),ctx=createCanvas(500,500).getContext('2d');
 const visual={now:2.1,effects:{flags:[{kind:'revolution',started:0,until:3,x:200,y:300}]}},hero={x:300,y:300,hp:100};
 const before=JSON.stringify({visual,hero});
 try{assert.equal(peer.draw(ctx,visual,hero,[],'front'),true);assertFoot(ctx,200,300);assert.equal(JSON.stringify({visual,hero}),before);}
 finally{renderer.dispose();}
});

test('Bomu projectile effects keep their centered position when grounded flags are corrected',async()=>{
 const renderer=await groundedRenderer('rank-c-expansion:breath'),ctx=createCanvas(500,500).getContext('2d');
 try{assert.equal(expansion.drawEffect(ctx,'breath',200,276,200,{width:64,mode:'flight'}),true);assertFoot(ctx,200,276);}
 finally{renderer.dispose();}
});

for(const [label,api,kind,x,y,width,elapsed]of [
 ['Hoya',hoya,'buff',200,236,128,200],
 ['Kobu',expansion,'revolution',200,268,64,2000]
])test(`${label} keeps the legacy center when a new WebP binding is unavailable`,()=>{
 const renderer=remake.createRenderer(),cache=global.MareFruitArtCache,original=cache.image;
 const frames=api.effects[kind].rework?.frames||api.effects[kind].frames;
 const image=createCanvas(Math.max(...frames.map(f=>f.x+f.w)),Math.max(...frames.map(f=>f.y+f.h))),paint=image.getContext('2d');
 paint.fillStyle='rgb(61,91,157)';paint.fillRect(0,0,image.width,image.height);image.complete=true;image.naturalWidth=image.width;
 cache.image=()=>image;global.MareSkillRemake=renderer;
 const ctx=createCanvas(500,500).getContext('2d');
 try{assert.equal(api.drawEffect(ctx,kind,x,y,elapsed,{width}),true);assertFoot(ctx,x,y+width/2);}
 finally{cache.image=original;renderer.dispose();}
});
