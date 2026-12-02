'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=require('../late-archipelago-map-data.js')['thriller-bark'];
const file=path.join(__dirname,'../thriller-living-objects.js');
const data=fs.existsSync(file)?require(file):{};
const scene=()=>{assert(Array.isArray(data.objects),'original visual objects must be supplied');return data.objects;};
test('every existing physical prop receives one new visual without moving its foot anchor',()=>{
  const props=scene();
  for(const original of source.props){
    const replacements=props.filter(p=>p.originalId===original.id);
    assert.equal(replacements.length,1,original.id);
    assert.equal(replacements[0].base,original.base,original.id+' foot sorting');
    assert.deepEqual(replacements[0].ground,original.ground);
    assert(!replacements[0].assetId,'the old scenery texture must not be requested');
  }
});
test('new solid decorations sit outside the unchanged walking floor',()=>{
  const props=scene();
  for(const p of props.filter(p=>!p.originalId&&p.ground&&!p.attachment)){
    const g=p.ground;
    for(let y=g.y+2;y<g.y+g.h;y+=8)for(let x=g.x+2;x<g.x+g.w;x+=8)
      assert.notEqual(source.rows[Math.floor(y/16)]?.[Math.floor(x/16)],'g',p.id+' blocks a walkable floor cell');
  }
});
test('every placed sprite uses a bounded crop from the exclusive original asset pack',()=>{
  const props=scene(),manifest=JSON.parse(fs.readFileSync(path.join(__dirname,'../assets/thriller-bark/living-island/atlas.json')));
  const ids=new Set();
  for(const p of props){
    assert(!ids.has(p.id),'duplicate object id');ids.add(p.id);
    const sprite=data.atlas[p.kind],sheet=manifest.sheets[sprite.sheet],r=sprite.rect;
    assert(sheet&&r.length===4,p.id+' crop');
    assert(r.every(Number.isFinite)&&r[0]>=0&&r[1]>=0&&r[2]>0&&r[3]>0&&r[0]+r[2]<=sheet.width&&r[1]+r[3]<=sheet.height,p.id+' bounds');
    assert(data.sheets[sprite.sheet].startsWith('assets/thriller-bark/living-island/'));
    assert([p.x,p.y,p.w,p.h,p.base].every(Number.isFinite));
  }
});
