'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {loadReal,draw,region}=require('./helpers/kingdom-war-render-harness.cjs');
let pending;
const scene=()=>pending||(pending=loadReal());

test('the integrated bastion loads its five scenery sheets and every independent depth object',async()=>{
  const s=await scene();assert.equal(s.renderer.state(),'ready');
  assert.deepEqual([...new Set(s.loaded)].sort(),['details','materials','nature','props','structures'].map(p=>'assets/kingdom-war/bastion/'+p+(p==='materials'?'.png':'.webp')).sort());
  for(const source of s.art.objects.filter(p=>p.layer!=='ground')){
    const p=s.renderer.props().find(p=>p.id===source.id);assert.ok(p,'original object missing from depth queue: '+source.id);
    assert.equal(p.anchorY,source.base,'rendering must keep the physical foot anchor');
    if(source.solidVisual)assert.equal(s.data.terrainWalkable(p.cx,p.anchorY,0),false,'solid scenery must not occupy the battlefield: '+p.id);
  }
});

test('the original painted floor stays dry and stable while offshore pixels animate',async()=>{
  const s=await scene(),a=draw(s,1,false,undefined,true),b=draw(s,3,false,undefined,true);
  assert.deepEqual(region(a,280,505,1740,715),region(b,280,505,1740,715),'animated water must never wash over the combat field');
  assert.notDeepEqual(region(a,0,0,400,250),region(b,0,0,400,250),'the ocean must visibly respond to the shared ambient clock');
  const m=s.data.map;
  for(const side of ['attack','defend'])for(let index=0;index<12;index++){
    const p=s.data.spawnFor(side,index);assert.equal(m.terrainWalkable(p.x,p.y),true);
    assert.equal(s.context.MareKingdomWarTerrain.waterAt(s.data,s.art,p.x,p.y),false);
  }
});

test('the real water material has no colored one-pixel atlas seams',async()=>{
  const s=await scene(),canvas=draw(s,3,true,{x:0,y:0,width:2304,height:80},true);
  function column(x){
    const pixels=region(canvas,x,5,1,55),mean=[0,0,0];
    for(let i=0;i<pixels.length;i+=4)for(let channel=0;channel<3;channel++)mean[channel]+=pixels[i+channel]/55;
    return mean;
  }
  for(let seam=s.art.materials.water.size;seam<s.data.map.width;seam+=s.art.materials.water.size){
    for(const [edge,inside]of [[seam-1,seam-2],[seam,seam+1]]){
      const a=column(edge),b=column(inside);
      for(let channel=0;channel<3;channel++)assert.ok(Math.abs(a[channel]-b[channel])<2,
        'atlas seam exceeds 2/255 in mean channel '+channel+' at x='+edge);
    }
  }
});

test('real artwork remains aligned in a narrow crop and freezes without dropping effects',async()=>{
  const s=await scene(),a=draw(s,4),b=draw(s,20,true),c=draw(s,80,true);
  assert.deepEqual(region(a,0,0,2304,1536),region(b,0,0,2304,1536));
  assert.deepEqual(region(b,0,0,2304,1536),region(c,0,0,2304,1536));
  const camera={x:160,y:260,width:390,height:844},narrow=draw(s,80,true,camera);
  const crop=region(narrow,4,4,382,836),whole=region(c,camera.x+4,camera.y+4,382,836);
  let diff=0;for(let i=0;i<crop.length;i++){diff+=Math.abs(crop[i]-whole[i]);if(i%4===3)assert.equal(crop[i],255);}
  assert.ok(diff/crop.length<.08,'narrow view must be the same rendered world');
  assert.equal(s.renderer.diagnostics().terrainBuilds,1);
});
