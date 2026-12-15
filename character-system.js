'use strict';
/* Character balance and point accounting, shared by combat, previews and saves. */
(() => {
  const R=globalThis.MareAttributeRules||(typeof require==='function'?require('./attribute-rules.js'):null);
  const attributes={
    strength:{name:'Força',short:'FOR',description:'Dano físico, principalmente em golpes corpo a corpo.'},
    dexterity:{name:'Destreza',short:'DES',description:'Velocidade de ataque, precisão, esquiva, crítico e redução de recarga de habilidades de dano.'},
    vitality:{name:'Vitalidade',short:'VIT',description:'Vida máxima e defesa; maior eficiência no Ciborgue.'},
    intelligence:{name:'Inteligência',short:'INT',description:'Dano elemental e Energia máxima.'},
    spirit:{name:'Espírito',short:'ESP',description:'Energia, regeneração, cura e proteção.'}
  };
  const keys=Object.keys(attributes),empty=()=>Object.fromEntries(keys.map(k=>[k,0]));
  const birth=Object.freeze(Object.fromEntries(Object.entries({
    brawler:[14,9,13,5,9],sword:[15,14,9,6,6],gunner:[9,15,8,10,8],
    rogue:[10,16,9,7,8],cyborg:[11,6,17,8,8],strategist:[5,8,8,17,12],healer:[5,8,10,12,15]
  }).map(([id,values])=>[id,Object.freeze(Object.fromEntries(keys.map((key,i)=>[key,values[i]])))])));
  const cap=(n,a,b)=>Math.min(b,Math.max(a,n));
  const integer=n=>Number.isSafeInteger(n)&&n>=0?n:0;
  const earned=level=>Math.max(0,(integer(level)-1)*5);
  const spent=allocation=>keys.reduce((sum,key)=>sum+integer(allocation?.[key]),0);
  function migrate(g){
    // The budget is derived from level, never added on load. Old saves start unspent.
    let remaining=earned(g.level),allocation=empty();
    if(g.attributeVersion===1||g.attributeVersion===2){
      for(const key of keys){allocation[key]=Math.min(integer(g.attributes?.[key]),remaining);remaining-=allocation[key];}
    }
    return {...g,attributeVersion:2,attributes:allocation,attributePoints:remaining};
  }
  function commit(g,draft){
    if(keys.some(k=>!Number.isSafeInteger(draft?.[k])||draft[k]<0))return false;
    const normalized=migrate(g),cost=spent(draft);
    if(cost<=0||cost>normalized.attributePoints)return false;
    g.attributes=Object.fromEntries(keys.map(k=>[k,normalized.attributes[k]+draft[k]]));
    g.attributeVersion=2;g.attributePoints=normalized.attributePoints-cost;return true;
  }
  const roles={
    sword:{role:'DPS físico',primary:'strength',secondary:'dexterity',physical:[1.6,.45,0],huntSpeed:126},
    brawler:{role:'DPS corpo a corpo / resistência',primary:'strength',secondary:'vitality',physical:[1.55,.15,.25],huntSpeed:100},
    gunner:{role:'DPS à distância',primary:'strength',secondary:'dexterity',physical:[.35,1.55,0],huntSpeed:116},
    rogue:{role:'DPS ágil / evasão',primary:'dexterity',secondary:'vitality',physical:[.25,1.5,.1],huntSpeed:158},
    cyborg:{role:'Tanque',primary:'vitality',secondary:'strength',physical:[.65,.15,.15],huntSpeed:104},
    strategist:{role:'Mago elemental',primary:'intelligence',secondary:'spirit',physical:[.3,.15,0],huntSpeed:116,magic:true},
    healer:{role:'Suporte / Curandeiro',primary:'spirit',secondary:'intelligence',physical:[.25,.15,0],huntSpeed:116,magic:true}
  };
  function configure(classes){
    classes.sword.skills=[
      {name:'Corte de Maré',cost:17,cd:7,type:'strike',multiplier:2.5,desc:'Corte físico de 250%; escala com Força.'},
      {name:'Arco do Horizonte',cost:25,cd:13,type:'area',multiplier:1.65,desc:'Corte em arco de 165%; atinge inimigos próximos.'}];
    classes.cyborg={...classes.cyborg,name:'Ciborgue / Engenheiro de Combate',attack:10,attackStep:1.5,range:70,skills:[
      {name:'Protocolo de Provocação',cost:20,cd:10,type:'taunt',multiplier:1.1,desc:'Pulso físico de 220% no PvE e 110% no PvP; atrai inimigos por 5s e protege por 4s.'},
      {name:'Blindagem Ativa',cost:22,cd:13,type:'guard',desc:'Protege por 7s; cura 12% da vida máxima + 25% da potência de cura. No PvP, recebe 25% dessa cura.'}]};
    classes.strategist={...classes.strategist,name:'Estrategista Elemental / Mago',skills:[
      {name:'Chama Concentrada',cost:18,cd:6,type:'strike',damageType:'elemental',element:'fire',multiplier:2.4,desc:'Fogo de 240% do dano elemental; escala com Inteligência.'},
      {name:'Tempestade das Correntes',cost:28,cd:11,type:'area',damageType:'elemental',element:'lightning',multiplier:1.7,desc:'Eletricidade em área de 170% do dano elemental; lentidão por 4,5s no PvE e 1,5s no PvP.'}]};
    classes.healer={name:'Suporte / Curandeiro',baseHP:135,hpStep:11,attack:10,attackStep:1.8,defense:6,defenseStep:1.1,speed:1.05,range:180,energy:130,energyStep:7,crit:.10,color:'#8ce0b5',symbol:'✚',skills:[
      {name:'Maré Restauradora',cost:24,cd:8,type:'heal',desc:'PvE: cura 1,5% da própria vida máxima + 200% da potência de cura e atinge um inimigo ao alcance com 130% do ataque elemental. PvP: cura pela potência de cura.'},
      {name:'Bênção do Farol',cost:27,cd:13,type:'blessing',desc:'Proteção e regeneração por 8s, com Espírito. No PvE, +12% ao ataque de básicos e habilidades de classe.'}]};
    return classes;
  }
  const swordCollection=()=>globalThis.MareSwordCompendium||(typeof module!=='undefined'?require('./sword-compendium.js'):null);
  const compendiumMultiplier=count=>1+Math.max(0,Number(count)||0)*.001;
  function derive(g,c,f,gear,{legacyCadence=false,crewVitality=0,food}={}){
    const r=roles[g.classId],lvl=g.level-1;
    const compendiumBonus=compendiumMultiplier(gear.akumaRegistered);
    const preAttributes=Object.fromEntries(keys.map(k=>[k,((birth[g.classId]||birth.sword)[k]+integer(g.attributes?.[k]))*(k==='strength'?compendiumBonus:1)+Math.max(0,Number(gear.attributes?.[k])||0)]));
    const a=Object.fromEntries(keys.map(k=>[k,preAttributes[k]*(1+Math.max(0,Number(gear.pearlPercent?.[k])||0))*(k==='vitality'?1+crewVitality:1)]));
    const swordMultiplier=g.swords?swordCollection()?.multiplier(g.swords)??1:1;
    if(swordMultiplier!==1)for(const key of keys)a[key]*=swordMultiplier;
    if(food&&keys.includes(food.attribute))a[food.attribute]*=1+food.power/100;
    const {strength:S,dexterity:D,vitality:V,intelligence:I,spirit:E}=a;
    const b=R.bonuses(a,g.classId);
    const physical=(c.attack+lvl*c.attackStep+gear.attack)*f.attack*(1+b.physical);
    const elemental=(c.attack+lvl*c.attackStep+gear.attack*.8)*f.attack*(1+b.elemental);
    const baseDefense=c.defense*f.defense;
    const defense=R.scaledCombatGrowth(baseDefense,(c.defense+lvl*c.defenseStep+gear.defense+b.strengthDefense)*(1+b.defense)*f.defense*(1+(gear.physicalDefensePercent||0)));
    const maxHP=((c.baseHP+lvl*c.hpStep)*compendiumBonus+gear.hp)*(1+b.hp)*f.hp*(1+(gear.maxHpPercent||0));
    const maxEnergy=(c.energy+lvl*c.energyStep+(gear.energy||0))*(1+b.energy)*f.energy;
    const baseSpeed=c.speed*f.speed,baseCrit=c.crit+f.crit,baseEvasion=g.classId==='rogue'?.12:0;
    const speed=R.scaledCombatGrowth(baseSpeed,(c.speed+Math.min(.5,lvl*.009))*f.speed*(1+b.speed)*(1+(gear.attackSpeedPercent||0)));
    const crit=cap(baseCrit+R.combatGrowth*(lvl*.001+b.crit+(gear.crit||0)),0,.65);
    const evasion=cap(baseEvasion+R.combatGrowth*(b.evasion+(gear.evasionPercent||0)),0,.45);
    const healing=(12+lvl*.8)*(1+b.healing),attack=r.magic?elemental:physical;
    const stats={critMultiplier:1.65+(gear.critDamage||0),attributes:a,preAttributes,pearlPercent:gear.pearlPercent||{},physical,elemental,attack,defense,maxHP,maxEnergy,speed,crit,evasion,range:c.range,
      accuracy:Math.min(.99,.90+D*.0015*R.combatGrowth),healing,healingReceivedPercent:gear.healingReceivedPercent||0,impactResistancePercent:gear.impactResistancePercent||0,energyRegen:2.2*(1+b.energyRegen),spiritRegenBonus:b.energyRegen,spiritHealingBonus:b.healing,
      healthRegen:.9,vitalityRegenRate:b.vitalityRegen,damageCooldownReduction:b.damageCooldown,protection:cap((g.classId==='cyborg'?.38:.30)+b.protection,0,R.rules.protectionCap),
      mitigation:g.classId==='cyborg'?.12:0,regenBuff:1.5*(1+b.healing),
      moveSpeed:((g.classId==='rogue'?180:158)+Math.min(36,D*.3))*(1+(gear.moveSpeedPercent||0)),huntSpeed:(r.huntSpeed+Math.min(36,D*.3))*(1+(gear.moveSpeedPercent||0))};
    if(['sword','brawler','rogue'].includes(g.classId)){
      stats.moveSpeed*=1.2;
      stats.huntSpeed*=1.2;
    }
    const sets=globalThis.MareEquipmentSets||(typeof module!=='undefined'?require('./equipment-sets.js'):null);
    return R.finalize(gear.setBonuses&&sets?sets.applyStats(stats,gear.setBonuses,{magic:!!r.magic}):stats);
  }

  function damage(stats,armor,{type='physical',multiplier=1,variance=1,critical=false,armorCoefficient}={}){
    const defenseFactor=Number.isFinite(armorCoefficient)?Math.max(0,armorCoefficient):(type==='elemental'?.15:.30);
    const raw=(type==='elemental'?stats.elemental:stats.physical)*multiplier*variance-armor*defenseFactor;
    return Math.max(1,Math.floor(Math.max(1,raw)*(critical?(stats.critMultiplier||1.65):1)));
  }
  const dexterityCadence=R?.dexterityCadence;
  const hitChance=(accuracy=1,evasion=0)=>cap(accuracy-evasion,.05,1);
  const pveDefenseEfficiency=1;
  const dungeonDamageLimit=level=>{const n=Math.max(1,Number(level)||1);return Math.round(75+8*n+.045*n*n);};
  const advancedHunt=monster=>monster?.source==='world'&&monster.area&&
    !['beach','swamp','orange','rare','syrup','baratie'].includes(monster.area);
  const huntBoss=monster=>monster?.type==='boss'||monster?.boss===true;
  const huntPenetrationScale=.85;
  function incoming(stats,amount,guard=false,variance=1,{monster=false}={}){
    const advanced=advancedHunt(monster);
    if(advanced)amount*=1.15;
    const penetration=huntBoss(monster)?1:huntPenetrationScale;
    const defenseScale=monster?.source==='world'&&monster.level>=45?3-penetration:3;
    const dealt=Math.max(1,Math.floor(amount*100/(100+stats.defense*(advanced?1-.30*penetration:1)*pveDefenseEfficiency*defenseScale)*(1-stats.mitigation)*(guard?1-stats.protection:1)*variance));
    // A fixed boss-level ceiling protects entry gear from a one-shot without
    // scaling with player HP or removing the benefit of stronger defenses.
    if(monster?.source==='boss-dungeon')return Math.min(dealt,dungeonDamageLimit(monster.level));
    return monster?.source==='world'&&monster.type==='cesar'&&monster.level===5?Math.ceil(dealt/2):dealt;
  }
  // Real recipients only. An eventual party can pass actual allies through the same contract.
  function healRecipients(recipients,amount){
    return recipients.map(recipient=>{
      const before=recipient.hp;recipient.hp=Math.min(recipient.maxHP,recipient.hp+Math.max(0,amount));
      return {id:recipient.id,amount:recipient.hp-before};
    });
  }
  const monsterAttackInterval=1/1.1;
  // Dungeon damage follows its fixed level, never the player's equipped stats.
  // The quadratic growth keeps late bosses ahead of passive healing while
  // preserving their existing HP, defense and authored attack intervals.
  const monsterAttackPower=(amount,source,level=1,monster=null)=>amount*(source==='boss-dungeon'?.8*(3+(Math.max(1,Number(level)||1)/25)**2):source==='world'||source==='impel-down'?1.6:.8)*(source==='world'&&!huntBoss(monster)?.87:1);
  const monsterBalance=Object.freeze({version:4,attackSpeed:1.5*1.5,moveSpeed:2,hp:1.5,attack:1.3,defenseAdjustment:1.2,saltedIronChance:.1,worldXpGrowth:1.15,dungeonAttributes:7.5,accuracy:1,attributeBudget:3,defense:1.3,xp:.1,playerDamage:.5,gearChance:.06,respawnSpeed:1.5});
  function monsterProfile(base,{role='balanced',bossMultiplier=1,bossStats={},legacy=false}={}){
    const points=earned(base.level)*monsterBalance.attributeBudget;
    const weights={balanced:[.35,.30],tank:[.50,.20],offense:[.25,.50]}[role];
    const vitality=Math.floor(points*weights[0]),strength=Math.floor(points*weights[1]),defensePoints=points-vitality-strength;
    const scaled=(baseValue,factor,regional=1)=>legacy?Math.round(baseValue*regional*bossMultiplier):Math.round(Math.round(baseValue*regional)*factor*bossMultiplier);
    return {...base,attributePoints:points,attributes:{vitality,strength,defense:defensePoints},
      maxHP:scaled(base.maxHP+vitality*4,monsterBalance.hp,bossStats.hp),
      attack:scaled(base.attack+strength*.45,monsterBalance.attack,bossStats.attack),
      defense:scaled((base.defense+defensePoints*.24)*monsterBalance.defense,monsterBalance.defenseAdjustment,bossStats.defense),
      magicDefense:scaled(base.magicDefense??base.defense,monsterBalance.defenseAdjustment,bossStats.defense),
      ...(base.speed===undefined?{}:{speed:base.speed*(legacy?1:monsterBalance.moveSpeed)}),
      attackSec:legacy?base.attackSec/1.5:monsterAttackInterval,accuracy:monsterBalance.accuracy};
  }
  const monsterAttackVisualDuration=type=>Math.min(monsterAttackInterval,type==='bananawani'?.9:.58);
  const monsterXP=xp=>Math.max(0,Math.round(xp*monsterBalance.xp));
  const monsterDamage=amount=>Math.max(1,Math.floor(amount*monsterBalance.playerDamage));
  const api={monsterAttackInterval,monsterAttackPower,monsterBalance,dexterityCadence,hitChance,pveDefenseEfficiency,monsterProfile,monsterAttackVisualDuration,monsterXP,monsterDamage,attributes,birth,keys,empty,earned,spent,migrate,commit,roles,configure,compendiumMultiplier,derive,damage,incoming,healRecipients};
  globalThis.MareCharacters=api;
  if(typeof module!=='undefined')module.exports=api;
})();
