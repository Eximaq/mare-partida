'use strict';
const E=require('./world-battle.cjs');
const Balance=require('./combat-balance.js');
const maps=require('./world-catalog.cjs');
const geometry=require('./impel-down-world.js');
const bastion=require('./kingdom-war-map-data.js');
const bastionNavigation=require('./kingdom-war-navigation.cjs');
const {randomInt}=require('node:crypto');
const rng=()=>randomInt(0,0x100000000)/0x100000000;
const stepMs=50;
const numeric=(p,key)=>Number.isFinite(p[key])?p[key]:0;
function navigation(id){
  if(id===bastion.id)return bastionNavigation.navigation();
  if(id!==geometry.map.id)throw Error('Arena não registrada: '+id);
  return maps.load().navigation(id);
}
function point(nav,side,index){
  if(nav.map.id===bastion.id){
    const p=bastion.spawnFor(side,index);
    if(!nav.walkable(p.x,p.y))throw Error('Ponto de entrada indisponível');
    return p;
  }
  const {x,y}=side==='defend'?geometry.enemySpawn:geometry.map.spawn;
  const p=nav.nearest({x:x+(index%3-1)*38,y:y+(Math.floor(index/3)-1.5)*38});
  if(!p||!nav.walkable(p.x,p.y))throw Error('Ponto de entrada indisponível');
  return {...p,direction:side==='defend'?'left':'right',moving:0};
}
function checkArena(id){
  const nav=navigation(id);
  if(!nav.path(point(nav,'attack',0),point(nav,'defend',0)).length)throw Error('Entradas sem conexão');
}
function combatStats(actor,now,initialize=false){
  const context={...actor,combatMode:'pvp',now},stats=E.combatStats(actor.battle,context);
  if(initialize){actor.battle.hp=stats.maxHP;actor.battle.energy=stats.maxEnergy;}
  else if(actor.combatProfile!==Balance.version){
    const prior=actor.combatProfile&&actor.maxHp>0?actor.maxHp:E.combatStats(actor.battle,{...actor,combatMode:'pve',now}).maxHP;
    actor.battle.hp=Math.min(stats.maxHP,Math.max(0,actor.battle.hp)*stats.maxHP/prior);
  }
  actor.combatMode='pvp';actor.combatProfile=Balance.version;
  actor.hp=actor.battle.hp;actor.energy=actor.battle.energy;actor.maxHp=stats.maxHP;actor.maxEnergy=stats.maxEnergy;
  return stats;
}
function create(attackers,defenders,now,arena,inputs,options={}){
  const nav=options.navigation??navigation(arena),actors={};
  for(const [side,ids]of [['attack',attackers],['defend',defenders]])for(const [index,id]of ids.entries()){
    const input=inputs[id];if(!input)throw Error('Personagem indisponível');
    const {stats}=input;
    if(!Number.isFinite(stats.maxHP)||stats.maxHP<=0||!Number.isFinite(stats.maxEnergy))throw Error('Atributos de combate indisponíveis');
    const battle=E.create(null,stats,now);
    battle.area=arena;battle.auto=true;battle.haki=structuredClone(input.haki);
    const hero=(options.spawn??point)(nav,side,index);
    if(!nav.walkable(hero.x,hero.y))throw Error('Ponto de entrada indisponível');
    actors[id]={id,side,...input,hero,hp:stats.maxHP,energy:stats.maxEnergy,battle,control:{}};
    combatStats(actors[id],now,true);
  }
  return actors;
}
const effectNames=/^(?:rank[A-Z]|mato|hakiDebuff|kobuDebuff|zoanDefense|partyTaunt|talentControl|empRemaining|slow|stunRemaining|doro|awa|choki|noro)/;
function target(actor,stats){
  return {...actor.control,id:actor.id,...actor.hero,alive:actor.hp>0,hp:actor.hp,maxHP:stats.maxHP,
    defense:stats.defense,magicDefense:stats.magicDefense,evasion:stats.evasion,accuracy:stats.accuracy,
    source:'kingdom-war',type:['gunner','strategist','healer','cyborg'].includes(actor.classId)?'spirit':'fighter',reach:stats.range};
}
function step(match,end,disconnectAt,roll=rng,options={}){
  if(end-match.tick>5000)throw Error('Simulação interrompida por mais de 5 segundos');
  const nav=options.navigation??navigation(match.arena),actors=Object.values(match.actors),participation=(match.participation??={});
  for(const actor of actors){
    if(actor.battle.rulesHash!==E.rulesHash)E.upgradeBalance(actor.battle);
    combatStats(actor,match.tick);
  }
  function record(id,action){
    const evidence=(participation[id]??=[]);
    if(!evidence.includes(action))evidence.push(action);
  }
  while(match.tick+stepMs<=end){
    const now=match.tick+=stepMs;
    for(const actor of actors){
      if(disconnectAt(actor.id)<=now){actor.hp=0;actor.battle.hp=0;}
      for(const key of ['slow','hakiDebuff','empRemaining','stunRemaining'])if(actor.control[key]>0)actor.control[key]=Math.max(0,actor.control[key]-.05);
      if(actor.control.talentControl?.remaining>0)actor.control.talentControl.remaining-=.05;
    }
    const active=actors.filter(a=>a.hp>0);
    if(!active.some(a=>a.side==='attack')||!active.some(a=>a.side==='defend')){for(const a of actors)E.flushRecovery(a.battle,now,{force:true});return;}
    const contextualStats=new Map(active.map(a=>[a.id,combatStats(a,now)]));
    const ownControls=options.controlEffect?new Map():null;
    if(ownControls)for(const actor of active){
      const snapshot=new Map(),hero=actor.hero;
      for(const key of new Set([...Object.keys(hero),...Object.keys(actor.control)]))if(options.controlEffect(key)){
        if(Object.hasOwn(actor.control,key))hero[key]=structuredClone(actor.control[key]);else delete hero[key];
        snapshot.set(key,JSON.stringify(hero[key]));
      }
      ownControls.set(actor.id,snapshot);
    }
    const views=new Map(active.map(a=>[a.id,target(a,contextualStats.get(a.id))])), impacts=new Map(), heals=new Map(), pushes=new Map(), effects=[],selfEffects=[];
    for(const actor of active){
      const {battle,hero}=actor;
      const ownControl=ownControls?.get(actor.id);
      hero.moving=0;hero.talentControl=actor.control.talentControl;
      battle.mobs=active.filter(a=>a.side!==actor.side).map(a=>structuredClone(views.get(a.id)));
      const provoked=actor.control.partyTaunt;
      if(provoked?.until>now&&battle.mobs.some(m=>m.id===provoked.targetId))battle.targetId=provoked.targetId;
      const teammates=active.filter(a=>a.side===actor.side&&a.id!==actor.id);
      const allies=teammates.map(a=>({id:a.id,b:{hp:views.get(a.id).hp},hero:{...a.hero},stats:{...contextualStats.get(a.id)}}));
      const hit=(m,amount,slow,physical)=>{
        if(!impacts.has(m.id))impacts.set(m.id,[]);
        impacts.get(m.id).push({amount,source:views.get(actor.id),physical:physical??views.get(actor.id).type!=='spirit'});
        if(slow>0)m.slow=Math.max(numeric(m,'slow'),slow);
      };
      if(now>=(battle.warHakiAt||0)){
        battle.warHakiAt=now+1000;
        if(battle.haki?.unlocked){
          if(battle.haki.auto&&battle.hakiRuntime?.active!==battle.haki.auto)E.hakiToggle(battle,battle.haki.auto);
          E.hakiCast(battle,{...actor,combatMode:'pvp',hero,nav,now});
        }
      }
      if(!battle.warFormReady){
        battle.warFormReady=true;
        if(actor.fruitId)E.fruitTransform(battle,true,{...actor,combatMode:'pvp',now});
      }
      const slowed=actor.control.slow>0||actor.control.rankSIceSlowUntil>now/1000;
      const stats=slowed?{...actor.stats,huntSpeed:actor.stats.huntSpeed*.65}:actor.stats;
      const blocked=actor.control.talentControl?.remaining>0||actor.control.rankAStunUntil>now/1000;
      battle.auto=!blocked;
      E.step(battle,{...actor,combatMode:'pvp',stats,now,dt:.05,nav,rng:roll,allies,shared:{actorId:actor.id,owns:()=>false},
        pvp:{hit,...(options.position?{position:state=>options.position({...state,actor})}:{})}});
      if(ownControl)for(const key of new Set([...ownControl.keys(),...Object.keys(hero)]))if(options.controlEffect(key)&&JSON.stringify(hero[key])!==ownControl.get(key))
        selfEffects.push({id:actor.id,key,present:Object.hasOwn(hero,key),value:hero[key]});
      for(const ally of allies){
        const prior=views.get(ally.id),saved=heals.get(ally.id)||0;
        const healed=Math.min(ally.b.hp-prior.hp,prior.maxHP-prior.hp-saved);
        if(healed>0){heals.set(ally.id,saved+healed);record(actor.id,'support');}
      }
      for(const m of battle.mobs){
        const prior=views.get(m.id);
        if(m.x!==prior.x||m.y!==prior.y){const p=pushes.get(m.id)??{x:0,y:0};pushes.set(m.id,{x:p.x+m.x-prior.x,y:p.y+m.y-prior.y});}
        for(const key of Object.keys(m))if((effectNames.test(key)||options.controlEffect?.(key))&&JSON.stringify(m[key])!==JSON.stringify(prior[key])){effects.push({id:m.id,key,value:m[key]});if(m[key])record(actor.id,'support');}
      }
    }
    for(const {id,key,value}of effects){
      const control=match.actors[id].control;
      control[key]=typeof value==='number'&&value>0?Math.max(control[key]||0,value):value;
    }
    // An opted-in self cleanse resolves after incoming controls in this tick.
    // Preserve explicit zero/false and deletion instead of restoring stale roots.
    for(const {id,key,present,value}of selfEffects){
      const control=match.actors[id].control;
      if(present)control[key]=value;else delete control[key];
    }
    const counters=new Map();
    function damage(actor,incoming,hit){
      if(incoming?.length)E.step(actor.battle,{...actor,combatMode:'pvp',dt:0,now,nav,rng:roll,shared:{actorId:actor.id,owns:()=>false},pvp:{impacts:incoming,hit,onDamage:id=>record(id,'damage')}});
    }
    for(const actor of active){
      const battle=actor.battle;
      const hpBefore=battle.hp;battle.hp=Math.min(combatStats(actor,now).maxHP,battle.hp+(heals.get(actor.id)||0));
      E.recordRecovery(battle,'heal',battle.hp-hpBefore,now);
      damage(actor,impacts.get(actor.id),(target,amount,slow,physical)=>{
        if(!counters.has(target.id))counters.set(target.id,[]);
        counters.get(target.id).push({amount,source:views.get(actor.id),physical:physical??true});
      });
    }
    for(const actor of active){
      damage(actor,counters.get(actor.id),()=>{});
      const battle=actor.battle,push=pushes.get(actor.id);
      if(push&&battle.hp>0){
        const x=actor.hero.x+push.x,y=actor.hero.y+push.y;
        if(nav.walkable(x,y)&&nav.projectileClear(actor.hero,{x,y}))Object.assign(actor.hero,{x,y});
      }
      combatStats(actor,now);battle.mobs=[];
    }
    options.afterStep?.({actors:active,previous:views,nav,now});
  }
  if(!actors.some(a=>a.side==='attack'&&a.battle.hp>0)||!actors.some(a=>a.side==='defend'&&a.battle.hp>0))for(const a of actors)E.flushRecovery(a.battle,match.tick,{force:true});
}
module.exports={checkArena,create,step,combatStats};
