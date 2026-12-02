'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {loadImage}=require('@napi-rs/canvas');
const filename=path.join(__dirname,'../loguetown-living-objects.js');
function scene(){assert(fs.existsSync(filename),'Loguetown needs an independent original object composition');return require(filename);}
test('all existing solid landmarks retain a visible replacement at their physical base',()=>{
  const original=require('../loguetown-map-data.js');
  const before=JSON.stringify(original.source);
  const objects=scene().objects;
  for(const p of original.props){
    const replacement=objects.filter(o=>o.sourcePropId===p.id);
    assert(replacement.length,p.id+' must not become an invisible physical obstacle');
    assert(replacement.some(o=>Math.abs(o.base-p.base)<.02),p.id+' visible feet align with existing collision');
  }
  assert.equal(JSON.stringify(original.source),before,'presentation does not mutate authoritative geometry');
});
test('every rendered object has its own valid sprite crop inside a shipped original atlas',async()=>{
  const data=scene(),ids=new Set(),images={};
  for(const [key,url]of Object.entries(data.sheets)){
    assert(url.startsWith('assets/loguetown/living-city/'),'scene must load its exclusive artwork');
    images[key]=await loadImage(path.join(__dirname,'..',url));
  }
  for(const p of data.objects){
    assert(!ids.has(p.id),'unique render identity '+p.id);ids.add(p.id);
    assert([p.x,p.y,p.w,p.h,p.base].every(Number.isFinite)&&p.w>0&&p.h>0,p.id+' has drawable bounds');
    const sprite=data.atlas[p.kind];assert(sprite,p.kind+' has an original sprite');
    const [x,y,w,h]=sprite.rect,im=images[sprite.sheet];
    assert(x>=0&&y>=0&&w>0&&h>0&&x+w<=im.width&&y+h<=im.height,p.kind+' source crop stays inside atlas');
    if(p.parentId)assert(data.objects.some(q=>q.id===p.parentId&&q.animation==='ship'),'attached sail follows its existing ship');
  }
});
test('new solid decorations leave the existing walking lanes free',()=>{
  const layout=require('../loguetown-map-data.js');
  for(const p of scene().objects){
    if(p.sourcePropId||p.water||p.animation==='cloth'||['newspaper','steps'].includes(p.kind))continue;
    const x=p.x+p.w/2,offset=Math.min(8,p.w*.12);
    for(const [dx,dy]of [[-offset,-3],[0,-3],[offset,-3],[0,0]]){
      const floor=layout.source.rows[Math.floor((p.base+dy)/16)]?.[Math.floor((x+dx)/16)];
      assert.notEqual(floor,'g',p.id+' must not look solid in the unchanged walking lane');
    }
  }
});
