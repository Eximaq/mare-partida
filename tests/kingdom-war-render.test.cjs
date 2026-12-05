'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {ROOT,load,draw,region,createCanvas}=require('./helpers/kingdom-war-render-harness.cjs');
let pending;
async function scene(){
  assert.ok(fs.existsSync(path.join(ROOT,'kingdom-war-arena.js')),'Guerra dos Reinos requires its own modular arena renderer');
  return pending||(pending=load());
}

test('the war arena prepares independent transparent props without changing combat geometry',async()=>{
  const s=await scene(),geometry=JSON.stringify(s.data.map);
  assert.equal(s.renderer.state(),'ready');assert.equal(s.renderer.map.id,'kingdom-war-bastion');
  assert.equal(s.renderer.props().length,7);
  for(const p of s.renderer.props()){
    const original=s.art.objects.find(o=>o.id===p.id);assert.equal(p.base,original.base);
    assert.ok([p.x,p.y,p.w,p.h,p.base].every(Number.isFinite));
    const canvas=createCanvas(800,500),c=canvas.getContext('2d');c.translate(400-p.cx,450-p.base);
    assert.equal(s.renderer.drawProp(c,p,0,true),true);
    const pixels=region(canvas,0,0,800,500);assert.ok(pixels.some((v,i)=>i%4===3&&v>128));
    assert.ok(pixels.some((v,i)=>i%4===3&&v===0),'props remain transparent for actor depth sorting');
  }
  assert.equal(JSON.stringify(s.data.map),geometry);
});

test('animated water cannot ripple or tint the open combat floor',async()=>{
  const s=await scene(),a=draw(s,1,false,undefined,true),b=draw(s,3,false,undefined,true);
  assert.deepEqual(region(a,620,570,1050,580),region(b,620,570,1050,580),'all central combat ground remains stable');
  assert.notDeepEqual(region(a,0,0,220,220),region(b,0,0,220,220),'offshore water visibly moves');
  for(const [x,y]of [[256,480],[2048,480],[256,1248],[2048,1248],[1152,896]]){
    assert.equal(s.context.MareKingdomWarTerrain.waterAt(s.data,s.art,x,y),false,JSON.stringify({x,y}));
  }
  assert.equal(s.context.MareKingdomWarTerrain.waterAt(s.data,s.art,30,30),true);
});

test('neighboring atlas cells cannot bleed into the edges of repeated water material',async()=>{
  const s=await load({mutate:input=>{
    const c=input.sheets['materials.png'].getContext('2d');
    c.fillStyle='#ff00ff';c.fillRect(0,0,768,512);
    c.fillStyle='#163c58';c.fillRect(256,256,256,256);
    input.art.materials.water={sheet:'materials',rect:[256,256,256,256],size:192};
  }});
  const canvas=draw(s,0,true,{x:0,y:0,width:600,height:210},true),interior=region(canvas,45,45,1,1);
  for(const [x,y]of [[191,45],[192,45],[383,45],[384,45],[45,191],[45,192]]){
    assert.deepEqual(region(canvas,x,y,1,1),interior,'water cell edge must remain its original color at '+x+','+y);
  }
});

test('foliage and cloth move while roots and rigid architecture remain fixed',async()=>{
  const s=await scene();
  function single(id,time){const p=s.renderer.props().find(p=>p.id===id),canvas=createCanvas(900,600),c=canvas.getContext('2d');
    c.translate(400-p.cx,500-p.base);s.renderer.drawProp(c,p,time,false);return canvas;}
  const treeA=single('western-tree',4),treeB=single('western-tree',6);
  assert.notDeepEqual(region(treeA,300,280,200,160),region(treeB,300,280,200,160),'canopy must respond to wind');
  assert.deepEqual(region(treeA,300,475,200,26),region(treeB,300,475,200,26),'tree contact with ground cannot slide');
  const staticA=single('north-bastion',7),staticB=single('north-bastion',9);
  assert.deepEqual(region(staticA,0,0,900,600),region(staticB,0,0,900,600),'masonry does not sway');
  const clothA=single('west-banner',10),clothB=single('west-banner',12);
  assert.notDeepEqual(region(clothA,330,410,160,100),region(clothB,330,410,160,100),'free cloth edge must animate');
});

test('distant seabirds use the original atlas artwork above the northern sea',async()=>{
  const s=await load({mutate:input=>{input.art.frames.gull={sheet:'details',rect:[128,128,128,128]};}});
  const camera={x:0,y:0,width:320,height:200},canvas=createCanvas(camera.width,camera.height),c=canvas.getContext('2d');
  s.renderer.ground(c,camera,camera.width,camera.height,0,true);c.clearRect(0,0,camera.width,camera.height);
  s.renderer.foreground(c,camera,camera.width,camera.height,0,true);
  const pixels=region(canvas,145,65,75,70);let originalPixels=0;
  for(let i=0;i<pixels.length;i+=4)if(pixels[i]>160&&pixels[i+1]<115&&pixels[i+2]<100&&pixels[i+3]>128)originalPixels++;
  assert.ok(originalPixels>40,'the seabird must show the original colored fixture sprite, not a procedural outline');
});

test('the complete ambient image freezes on pause and resumes without accumulated time',async()=>{
  const s=await load(),camera={x:0,y:0,width:900,height:620};
  const a=draw(s,1,false,camera),b=draw(s,3,false,camera),paused=draw(s,5,true,camera),later=draw(s,100,true,camera),resumed=draw(s,200,false,camera);
  assert.notDeepEqual(region(a,0,0,900,620),region(b,0,0,900,620));
  assert.deepEqual(region(b,0,0,900,620),region(paused,0,0,900,620));
  assert.deepEqual(region(paused,0,0,900,620),region(later,0,0,900,620));
  assert.deepEqual(region(later,0,0,900,620),region(resumed,0,0,900,620));
  const next=draw(s,201,false,camera);assert.notDeepEqual(region(resumed,0,0,900,620),region(next,0,0,900,620));
});

test('reduced motion and hidden documents preserve the last ambient pose',async()=>{
  const s=await load({reduced:true}),camera={x:0,y:0,width:600,height:500};
  const a=draw(s,1,false,camera),b=draw(s,10,false,camera);
  assert.deepEqual(region(a,0,0,600,500),region(b,0,0,600,500));
  s.media.matches=false;draw(s,11,false,camera);const c=draw(s,12,false,camera);
  assert.notDeepEqual(region(b,0,0,600,500),region(c,0,0,600,500));
  s.document.hidden=true;const d=draw(s,20,false,camera),e=draw(s,70,false,camera);
  assert.deepEqual(region(c,0,0,600,500),region(d,0,0,600,500));
  assert.deepEqual(region(d,0,0,600,500),region(e,0,0,600,500));
});

test('desktop and narrow crops use the same world pixels and never rebuild terrain per frame',async()=>{
  const s=await load(),full=draw(s,0,true);
  for(const camera of [{x:300,y:430,width:1366,height:768},{x:162,y:332,width:390,height:844}]){
    const crop=draw(s,99,true,camera),a=region(crop,4,4,camera.width-8,camera.height-8),b=region(full,camera.x+4,camera.y+4,camera.width-8,camera.height-8);
    let diff=0;for(let i=0;i<a.length;i++){diff+=Math.abs(a[i]-b[i]);if(i%4===3)assert.equal(a[i],255);}
    assert.ok(diff/a.length<.08,'crop must use the same world-space appearance');
  }
  for(let i=0;i<6;i++)draw(s,100+i,true,{x:820,y:750,width:480,height:280});
  const info=s.renderer.diagnostics();assert.equal(info.terrainBuilds,1);assert.equal(info.drawn,0,'offscreen scenery is culled');
});

test('an image failure stays failed and cannot expose partial scenery as ready',async()=>{
  const s=await load({prepare:false,fail:'nature.png'});
  await assert.rejects(s.renderer.prepare(),/unavailable/);assert.equal(s.renderer.state(),'failed');
  assert.equal(s.renderer.props().length,0);assert.equal(s.renderer.ground(createCanvas(2,2).getContext('2d'),{x:0,y:0},2,2,0),false);
});

test('out-of-bounds atlas crops are rejected before a scene becomes ready',async()=>{
  const s=await load({prepare:false,mutate:input=>{input.art.frames.bastion.rect=[350,300,128,128];}});
  await assert.rejects(s.renderer.prepare(),/recorte|crop/i);assert.equal(s.renderer.state(),'failed');assert.equal(s.renderer.props().length,0);
});
