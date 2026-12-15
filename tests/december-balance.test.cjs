'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),F=require('../forge-system.js');
const defs=[{slot:'weapon',type:'sword',attack:10,rarity:'common'},{slot:'coat',defense:9,rarity:'common'}];
function fuse(n,rng,p=35){
 const inventory=Array.from({length:n},(_,i)=>F.generateItem({id:'i'+i,level:30,def:0,rarity:'epic'},defs,()=>0,{potential:p}));
 return F.execute({inventory,equipment:{},forgeSeq:0,classId:'sword',gold:1e7,materials:1e6},{type:'fuseEquipment',slot:'weapon',expectedSeq:0,itemIds:inventory.map(i=>i.id)},defs,()=>rng);
}
test('epic potential is strictly improved and capped, output varies, legendary promotion is locked',()=>{
 const low=fuse(5,0),high=fuse(5,.999);
 assert.ok(low.ok&&high.ok);assert.equal(low.state.inventory[0].potential,36);
 assert.equal(high.state.inventory[0].potential,100);assert.equal(high.state.inventory[0].rarity,'epic');
 assert.notEqual(low.state.inventory[0].def,high.state.inventory[0].def);
 assert.ok(!fuse(5,0,100).ok&&!fuse(6,0).ok);
 assert.equal(fuse(8,0).ok,false);
});
test('forge stops at ten and early levels can fail',()=>{
 assert.equal(F.refinement.max,10);assert.ok(F.upgradeChance({plus:0})<1);
 assert.ok(F.upgradeChance({plus:1})<.7&&F.upgradeChance({plus:2})<.68);
});
test('combat counters do not invalidate forge or attribute edits',()=>{
 const ui=require('../inventory-controls.js'),g={stats:{kills:1},attributes:{},inventory:[],equipment:{}};
 for(const panel of ['forge','status']){
  const key=ui.signature(g,panel);g.stats.kills++;assert.equal(ui.signature(g,panel),key);
 }
});

const C=require('../character-system.js'),E=require('../world-battle.cjs'),B=require('../monster-behavior.js');
test('all melee classes gain 20 percent speed in manual and hunt mode',()=>{
 for(const [classId,c] of Object.entries(E.catalog.classes)){
  const s=C.derive({classId,level:1,attributes:C.empty()},c,E.catalog.factions.pirate,{attack:0,defense:0,hp:0});
  const factor=c.range<60?1.2:1;
  assert.ok(Math.abs(s.huntSpeed-(C.roles[classId].huntSpeed+s.attributes.dexterity*.3)*factor)<.01);
  assert.ok(Math.abs(s.moveSpeed-((classId==='rogue'?180:158)+s.attributes.dexterity*.3)*factor)<.01);
 }
});
test('Arlong increases power, ignores 30 percent armor and sets HP floor',()=>{
 const stats={defense:100,mitigation:0,maxHP:1000},hit=(area,n)=>C.incoming(stats,n,false,1,{monster:{area,source:'world',level:33}});
 assert.equal(hit('baratie',400),100);assert.equal(hit('arlong',400),148);assert.equal(hit('arlong',1),100);
 const mob={source:'world',area:'arlong'};
 assert.equal(C.huntDamageFloor(stats,mob,20),100);
 assert.equal(C.huntDamageFloor(stats,mob,0),0);
 assert.equal(C.huntDamageFloor(stats,null,20),20);
});
test('hunt density adds a third to normal slots without extra bosses',()=>{
 for(const [area,base] of Object.entries(B.plans)){
  const n=base.filter(x=>!x.boss).length,active=B.ready(area,[],{},0);
  assert.equal(active.length,n+Math.round(n*.33),area);assert.equal(new Set(active.map(x=>x.id)).size,active.length);
 }
});
test('swords close at 20:20 São Paulo',()=>{
 const S=require('../sword-compendium.js');
 assert.equal(S.day(new Date('2026-12-14T23:19:59Z')).status,'open');
 assert.equal(S.day(new Date('2026-12-14T23:20:00Z')).status,'closed');
});
test('quarter damage earns 50 points, pity caps at twice base and resets on one drop',()=>{
 const R=require('../weekly-boss-rules.cjs');
 assert.equal(typeof R.budget,'function');
 assert.equal(R.budget(2,25,100,1),400);
 const table=[{id:'weapon',cost:400,chance:.1},{id:'armor',cost:290,chance:.1}];
 assert.deepEqual(R.distribute(400,table,20,()=>.199),{rare:'weapon',left:0,pity:0});
 assert.deepEqual(R.distribute(400,table,20,()=>.21),{rare:null,left:400,pity:20});
 assert.equal(R.distribute(300,table,0,()=>.9).pity,1);
 assert.equal(R.distribute(10,table,2,()=>0).pity,2);
});

test('ranged and dungeon shots use distinct palettes and respect authoritative endpoints',()=>{
 const v=require('../combat-vfx.js');
 assert.ok(v.enemyFlight);
 const {createCanvas}=require('@napi-rs/canvas'),ctx=createCanvas(220,160).getContext('2d');
 const frames=new Set();
 const keys=new Set([...v.rangedTypes,'boss',...require('../boss-dungeon-system.js').catalog.map(d=>d.monster),
   ...require('../chronicles-rules.cjs').guardians.flatMap(g=>[g.basicAttack,...g.skills].map(s=>s.id))]);
 for(const type of keys){
  ctx.clearRect(0,0,220,160);
  v.enemyFlight(ctx,type,{x:10,y:90},{x:190,y:90},.5);
  frames.add(ctx.canvas.toBuffer('image/png').toString('base64'));
 }
 assert.equal(frames.size,keys.size);
});
test('idle ranged hunt leaves an empty corner and stops searching after acquiring a target',()=>{
 const W=require('../world-catalog.cjs').load(),nav=W.navigation('arlong');
 const stats=C.derive({classId:'gunner',level:30,attributes:C.empty()},E.catalog.classes.gunner,E.catalog.factions.pirate,{attack:0,defense:0,hp:0});
 const b=E.create('arlong',stats,1000,()=>.5),hero={...nav.map.spawn},start={...hero};
 b.auto=true;b.autoSkills=false;for(const m of b.mobs)b.unreachableUntil={...b.unreachableUntil,[m.id]:10000};
 const ctx={hero,stats,baseStats:stats,classId:'gunner',factionId:'pirate',level:30,nav,dt:.05,rng:()=>.5};
 for(let now=1050;now<=3000;now+=50)E.step(b,{...ctx,now});
 assert.ok(Math.hypot(hero.x-start.x,hero.y-start.y)>5);
 b.unreachableUntil={};E.step(b,{...ctx,now:3050});assert.ok(b.targetId);assert.equal(b.searchPath,undefined);
});
