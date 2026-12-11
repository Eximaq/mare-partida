'use strict';
// Shared, deterministic event definitions. Combat profiles are evaluated only
// by the worker; the browser reads the same identities and telegraph metadata.
(function(root){
  const awakening=root.MareAwakeningCatalog||(typeof require==='function'?require('./awakening-catalog.js'):null);
  const policy={maxPlayers:4,minParty:2,potionCooldownMs:15000,
    preparationMs:60000,reconnectMs:60000,poneglyphDropChance:.001,
    materialDropChance:.005,weaponFragmentDropChance:.05,awakeningEssenceDropChance:awakening?.dropChance??0,maxStack:9999};
  const skill=(id,name,shape,cooldownMs,windupMs,multiplier,extra={})=>({id,name,shape,cooldownMs,windupMs,multiplier,damageType:'physical',recoveryMs:300,...extra});
  const entries=[
    {id:'benn-beckman',name:'Benn Beckman',title:'O Braço Direito do Ruivo',regionId:'east-blue',level:40,
      basicAttack:skill('rifle','Disparo de rifle','line',850,260,1.6,{range:500,width:28,tracking:true}),
      skills:[skill('haki-shot','Disparo de Haki','line',6000,700,1.65,{range:500,width:44,penetration:.8}),
        skill('precision-burst','Rajada de Precisão','line',10000,850,.85,{range:520,width:34,pulses:6,pulseMs:150,retarget:true}),
        skill('vice-captain-aim','Mira do Vice-Capitão','line',21000,1550,2.4,{range:680,width:64,penetration:.2})],
      tuning:{hp:58,attack:12,damageLimit:3600,defense:1.1,speed:1,range:500,pressureAfterMs:38000,pressureWarningMs:5000,pressureMultiplier:1.5}},
    {id:'bon-clay',name:'Bon Clay',title:'O Mestre do Okama Kenpo',regionId:'alabasta',level:80,
      basicAttack:skill('kicks','Sequência de chutes','cone',1000,220,.55,{range:76,angle:1.5,pulses:2,pulseMs:170}),
      skills:[skill('bombardier-arabesque','Bombardier Arabesque','circle',9500,850,1.6,{radius:155,center:'self'}),
        skill('okama-dance','Dança do Okama Kenpo','cone',14500,650,.65,{range:155,angle:1.7,pulses:4,pulseMs:220}),
        skill('acrobatic-counter','Contra-Ataque Acrobático','cone',19000,800,1.9,{range:185,angle:2.1,evadeMs:450})],
      tuning:{hp:20.65,attack:4,damageLimit:6000,defense:1.1,speed:1.25,range:70,pressureAfterMs:45000,pressureWarningMs:5000,pressureMultiplier:1.5}},
    {id:'enel',name:'Enel',title:'O Deus dos Trovões',regionId:'skypiea',level:95,
      basicAttack:skill('electric-discharge','Descarga elétrica','line',1100,300,1,{range:300,width:38,damageType:'elemental'}),
      skills:[skill('el-thor','El Thor','circle',9500,1200,2,{radius:115,center:'target',damageType:'elemental'}),
        skill('divine-discharge','Descarga Divina','circles',16000,1300,1.25,{radius:100,zones:3,pulses:2,pulseMs:450,damageType:'elemental'}),
        skill('amaru','200 Milhões de Volts — Amaru','ring',32000,1400,1.2,{radius:280,innerRadius:95,damageType:'elemental',phaseMs:10000,phaseAttack:1.2})],
      tuning:{hp:23.53,attack:4,damageLimit:7400,defense:1.1,speed:1,range:300,pressureAfterMs:50000,pressureWarningMs:5000,pressureMultiplier:1.5}},
    {id:'franky',name:'Franky',title:'O Ciborgue Rebelde',regionId:'enies-lobby',level:114,
      basicAttack:skill('mechanical-strike','Soco mecânico','cone',1150,330,1.05,{range:100,angle:1.4}),
      skills:[skill('strong-right','Strong Right','line',8500,800,1.6,{range:440,width:68}),
        skill('weapons-left','Weapons Left','fan',15000,1000,.75,{range:440,width:36,pulses:3,pulseMs:220,spread:.45}),
        skill('coup-de-vent','Coup de Vent','cone',22000,1500,2.1,{range:340,angle:1.4,displace:100})],
      tuning:{hp:26.226,attack:2,damageLimit:9400,defense:1.25,speed:.9,range:90,pressureAfterMs:60000,pressureWarningMs:5000,pressureMultiplier:1.5}},
    {id:'brook',name:'Brook',title:'O Espadachim das Almas',regionId:'thriller-bark',level:130,
      basicAttack:skill('sword-cut','Golpe de espada','cone',850,180,.85,{range:85,angle:1.5}),
      skills:[skill('yahazu-giri','Hanauta Sancho — Yahazu Giri','line',10000,900,1.8,{range:380,width:60,dash:true,delayedMs:450}),
        skill('blade-dance','Dança da Lâmina','fan',14500,800,.7,{range:210,width:50,pulses:3,pulseMs:200,spread:.55}),
        skill('spectral-step','Passo Espectral','line',18500,750,1.5,{range:300,width:90,dash:true})],
      tuning:{hp:28.11,attack:3,damageLimit:11300,defense:1.1,speed:1.3,range:75,pressureAfterMs:55000,pressureWarningMs:5000,pressureMultiplier:1.5}},
    {id:'eustass-kid',name:'Eustass Kid',title:'O Capitão Magnético',regionId:'sabaody',level:150,
      basicAttack:skill('metal-arm','Golpe do braço metálico','cone',1200,350,1.1,{range:115,angle:1.5}),
      skills:[skill('magnetic-pull','Atração Magnética','circle',12000,1100,.5,{radius:240,center:'target',displace:-120}),
        skill('magnetic-fist','Punho Magnético','circle',16000,1250,2.1,{radius:150,center:'target'}),
        skill('repel','Repel','circle',21000,1200,1.6,{radius:260,center:'self',displace:140})],
      tuning:{hp:27.56,attack:3,damageLimit:13700,defense:1.2,speed:0.95,range:100,pressureAfterMs:50000,pressureWarningMs:5000,pressureMultiplier:1.5}},
    {id:'marco',name:'Marco',title:'A Fênix do Barba Branca',regionId:'marineford',level:180,
      basicAttack:skill('blue-flame-strike','Golpe de chamas azuis','cone',1000,250,1,{range:110,angle:1.5,damageType:'elemental'}),
      skills:[skill('phoenix-dive','Investida da Fênix','line',10500,1000,1.7,{range:380,width:100,dash:true,damageType:'elemental'}),
        skill('blue-flames','Chamas Azuis','circle',15500,1150,.8,{radius:200,center:'target',pulses:3,pulseMs:450,damageType:'elemental'}),
        skill('resurrection-flames','Chamas da Ressurreição','circle',28000,1400,.7,{radius:160,center:'self',damageType:'elemental',healFraction:.08,maxUses:2,belowHp:.55})],
      tuning:{hp:24.11,attack:2,damageLimit:17800,defense:1.1,speed:1.15,range:95,pressureAfterMs:70000,pressureWarningMs:5000,pressureMultiplier:1.5}}
  ];
  const freeze=value=>{if(value&&typeof value==='object'){for(const v of Object.values(value))freeze(v);Object.freeze(value);}return value;};
  const guardians=entries.map((g,i)=>({...g,difficulty:'Alta',poneglyphDef:262+i,materialDef:269+i,fragmentDef:229,
    awakeningEssenceDef:282,awakeningEssenceQty:awakening?.essenceDrops.find(d=>d.id===g.id)?.quantity??0}));
  const byId=Object.fromEntries(guardians.map(g=>[g.id,g]));
  const getGuardian=id=>Object.hasOwn(byId,id)?byId[id]:null;
  const guardianForRegion=id=>guardians.find(g=>g.regionId===id)||null;
  const regionAreas={
    'east-blue':['beach','swamp','orange','rare','syrup','baratie','arlong','loguetown'],
    alabasta:['alabasta',...Array.from({length:5},(_,i)=>'alubarna-0'+(i+1))],
    skypiea:Array.from({length:4},(_,i)=>'skypiea-0'+(i+1)),
    'enies-lobby':Array.from({length:5},(_,i)=>'enies-lobby-0'+(i+1)),
    'thriller-bark':Array.from({length:4},(_,i)=>'thriller-bark-0'+(i+1)),
    sabaody:Array.from({length:4},(_,i)=>'sabaody-0'+(i+1)),
    marineford:Array.from({length:6},(_,i)=>'marineford-0'+(i+1))
  };
  const guardianForArea=area=>guardianForRegion(Object.keys(regionAreas).find(r=>regionAreas[r].includes(area)));
  const checked=id=>{const g=getGuardian(id);if(!g)throw Error('chronicles_guardian_unknown');return g;};
  const random=rng=>{const value=rng();if(!Number.isFinite(value)||value<0||value>=1)throw RangeError('Invalid RNG');return value;};
  function rollPoneglyph({area,source,dropMultiplier=1},rng){
    const g=source==='world'&&guardianForArea(area);if(!g)return null;
    if(!Number.isFinite(dropMultiplier)||dropMultiplier<0)throw RangeError('chronicles_drop_multiplier_invalid');
    return random(rng)<Math.min(1,policy.poneglyphDropChance*dropMultiplier)?g.poneglyphDef:null;
  }
  function rewardsForGuardian(id,xpNeeded){
    const g=checked(id),xp=xpNeeded(g.level);
    if(!Number.isSafeInteger(xp)||xp<0)throw RangeError('chronicles_xp_invalid');
    return {xp:Math.floor(xp*.2),berry:g.level*500};
  }
  function rollRewards(id,rng){
    const g=checked(id),drops=[];
    if(random(rng)<policy.materialDropChance)drops.push({def:g.materialDef,qty:1});
    if(random(rng)<policy.weaponFragmentDropChance)drops.push({def:g.fragmentDef,quantity:1});
    if(g.awakeningEssenceQty>0&&random(rng)<policy.awakeningEssenceDropChance)drops.push({def:g.awakeningEssenceDef,qty:g.awakeningEssenceQty});
    return drops;
  }
  const eligibleContribution=c=>!!c&&[c.damage,c.healing,c.support].some(n=>Number.isFinite(n)&&n>0);
  function combatProfile(id,partySize=1){
    const g=checked(id);if(!Number.isInteger(partySize)||partySize<1||partySize>policy.maxPlayers)throw RangeError('chronicles_party_size_invalid');
    const D=root.MareBossDungeons||(typeof require==='function'?require('./boss-dungeon-system.js'):null);
    const C=root.MareCharacters||(typeof require==='function'?require('./character-system.js'):null);
    if(!D||!C)throw Error('chronicles_combat_dependencies_missing');
    const catalog=[...D.catalog].sort((a,b)=>a.level-b.level),lo=catalog.filter(d=>d.level<=g.level).at(-1),hi=catalog.find(d=>d.level>=g.level)||lo;
    const a=D.combatProfile(lo.id),b=D.combatProfile(hi.id),ratio=hi.level===lo.level?0:(g.level-lo.level)/(hi.level-lo.level);
    const mix=key=>a[key]+((b[key]??a[key])-a[key])*ratio;
    const effective=d=>C.monsterAttackPower(d.attack,'boss-dungeon',d.level);
    const attack=effective(a)+(effective(b)-effective(a))*ratio;
    // The calibrated limit covers the entire action, including all its pulses.
    // It is fixed by guardian, after defense and before reactive protections;
    // skill, pressure and Amaru multipliers never enlarge this budget.
    const ceiling=C.incoming({defense:0,mitigation:0,protection:0},Number.MAX_SAFE_INTEGER,false,1,{monster:{source:'boss-dungeon',level:g.level}});
    const reference={low:lo.id,high:hi.id,ratio,maxHP:mix('maxHP'),attack,defense:mix('defense'),magicDefense:mix('magicDefense'),damageLimit:ceiling};
    const t=g.tuning;
    return {balanceVersion:2,level:g.level,maxHP:Math.round(reference.maxHP*t.hp),
      attack:Math.round(attack*t.attack),magicAttack:Math.round(attack*t.attack),
      defense:Math.round(reference.defense*t.defense),magicDefense:Math.round(reference.magicDefense*t.defense),
      damageLimit:t.damageLimit,basicDamageLimit:Math.floor(t.damageLimit/2),accuracy:1,speed:Math.round(mix('speed')*t.speed),reach:t.range,
      pressureAfterMs:t.pressureAfterMs??0,pressureWarningMs:t.pressureWarningMs??5000,pressureMultiplier:t.pressureMultiplier??1,
      attackSec:g.basicAttack.cooldownMs/1000,leash:1100,reference,tuning:{...t},partySize};
  }
  function createRoom(id,instanceId,partySize,now){
    const g=checked(id);if(typeof instanceId!=='string'||!instanceId||instanceId.length>160||!Number.isFinite(now))throw RangeError('chronicles_room_invalid');
    const profile=combatProfile(id,partySize),x=768,y=480;
    return {id:instanceId,guardianId:id,status:'active',startedAt:now,contributions:{},mobs:[{
      id:instanceId+':guardian',guardianId:id,name:g.name,type:id,source:'chronicles',boss:true,...profile,profile,
      hp:profile.maxHP,alive:true,x,y,anchorX:x,anchorY:y,spawnId:instanceId+':guardian',
      emberFacing:'front',emberElapsed:0,moving:0,attackAnim:0,attackClock:0,attackCount:0,slow:0,
      telegraph:null,action:null,chroniclesAction:null,chronicles:{seq:0,nextBasic:now+1000,
        cooldowns:Object.fromEntries(g.skills.map((s,i)=>[s.id,now+3000+i*3300])),uses:{},phaseUntil:0,phaseAttack:1}
    }]};
  }
  freeze(policy);freeze(guardians);freeze(byId);freeze(regionAreas);
  const api={policy,guardians,byId,getGuardian,guardianForRegion,guardianForArea,regionAreas,
    combatProfile,createRoom,rewardsForGuardian,rewards:rewardsForGuardian,rollPoneglyph,rollRewards,eligibleContribution};
  root.MareChroniclesRules=api;if(typeof module==='object')module.exports=api;
})(globalThis);
