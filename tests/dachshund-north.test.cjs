const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const root = path.resolve(__dirname,'..');
const catalog=fs.readFileSync(path.join(root,'sprite-combat-v2-data.js'),'utf8');
const renderer=fs.readFileSync(path.join(root,'sprite-combat-v2.js'),'utf8');
const dirs=['north','south','east','west'];
test('Dachshund lateral footprint is smaller without changing the north/south scale', ()=>{
  const ctx=vm.createContext({});
  vm.runInContext(catalog,ctx);
  const inu=ctx.MareSpriteCombatV2Data.inu;
  const size = (d) => {
    const [x,y,r,b]=inu.clips.idle[d].bounds[0];
    const factor = inu.legacyHeight*(74/48)*inu.idle_extent_ratio
      / Math.max(r-x,b-y)*inu.direction_scale[d];
    return {width:(r-x)*factor,height:(b-y)*factor};
  };
  assert.equal(inu.direction_scale.north,.845238);
  assert.equal(inu.direction_scale.south,.845238);
  assert.deepEqual(size('east'),size('west'));
  assert.ok(size('east').width<=112 && size('east').width>=108,
    'the side view must not span the old 167 px footprint');
  for (const d of dirs) {
    assert.equal(inu.logical_attack[d].frames,9);
    assert.equal(inu.logical_attack[d].fps,12);
    assert.equal(inu.logical_attack[d].impact_frame,4);
  }
});
test('North attack has a braced bite and recovery without snapping sideways or changing scale', ()=>{
  const files=[];
  class FileImage{
    set src(s){
      const b=fs.readFileSync(path.join(root,s));
      this.naturalWidth=b.readUInt32BE(16);this.naturalHeight=b.readUInt32BE(20);
      this.complete=true;files.push(s);
    }
  }
  const ctx=vm.createContext({Image:FileImage,console});
  vm.runInContext(catalog,ctx);
  vm.runInContext(renderer,ctx);
  const api=ctx.MareSpriteCombatV2;
  const clip=api.resolve('inu','attack','back').clip;
  const basicHit=4/9;
  assert.equal(clip.frames,29);
  assert.equal(api.frameAt(clip,{progress:basicHit,hitRatio:basicHit}),19);
  assert.equal(api.frameAt(clip,{progress:.5,hitRatio:.5}),19,'Mordida de Calcanhar');
  assert.ok(new Set(clip.bounds.map(x=>x.join('/'))).size>=7);
  const idle=api.resolve('inu','idle','north').clip.bounds[0];
  assert.deepEqual(Array.from(clip.bounds[0]),Array.from(idle));
  assert.deepEqual(Array.from(clip.bounds.at(-1)),Array.from(idle));
  const widths=clip.bounds.map(b=>b[2]-b[0]);
  assert.ok(Math.max(...widths)-Math.min(...widths)<=(idle[2]-idle[0])*.1);
  assert.ok(clip.bounds.every(b=>b[3]===clip.anchor[1]));
  const draw=[];
  const c={save(){},restore(){},drawImage(...args){draw.push(args)}};
  for (let i=0;i<=32;i++) assert.ok(api.draw(c,'inu',100,100,{action:'attack',direction:'back',progress:i/32,hitRatio:basicHit,scale:74/48}));
  assert.ok(files.every(f=>f===clip.image));
  assert.equal(new Set(draw.map(x=>x.slice(5).join(','))).size,1);
});

test('North bite has no extra silhouette popping out on the right of the rear plate', ()=>{
  const {PNG}=require('pngjs');
  const ctx=vm.createContext({});
  vm.runInContext(catalog,ctx);
  const clip=ctx.MareSpriteCombatV2Data.inu.clips.attack.north;
  const atlas=PNG.sync.read(fs.readFileSync(path.join(root,clip.image)));
  for(let frame=0;frame<29;frame++) {
    let fringe=0;
    for(let y=118;y<=139;y++)for(let x=130;x<192;x++)
      if(atlas.data[(y*atlas.width+frame*192+x)*4+3]>127)fringe++;
    assert.equal(fringe,0,`unexpected right-side protrusion in F${frame}`);
  }
});
