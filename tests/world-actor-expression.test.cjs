'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createCanvas}=require('@napi-rs/canvas');
const root=path.resolve(__dirname,'..');
function runtime({combat=false}={}){
  const box={console,Date};vm.createContext(box);
  if(combat)vm.runInContext(fs.readFileSync(path.join(root,'sprite-combat-v2.js'),'utf8'),box);
  const file=path.join(root,'world-actor-expression.js');
  if(fs.existsSync(file))vm.runInContext(fs.readFileSync(file,'utf8'),box);
  assert.equal(typeof box.MareWorldActorExpression?.create,'function','world actors need an art-only expression adapter');
  return {renderer:box.MareWorldActorExpression.create(),box};
}
const actor=extra=>({id:'rare-cocox-2',spawnId:'rare-path-2',type:'cocox',source:'world',x:80,y:95,
  hp:100,alive:true,engaged:false,moving:0,attackAnim:0,hit:0,emberFacing:'east',...extra});
const matrix=ctx=>{const m=ctx.getTransform();return [m.a,m.b,m.c,m.d,m.e,m.f];};
const project=(m,x,y)=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]];
function frame(renderer,m,time,options={}){
  const canvas=createCanvas(180,140),ctx=canvas.getContext('2d');let pose;
  renderer.draw(ctx,m,time,original=>{
    assert.equal(original,m,'never clone an actor owned by animation WeakMaps');pose=matrix(ctx);
    ctx.fillStyle='#ac6238';ctx.fillRect(m.x-10,m.y-50,20,50);
    ctx.fillStyle='#e7d574';ctx.fillRect(m.x-7,m.y-46,9,9);return true;
  },options);
  return {pixels:ctx.getImageData(0,0,180,140).data,pose};
}

// Changing authoritative coordinates or replacing the actor breaks hit reactions;
// translating the sprite instead of transforming around its feet causes sliding.
test('idle art moves subtly while its world anchor, identity and model remain unchanged',()=>{
  const {renderer}=runtime(),m=Object.freeze(actor({talentControl:Object.freeze({remaining:0})}));
  const before=JSON.stringify(m),a=frame(renderer,m,0),b=frame(renderer,m,2);
  assert.notDeepEqual(a.pixels,b.pixels,'a stationary neutral creature has visible idle variation');
  for(const pose of [a.pose,b.pose]){
    // Native Canvas matrices store single-precision values; a thousandth of a
    // world pixel tolerates that rounding while detecting any visible drift.
    const foot=project(pose,m.x,m.y);assert(Math.abs(foot[0]-m.x)<.001);assert(Math.abs(foot[1]-m.y)<.001);
    const head=project(pose,m.x,m.y-100);assert(Math.hypot(head[0]-m.x,head[1]-(m.y-100))<3,'decorative motion stays within a tiny visual envelope');
  }
  assert.equal(JSON.stringify(m),before);
});

// Losing any gate can distort attacks, control poses, a moving silhouette or PvP.
test('movement, combat, control, reduced motion and non-world modes keep original art',()=>{
  const {renderer}=runtime(),identity=[1,0,0,1,0,0],future=Date.now()+5000;
  const cases=[
    ['dead',{alive:false}],['zero hp',{hp:0}],['moving',{moving:1}],['walking',{walking:1}],
    ['engaged',{engaged:true}],['returning',{returning:true}],['telegraph',{telegraph:{remaining:1}}],
    ['attack',{attackAnim:.1}],['hit',{hit:.1}],['frozen',{isFrozen:true}],['stunned',{isStunned:true}],
    ['rooted',{isRooted:true}],['immobilized',{isImmobilized:true}],['control',{talentControl:{remaining:1}}],
    ['emp',{empRemaining:1}],['ice',{rankSFreezeUntil:12}],['rank A',{rankAStunUntil:12}],
    ['stone',{petrifiedUntil:12}],['ryu',{ryuStunUntil:12}],['bison',{bisonStunUntil:12}],
    ['doru',{doruRootUntil:12}],['beta',{betaRootUntil:12}],['drag',{rankSPullUntil:12}],
    ['hana',{hanaStunFrom:9,hanaStunUntil:12}],['epoch stun',{stunUntil:future}],['epoch freeze',{frozenUntil:future}],
    ['dungeon',{source:'boss-dungeon'}],['weekly',{source:'weekly-boss'}],['PvP',{source:'god-valley'}],
    ['world boss',{type:'boss'}],['boss flag',{boss:true}],['untargetable',{isUntargetable:true}],
    ['reduced',{}, {reduced:true}],['blocked',{}, {blocked:true}],['busy',{}, {environment:{combat:true}}],
    ['hidden',{}, {environment:{hidden:true}}],['paused',{}, {environment:{paused:true}}],
    ['environment reduced',{}, {environment:{reduced:true}}],['zero density',{}, {environment:{density:0}}]
  ];
  for(const [label,change,options]of cases){
    const m=Object.freeze(actor(change)),canvas=createCanvas(180,140),ctx=canvas.getContext('2d');let calls=0;
    const result=renderer.draw(ctx,m,10,original=>{calls++;assert.equal(original,m,label);assert.deepEqual(matrix(ctx),identity,label);return false;},options);
    assert.equal(result,false,label+' preserves renderer return');assert.equal(calls,1,label+' draws exactly once');
  }
});

test('starting combat removes an existing idle pose immediately',()=>{
  const {renderer}=runtime(),m=actor(),idle=frame(renderer,m,4);m.engaged=true;
  assert.notDeepEqual(idle.pose,[1,0,0,1,0,0]);
  assert.deepEqual(frame(renderer,m,4).pose,[1,0,0,1,0,0]);
  assert.deepEqual(frame(renderer,m,100).pose,[1,0,0,1,0,0],'no residual motion runs during combat');
});

// Use the real combat module's WeakMap; a plain copied field cannot stand in for
// this reaction and therefore cannot accidentally make an identity bug pass.
test('the original actor retains native V2 hurt reactions without an idle overlay',()=>{
  const {renderer,box}=runtime({combat:true}),m=actor();
  assert.equal(box.MareSpriteCombatV2.hurt(m,12,10),true);
  const ctx=createCanvas(180,140).getContext('2d');let seen=false;
  const result=renderer.draw(ctx,m,10.05,original=>{
    assert.equal(original,m);seen=box.MareSpriteCombatV2.hurtProgress(original,10.05)>0;
    assert.deepEqual(matrix(ctx),[1,0,0,1,0,0]);return 'native-hurt';
  });
  assert.equal(result,'native-hurt');assert.equal(seen,true);
});

test('camera transforms and drawing state survive callback success and failure',()=>{
  const {renderer}=runtime(),m=actor(),ctx=createCanvas(180,140).getContext('2d');
  ctx.translate(4,7);ctx.scale(1.25,.8);ctx.globalAlpha=.7;ctx.fillStyle='#204060';
  const before=matrix(ctx),alpha=ctx.globalAlpha,foot=project(before,m.x,m.y);
  const value=renderer.draw(ctx,m,2,()=>{
    const actual=project(matrix(ctx),m.x,m.y);assert(Math.hypot(actual[0]-foot[0],actual[1]-foot[1])<.001);
    ctx.globalAlpha=.1;ctx.translate(90,90);ctx.fillStyle='#ffffff';return 42;
  });
  assert.equal(value,42);assert.deepEqual(matrix(ctx),before);assert.equal(ctx.globalAlpha,alpha);
  // Assert the drawn color: this Canvas backend's style getter is stale after
  // restore even though its native paint state has correctly been restored.
  ctx.save();ctx.resetTransform();ctx.globalAlpha=1;ctx.fillRect(0,0,1,1);ctx.restore();
  assert.deepEqual([...ctx.getImageData(0,0,1,1).data],[32,64,96,255]);
  assert.throws(()=>renderer.draw(ctx,m,3,()=>{ctx.globalAlpha=.2;ctx.translate(10,10);throw new Error('native draw failed');}),/native draw failed/);
  assert.deepEqual(matrix(ctx),before);assert.equal(ctx.globalAlpha,alpha);
});

test('families and separate spawn identities avoid a synchronized breathing crowd',()=>{
  const {renderer}=runtime();
  const poses=['cocox','buchi','marinheiro','cesar'].map(type=>frame(renderer,actor({type}),3).pose);
  assert.equal(new Set(poses.map(p=>JSON.stringify(p))).size,4,'animal, heavy, soldier and general posture differ');
  const a=frame(renderer,actor({id:'a',spawnId:'west-0'}),3),b=frame(renderer,actor({id:'b',spawnId:'east-1'}),3);
  assert.notDeepEqual(a.pose,b.pose,'separate spawns start at different phases');
});
