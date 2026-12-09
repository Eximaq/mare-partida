'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createCanvas,Image}=require('@napi-rs/canvas');
const rootDir=path.resolve(__dirname,'..');
const maps=[['dawn','Dawn'],['conchas','Conchas'],['orange','Orange'],['rare','Rare']];
const atlas=createCanvas(1536,1024),paint=atlas.getContext('2d');
for(const [i,color]of ['#237347','#2a824d','#ad7b42','#d1b36c','#207c9a','#8b8a7e'].entries()){
  paint.fillStyle=color;paint.fillRect(i%3*512,Math.floor(i/3)*512,512,512);
}
const atlasUrl=atlas.toDataURL('image/png');

function fixture(){
  return {width:192,height:144,step:16,land:[[0,0],[128,0],[128,100],[0,100]],
    pier:{x:55,y:90,w:20,h:40},roads:[],plaza:[],sandZones:[],interactions:[],
    assets:{materials:'shared.png'},atlas:{sample:{sheet:'materials',rect:[0,0,8,8]}},
    objects:[{id:'sample',kind:'sample',x:32,y:24,w:16,h:16,base:40,feet:[{x:37,y:37,w:6,h:3}]}],
    inside:(x,y)=>x>=0&&x<=128&&y>=0&&y<=100,onRoad:()=>false};
}
function context(bitmap){
  const counts={encodes:0,loads:0},blobs=new Map();let nextBlob=0;
  class AtlasImage extends Image{
    set src(value){counts.loads++;super.src=value==='shared.png'?atlasUrl:(blobs.get(value)||value);}
    get src(){return super.src;}
  }
  const box={console,Image:AtlasImage,performance,setTimeout,
    URL:{createObjectURL(bytes){const url='blob:fixture/'+(++nextBlob);blobs.set(url,bytes);return url;},revokeObjectURL:url=>blobs.delete(url)},
    document:{hidden:false,createElement(){
      const canvas=createCanvas(1,1),data=canvas.toDataURL.bind(canvas);
      canvas.toDataURL=(...args)=>{counts.encodes++;return data(...args);};
      // The old Conchas path encodes a Blob instead of a data URL.
      canvas.toBlob=callback=>{counts.encodes++;callback(canvas.toBuffer('image/png'));};
      return canvas;
    },currentScript:null}};
  // ImageBitmap itself belongs to the browser; this boundary double copies real
  // pixels. Every terrain build, crop, release and draw remains production code.
  if(bitmap==='supported')box.createImageBitmap=async source=>{
    const image=createCanvas(source.width,source.height);image.getContext('2d').drawImage(source,0,0);return image;
  };
  if(bitmap==='rejected')box.createImageBitmap=async()=>{throw new Error('bitmap unavailable for this canvas');};
  vm.createContext(box);
  const load=file=>vm.runInContext(fs.readFileSync(path.join(rootDir,file),'utf8'),box,{filename:file});
  load('world-ambient-motion.js');
  // Standalone previews have no shared helper; their Canvas fallback must work too.
  if(bitmap!=='missing'&&fs.existsSync(path.join(rootDir,'world-surface-cache.js')))load('world-surface-cache.js');
  for(const [id,prefix]of maps){box[prefix+'Map']=fixture();load(`prototypes/maps/${id}/terrain.js`);load(`prototypes/maps/${id}/world.js`);}
  return {box,counts};
}
function render(world){
  const canvas=createCanvas(192,144),ctx=canvas.getContext('2d');
  assert.equal(world.layers.ground(ctx,{x:0,y:0,width:192,height:144},0),true);
  return {canvas,ctx};
}

// A reintroduced PNG round trip delays first paint. A careless cleanup such as
// ground.width=1 after a bitmap failure erases the fallback terrain permanently.
for(const [id,prefix]of maps)for(const bitmap of ['supported','missing','rejected']){
  test(`${id}: cache preparation keeps terrain and sprites drawable with bitmap ${bitmap}`,async()=>{
    const {box,counts}=context(bitmap),world=box[prefix+'World'],map=box[prefix+'Map'];
    const before=JSON.stringify(map);
    await world.init({includeHero:false});
    const first=render(world),pixels=first.ctx.getImageData(0,0,192,144).data;
    assert.equal(pixels[3],255,'terrain survives source cleanup');
    const isolated=createCanvas(192,144),ctx=isolated.getContext('2d');
    world.layers.prop(ctx,map.objects[0],0,{x:0,y:0,width:192,height:144});
    assert.deepEqual([...ctx.getImageData(37,29,1,1).data],[35,115,71,255],'sprite cutout survives source cleanup');
    await world.init({includeHero:false});
    assert.deepEqual(render(world).ctx.getImageData(0,0,192,144).data,pixels,'later prepare preserves cached pixels');
    assert.equal(JSON.stringify(map),before,'cache policy cannot change geometry or anchors');
    assert.equal(counts.encodes,0,'first paint must not encode generated canvases as PNG');
  });
}

// Sister maps must share the decoded atlas, not only its HTTP cache entry.
test('sister maps reuse one image decode for a shared source URL',async()=>{
  const {box,counts}=context('supported');
  await Promise.all([box.DawnWorld.init({includeHero:false}),box.OrangeWorld.init({includeHero:false})]);
  assert.equal(counts.loads,1,'two worlds use the same decoded source image');
  assert.equal(render(box.DawnWorld).ctx.getImageData(12,12,1,1).data[3],255);
  assert.equal(render(box.OrangeWorld).ctx.getImageData(12,12,1,1).data[3],255);
});
