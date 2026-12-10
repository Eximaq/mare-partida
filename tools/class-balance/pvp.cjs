'use strict';
// Read-only performance measurement using the production Coliseu simulator.
// No combat formulas or AI choices are copied into this runner.
const path=require('node:path');
const assert=require('node:assert/strict');
const source=path.resolve(__dirname,'../..');
const C=require(path.join(source,'coliseu-combat.cjs'));
const E=require(path.join(source,'world-battle.cjs'));
const fixtures=require('./fixtures.cjs');
const START=Date.parse('2026-12-10T00:00:00Z');
const zero=()=>({effectiveDamage:0,recordedDamage:0,receivedDamage:0,effectiveHealing:0,basicAttacks:0,misses:0,criticalHits:0,damageEvents:0,casts:[0,0],manaEmptyFrames:0,firstDamageMs:null,endingHp:0,endingHpPct:0,endingEnergy:0});
function rng(seed){let n=seed>>>0;return ()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);}
function seedFor(job){let n=2166136261;for(const c of `class-balance-pvp-v1|${job.seedBase??914700}|${job.level}|${job.equipmentLevel}|${job.classA}|${job.classB}|${job.rep}|${job.side}|${job.gearSeed}`){n=Math.imul(n^c.charCodeAt(0),16777619);}return n>>>0;}
function input(classId,id,job){return fixtures.fighter(classId,id,{...(job.gearSeed?{gearSeed:job.gearSeed}:{}),attributesMode:job.attributesMode||'profile',level:job.level??40,equipmentLevel:job.equipmentLevel??job.level??40,potential:job.potential??50,plus:job.plus??0});}
function measure(job,{retainReplay=false}={}){
 const [challengerClass,defenderClass]=job.side?[job.classB,job.classA]:[job.classA,job.classB];
 const inputs={challenger:input(challengerClass,'challenger',job),defender:input(defenderClass,'defender',job)};
 const initial=JSON.stringify(inputs),seed=job.seed??seedFor(job);
 const replay=C.simulate('challenger','defender',inputs,{startedAt:START,rng:rng(seed)});
 assert.equal(JSON.stringify(inputs),initial,'Production simulator must preserve the supplied fixtures');
 const out={challenger:zero(),defender:zero()};
 let before=Object.fromEntries(replay.frames[0].actors.map(a=>[a.id,a.hp]));
 for(const frame of replay.frames){
  const frameHurt={challenger:0,defender:0};
  for(const event of frame.events){
   assert.ok(!/potion/i.test(event.type),'Coliseu does not allow consumables');
   const m=out[event.actorId];
   if(event.type==='hurt'){m.receivedDamage+=event.amount||0;frameHurt[event.actorId]+=event.amount||0;}
   if(event.type==='damage'){
    m.recordedDamage+=event.amount||0;m.damageEvents++;
    if(event.critical)m.criticalHits++;
    if(m.firstDamageMs===null)m.firstDamageMs=event.atMs??frame.atMs;
   }
   if(event.type==='attack')m.basicAttacks++;
   if(event.type==='miss')m.misses++;
   if(event.type==='skill')m.casts[event.index]=(m.casts[event.index]||0)+1;
  }
  for(const actor of frame.actors){
   assert.ok(Number.isFinite(actor.hp)&&actor.hp>=0&&actor.hp<=actor.maxHP+1e-6,'Finite bounded HP');
   assert.ok(Number.isFinite(actor.energy)&&actor.energy>=0,'Finite nonnegative energy');
   const m=out[actor.id];
   // In 1v1 without self-damage, HP conservation gives actual effective healing.
   // Inputs are frozen (empty talent build, no fruit), hence maxHP is constant.
   const healed=actor.hp-before[actor.id]+frameHurt[actor.id];
   assert.ok(healed>=-1e-5,'HP reduction must be explained by recorded hurt');
   m.effectiveHealing+=Math.max(0,healed);
   if(actor.energy<Math.min(...E.catalog.classes[actor.id==='challenger'?challengerClass:defenderClass].skills.map(s=>s.cost||0)))m.manaEmptyFrames++;
   m.endingHp=actor.hp;m.endingHpPct=actor.hp/actor.maxHP*100;m.endingEnergy=actor.energy;
   before[actor.id]=actor.hp;
  }
 }
 out.challenger.effectiveDamage=out.defender.receivedDamage;
 out.defender.effectiveDamage=out.challenger.receivedDamage;
 const alive=replay.frames.at(-1).actors.filter(a=>a.hp>0);
 const drawKind=replay.winnerId?null:alive.length===2?'timeout':'doubleKO';
 const aId=job.side?'defender':'challenger',bId=job.side?'challenger':'defender';
 const result={classA:job.classA,classB:job.classB,level:inputs.challenger.level,equipmentLevel:inputs.challenger.equipment.weapon.level,rep:job.rep??0,side:job.side??0,seed,gearSeed:inputs.challenger.metadata.gearSeed,attributesMode:job.attributesMode||'profile',profile:job.profile||'default',durationMs:replay.durationMs,
  challengerClass,defenderClass,winnerSide:replay.winnerId,winnerClass:replay.winnerId?(replay.winnerId==='challenger'?challengerClass:defenderClass):null,
  resultA:replay.winnerId?(replay.winnerId===aId?'win':'loss'):'draw',drawKind,frames:replay.frames.length,a:out[aId],b:out[bId]};
 return retainReplay?{result,replay,inputs}:result;
}
function wilson(w,n){if(!n)return [null,null];const z=1.959963984540054,p=w/n,d=1+z*z/n,c=(p+z*z/(2*n))/d,h=z*Math.sqrt((p*(1-p)+z*z/(4*n))/n)/d;return [100*(c-h),100*(c+h)];}
function mean(a){return a.length?a.reduce((x,y)=>x+y,0)/a.length:null;}
function quantile(a,p){if(!a.length)return null;const b=[...a].sort((x,y)=>x-y),i=(b.length-1)*p;return b[Math.floor(i)]+(b[Math.ceil(i)]-b[Math.floor(i)])*(i-Math.floor(i));}
function summary(items){
 const n=items.length,wins=items.filter(x=>x.result==='win').length,losses=items.filter(x=>x.result==='loss').length,draws=n-wins-losses;
 const seconds=items.reduce((s,x)=>s+x.durationMs/1000,0),damage=items.reduce((s,x)=>s+x.metrics.effectiveDamage,0);
 return {n,wins,losses,draws,timeouts:items.filter(x=>x.drawKind==='timeout').length,doubleKO:items.filter(x=>x.drawKind==='doubleKO').length,
  winRatePct:n?100*wins/n:null,winRateWilson95Pct:wilson(wins,n),drawRatePct:n?100*draws/n:null,scorePct:n?100*(wins+.5*draws)/n:null,
  decisiveWinRatePct:wins+losses?100*wins/(wins+losses):null,decisiveWilson95Pct:wilson(wins,wins+losses),
  meanSeconds:mean(items.map(x=>x.durationMs/1000)),medianSeconds:quantile(items.map(x=>x.durationMs/1000),.5),
  p10Seconds:quantile(items.map(x=>x.durationMs/1000),.1),p90Seconds:quantile(items.map(x=>x.durationMs/1000),.9),
  effectiveDps:seconds?damage/seconds:null,meanHealing:mean(items.map(x=>x.metrics.effectiveHealing)),meanEndingHpPct:mean(items.map(x=>x.metrics.endingHpPct)),
  meanEndingHpPctWins:mean(items.filter(x=>x.result==='win').map(x=>x.metrics.endingHpPct)),meanBasicAttacks:mean(items.map(x=>x.metrics.basicAttacks)),
  meanCasts:[0,1].map(i=>mean(items.map(x=>x.metrics.casts[i]))),meanMisses:mean(items.map(x=>x.metrics.misses)),
  meanFirstDamageSeconds:mean(items.filter(x=>x.metrics.firstDamageMs!==null).map(x=>x.metrics.firstDamageMs/1000)),
  meanLowManaSeconds:mean(items.map(x=>x.metrics.manaEmptyFrames*.1))};
}
function summarize(rows){
 const classes=fixtures.classIds.filter(c=>rows.some(r=>r.classA===c||r.classB===c)),byClass={},pairs=[],mirrors={};
 const view=(row,side)=>({result:side==='a'?row.resultA:row.resultA==='win'?'loss':row.resultA==='loss'?'win':'draw',durationMs:row.durationMs,drawKind:row.drawKind,metrics:row[side]});
 for(const c of classes){
  byClass[c]=summary(rows.filter(r=>r.classA!==r.classB&&(r.classA===c||r.classB===c)).map(r=>view(r,r.classA===c?'a':'b')));
  const mirror=rows.filter(r=>r.classA===c&&r.classB===c);
  mirrors[c]={...summary(mirror.map(r=>view(r,'a'))),challengerWins:mirror.filter(r=>r.winnerSide==='challenger').length,defenderWins:mirror.filter(r=>r.winnerSide==='defender').length};
 }
 for(let i=0;i<classes.length;i++)for(let j=i+1;j<classes.length;j++){
  const a=classes[i],b=classes[j],pair=rows.filter(r=>r.classA===a&&r.classB===b||r.classA===b&&r.classB===a);
  pairs.push({a,b,aSummary:summary(pair.map(r=>view(r,r.classA===a?'a':'b'))),bSummary:summary(pair.map(r=>view(r,r.classA===b?'a':'b'))),
   challengerWins:pair.filter(r=>r.winnerSide==='challenger').length,defenderWins:pair.filter(r=>r.winnerSide==='defender').length});
 }
 return {byClass,pairs,mirrors};
}
module.exports={rng,seedFor,measure,summarize,wilson};
