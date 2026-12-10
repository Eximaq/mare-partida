const test=require('node:test'), assert=require('node:assert/strict');
const art=require('../assets/monsters/sea-king/atlas.json');
const rules=require('../assets/monsters/sea-king/encounter.cjs');
const anchor={x:100,y:200};
test('targets distinct tiles on both sides, with distance and lane variants',()=>{
  const variants=new Set(), valid=[];
  for(let x=-7;x<=7;x++)for(let y=-3;y<=3;y++){
    const target={x:anchor.x+x*64,y:anchor.y+y*64};
    const a=rules.plan(anchor,target);
    if(!a)continue;
    valid.push(a);variants.add(a.clip);
    assert.deepEqual(a.origin,anchor);
    assert.equal(a.facing,x<0?'west':'east');assert.deepEqual(a.point,target);
    assert.equal(rules.hits(a,target),true);
    assert.equal(rules.hits(a,{x:target.x+64,y:target.y}),false);
  }
  assert.equal(valid.length,46); assert.equal(variants.size,9);
});
test('excludes body, distant and blocked tiles, and does not chase target',()=>{
  assert.equal(rules.plan(anchor,anchor),null);
  assert.equal(rules.plan(anchor,{x:anchor.x+7*64,y:anchor.y}),null);
  const pos={x:anchor.x+3*64,y:anchor.y+64};
  assert.equal(rules.plan(anchor,pos,()=>false),null);
  const a=rules.plan(anchor,pos);pos.y+=64;
  assert.equal(rules.hits(a,pos),false);
  assert(Object.isFrozen(a.origin));assert(Object.isFrozen(a.point));
});
test('only impact frame can trigger a hit, including a slow tick crossing it',()=>{
  assert.equal(rules.impactFrame,art.lunge.impactFrame);
  assert.equal(rules.impactMs,450);
  assert.equal(rules.frameAt(449),5);
  assert.equal(rules.frameAt(450),6);
  assert.equal(rules.crossesImpact(410,710),true);
  assert.equal(rules.crossesImpact(450,710),false);
  assert.equal(rules.crossesImpact(0,449),false);
  assert.equal(rules.frameAt(rules.durationMs),null);
});

const rig=require('../assets/monsters/sea-king/neck-rig.cjs');
test('the muzzle reaches every legal locked target at impact and retracts to the same origin',()=>{
  let count=0;
  for(let x=-6;x<=6;x++)for(let y=-2;y<=2;y++){
    const target={x:anchor.x+x*64,y:anchor.y+y*64};
    const a=rules.plan(anchor,target);
    if(!a)continue; count++;
    const impact=rig.pose(a,rules.impactMs);
    assert.deepEqual(impact.mouth,target);
    assert.deepEqual(rig.pose(a,rules.durationMs).mouth,rig.pose(a,0).mouth);
    assert.deepEqual(impact.strip(1).point,rig.pose(a,0).strip(1).point);
    assert(impact.strip(0).point.every(Number.isFinite));
  }
  assert.equal(count,46);
});
