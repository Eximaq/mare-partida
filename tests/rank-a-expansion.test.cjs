'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),X=require('../rank-a-system.js');
function setup(fruit){const s=X.create(),hero={x:0,y:0,direction:'right'},m={id:'a',x:60,y:0,hp:10000,maxHP:1000,alive:true,defense:0,magicDefense:0,attack:40},hits=[];const c={fruit,key:'1',now:0,hero,target:m,enemies:[m],stats:{physical:100,elemental:200,attack:100,penetration:0,magicPen:0},clear:()=>true,walkable:()=>true,move(e,dx,dy){const x=e.x;e.x=Math.min(180,e.x+dx);e.y+=dy;return Math.abs(e.x-x)},hit(m,amount,flags){hits.push({id:m.id,amount,flags})}};return{s,c,m,hero,hits};}
test('new Rank A catalog has exact three-skill icon mappings',()=>{for(const id of ['akuma_bari_bari','akuma_doku_doku','akuma_ito_ito'])assert(X.has(id),id);assert.equal(X.skill('akuma_bari_bari','1').icon_path,'assets/akuma/bari/skill-1.webp');});
test('Bari impact drags the selected target and wall bonus/stun happens once',()=>{const a=setup('akuma_bari_bari');assert(X.cast(a.s,a.c));for(const now of [.1,.2,.3,.4,.6])X.step(a.s,{...a.c,now});assert.equal(a.m.x,180);assert.deepEqual(a.hits.map(h=>h.amount),[350,100]);assert(X.stunned(a.m,1));X.step(a.s,{...a.c,now:1});assert.equal(a.hits.length,2);});
test('Dome follows its owner and protects total damage, projectiles and CC for 10s',()=>{const a=setup('akuma_bari_bari');assert(X.cast(a.s,{...a.c,key:'2'}));assert.equal(typeof X.protect,'function');assert.deepEqual(X.protect(a.s,1,100,{melee:true}),{damage:20,reflected:4,ccImmune:true});assert.equal(X.protect(a.s,1,100,{projectile:true}).damage,0);assert.equal(X.protect(a.s,10,100,{melee:true}).damage,100);assert.equal(X.protect(a.s,1,100,{melee:true,reflected:true}).reflected,0);});
test('Barrier charge totals 300%, silences only during drag and does not add wall damage',()=>{const a=setup('akuma_bari_bari');assert(X.cast(a.s,{...a.c,key:'3'}));X.step(a.s,{...a.c,now:.1});assert(X.attackBlocked(a.m,.1));X.step(a.s,{...a.c,now:.5});assert.equal(a.hits.reduce((n,h)=>n+h.amount,0),300);assert(!X.attackBlocked(a.m,.6));});
test('both Bari barriers acquire a live selected target through clear world-space range',()=>{
 for(const key of ['1','3']){
  const a=setup('akuma_bari_bari');
  a.c.key=key;
  const range=4*require('../lobby-map-data.js').tileSize;
  Object.assign(a.m,{x:-range/Math.SQRT2,y:-range/Math.SQRT2});
  assert(X.valid(a.s,a.c),'a diagonal target at the boundary behind the hero');
  assert(!X.valid(a.s,{...a.c,target:null}),'a nearby mob without selection does not qualify');
  assert(!X.valid(a.s,{...a.c,clear:()=>false}),'a wall prevents acquisition');
  assert(!X.valid(a.s,{...a.c,enemies:[]}),'a removed target cannot be acquired');
  a.m.hp=0;
  assert(!X.valid(a.s,a.c),'a dead target cannot be acquired');
  a.m.hp=1000;
  a.m.returning=true;
  assert(!X.valid(a.s,a.c),'an unavailable target cannot be acquired');
  a.m.returning=false;
  a.m.x-=.01;
  assert(!X.valid(a.s,a.c),'the range is a radius');
  a.m.x+=.01;
  assert(X.cast(a.s,a.c));
  X.step(a.s,{...a.c,now:.4});
  assert.deepEqual(a.hits.map(h=>h.amount),[key==='1'?350:300]);
 }
});
test('both barriers curve toward the original moving target even after it leaves acquisition range',()=>{
 for(const key of ['1','3']){
  const a=setup('akuma_bari_bari');
  const decoy={...a.m,id:'decoy',x:35};
  Object.assign(a.m,{x:160,y:100});
  Object.assign(a.c,{key,enemies:[a.m,decoy]});
  assert(X.cast(a.s,a.c));
  X.step(a.s,{...a.c,now:.1});
  const barrier=a.s.expansion.jobs[0],firstDirection=[...barrier.direction];
  assert(barrier.x>0&&barrier.y>0);
  assert.equal(a.hits.length,0);
  Object.assign(a.m,{x:160,y:240});
  X.step(a.s,{...a.c,target:decoy,now:.2});
  assert.notDeepEqual(barrier.direction,firstDirection);
  assert(Math.hypot(a.m.x,a.m.y)>4*require('../lobby-map-data.js').tileSize);
  X.step(a.s,{...a.c,target:decoy,now:.6});
  assert.deepEqual(a.hits.map(h=>[h.id,h.amount]),[['a',key==='1'?350:300]]);
  X.step(a.s,{...a.c,target:decoy,now:.8});
  assert.equal(a.hits.length,1);
  assert.equal(a.s.expansion.jobs.length,0);
 }
});
test('Bari barriers miss lost, obstructed or too distant targets without chasing indefinitely',()=>{
 for(const key of ['1','3'])for(const scenario of ['removed','dead','obstructed','too far']){
  const a=setup('akuma_bari_bari');
  Object.assign(a.m,{x:160,y:100});
  a.c.key=key;
  assert(X.cast(a.s,a.c));
  X.step(a.s,{...a.c,now:.1});
  const decoy={...a.m,id:'decoy',x:50,y:0};
  a.c.enemies=scenario==='removed'?[decoy]:[a.m,decoy];
  if(scenario==='dead')a.m.hp=0;
  if(scenario==='obstructed')a.c.clear=()=>false;
  if(scenario==='too far')a.m.y=1000;
  X.step(a.s,{...a.c,target:decoy,now:.8});
  assert.equal(a.hits.length,0);
  assert.equal(a.s.expansion.jobs.length,0);
 }
});
test('Bari visual advances towards the target between snapshots without applying damage',()=>{
 const a=setup('akuma_bari_bari'),ext=globalThis.MareRankAExpansion,frames=[];
 assert(X.cast(a.s,a.c));
 const j=a.s.expansion.jobs[0],draw=(clear,now=.03)=>
  ext.draw({},a.s,now,[a.m],'front',(_,kind,frame,x,y,w,h,angle)=>frames.push({kind,x,y,angle}),X.effects,null,null,clear);
 Object.assign(a.m,{x:60,y:30});
 draw(()=>true);
 draw(()=>false);
 draw(()=>true,.8);
 assert.equal(frames.length,2);
 assert(frames[0].x>j.x&&frames[0].y>j.y-40&&frames[0].angle>0);
 assert.deepEqual(frames[1],{kind:'bariPush',x:j.x,y:j.y-40,angle:0});
 assert.equal(a.hits.length,0);
});
test('Hydra appears at target and independent poison applications stack for exactly five ticks',()=>{const a=setup('akuma_doku_doku');assert(X.cast(a.s,a.c));X.step(a.s,{...a.c,now:.8});assert.equal(a.hits[0].amount,500);assert.equal(X.slowFactor(a.m,.8),.7);X.cast(a.s,{...a.c,now:1});X.step(a.s,{...a.c,now:1.8});for(const now of [2.8,3.8,4.8,5.8,6.8])X.step(a.s,{...a.c,now});assert.equal(a.hits.filter(h=>h.flags.dot).length,10);assert.equal(a.hits.filter(h=>h.flags.dot).reduce((n,h)=>n+h.amount,0),200);});
test('gas remains fixed for 4s, blinds without rooting and only damages current occupants',()=>{const a=setup('akuma_doku_doku');assert(X.cast(a.s,{...a.c,key:'2'}));X.step(a.s,{...a.c,now:.2});a.hero.x=100;X.step(a.s,{...a.c,now:.3});assert.equal(a.hits[0].amount,300);assert(X.attackBlocked(a.m,.3));assert(!X.stunned(a.m,.3));a.m.x=400;X.step(a.s,{...a.c,now:1.3});assert(!X.attackBlocked(a.m,1.3));assert.equal(a.hits.filter(h=>h.flags.dot).length,0);});
test('red poison stays at cast tile, ignores armor/shield and corrodes max HP three times',()=>{const a=setup('akuma_doku_doku');a.m.defense=a.m.magicDefense=a.m.shield=99999;assert(X.cast(a.s,{...a.c,key:'3'}));a.hero.x=500;X.step(a.s,{...a.c,now:.6});assert.equal(a.hits[0].amount,1000);for(const now of [1.6,2.6,3.6,5])X.step(a.s,{...a.c,now});assert.deepEqual(a.hits.filter(h=>h.flags.dot).map(h=>h.amount),[50,50,50]);});
test('Tamaito has three real impacts and one refreshed four-tick bleed',()=>{const a=setup('akuma_ito_ito');assert(X.cast(a.s,a.c));for(const now of [.1,.25,.4,1.4,2.4,3.4,4.4,6])X.step(a.s,{...a.c,now});assert.deepEqual(a.hits.filter(h=>!h.flags.dot).map(h=>h.amount),[180,180,180]);assert.equal(a.hits.filter(h=>h.flags.dot).length,4);assert.equal(a.hits.filter(h=>h.flags.dot).reduce((n,h)=>n+h.amount,0),60);});
test('Parasite holds human frame 25 for 5s, self hits twice, then releases final frames',()=>{const a=setup('akuma_ito_ito');assert(X.cast(a.s,{...a.c,key:'2'}));assert(X.stunned(a.m,0));for(const t of [0,.1,1,3,4.999])assert.equal(X.parasiteFrame(t),24);assert.equal(X.parasiteFrame(5),25);for(const now of [1.5,3.5,5.5])X.step(a.s,{...a.c,now});assert.deepEqual(a.hits.map(h=>h.amount),[40,40]);assert(!X.stunned(a.m,5));});
test('Overheat follows moving hero and strikes three times per side',()=>{const a=setup('akuma_ito_ito');a.c.enemies=[{...a.m,id:'left',x:300,y:60},{...a.m,id:'right',x:300,y:-60}];assert(X.cast(a.s,{...a.c,key:'3'}));a.hero.x=300;for(const now of [.2,.5,.8,1.1,1.4,1.7,2])X.step(a.s,{...a.c,now});for(const id of ['left','right'])assert.deepEqual(a.hits.filter(h=>h.id===id).map(h=>h.amount),[250,250,250]);});

test('Dome removes new CC on every tick while preserving poison',()=>{const a=setup('akuma_bari_bari');X.cast(a.s,{...a.c,key:'2'});a.hero.talentControl={remaining:3};a.hero.talentSlow={remaining:4};a.hero.talentPoison={remaining:4};X.step(a.s,{...a.c,now:1});assert.equal(a.hero.talentControl,undefined);assert.equal(a.hero.talentSlow,undefined);assert.equal(a.hero.talentPoison.remaining,4);});
test('gas clips at walls and does not hit or paint through solid tiles',()=>{const a=setup('akuma_doku_doku');a.m.x=120;a.c.clear=(from,to)=>to.x<=80;a.c.walkable=p=>p.x<=80;assert(X.cast(a.s,{...a.c,key:'2'}));X.step(a.s,{...a.c,now:.3});const field=a.s.expansion.fields[0];assert(field.point.x<=80);assert(field.tiles.every(p=>p.x<=80));assert.equal(a.hits.length,0);});
test('clearing expansion state preserves unrelated controls and prevents late DoT ticks',()=>{const a=setup('akuma_doku_doku');X.cast(a.s,a.c);X.step(a.s,{...a.c,now:.8});a.m.talentControl={remaining:9};X.clear(a.s,[a.m]);X.step(a.s,{...a.c,now:50});assert.equal(a.hits.length,1);assert.equal(a.m.talentControl.remaining,9);assert.equal(a.m.rankAPoisonSlowUntil,undefined);});

test('large melee reach is not confused with a projectile',()=>{assert.equal(typeof X.attackTags,'function');assert.deepEqual(X.attackTags({x:0,y:0},{x:50,y:0,type:'bananawani',reach:120},{physical:true}),{projectile:false,melee:true});assert.deepEqual(X.attackTags({x:0,y:0},{x:50,y:0,type:'bandit',projectile:true},{physical:true}),{projectile:true,melee:false});});
