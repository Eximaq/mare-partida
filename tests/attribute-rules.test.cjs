const {test}=require('node:test'),assert=require('node:assert/strict'),R=require('../attribute-rules.js'),C=require('../character-system.js'),B=require('../inventory-batch.js');
const near=(a,b)=>assert(Math.abs(a-b)<1e-8,a+' != '+b);
test('requested curves and class exceptions',()=>{near(R.bonuses({strength:500},'sword').physical,.0028*500*Math.log(2));near(R.bonuses({strength:500},'gunner').strengthDefense,.24*500*Math.log(2));for(const [cls,speed,evasion,crit] of [['sword',.55,.125,.225],['rogue',1.5*500/850,.175,.275],['gunner',500/825,.125,.225],['healer',.5,.125,.225]]){near(R.bonuses({dexterity:500},cls).speed,speed);near(R.bonuses({dexterity:600},cls).evasion,evasion);near(R.bonuses({dexterity:400},cls).crit,crit);}near(R.bonuses({dexterity:500},'sword').damageCooldown,.1);near(R.bonuses({spirit:400},'sword').energyRegen,1);near(R.bonuses({vitality:1000},'sword').vitalityRegen,.02);near(R.bonuses({vitality:100},'cyborg').vitalityRegen,.02);near(R.bonuses({vitality:10000},'cyborg').vitalityRegen,.02);});
test('growth is halved once above the class base, critical damage is preserved and final cadence is capped',()=>{
 const catalog=require('../character-catalog.js').create({characters:C});
 const c=catalog.classes.sword,f=catalog.factions.pirate,lvl=20,gear={attack:10,defense:120,hp:250,crit:.04,evasionPercent:.02,critDamage:.25,physicalDefensePercent:.12,attackSpeedPercent:.08};
 const actor={classId:'sword',level:lvl+1,attributes:{dexterity:20,strength:31,vitality:15}};
 const d=C.derive(actor,c,f,gear),b=R.bonuses(d.attributes,'sword');
 near(d.defense,c.defense*f.defense+.5*((c.defense+lvl*c.defenseStep+gear.defense+b.strengthDefense)*(1+b.defense)*f.defense*1.12-c.defense*f.defense));
 near(d.speed,c.speed*f.speed+.5*((c.speed+lvl*.009)*f.speed*(1+b.speed)*1.08-c.speed*f.speed));
 near(d.crit,c.crit+f.crit+.5*(lvl*.001+b.crit+gear.crit));near(d.critMultiplier,1.90);
 near(d.evasion,.5*(b.evasion+.02));near(d.accuracy,.9+d.attributes.dexterity*.00075);
 near(C.hitChance(d.accuracy,.1),d.accuracy-.1);
 assert.equal(R.finalize({...d,speed:100}).speed,2);assert.equal(R.basicAttackInterval(100),.5);
});
test('point credits are deterministic across batches, ties and previews',()=>{for(const p of Object.values(R.profiles)){assert.equal(Object.values(p.weights).reduce((a,b)=>a+b),100);const original=R.empty(),whole=R.distribute(100,p.id,original);assert.deepEqual(original,R.empty());assert.deepEqual(whole.allocation,p.weights);let credits=R.empty(),sum=R.empty();for(let i=0;i<100;i++){const next=R.distribute(1,p.id,credits);credits=next.credits;for(const k of R.keys)sum[k]+=next.allocation[k];}assert.deepEqual(sum,whole.allocation);assert.deepEqual(credits,whole.credits);}});
test('damage cooldown excludes healing, protection and both potion modes',()=>{
 const s={damageCooldownReduction:.1},I=require('../item-catalog.js');
 assert.equal(R.cooldown(10,{type:'strike'},s),9);
 assert.equal(R.cooldown(10,{type:'heal'},s),10);
 assert.equal(R.cooldown(10,{kind:'protection'},s),10);
 for(const [mode,expected] of [[undefined,9000],['boss-dungeon',15000]]){
  assert.equal(I.potionCooldownMs(mode),expected);
  assert.equal(R.cooldown(I.potionCooldownMs(mode),{type:'potion'},s),expected);
 }
});
test('vitality recalculates from final HP once and separates other regen',()=>{const a=R.finalize({attack:10,defense:5,maxHP:1000,maxEnergy:100,crit:.1,evasion:.1,healing:10,speed:1,energyRegen:2,healthRegen:3,vitalityRegenRate:.02});assert.equal(a.healthRegen,23);assert.deepEqual(R.finalize(a),a);assert.equal(R.finalize({...a,maxHP:2000}).healthRegen,43);});
test('batch sale uses instance IDs, counts and NPC rules independent of binding',()=>{const defs=[{name:'Arma'},{name:'Fragmento',kind:'akuma-fragment'}],a={id:'a',def:0,level:10,plus:2,binding:'character'},b={id:'b',def:0,level:1,plus:0,quantity:3},state={inventory:[a,b],equipment:{}};const p=B.preview(state,['a','b'],defs);assert.equal(p.total,120+63);assert.equal(p.error,'');assert.deepEqual(B.preview({...state,inventory:[b,a]},['a','b'],defs),p);assert(B.preview(state,['a','a'],defs).error);assert(B.preview({...state,equipment:{weapon:a}},['a'],defs).error);assert(B.preview({...state,inventory:[{...a,locked:true}]},['a'],defs).error);assert(B.preview({...state,inventory:[{...a,def:1}]},['a'],defs).error);assert.notEqual(B.preview({...state,inventory:[a,{...b,quantity:4}]},['a','b'],defs).fingerprint,p.fingerprint);});

test('world combat uses damage-only DEX cooldown and final-HP vitality regeneration independently of healing efficiency',()=>{
 const W=require('../world-battle.cjs'),catalog=W.catalog;
 for(const id of Object.keys(catalog.classes)){
  const allocation={...C.empty(),dexterity:500-C.birth[id].dexterity,vitality:1000-C.birth[id].vitality};
  const stats=C.derive({classId:id,level:101,attributes:allocation},catalog.classes[id],catalog.factions.pirate,{attack:0,defense:0,hp:0});
  near(stats.vitalityRegenRate,.02); // Canonical attributes remain independent of the PvE view.
  const b=W.create('beach',stats,1000,()=>.5),m=b.mobs[0],hero={x:m.x-1,y:m.y,direction:'south'},nav={map:{width:4000,height:4000},walkable:()=>true,clear:()=>true,projectileClear:()=>true,path:()=>[],follow(){},move(){}};b.targetId=m.id;b.hp=stats.maxHP/2;b.autoSkills=false;
  const context={stats,hero,nav,classId:id,factionId:'pirate',now:1000,rng:()=>.5};assert(W.skill(b,0,context));near(b.cooldowns[0],catalog.classes[id].skills[0].cd*(R.damageSkill(catalog.classes[id].skills[0])?.9:1));
  W.cancel(b);b.mobs=[];b.hp=stats.maxHP/2;stats.healingReceivedPercent=1;W.step(b,{...context,now:2000,dt:1});near(b.hp-stats.maxHP/2,stats.maxHP*(id==='cyborg'?.01:.02)+1.8);
 }
});
test('numeric threat adjustment stays finite and stronger defense mitigates the reference attack',()=>{
 const H=require('../hunt-system.js'),C=require('../character-system.js');
 const sham=H.profile('syrup','entrada','sham');
 assert.equal(sham.level,23);
 const normalAttack=sham.attack-H.worldThreat(23)+H.worldThreat(21);
 // Tier defenses reproduced by the level-21 Cyborg builds in the balance report.
 const attacks=[89,149,160].map(defense=>C.incoming({defense,mitigation:.12},normalAttack,false,.85,{monster:{source:'world',level:21}}));
 assert.deepEqual(attacks,[38,25,24]);
 assert(H.profile('beach',H.get('beach').sectors[0].id,'cesar').attack<normalAttack/10);
});
test('server basic starts stay at least 500 ms apart with extreme speed and a ready target',()=>{
 const W=require('../world-battle.cjs'), c=W.catalog.classes.gunner,f=W.catalog.factions.pirate;
 const stats={...C.derive({classId:'gunner',level:21},c,f,{attack:0,defense:0,hp:0}),speed:100};
 const b=W.create(null,stats,1000,()=>.3),p=require('../prison-system.js').rollEncounter(2,W.prisonCatalog,()=>.3);
 const hero={x:0,y:0,direction:'front'},nav={map:{width:4000,height:4000},walkable:()=>true,clear:()=>true,projectileClear:()=>true,path:()=>[],follow(){},move(){}};
 W.enterPrison(b,{...p,hp:10**8},stats,hero);
 Object.assign(hero,{x:b.mobs[0].x-50,y:b.mobs[0].y});b.autoSkills=false;
 const starts=[];let cursor=0;
 for(let now=1050;now<=5000;now+=50){
  W.step(b,{hero,nav,stats,classId:'gunner',factionId:'pirate',level:21,rng:()=>.3,now,dt:.05});
  for(const e of b.events)if(e.seq>cursor&&e.type==='attack')starts.push(e.startedAt);
  cursor=b.seq;
 }
 assert(starts.length>=5);
 assert(starts.slice(1).every((t,i)=>t-starts[i]>=500));
});
test('Protection keeps its documented guard meaning, and power recognizes precision/penetration',()=>{
 const catalog=require('../character-catalog.js').create({characters:C});for(const id of ['sword','cyborg']){const derive=e=>C.derive({classId:id,level:100,attributes:{spirit:e-C.birth[id].spirit}},catalog.classes[id],catalog.factions.pirate,{attack:0,defense:0,hp:0});near(derive(100).protection,id==='cyborg'?.63:.55);near(derive(400).protection,.8);const a=derive(400);assert(R.finalize({...a,penetration:.1}).power>a.power);}
});

test('support and caster recasts use the adjusted base, fruit passive and faction once',()=>{
 const W=require('../world-battle.cjs');
 const expected={sword:[7,13],brawler:[8,14],gunner:[8,14],rogue:[7,13],cyborg:[10,13],strategist:[6,11],healer:[8,13]};
 for(const [id,cls] of Object.entries(W.catalog.classes))assert.deepEqual(cls.skills.map(skill=>skill.cd),expected[id]);
 for(const id of ['cyborg','strategist','healer']){
  const cls=W.catalog.classes[id],f=W.catalog.factions.government;
  const stats=C.derive({classId:id,level:30,attributes:{dexterity:100}},cls,f,{attack:0,defense:0,hp:0});
  const b=W.create('beach',stats,1000,()=>.5),m=b.mobs[0],hero={x:m.x-1,y:m.y,direction:'front'};
  b.targetId=m.id;b.hp=stats.maxHP/2;
  const context={stats,hero,nav:{projectileClear:()=>true},classId:id,factionId:'government',fruitId:'akuma_beta_beta',now:1000};
  assert(W.skill(b,0,context));
  near(b.cooldowns[0],cls.skills[0].cd*.94*.92*(id==='healer'?1:1-stats.damageCooldownReduction));
 }
});
