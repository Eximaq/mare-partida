#!/usr/bin/env node
'use strict';
// Run the real shared encounter, with no player-scaled boss stats or forced wins.
// The sole intervention is an explicit optional allied-heal ablation in this tool.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const F=require('./normal-fixtures.cjs'),root=path.resolve(__dirname,'../..'),req=name=>require(path.join(root,name));
const E=req('world-battle.cjs'),S=req('chronicles-battle.cjs'),R=req('chronicles-rules.cjs');
const Arena=req('chronicles-world.js'),Forge=req('forge-system.js'),Fruit=req('akuma-system.js');
const nav=req('world-catalog.cjs').load().navigation(Arena.MAP_ID),start=1000000,stock=100000;
const round=n=>Math.round(n*1000)/1000;
const sum=values=>values.reduce((a,b)=>a+b,0);
function rngFor(seed){return ()=>{let t=seed+=0x6D2B79F5;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};}
const compositions=Object.freeze({
  'solo-brawler':[['brawler','dps']], 'solo-cyborg':[['cyborg','tank']], 'solo-healer':[['healer','support']],
  'duo-dps-healer':[['brawler','dps'],['healer','support']],
  'duo-tank-healer':[['cyborg','tank'],['healer','support']],
  'duo-dps-tank':[['brawler','dps'],['cyborg','tank']],
  trio:[['brawler','dps'],['cyborg','tank'],['healer','support']],
  'trio-no-heals':[['brawler','dps'],['cyborg','tank'],['healer','support']],
  'trio-no-tank':[['brawler','dps'],['gunner','dps'],['healer','support']]
});

function run({guardianId='benn-beckman',kind='trio',level=70,seed=1,seconds=300,dt=.05,fixture={},members}={}){
  assert.ok(R.getGuardian(guardianId),'Unknown guardian');assert.ok(Number.isInteger(seed));
  assert.ok(Number.isFinite(seconds)&&seconds>0&&Number.isFinite(dt)&&dt>0&&dt<=.1);
  const roster=members||compositions[kind];assert.ok(Array.isArray(roster)&&roster.length>=1&&roster.length<=4,'Unknown composition');
  const rng=rngFor(seed),room=R.createRoom(guardianId,'sustain:'+guardianId+':'+seed,roster.length,start),boss=room.mobs[0];
  const initialGuardianHP=boss.hp,initialProfile=structuredClone(boss.profile),disableAlliedHeals=kind==='trio-no-heals';
  let activeContext=null,elapsed=0;
  const actors=roster.map(([classId,role],index)=>{
    const f=F.fighter(classId,classId+'-'+index,{level,...fixture}),b=E.create(null,f.stats,start,rng);
    Object.assign(b,{area:Arena.MAP_ID,chroniclesInstanceId:room.id,mobs:room.mobs,auto:true,autoSkills:true,haki:structuredClone(f.haki)});
    const actor={...f,role,b,hero:{...Arena.partySpawns[index],direction:'back'},connected:true,
      potions:stock,manaPotions:stock,manualPath:[],manualStart:start};
    actor.wear={owner:actor.id,begin:()=>Forge.beginWear(actor.equipment,F.items),confirm:action=>Forge.confirmWear(action,{equipment:actor.equipment,inventory:[]},F.items)};
    const m=actor.telemetry={sequence:0,initialHp:b.hp,minHp:b.hp,minLivingHp:b.hp,maxSingleImpact:0,
      damageReceived:0,healthRecovered:0,alliedHealingReceived:0,suppressedHealing:0,healthPotions:0,manaPotions:0,
      deaths:0,respawns:0,skills:[0,0],casts:new Map(),by10s:{},healsBySource:{},
      hakiActivations:0,hakiActiveSeconds:0,hakiWillpowerSpent:0,hakiBranches:new Set()};
    let hp=b.hp;
    Object.defineProperty(b,'hp',{enumerable:true,configurable:true,get:()=>hp,set:value=>{
      const origin=activeContext?.shared?.actorId,bucket=Math.floor(elapsed/10)*10;
      m.by10s[bucket]??={received:0,recovered:0,alliedHealing:0};
      if(value>hp){
        const amount=value-hp,allied=origin&&origin!==actor.id;
        if(disableAlliedHeals&&allied&&activeContext.classId==='healer'){m.suppressedHealing+=amount;return;}
        m.healthRecovered+=amount;m.by10s[bucket].recovered+=amount;
        if(allied){m.alliedHealingReceived+=amount;m.by10s[bucket].alliedHealing+=amount;m.healsBySource[origin]=(m.healsBySource[origin]||0)+amount;}
      }
      if(value<hp&&activeContext?.chroniclesDamage?.length){
        const impact=activeContext.chroniclesDamage[0],action=boss.action;
        const cast=m.casts.get(impact.attackId)||{id:impact.attackId,skill:action?.skillId,startedHp:hp,maxHP:E.combatStats(b,actor).maxHP,damage:0,impacts:0,killed:false};
        cast.damage+=hp-value;cast.impacts++;cast.killed||=value<=0;m.casts.set(impact.attackId,cast);
      }
      hp=value;m.minHp=Math.min(m.minHp,hp);if(hp>0)m.minLivingHp=Math.min(m.minLivingHp,hp);
    }});
    return actor;
  });
  room.leaderId=actors[0].id;room.targetPolicy='same';
  // This wrapper observes attribution and implements only the declared ablation.
  // Costs, action clocks, target choices, damage and the healer's own recovery
  // still execute in E.step. Rejected allied HP writes receive no heal credit.
  const realStep=E.step;
  E.step=(battle,context)=>{
    const previous=activeContext,actor=actors.find(a=>a.b===battle),beforeActive=battle.hakiRuntime?.active,
      beforeWillpower=battle.haki?.current;activeContext=context;
    try{
      const result=realStep(battle,context),active=battle.hakiRuntime?.active;
      if(actor){
        const m=actor.telemetry;
        if(active&&!beforeActive)m.hakiActivations++;
        if(active||beforeActive)m.hakiActiveSeconds+=context.dt||0;
        if(active)m.hakiBranches.add(active);
        if(Number.isFinite(beforeWillpower))m.hakiWillpowerSpent+=Math.max(0,beforeWillpower-(battle.haki?.current??beforeWillpower));
      }
      return result;
    }finally{activeContext=previous;}
  };
  try{
    while(elapsed<seconds-1e-8&&boss.alive&&boss.hp>0&&actors.some(a=>a.b.hp>0)){
      const slice=Math.min(dt,seconds-elapsed);elapsed+=slice;const now=start+elapsed*1000;
      for(const a of actors)if(a.b.hp>0&&a.classId!=='healer'&&Fruit.isZoan(Fruit.byId(a.fruitId))&&!a.b.fruit?.transformed)
        E.fruitTransform(a.b,true,{...a,nav,now});
      const results=S.step(room,actors,{nav,now,dt:slice,rng});
      for(const a of actors){
        const result=results.find(r=>r.id===a.id),m=a.telemetry;if(!result)continue;
        a.potions-=result.potionsUsed;a.manaPotions-=result.manaPotionsUsed;
        m.healthPotions+=result.potionsUsed;m.manaPotions+=result.manaPotionsUsed;
        const events=a.b.events.filter(e=>e.seq>m.sequence);
        if(events.length&&events[0].seq>m.sequence+1)throw Error('Telemetry events dropped; reduce dt');
        for(const event of events){
          if(event.type==='hurt'){m.damageReceived+=event.amount||0;m.maxSingleImpact=Math.max(m.maxSingleImpact,event.amount||0);m.by10s[Math.floor(elapsed/10)*10].received+=event.amount||0;}
          if(event.type==='death')m.deaths++;
          if(event.type==='respawn')m.respawns++;
          if(event.type==='skill')m.skills[event.index]++;
          m.sequence=event.seq;
        }
      }
    }
  }finally{E.step=realStep;}
  const outcome=!boss.alive||boss.hp<=0?'victory':actors.every(a=>a.b.hp<=0)?'defeat':'timeout';
  const details=actors.map(a=>{
    const m=a.telemetry,contribution=room.contributions[a.id]||{},casts=[...m.casts.values()];
    const minimumDurability=Math.min(...Object.values(a.equipment).filter(i=>Forge.hasDurability(i,F.items)).map(i=>Forge.durabilityOf(i)/Forge.hitsPerPercent));
    if(minimumDurability<80)throw Error('Wear crossed 80%; refresh authoritative attributes before extending this audit');
    return {id:a.id,classId:a.classId,role:a.role,level:a.level,fruitId:a.fruitId,fixture:a.metadata,
      initialStats:{maxHP:a.stats.maxHP,defense:a.stats.defense,attack:a.stats.attack,power:a.stats.power,healthRegen:a.stats.healthRegen,protection:a.stats.protection},
      initialHp:m.initialHp,hp:a.b.hp,minHp:m.minHp,minLivingHp:m.minLivingHp,damage:contribution.damage||0,dps:(contribution.damage||0)/elapsed,
      damageReceived:m.damageReceived,healthRecovered:m.healthRecovered,alliedHealingReceived:m.alliedHealingReceived,
      healing:contribution.healing||0,support:contribution.support||0,healsBySource:m.healsBySource,suppressedHealing:m.suppressedHealing,
      maxSingleImpact:m.maxSingleImpact,maxCastDamage:Math.max(0,...casts.map(c=>c.damage)),
      fullHealthCastDeaths:casts.filter(c=>c.killed&&c.startedHp>=c.maxHP*.95).length,casts,
      healthPotions:m.healthPotions,manaPotions:m.manaPotions,deaths:m.deaths,respawns:m.respawns,skills:m.skills,
      haki:{branches:[...m.hakiBranches],activations:m.hakiActivations,activeSeconds:round(m.hakiActiveSeconds),
        willpowerSpent:m.hakiWillpowerSpent,remaining:a.b.haki?.current,conqueror:false},
      by10s:m.by10s,minimumDurabilityPercent:minimumDurability};
  });
  return {guardianId,kind,level,seed,seconds:round(elapsed),outcome,initialGuardianHP,remainingGuardianHP:Math.max(0,boss.hp),
    guardianProfile:initialProfile,guardianCasts:{...boss.chronicles.counts},guardianDamageBySkill:{...boss.chronicles.damageBySkill},
    pressure:boss.chroniclesPressure?{...boss.chroniclesPressure}:null,guardianHealed:boss.chronicles.healed||0,
    damageDealt:sum(details.map(a=>a.damage)),damageReceived:sum(details.map(a=>a.damageReceived)),healing:sum(details.map(a=>a.healing)),
    healthPotions:sum(details.map(a=>a.healthPotions)),manaPotions:sum(details.map(a=>a.manaPotions)),survivors:details.filter(a=>a.hp>0).length,
    suppressedHealing:sum(details.map(a=>a.suppressedHealing)),actors:details,
    ablation:disableAlliedHeals?'Only allied HP gains from healer E.step are suppressed; own recovery, costs, action timing, DPS and other support remain.':null};
}

function main(argv=process.argv.slice(2)){
  const opt={guardianId:'benn-beckman',level:70,seconds:300,runs:3,kinds:Object.keys(compositions)},flags={
    '--guardian':'guardianId','--level':'level','--seconds':'seconds','--runs':'runs','--kinds':'kinds','--out':'out'};
  for(let i=0;i<argv.length;i+=2){const key=flags[argv[i]];assert.ok(key&&argv[i+1],'Unknown or missing argument');opt[key]=['level','seconds','runs'].includes(key)?Number(argv[i+1]):key==='kinds'?argv[i+1].split(','):argv[i+1];}
  assert.ok(Number.isInteger(opt.runs)&&opt.runs>0&&opt.runs<=100);
  const rows=[];for(const kind of opt.kinds)for(let seed=1;seed<=opt.runs;seed++)rows.push(run({...opt,kind,seed}));
  const data={schema:1,rulesHash:E.rulesHash,observedReference:F.observedReference,options:opt,rows};
  const text=JSON.stringify(data,null,2)+'\n';if(opt.out)fs.writeFileSync(opt.out,text);else process.stdout.write(text);
  return data;
}
if(require.main===module)main();
module.exports={run,compositions,rngFor,main};
