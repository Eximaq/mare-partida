'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const directory=path.resolve(__dirname,'../assets/ui/pvp-results');

function gifInfo(bytes){
  assert.match(bytes.toString('ascii',0,6),/^GIF8[79]a$/);
  const width=bytes.readUInt16LE(6),height=bytes.readUInt16LE(8);
  let cursor=13,frames=0,duration=0,delay=0,transparent=0,loop=null,hasAlpha=false,opaqueCanvasFrames=0;
  if(bytes[10]&128)cursor+=3*(1<<((bytes[10]&7)+1));
  const blocks=()=>{const values=[];while(bytes[cursor]){const length=bytes[cursor++];assert(cursor+length<=bytes.length);values.push(bytes.subarray(cursor,cursor+length));cursor+=length;}cursor++;return values;};
  while(cursor<bytes.length){
    const kind=bytes[cursor++];if(kind===0x3b)break;
    if(kind===0x21){
      const label=bytes[cursor++],values=blocks();
      if(label===0xf9){delay=values[0].readUInt16LE(1)*10;hasAlpha=!!(values[0][0]&1);if(hasAlpha)transparent++;}
      if(label===0xff&&values[0].toString().startsWith('NETSCAPE'))loop=values[1].readUInt16LE(1);
    }else if(kind===0x2c){
      const packed=bytes[cursor+8],w=bytes.readUInt16LE(cursor+4),h=bytes.readUInt16LE(cursor+6);cursor+=9;
      if(w===width&&h===height&&!hasAlpha)opaqueCanvasFrames++;
      if(packed&128)cursor+=3*(1<<((packed&7)+1));
      cursor++;blocks();frames++;duration+=delay;delay=0;
    }else assert.fail('Unexpected GIF block '+kind);
  }
  return {width,height,frames,duration,transparent,loop,opaqueCanvasFrames};
}
for(const name of ['victory','defeat'])test(name+' ships a transparent one-shot GIF with a matching reduced-motion image',()=>{
  const bytes=fs.readFileSync(path.join(directory,name+'.gif')),gif=gifInfo(bytes);
  assert(gif.frames>=40,'the result contains a real animation');
  assert(gif.duration>=2500&&gif.duration<=4000,'the result stays brief and readable');
  assert(gif.transparent>0,'GIF preserves transparency');
  assert.equal(gif.opaqueCanvasFrames,0,'a full-screen frame never covers the arena with a solid rectangle');
  assert.equal(gif.loop,null,'a result must not loop indefinitely');
  assert(bytes.length<2*1024*1024,'result asset stays within the two-megabyte budget');
  const still=fs.readFileSync(path.join(directory,name+'.png'));
  assert.equal(still.toString('ascii',12,16),'IHDR');
  assert.equal(still.readUInt32BE(16),gif.width);assert.equal(still.readUInt32BE(20),gif.height);
  assert.equal(still[25],6,'reduced motion keeps RGBA transparency');
});
