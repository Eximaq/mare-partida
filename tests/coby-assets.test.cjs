const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const base=path.join(root,'assets/skins/visual-completo/coby');
const load=()=>JSON.parse(fs.readFileSync(path.join(base,'atlas.json'),'utf8'));
const directions=['south','north','east','west'];

test('Coby keeps standing body size when the gunner changes from idle to attack',()=>{
 const a=load(),provenance=JSON.parse(fs.readFileSync(path.join(base,'provenance.json'),'utf8'));
 for(const direction of ['south','north','east']){
  const size=id=>{const frames=provenance.sources[id].frames[direction];return (frames[0].landmarks.bodyHeight+frames[7].landmarks.bodyHeight)/2/a.clips[id].directions[direction].bodyHeight;};
  const ratio=size('attack_gunner_rifle')/size('idle_gunner_rifle');
  assert.ok(ratio>=.95&&ratio<=1.05,'standing size ratio '+direction+': '+ratio);
 }
});

test('Coby ships complete actual art for seven classes and every required action',()=>{
 const a=load();
 assert.equal(a.skinId,'visual_completo_coby');
 assert.equal(a.cosmeticOnly,true);
 assert.equal(a.approved,true);
 assert.equal(a.productionEnabled,true);
 assert.equal(a.loadouts.length,7);
 assert.equal(Object.keys(a.clips).length,39);
 assert.equal(Object.keys(a.sources).length,156);
 for(const l of a.loadouts)for(const kind of ['idle','walk','attack','hurt'])assert.ok(a.clips[kind+'_'+l.id]);
 for(const cls of ['sword','brawler','gunner','rogue','cyborg','strategist','healer']){
  assert.equal(a.skills[cls].length,2);
  for(const skill of a.skills[cls])assert.ok(a.clips[skill.clip]);
 }
 assert.ok(a.clips.cast_palm_shared);
 assert.ok(fs.statSync(path.join(base,'icon.png')).size>10000);
});

test('Coby PNGs match their hashes, eight unique poses and bounded frame metadata',()=>{
 const a=load();
 for(const [key,source] of Object.entries(a.sources)){
  const bytes=fs.readFileSync(path.join(base,source.file));
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),source.sha256,key);
  assert.equal(bytes.subarray(1,4).toString(),'PNG',key);
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],source.size,key);
  assert.equal(bytes[25],6,'RGBA: '+key);
 }
 for(const [id,clip] of Object.entries(a.clips))for(const direction of directions){
  const d=clip.directions[direction],s=a.sources[d.source],frames=clip.frames[direction];
  assert.equal(frames.length,8,id+'/'+direction);
  assert.equal(new Set(frames.map(f=>f.rgbaSha256)).size,8,'distinct real frames: '+id+'/'+direction);
  assert.ok(d.bodyHeight>100&&d.bodyHeight<512,id+'/'+direction);
  for(const f of frames){
   const[x,y,w,h]=f.rect;const[l,t,r,b]=f.visibleBounds;
   assert.ok(x>=0&&y>=0&&x+w<=s.size[0]&&y+h<=s.size[1],id+'/'+direction);
   assert.ok(l>=0&&t>=0&&r<=w&&b<=h&&r>l&&b>t,id+'/'+direction);
   assert.ok(f.anchor.every(Number.isFinite),id+'/'+direction);
  }
  assert.equal(clip.directions.east.bodyHeight,clip.directions.west.bodyHeight);
  assert.equal(a.sources[clip.directions.east.source].sourceSha256,a.sources[clip.directions.west.source].sourceSha256);
 }
});

test('Coby runtime resolves every delivered class action and both powers in four directions',()=>{
 const a=load(),animation=require('../coby-animation.js');
 for(const l of a.loadouts)for(const direction of directions){
  for(const action of ['idle','walk','attack','hurt'])assert.ok(animation.pose(a,{classId:l.classId,weaponEquipped:true,weaponId:2,action,direction,time:.3}),l.id+'/'+action+'/'+direction);
  for(const skillIndex of [0,1])assert.ok(animation.pose(a,{classId:l.classId,weaponEquipped:true,weaponId:2,action:'attack',skillIndex,direction,progress:.5}));
  const p=animation.pose(a,{classId:l.classId,weaponEquipped:true,freeHandPower:true,action:'attack',direction,progress:.5});
  assert.equal(p.clip,'cast_palm_shared');
 }
});
