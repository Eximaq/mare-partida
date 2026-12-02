'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {pathToFileURL,fileURLToPath}=require('node:url');
const repo=path.resolve(__dirname,'..');
const source=require('../daily-sword-arena-data.js');
function load(name){const file=path.join(repo,name);assert.ok(fs.existsSync(file),name+' must be available');return require(file);}
function inPolygon(points,x,y){let inside=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const a=points[i],b=points[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inside=!inside;}return inside;}

test('every physical object receives its own replacement without changing the arena',()=>{
  const data=load('seven-blades-data.js'),before=JSON.stringify(source),objects=data.objects(source);
  assert.equal(objects.filter(p=>p.sourceId).length,29);
  assert.equal(new Set(objects.map(p=>p.id)).size,objects.length);
  for(const original of source.props){
    const replacement=objects.find(p=>p.sourceId===original.id);
    assert.ok(replacement,original.id);assert.equal(replacement.base,original.base);
    assert.equal(replacement.tall,original.h>56,'existing scenery must retain its player silhouette eligibility');
    assert.deepEqual(replacement.ground,original.ground);
    assert.deepEqual(replacement.feet,original.feet||[original.ground]);
    assert.ok(Number.isFinite(replacement.x+replacement.y+replacement.w+replacement.h));
  }
  assert.equal(JSON.stringify(source),before);
});

test('decorative planting leaves the duel, gate, goals and all twelve arrivals clear',()=>{
  const data=load('seven-blades-data.js'),plants=data.objects(source).filter(p=>!p.sourceId);
  assert.ok(plants.length>=30,'authored peripheral planting');
  const approaches=[source.spawn,source.bossSpawn,...source.entryPoints,...source.goals];
  for(const p of plants){
    assert.equal(source.rows[Math.floor(p.base/16)]?.[Math.floor(p.cx/16)],'g');
    for(const [x,y] of [[p.x,p.y],[p.x+p.w,p.y],[p.x,p.y+p.h],[p.x+p.w,p.y+p.h],[p.cx,p.base]])assert.equal(inPolygon(source.combatArea,x,y),false,p.id+' overlaps the duel');
    assert.ok(approaches.every(a=>Math.hypot(p.cx-a.x,p.base-a.y)>80),p.id+' blocks an approach');
    assert.ok(p.cx<900||p.cx>1150||p.base>560,p.id+' obstructs the northern gate');
  }
});

test('the rendered island follows every existing floor cell, including coast and holes',()=>{
  const terrain=load('seven-blades-terrain.js'),before=JSON.stringify(source),g=terrain.geometry(source);
  for(let row=0;row<source.rows.length;row++)for(let col=0;col<source.rows[row].length;col++){
    assert.equal(terrain.contains(g.land,col*16+8,row*16+8),source.rows[row][col]==='g',col+','+row);
  }
  assert.deepEqual(g.arena,source.combatArea);assert.equal(JSON.stringify(source),before);
});

test('original object atlases retain real alpha and complete crop/effect metadata',()=>{
  const {PNG}=require('pngjs'),dir=path.join(repo,'assets/seven-blades-hd'),atlasFile=path.join(dir,'atlas.json');
  assert.ok(fs.existsSync(atlasFile),'Seven Blades atlas must exist');
  const atlas=JSON.parse(fs.readFileSync(atlasFile)),sheets=new Map();
  for(const [kind,frame]of Object.entries(atlas.frames)){
    const file=path.join(dir,atlas.sheets[frame.sheet]);
    if(!sheets.has(file))sheets.set(file,PNG.sync.read(fs.readFileSync(file)));
    const im=sheets.get(file),[x,y,w,h]=frame.rect;
    assert.ok(x>=0&&y>=0&&w>0&&h>0&&x+w<=im.width&&y+h<=im.height,kind+' crop');
    let empty=0,solid=0;for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++){const alpha=im.data[(yy*im.width+xx)*4+3];if(alpha===0)empty++;if(alpha>240)solid++;}
    assert.ok(empty>20&&solid>100,kind+' needs real transparency and visible art');
    assert.ok(frame.pivotNormalized.every(v=>Number.isFinite(v)&&v>=0&&v<=1),kind+' pivot');
  }
  assert.ok(atlas.frames.brazier.effects.fireOpening);
  assert.ok(atlas.frames.banner.effects.flag);
});

async function runtime(failedResource=false){
  load('seven-blades-world.js');
  const {createCanvas,Image}=require('@napi-rs/canvas');
  class LocalImage extends Image{set src(v){super.src=String(v).startsWith('file:')?fileURLToPath(v):v;}get src(){return super.src;}}
  const context={console,URL,Image:LocalImage,performance,
    document:{createElement:()=>createCanvas(1,1),currentScript:null},
    fetch:async value=>({ok:!failedResource,json:async()=>JSON.parse(fs.readFileSync(new URL(value),'utf8'))})};
  context.globalThis=context;vm.createContext(context);
  for(const file of ['daily-sword-arena-data.js','world-ambient-motion.js','seven-blades-data.js','seven-blades-terrain.js','seven-blades-world.js']){
    context.document.currentScript={src:pathToFileURL(path.join(repo,file)).href};vm.runInContext(fs.readFileSync(path.join(repo,file),'utf8'),context,{filename:file});
  }
  return {renderer:context.MareSevenBlades,createCanvas};
}

test('objects draw independently, feet remain visible and ambient pause retains the last pose',async()=>{
  const {renderer:r,createCanvas}=await runtime();await r.prepare();assert.equal(r.state(),'ready');
  for(const p of r.props().filter(p=>p.sourceId))for(const f of p.feet){
    assert.ok(p.x<=f.x&&p.x+p.w>=f.x+f.w,p.id+' final x footprint');
    assert.ok(p.y<=f.y&&p.y+p.h>=f.y+f.h,p.id+' final y footprint');
  }
  const cam={x:180,y:760,width:1700,height:950};
  const render=(t,paused)=>{const c=createCanvas(cam.width,cam.height),ctx=c.getContext('2d');ctx.translate(-cam.x,-cam.y);r.ground(ctx,cam,c.width,c.height,t,paused);for(const p of r.props().slice().sort((a,b)=>a.base-b.base))r.prop(ctx,p,t,paused);r.foreground(ctx,cam,c.width,c.height,t,paused);return c.toBuffer('image/png');};
  const a=render(0,false),b=render(2,false),c=render(3,true),d=render(20,true),e=render(21,false),f=render(22,false);
  assert.notDeepEqual(a,b,'fire, wind and water must animate');
  assert.deepEqual(b,c,'first paused frame preserves the last pose');assert.deepEqual(c,d,'pause freezes the whole environment');
  assert.deepEqual(d,e,'resuming does not jump through elapsed pause time');assert.notDeepEqual(e,f);
  const single=createCanvas(cam.width,cam.height),ctx=single.getContext('2d');ctx.translate(-cam.x,-cam.y);
  const brazier=r.props().find(p=>p.kind==='brazier'&&p.base>1000&&p.base<1200);r.prop(ctx,brazier,22,false);
  assert.ok(ctx.getImageData(0,0,single.width,single.height).data.some((v,i)=>i%4===3&&v>0),'brazier must draw without a flattened map or actor');
});

test('a missing atlas reports failed loading instead of silently declaring the map ready',async()=>{
  const {renderer:r}=await runtime(true);await assert.rejects(r.prepare());assert.equal(r.state(),'failed');assert.ok(r.snapshot().error);
});

test('the northern gate shows both physical bases and leaves the 200 pixel passage transparent',async()=>{
  const {renderer:r,createCanvas}=await runtime();await r.prepare();
  const gate=r.props().find(p=>p.kind==='gate'),c=createCanvas(2048,500),ctx=c.getContext('2d');r.prop(ctx,gate,0,false);
  for(const foot of gate.feet)for(const x of [foot.x+8,foot.x+foot.w/2,foot.x+foot.w-8]){
    assert.ok(ctx.getImageData(Math.round(x),450,1,1).data[3]>240,'physical pillar must have visible stone at '+x);
  }
  for(const x of [930,980,1024,1080,1118])assert.ok(ctx.getImageData(x,450,1,1).data[3]<8,'walkable portal opening must remain clear at '+x);
});

test('a hanging banner keeps its upper hem fixed while the free cloth moves',async()=>{
  const {renderer:r,createCanvas}=await runtime();await r.prepare();const p=r.props().find(p=>p.kind==='banner');
  const draw=t=>{const c=createCanvas(2048,1792),ctx=c.getContext('2d');r.prop(ctx,p,t,false);return ctx;};
  const a=draw(0),b=draw(2),[x,y,w]=p.frame.effects.flag,sx=p.w/p.frame.rect[2],sy=p.h/p.frame.rect[3];
  const sample=ctx=>Buffer.from(ctx.getImageData(Math.ceil(p.x+x*sx+2),Math.ceil(p.y+y*sy+1),Math.floor(w*sx-4),7).data);
  assert.ok(sample(a).equals(sample(b)),'the rod and top hem must remain attached');
  const body=ctx=>Buffer.from(ctx.getImageData(Math.floor(p.x),Math.floor(p.y+100),Math.ceil(p.w+5),Math.ceil(p.h-100)).data);
  assert.ok(!body(a).equals(body(b)),'the lower hanging cloth must flutter');
});
