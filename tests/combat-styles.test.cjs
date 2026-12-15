'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const trees=require('../combat-styles.js');
test('21 independent previews, 252 ranked nodes and connected alternatives',()=>{
 const icons=new Set(),ids=new Set();
 for(const id of Object.keys(require('../character-catalog.js').classNames)){
  const group=trees.filter(t=>t.classId===id);
  assert.equal(group.length,3);
  for(const t of group){
   icons.add(t.icon);
   assert.equal(fs.readFileSync(t.portrait).toString('ascii',8,12),'WEBP');
   assert.equal(new Set(t.branches).size,3);
   assert.equal(t.nodes.length,12);
   for(const [i,n] of t.nodes.entries()){
    icons.add(n.icon);ids.add(n.id);
    assert.equal(n.currentLevel,0);
    assert.ok(n.name&&n.text.includes('%')&&n.levels.length>=2);
    assert.ok(n.levels.every((x,j)=>x>(n.levels[j-1]||0)));
    assert.ok(n.parents.every(p=>p>=0&&p<i));
    if(i>=6&&i<9)assert.equal(n.parents.length,2);
   }
  }
 }
 assert.equal(ids.size,252);
 assert.equal(icons.size,273);
 const hashes=new Set();
 for(const file of icons){
  const b=fs.readFileSync(file);
  assert.equal(b.toString('ascii',8,12),'WEBP');
  hashes.add(require('node:crypto').createHash('sha256').update(b).digest('hex'));
 }
 assert.equal(hashes.size,273);
});
test('no combat, storage or API dependencies in the preview',()=>{
 const src=fs.readFileSync('combat-styles.js','utf8');
 assert.doesNotMatch(src,/localStorage|sessionStorage|ONLINE_GAME|fetch\(|WebSocket|setInterval|requestAnimationFrame|\.command\(|data-talent-/);
});
